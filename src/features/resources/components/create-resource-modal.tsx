"use client";

import { useState, useRef, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, X, Upload, FileText, Image as ImageIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SelectDropdown } from "@/components/ui/select-dropdown";
import { detectResourceType, resourcesService } from "../services/resources.service";
import { apiClient } from "@/lib/api-client";

interface EventOption {
  id: string;
  name: string;
  status?: string;
}

export function CreateResourceModal() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const action = searchParams.get("action");
  const resourceId = searchParams.get("id");
  const isEdit = action === "edit";
  const isOpen = action === "create" || action === "edit";

  // Events List
  const [eventsList, setEventsList] = useState<EventOption[]>([]);
  const [selectedEventId, setSelectedEventId] = useState<string>("");

  // Form States
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    apiClient("/events/")
      .then((res: any) => {
        const items = res?.data || (Array.isArray(res) ? res : []);
        if (Array.isArray(items)) {
          const mapped: EventOption[] = items.map((ev: any) => ({
            id: String(ev.id),
            name: ev.name,
            status: ev.status,
          }));
          setEventsList(mapped);
          if (!isEdit && mapped.length > 0) {
            setSelectedEventId((prev) => prev || mapped[0].id);
          }
        }
      })
      .catch(() => {});

    if (isEdit && resourceId) {
      apiClient(`/resources/${resourceId}/`)
        .then((res: any) => {
          const item = res?.data || res;
          if (!item) return;
          setSelectedEventId(item.event ? String(item.event) : "");
          setTitle(item.title || "");
          setDescription(item.description || "");
          setSelectedFile(null);
          if (item.fileUrl) {
            setFileName(String(item.fileUrl).split("/").pop() || "Uploaded file");
          }
        })
        .catch(() => {});
    } else if (!isEdit) {
      setTitle("");
      setDescription("");
      setSelectedFile(null);
      setFileName(null);
    }
  }, [isOpen, isEdit, resourceId]);

  if (!isOpen) return null;

  const handleClose = () => {
    const params = new URLSearchParams(searchParams.toString());
    params.delete("action");
    params.delete("id");
    const newQuery = params.toString();
    router.push(newQuery ? `/resources?${newQuery}` : "/resources", { scroll: false });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setSelectedFile(file);
      setFileName(file.name);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEventId) {
      toast.error("Please select a target event");
      return;
    }
    if (!title.trim()) {
      toast.error("Please enter a resource title");
      return;
    }
    if (!isEdit && !selectedFile) {
      toast.error("Please upload a resource file or image");
      return;
    }

    const selectedEvent = eventsList.find((ev) => ev.id === selectedEventId);
    setSubmitting(true);
    try {
      if (isEdit && resourceId) {
        await resourcesService.updateResource(resourceId, {
          eventId: selectedEventId,
          eventName: selectedEvent?.name,
          title: title.trim(),
          description: description.trim(),
          file: selectedFile,
        });
        toast.success("Resource updated successfully!");
      } else {
        await resourcesService.createResource({
          eventId: selectedEventId,
          eventName: selectedEvent?.name,
          title: title.trim(),
          description: description.trim(),
          file: selectedFile,
        });
        toast.success("Resource added successfully!");
      }
      handleClose();
    } catch (err: any) {
      toast.error(err?.message || "Failed to save resource");
    } finally {
      setSubmitting(false);
    }
  };

  const detectedType = fileName ? detectResourceType(fileName) : null;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 md:p-6 animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl border border-gray-100 shadow-2xl w-full max-w-xl my-6 overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 bg-gray-50/70">
          <button
            type="button"
            onClick={handleClose}
            className="flex items-center gap-2 text-sm font-semibold text-gray-700 hover:text-gray-900 transition-colors cursor-pointer"
          >
            <div className="p-1.5 rounded-full border border-gray-200 bg-white">
              <ArrowLeft className="h-4 w-4" />
            </div>
            <span>{isEdit ? "Edit Resource" : "Add New Resource"}</span>
          </button>
          <button
            type="button"
            onClick={handleClose}
            className="p-2 text-gray-400 hover:text-gray-600 rounded-full hover:bg-gray-200/60 transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 md:p-8 overflow-y-auto space-y-6 text-left">
          <div className="space-y-4">
            {/* Target Event Selection */}
            <div className="space-y-2">
              <Label htmlFor="targetEvent" required>
                Target Event
              </Label>
              <SelectDropdown
                value={selectedEventId}
                onChange={(val) => setSelectedEventId(val)}
                options={
                  eventsList.length > 0
                    ? eventsList.map((ev) => ({
                        label: ev.name,
                        value: ev.id,
                      }))
                    : [{ label: "Loading events...", value: "" }]
                }
              />
            </div>

            {/* Resource Title */}
            <div className="space-y-2">
              <Label htmlFor="title" required>
                Resource Title
              </Label>
              <Input
                id="title"
                required
                placeholder="e.g. Workshop Materials / Event Guide / Speaker Slides"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="bg-white border-gray-200"
              />
            </div>

            {/* Attachment File Dropzone (Auto-detects Image / PDF / Document / Video) */}
            <div className="space-y-2">
              <Label required={!isEdit}>Resource Asset (Image, PDF, Document, Video)</Label>
              <div
                onClick={() => fileInputRef.current?.click()}
                className="w-full py-7 rounded-2xl border-2 border-dashed border-gray-300 bg-[#F6F7F9] hover:bg-gray-100/80 transition-colors flex flex-col items-center justify-center cursor-pointer px-4 text-center"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*,.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.zip,.mp4,.mov"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <div className="flex flex-col items-center gap-1.5 text-gray-500">
                  {detectedType === "Image" ? (
                    <ImageIcon className="h-6 w-6 text-blue-600 stroke-[1.5]" />
                  ) : detectedType ? (
                    <FileText className="h-6 w-6 text-blue-600 stroke-[1.5]" />
                  ) : (
                    <Upload className="h-6 w-6 stroke-[1.5]" />
                  )}
                  <span className="text-xs font-semibold text-gray-700 break-all">
                    {fileName ? fileName : "Click to upload image, PDF, document, or video"}
                  </span>
                  {detectedType ? (
                    <span className="px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 text-[10px] font-semibold">
                      Auto-detected: {detectedType}
                    </span>
                  ) : (
                    <span className="text-[10px] text-gray-400">
                      Images, PDF, DOCX, PPTX, MP4 (type detected automatically)
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Resource Description */}
            <div className="space-y-2">
              <Label htmlFor="description">Resource Description</Label>
              <textarea
                id="description"
                rows={4}
                placeholder="Write a brief description of this resource for attendees..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-2xl border border-gray-200 bg-[#F6F7F9] p-4 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-[oklch(0.48_0.1394_252.75)]"
              />
            </div>
          </div>

          {/* Submit Actions */}
          <div className="pt-2 flex flex-col sm:flex-row items-center gap-3">
            <Button
              type="submit"
              disabled={submitting}
              className="w-full sm:w-auto flex-1 h-12 rounded-full font-semibold text-base"
            >
              {submitting
                ? "Uploading..."
                : isEdit
                ? "Save Resource"
                : "Add Resource"}
            </Button>
            <button
              type="button"
              onClick={handleClose}
              className="w-full sm:w-auto flex-1 h-12 rounded-full border border-gray-300 bg-white text-gray-700 hover:bg-gray-50 font-semibold text-base transition-colors cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
