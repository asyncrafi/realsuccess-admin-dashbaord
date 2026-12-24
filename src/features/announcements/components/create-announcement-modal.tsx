"use client";

import { useState, useRef, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, X, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SelectDropdown } from "@/components/ui/select-dropdown";
import { announcementsService } from "../services/announcements.service";
import { apiClient } from "@/lib/api-client";

interface EventOption {
  id: string;
  name: string;
}

export function CreateAnnouncementModal() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const action = searchParams.get("action");
  const isEdit = action === "edit";
  const isOpen = action === "create" || action === "edit";

  // Events / Markets
  const [eventsList, setEventsList] = useState<EventOption[]>([]);
  const [selectedEventId, setSelectedEventId] = useState<string>("");

  // Form States
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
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
          }));
          setEventsList(mapped);
        }
      })
      .catch(() => {});

    if (!isEdit) {
      setTitle("");
      setContent("");
      setVideoUrl("");
      setSelectedFile(null);
      setFileName(null);
    }
  }, [isOpen, isEdit]);

  if (!isOpen) return null;

  const handleClose = () => {
    const params = new URLSearchParams(searchParams.toString());
    params.delete("action");
    params.delete("id");
    const newQuery = params.toString();
    router.push(newQuery ? `/announcements?${newQuery}` : "/announcements", { scroll: false });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type.startsWith("video/") || /\.(mp4|mov|avi|mkv|webm|m4v|3gp)$/i.test(file.name)) {
      toast.error("Direct video uploads are disabled. Please paste a YouTube or Vimeo link below.");
      e.target.value = "";
      return;
    }
    setSelectedFile(file);
    setFileName(file.name);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const selectedEvent = eventsList.find((ev) => ev.id === selectedEventId);
    setSubmitting(true);
    try {
      await announcementsService.createAnnouncement({
        eventId: selectedEventId || undefined,
        eventName: selectedEvent?.name || "All Events",
        title,
        publishedBy: "Admin",
        priority: "Normal",
        status: "Published",
        category: "General Announcement",
        content,
        videoUrl: videoUrl.trim() || undefined,
        file: selectedFile,
      });

      toast.success(
        isEdit
          ? "Announcement updated & published!"
          : "Announcement broadcasted to market attendees!"
      );
      handleClose();
    } catch (err: any) {
      toast.error(err?.message || "Failed to publish announcement");
    } finally {
      setSubmitting(false);
    }
  };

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
            <span>{isEdit ? "Edit Announcement" : "Create Market Announcement"}</span>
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
          {/* Target Market / Event */}
          <div className="space-y-2">
            <Label htmlFor="targetEvent" required>
              Target Market / Event (One-Way Broadcast)
            </Label>
            <SelectDropdown
              value={selectedEventId}
              onChange={(val) => setSelectedEventId(val)}
              options={[
                { label: "All Events (Broadcast to All)", value: "" },
                ...eventsList.map((ev) => ({
                  label: ev.name,
                  value: ev.id,
                })),
              ]}
            />
          </div>

          {/* Title */}
          <div className="space-y-2">
            <Label htmlFor="title" required>
              Announcement Title
            </Label>
            <Input
              id="title"
              required
              placeholder="e.g. Workshop Schedule Updated"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="bg-white border-gray-200"
            />
          </div>

          {/* Content Body */}
          <div className="space-y-2">
            <Label htmlFor="content" required>
              Announcement Message (One-Way Broadcast)
            </Label>
            <textarea
              id="content"
              required
              rows={4}
              placeholder="Write the message broadcasted to this market's attendees..."
              value={content}
              onChange={(e) => setContent(e.target.value)}
              className="w-full rounded-2xl border border-gray-200 bg-[#F6F7F9] p-4 text-sm text-gray-800 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-[oklch(0.48_0.1394_252.75)]"
            />
          </div>

          {/* Video Link (YouTube / Vimeo — no direct video upload) */}
          <div className="space-y-2">
            <Label htmlFor="videoUrl">Video Link (YouTube / Vimeo — optional)</Label>
            <Input
              id="videoUrl"
              type="url"
              placeholder="https://www.youtube.com/watch?v=... or https://vimeo.com/..."
              value={videoUrl}
              onChange={(e) => setVideoUrl(e.target.value)}
              className="bg-white border-gray-200"
            />
            <p className="text-[11px] text-gray-400">
              Paste a YouTube, Vimeo, or external video link — direct video file uploads are disabled.
            </p>
          </div>

          {/* Attachments Dropzone (Image / PDF only) */}
          <div className="space-y-2">
            <Label>Attachment (Image / PDF)</Label>
            <div
              onClick={() => fileInputRef.current?.click()}
              className="w-full py-6 rounded-2xl border-2 border-dashed border-gray-300 bg-[#F6F7F9] hover:bg-gray-100/80 transition-colors flex flex-col items-center justify-center cursor-pointer px-4 text-center"
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,.pdf,application/pdf"
                onChange={handleFileChange}
                className="hidden"
              />
              <div className="flex flex-col items-center gap-1 text-gray-500">
                <Upload className="h-6 w-6 stroke-[1.5]" />
                <span className="text-xs font-semibold text-gray-700 break-all">
                  {fileName ? fileName : "Upload Image or PDF"}
                </span>
                <span className="text-[10px] text-gray-400">
                  PNG, JPG, PDF supported (use Video Link field above for videos)
                </span>
              </div>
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
                ? "Publishing..."
                : isEdit
                ? "Save & Publish"
                : "Publish Announcement"}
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
