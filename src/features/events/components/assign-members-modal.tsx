"use client";

import { useEffect, useMemo, useState } from "react";
import { X, UserPlus, Search, CheckSquare, Square, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SelectDropdown } from "@/components/ui/select-dropdown";
import { apiClient } from "@/lib/api-client";
import { EventItem } from "../types/events.types";

interface AssignMembersModalProps {
  isOpen: boolean;
  initialSourceEvent?: EventItem | null;
  events: EventItem[];
  onClose: () => void;
}

interface MemberCandidate {
  email: string;
  name: string;
  eventId: string;
  eventName: string;
}

export function AssignMembersModal({
  isOpen,
  initialSourceEvent,
  events,
  onClose,
}: AssignMembersModalProps) {
  const [sourceEventId, setSourceEventId] = useState<string>("all");
  const [targetEventId, setTargetEventId] = useState<string>("");
  const [candidates, setCandidates] = useState<MemberCandidate[]>([]);
  const [selectedEmails, setSelectedEmails] = useState<Set<string>>(new Set());
  const [searchTerm, setSearchTerm] = useState("");
  const [sendEmail, setSendEmail] = useState(true);
  const [loadingMembers, setLoadingMembers] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Initialize source and target event defaults when opening
  useEffect(() => {
    if (!isOpen) return;
    const srcId = initialSourceEvent?.id || "all";
    setSourceEventId(srcId);
    const otherEvent = events.find((e) => e.id !== srcId) || events[0];
    setTargetEventId(otherEvent?.id || "");
    setSelectedEmails(new Set());
    setSearchTerm("");
  }, [isOpen, initialSourceEvent, events]);

  // Fetch tickets/members from backend for the selected source event (or all)
  useEffect(() => {
    if (!isOpen) return;
    setLoadingMembers(true);
    const endpoint =
      sourceEventId && sourceEventId !== "all"
        ? `/tickets/?event=${sourceEventId}`
        : "/tickets/";

    apiClient(endpoint)
      .then((res: any) => {
        const items = res?.data || (Array.isArray(res) ? res : []);
        if (Array.isArray(items)) {
          const map = new Map<string, MemberCandidate>();
          items.forEach((t: any) => {
            const em = String(t.attendee_email || "").trim().toLowerCase();
            if (!em) return;
            if (!map.has(em)) {
              map.set(em, {
                email: em,
                name: t.attendee_name || em.split("@")[0],
                eventId: String(t.event || ""),
                eventName: t.event_name || "",
              });
            }
          });
          const list = Array.from(map.values());
          setCandidates(list);
          // Auto-select all when opening from a specific source event
          if (sourceEventId !== "all") {
            setSelectedEmails(new Set(list.map((c) => c.email)));
          } else {
            setSelectedEmails(new Set());
          }
        }
      })
      .catch(() => setCandidates([]))
      .finally(() => setLoadingMembers(false));
  }, [isOpen, sourceEventId]);

  const filteredCandidates = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return candidates;
    return candidates.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q)
    );
  }, [candidates, searchTerm]);

  if (!isOpen) return null;

  const allFilteredSelected =
    filteredCandidates.length > 0 &&
    filteredCandidates.every((c) => selectedEmails.has(c.email));

  const toggleSelectAll = () => {
    setSelectedEmails((prev) => {
      const next = new Set(prev);
      if (allFilteredSelected) {
        filteredCandidates.forEach((c) => next.delete(c.email));
      } else {
        filteredCandidates.forEach((c) => next.add(c.email));
      }
      return next;
    });
  };

  const toggleEmail = (email: string) => {
    setSelectedEmails((prev) => {
      const next = new Set(prev);
      if (next.has(email)) next.delete(email);
      else next.add(email);
      return next;
    });
  };

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetEventId) {
      toast.error("Please select a target event");
      return;
    }
    if (selectedEmails.size === 0) {
      toast.error("Please select at least one member to assign");
      return;
    }

    setSubmitting(true);
    try {
      const res: any = await apiClient("/events/assign-members/", {
        method: "POST",
        data: {
          target_event_id: Number(targetEventId),
          source_event_id: sourceEventId !== "all" ? Number(sourceEventId) : null,
          emails: Array.from(selectedEmails),
          send_email: sendEmail,
        },
      });
      toast.success(res?.message || "Members assigned to event & group chat!");
      window.dispatchEvent(new CustomEvent("eventUpdated"));
      window.dispatchEvent(new CustomEvent("ticketsUpdated"));
      onClose();
    } catch (err: any) {
      toast.error(err?.message || "Failed to assign members");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 md:p-6 animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl border border-gray-100 shadow-2xl w-full max-w-xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 bg-gray-50/70">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-blue-50 text-[oklch(0.48_0.1394_252.75)]">
              <UserPlus className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-gray-900 leading-tight">
                Assign Members to Event
              </h3>
              <p className="text-xs text-gray-500">
                Move or copy members directly into another event &amp; its group chat
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-gray-400 hover:text-gray-600 rounded-full hover:bg-gray-200/60 transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleAssign} className="p-6 overflow-y-auto space-y-5 text-left">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Source Event */}
            <div className="space-y-1.5">
              <Label className="text-xs">Copy Members From</Label>
              <SelectDropdown
                value={sourceEventId}
                onChange={(val) => setSourceEventId(val)}
                options={[
                  { label: "All Registered Users", value: "all" },
                  ...events.map((ev) => ({ label: ev.name, value: ev.id })),
                ]}
              />
            </div>

            {/* Target Event */}
            <div className="space-y-1.5">
              <Label className="text-xs" required>
                Assign To Target Event
              </Label>
              <SelectDropdown
                value={targetEventId}
                onChange={(val) => setTargetEventId(val)}
                options={events.map((ev) => ({
                  label: ev.name,
                  value: ev.id,
                }))}
              />
            </div>
          </div>

          {/* Search & Select All */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label className="text-xs flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5 text-gray-500" />
                Select Members ({selectedEmails.size} selected)
              </Label>
              <button
                type="button"
                onClick={toggleSelectAll}
                className="text-xs font-semibold text-[oklch(0.48_0.1394_252.75)] hover:underline flex items-center gap-1 cursor-pointer"
              >
                {allFilteredSelected ? (
                  <>
                    <CheckSquare className="h-3.5 w-3.5" />
                    Deselect All
                  </>
                ) : (
                  <>
                    <Square className="h-3.5 w-3.5" />
                    Select All ({filteredCandidates.length})
                  </>
                )}
              </button>
            </div>

            <Input
              placeholder="Search members by name or email..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              rightIcon={<Search className="h-4 w-4 text-gray-400" />}
              className="h-10 text-xs bg-white border-gray-200"
            />

            <div className="border border-gray-200 rounded-2xl max-h-56 overflow-y-auto divide-y divide-gray-100 bg-gray-50/40">
              {loadingMembers ? (
                <div className="p-6 text-center text-xs text-gray-400">
                  Loading members...
                </div>
              ) : filteredCandidates.length === 0 ? (
                <div className="p-6 text-center text-xs text-gray-400">
                  No members found in this source event.
                </div>
              ) : (
                filteredCandidates.map((c) => {
                  const checked = selectedEmails.has(c.email);
                  return (
                    <label
                      key={c.email}
                      className="flex items-center gap-3 px-4 py-2.5 hover:bg-blue-50/40 cursor-pointer transition-colors"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleEmail(c.email)}
                        className="h-4 w-4 accent-[oklch(0.48_0.1394_252.75)] cursor-pointer flex-shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-gray-900 truncate">
                          {c.name}
                        </p>
                        <p className="text-[11px] text-gray-500 truncate">
                          {c.email}
                        </p>
                      </div>
                    </label>
                  );
                })
              )}
            </div>
          </div>

          {/* Send confirmation email toggle */}
          <label className="flex items-center gap-2 text-xs text-gray-700 font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={sendEmail}
              onChange={(e) => setSendEmail(e.target.checked)}
              className="h-4 w-4 accent-[oklch(0.48_0.1394_252.75)] cursor-pointer"
            />
            <span>Send confirmation email to newly assigned members</span>
          </label>

          {/* Footer Actions */}
          <div className="pt-2 flex flex-col sm:flex-row items-center gap-3">
            <Button
              type="submit"
              disabled={submitting || selectedEmails.size === 0 || !targetEventId}
              className="w-full sm:flex-1 h-11 rounded-full font-semibold text-sm"
            >
              {submitting
                ? "Assigning..."
                : `Assign ${selectedEmails.size} Member(s)`}
            </Button>
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="w-full sm:flex-1 h-11 rounded-full border border-gray-300 bg-white text-gray-700 hover:bg-gray-50 font-semibold text-sm transition-colors cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
