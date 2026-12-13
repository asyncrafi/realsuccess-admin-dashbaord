"use client";

import { useState, useEffect, useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  X,
  Calendar,
  Plus,
  Trash2,
  CheckCircle2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SelectDropdown } from "@/components/ui/select-dropdown";
import { SessionStatus, SessionType } from "../types/schedule.types";
import { scheduleService } from "../services/schedule.service";
import { apiClient } from "@/lib/api-client";
import { cn } from "@/lib/utils";

interface EventOption {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  venue: string;
}

interface EventDay {
  dayNumber: number;
  date: string;
  displayDate: string;
}

interface DaySessionDraft {
  localId: string;
  sessionTitle: string;
  speakerName: string;
  speakerRole: string;
  startTime: string;
  endTime: string;
  venue: string;
  type: SessionType;
  status: SessionStatus;
  description: string;
}

function formatTime12h(time24: string): string {
  if (!time24) return "";
  const [hStr, mStr] = time24.split(":");
  const h = parseInt(hStr, 10) || 0;
  const m = parseInt(mStr, 10) || 0;
  const ampm = h >= 12 ? "PM" : "AM";
  const displayH = h % 12 === 0 ? 12 : h % 12;
  return `${String(displayH).padStart(2, "0")}:${String(m).padStart(2, "0")} ${ampm}`;
}

function getEventDays(startDateStr: string, endDateStr: string): EventDay[] {
  if (!startDateStr) return [];
  const start = new Date(`${startDateStr}T00:00:00`);
  const end = new Date(`${(endDateStr && endDateStr >= startDateStr ? endDateStr : startDateStr)}T00:00:00`);
  if (Number.isNaN(start.getTime())) return [];

  const days: EventDay[] = [];
  const cursor = new Date(start);
  let dayNum = 1;
  // Cap at 30 days to guard against invalid ranges
  while (cursor <= end && dayNum <= 30) {
    const yyyy = cursor.getFullYear();
    const mm = String(cursor.getMonth() + 1).padStart(2, "0");
    const dd = String(cursor.getDate()).padStart(2, "0");
    const iso = `${yyyy}-${mm}-${dd}`;
    const displayDate = cursor.toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
    days.push({ dayNumber: dayNum, date: iso, displayDate });
    cursor.setDate(cursor.getDate() + 1);
    dayNum += 1;
  }
  return days;
}

function createEmptyDraft(defaultVenue = ""): DaySessionDraft {
  return {
    localId: `draft-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    sessionTitle: "",
    speakerName: "",
    speakerRole: "",
    startTime: "09:00",
    endTime: "10:30",
    venue: defaultVenue,
    type: "Keynote",
    status: "Published",
    description: "",
  };
}

export function CreateScheduleModal() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const action = searchParams.get("action");
  const sessionId = searchParams.get("id");
  const isEdit = action === "edit";
  const isOpen = action === "create" || action === "edit";

  const todayStr = new Date().toISOString().split("T")[0];

  // Events list for dropdown
  const [eventsList, setEventsList] = useState<EventOption[]>([]);
  const [selectedEventId, setSelectedEventId] = useState<string>("");

  // Multi-day wizard state (for Create mode)
  const [currentDayIndex, setCurrentDayIndex] = useState(0);
  const [daySessionsMap, setDaySessionsMap] = useState<Record<string, DaySessionDraft[]>>({});

  // Single-session Form States (for Edit mode)
  const [sessionTitle, setSessionTitle] = useState("");
  const [speakerName, setSpeakerName] = useState("");
  const [speakerRole, setSpeakerRole] = useState("");
  const [date, setDate] = useState(todayStr);
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("10:30");
  const [venue, setVenue] = useState("");
  const [type, setType] = useState<SessionType>("Keynote");
  const [status, setStatus] = useState<SessionStatus>("Published");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const selectedEvent = useMemo(
    () => eventsList.find((e) => e.id === selectedEventId),
    [eventsList, selectedEventId]
  );

  const eventDays = useMemo(() => {
    if (!selectedEvent) return [];
    return getEventDays(selectedEvent.startDate, selectedEvent.endDate);
  }, [selectedEvent]);

  const currentDay = eventDays[currentDayIndex] || null;

  // Ensure every day of the selected event has at least 1 draft session
  useEffect(() => {
    if (isEdit || eventDays.length === 0) return;
    setDaySessionsMap((prev) => {
      const next = { ...prev };
      let changed = false;
      for (const d of eventDays) {
        if (!next[d.date] || next[d.date].length === 0) {
          next[d.date] = [createEmptyDraft(selectedEvent?.venue || "")];
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [eventDays, isEdit, selectedEvent?.venue]);

  // Load events and session (if editing) when modal opens
  useEffect(() => {
    if (!isOpen) return;

    apiClient("/events/")
      .then((res: any) => {
        const items = res?.data || (Array.isArray(res) ? res : []);
        if (Array.isArray(items)) {
          const mapped: EventOption[] = items.map((ev: any) => ({
            id: String(ev.id),
            name: ev.name,
            startDate: ev.start_date || todayStr,
            endDate: ev.end_date || ev.start_date || todayStr,
            venue: ev.venue || "Main Auditorium",
          }));
          setEventsList(mapped);
          if (!isEdit && mapped.length > 0) {
            setSelectedEventId((prev) => prev || mapped[0].id);
            setDate((prev) => prev || mapped[0].startDate);
            setVenue((prev) => prev || mapped[0].venue);
          }
        }
      })
      .catch(() => {});

    if (isEdit && sessionId) {
      apiClient(`/schedule/sessions/${sessionId}/`)
        .then((res: any) => {
          const s = res?.data || res;
          if (!s) return;
          setSelectedEventId(s.event ? String(s.event) : "");
          setSessionTitle(s.sessionTitle || s.session_title || "");
          setSpeakerName(s.speakerName || "");
          setSpeakerRole(s.speakerRole || "");
          setDate(s.date || todayStr);
          setStartTime(s.start_time ? String(s.start_time).slice(0, 5) : "09:00");
          setEndTime(s.end_time ? String(s.end_time).slice(0, 5) : "10:30");
          setVenue(s.venue || "");
          setType((s.type as SessionType) || "Keynote");
          setStatus((s.status as SessionStatus) || "Published");
          setDescription(s.description || "");
        })
        .catch(() => {});
    } else if (!isEdit) {
      setCurrentDayIndex(0);
      setDaySessionsMap({});
      setSessionTitle("");
      setSpeakerName("");
      setSpeakerRole("");
      setDate(todayStr);
      setStartTime("09:00");
      setEndTime("10:30");
      setVenue("");
      setType("Keynote");
      setStatus("Published");
      setDescription("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, isEdit, sessionId]);

  if (!isOpen) return null;

  const handleClose = () => {
    const params = new URLSearchParams(searchParams.toString());
    params.delete("action");
    params.delete("id");
    const newQuery = params.toString();
    router.push(newQuery ? `/schedule?${newQuery}` : "/schedule", { scroll: false });
  };

  const handleEventChange = (evId: string) => {
    setSelectedEventId(evId);
    setCurrentDayIndex(0);
    setDaySessionsMap({});
    const ev = eventsList.find((e) => e.id === evId);
    if (ev && !isEdit) {
      setDate(ev.startDate || todayStr);
      if (!venue) setVenue(ev.venue);
    }
  };

  const updateDraftField = (
    dayDate: string,
    localId: string,
    field: keyof DaySessionDraft,
    value: string
  ) => {
    setDaySessionsMap((prev) => ({
      ...prev,
      [dayDate]: (prev[dayDate] || []).map((draft) =>
        draft.localId === localId ? { ...draft, [field]: value } : draft
      ),
    }));
  };

  const addDraftForDay = (dayDate: string) => {
    setDaySessionsMap((prev) => ({
      ...prev,
      [dayDate]: [
        ...(prev[dayDate] || []),
        createEmptyDraft(selectedEvent?.venue || ""),
      ],
    }));
  };

  const removeDraftForDay = (dayDate: string, localId: string) => {
    setDaySessionsMap((prev) => {
      const existing = prev[dayDate] || [];
      if (existing.length <= 1) return prev;
      return {
        ...prev,
        [dayDate]: existing.filter((d) => d.localId !== localId),
      };
    });
  };

  const validateCurrentDay = (): boolean => {
    if (!currentDay) return true;
    const drafts = daySessionsMap[currentDay.date] || [];
    for (let i = 0; i < drafts.length; i += 1) {
      const d = drafts[i];
      if (!d.sessionTitle.trim()) {
        toast.error(`Day ${currentDay.dayNumber} (Session ${i + 1}): Please enter a Session Title`);
        return false;
      }
      if (!d.speakerName.trim()) {
        toast.error(`Day ${currentDay.dayNumber} (Session ${i + 1}): Please enter a Speaker Name`);
        return false;
      }
      if (!d.startTime) {
        toast.error(`Day ${currentDay.dayNumber} (Session ${i + 1}): Please select Start Time`);
        return false;
      }
      if (!d.venue.trim()) {
        toast.error(`Day ${currentDay.dayNumber} (Session ${i + 1}): Please enter a Venue`);
        return false;
      }
    }
    return true;
  };

  const handleNextDay = () => {
    if (!validateCurrentDay()) return;
    if (currentDayIndex < eventDays.length - 1) {
      setCurrentDayIndex((prev) => prev + 1);
    }
  };

  const handlePrevDay = () => {
    if (currentDayIndex > 0) {
      setCurrentDayIndex((prev) => prev - 1);
    }
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEventId) {
      toast.error("Please select an event for this schedule");
      return;
    }
    if (!date) {
      toast.error("Please select the session date");
      return;
    }
    setSubmitting(true);
    try {
      const formattedTimeRange =
        endTime && endTime !== startTime
          ? `${formatTime12h(startTime)} – ${formatTime12h(endTime)}`
          : formatTime12h(startTime);

      const payload = {
        eventId: selectedEventId,
        sessionTitle,
        speakerName,
        speakerRole,
        time: formattedTimeRange,
        startTime: `${startTime}:00`,
        endTime: endTime ? `${endTime}:00` : undefined,
        date,
        venue,
        type,
        status,
        description,
      };

      await scheduleService.updateSession(sessionId!, payload);
      toast.success("Session updated successfully!");
      handleClose();
    } catch (err: any) {
      toast.error(err?.message || "Failed to update session");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateScheduleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEventId) {
      toast.error("Please select an event for this schedule");
      return;
    }
    if (!validateCurrentDay()) return;

    // Collect all valid/filled sessions across all event days
    const sessionsToCreate: Array<{ day: EventDay; draft: DaySessionDraft }> = [];
    for (const day of eventDays) {
      const drafts = daySessionsMap[day.date] || [];
      for (const draft of drafts) {
        if (draft.sessionTitle.trim()) {
          if (!draft.speakerName.trim() || !draft.venue.trim() || !draft.startTime) {
            toast.error(
              `Day ${day.dayNumber}: Please complete Speaker Name, Start Time, and Venue for "${draft.sessionTitle}".`
            );
            setCurrentDayIndex(day.dayNumber - 1);
            return;
          }
          sessionsToCreate.push({ day, draft });
        }
      }
    }

    if (sessionsToCreate.length === 0) {
      toast.error("Please add at least one session before creating the schedule.");
      return;
    }

    setSubmitting(true);
    try {
      for (const { day, draft } of sessionsToCreate) {
        const formattedTimeRange =
          draft.endTime && draft.endTime !== draft.startTime
            ? `${formatTime12h(draft.startTime)} – ${formatTime12h(draft.endTime)}`
            : formatTime12h(draft.startTime);

        await scheduleService.createSession({
          eventId: selectedEventId,
          sessionTitle: draft.sessionTitle.trim(),
          speakerName: draft.speakerName.trim(),
          speakerRole: draft.speakerRole.trim(),
          time: formattedTimeRange,
          startTime: `${draft.startTime}:00`,
          endTime: draft.endTime ? `${draft.endTime}:00` : undefined,
          date: day.date,
          venue: draft.venue.trim(),
          type: draft.type,
          status: draft.status,
          description: draft.description.trim(),
        });
      }

      toast.success(
        `Schedule created! ${sessionsToCreate.length} session${
          sessionsToCreate.length > 1 ? "s" : ""
        } published to the app.`
      );
      handleClose();
    } catch (err: any) {
      toast.error(err?.message || "Failed to create schedule");
    } finally {
      setSubmitting(false);
    }
  };

  const currentDayDrafts = currentDay ? daySessionsMap[currentDay.date] || [] : [];
  const isLastDay = eventDays.length > 0 && currentDayIndex === eventDays.length - 1;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 md:p-6 animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl border border-gray-100 shadow-2xl w-full max-w-2xl my-6 overflow-hidden flex flex-col max-h-[90vh]">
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
            <span>
              {isEdit ? "Edit Session & Publish Status" : "Create Event Schedule"}
            </span>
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
        {isEdit ? (
          <form onSubmit={handleEditSubmit} className="p-6 md:p-8 overflow-y-auto space-y-6 text-left">
            <div className="space-y-4">
              {/* Select Event */}
              <div className="space-y-2">
                <Label htmlFor="scheduleEvent" required>
                  Select Event
                </Label>
                <SelectDropdown
                  value={selectedEventId}
                  onChange={handleEventChange}
                  options={
                    eventsList.length > 0
                      ? eventsList.map((ev) => ({
                          label: `${ev.name} (${ev.startDate} to ${ev.endDate})`,
                          value: ev.id,
                        }))
                      : [{ label: "Loading events...", value: "" }]
                  }
                />
              </div>

              {/* Session Title */}
              <div className="space-y-2">
                <Label htmlFor="sessionTitle" required>
                  Session Title
                </Label>
                <Input
                  id="sessionTitle"
                  required
                  placeholder="e.g. Opening Keynote"
                  value={sessionTitle}
                  onChange={(e) => setSessionTitle(e.target.value)}
                  className="bg-white border-gray-200"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="speakerName" required>
                    Speaker Name
                  </Label>
                  <Input
                    id="speakerName"
                    required
                    placeholder="e.g. Elena Rostova"
                    value={speakerName}
                    onChange={(e) => setSpeakerName(e.target.value)}
                    className="bg-white border-gray-200"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="speakerRole">Speaker Role</Label>
                  <Input
                    id="speakerRole"
                    placeholder="e.g. Chief Executive Officer"
                    value={speakerRole}
                    onChange={(e) => setSpeakerRole(e.target.value)}
                    className="bg-white border-gray-200"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="sessionDate" required>
                    Session Date
                  </Label>
                  <input
                    id="sessionDate"
                    type="date"
                    required
                    value={date}
                    min={selectedEvent?.startDate || undefined}
                    max={selectedEvent?.endDate || undefined}
                    onChange={(e) => setDate(e.target.value)}
                    className="flex h-11 w-full rounded-full border border-gray-200 bg-white px-4 py-2 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-[oklch(0.48_0.1394_252.75)]"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="startTime" required>
                    Start Time
                  </Label>
                  <input
                    id="startTime"
                    type="time"
                    required
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="flex h-11 w-full rounded-full border border-gray-200 bg-white px-4 py-2 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-[oklch(0.48_0.1394_252.75)]"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="endTime">End Time</Label>
                  <input
                    id="endTime"
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="flex h-11 w-full rounded-full border border-gray-200 bg-white px-4 py-2 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-[oklch(0.48_0.1394_252.75)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="venue" required>
                    Venue
                  </Label>
                  <Input
                    id="venue"
                    required
                    placeholder="e.g. Main Auditorium"
                    value={venue}
                    onChange={(e) => setVenue(e.target.value)}
                    className="bg-white border-gray-200"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="type" required>
                    Session Type
                  </Label>
                  <SelectDropdown
                    value={type}
                    onChange={(val) => setType(val as SessionType)}
                    options={[
                      { label: "Keynote", value: "Keynote" },
                      { label: "Panel", value: "Panel" },
                      { label: "Workshop", value: "Workshop" },
                      { label: "Networking", value: "Networking" },
                      { label: "Breakout", value: "Breakout" },
                    ]}
                  />
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-gray-100">
                <Label htmlFor="status" required>
                  Session Status (Publish Control)
                </Label>
                <SelectDropdown
                  value={status}
                  onChange={(val) => setStatus(val as SessionStatus)}
                  options={[
                    { label: "Published (Visible on App)", value: "Published" },
                    { label: "Draft (Hidden)", value: "Draft" },
                    { label: "Cancelled", value: "Cancelled" },
                  ]}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="description">Session Description</Label>
                <textarea
                  id="description"
                  rows={3}
                  placeholder="Brief summary of the session agenda..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded-2xl border border-gray-200 bg-[#F6F7F9] p-4 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-[oklch(0.48_0.1394_252.75)]"
                />
              </div>
            </div>

            <div className="pt-4 flex flex-col sm:flex-row items-center gap-3">
              <Button
                type="submit"
                disabled={submitting}
                className="w-full sm:w-auto flex-1 h-12 rounded-full font-semibold text-base"
              >
                {submitting ? "Saving..." : "Save & Update Status"}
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
        ) : (
          <form
            onSubmit={handleCreateScheduleSubmit}
            className="p-6 md:p-8 overflow-y-auto space-y-6 text-left"
          >
            {/* Step 1: Select Event */}
            <div className="space-y-2">
              <Label htmlFor="scheduleEvent" required>
                1. Select Event
              </Label>
              <SelectDropdown
                value={selectedEventId}
                onChange={handleEventChange}
                options={
                  eventsList.length > 0
                    ? eventsList.map((ev) => ({
                        label: `${ev.name} (${ev.startDate === ev.endDate ? ev.startDate : `${ev.startDate} to ${ev.endDate}`})`,
                        value: ev.id,
                      }))
                    : [{ label: "Loading events...", value: "" }]
                }
              />
              {selectedEvent && (
                <p className="text-[11px] text-blue-700 font-medium flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5" />
                  <span>
                    {eventDays.length === 1
                      ? `Single-Day Event (${selectedEvent.startDate})`
                      : `${eventDays.length}-Day Event (${selectedEvent.startDate} to ${selectedEvent.endDate})`}
                  </span>
                </p>
              )}
            </div>

            {/* Step 2: Day Tabs (1 day, 2 days, 3 days...) */}
            {eventDays.length > 0 && (
              <div className="space-y-2">
                <Label>
                  2. Select Day ({eventDays.length === 1 ? "Single Day" : `${eventDays.length} Days`})
                </Label>
                <div className="flex flex-wrap gap-2">
                  {eventDays.map((day, idx) => {
                    const isActive = idx === currentDayIndex;
                    const draftsForDay = daySessionsMap[day.date] || [];
                    const isCompleted = draftsForDay.some(
                      (d) => d.sessionTitle.trim() !== ""
                    );

                    return (
                      <button
                        key={day.date}
                        type="button"
                        onClick={() => setCurrentDayIndex(idx)}
                        className={cn(
                          "px-4 py-2 rounded-full text-xs font-semibold border transition-all flex items-center gap-2 cursor-pointer",
                          isActive
                            ? "bg-[oklch(0.48_0.1394_252.75)] text-white border-[oklch(0.48_0.1394_252.75)] shadow-xs"
                            : isCompleted
                            ? "bg-green-50 text-green-700 border-green-200 hover:bg-green-100"
                            : "bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100"
                        )}
                      >
                        <span>Day {day.dayNumber}</span>
                        <span className={cn("text-[11px]", isActive ? "text-blue-100" : "text-gray-500")}>
                          {day.displayDate}
                        </span>
                        {isCompleted && !isActive && (
                          <CheckCircle2 className="h-3.5 w-3.5 text-green-600" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Step 3: Session Form(s) for Active Day */}
            {currentDay && (
              <div className="space-y-5">
                <div className="flex items-center justify-between border-b border-gray-100 pb-2">
                  <div>
                    <h3 className="text-sm font-bold text-gray-900">
                      Day {currentDay.dayNumber} Schedule — {currentDay.displayDate}
                    </h3>
                    <p className="text-xs text-gray-500">
                      Selected Date: {currentDay.date}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => addDraftForDay(currentDay.date)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-blue-50 text-[oklch(0.48_0.1394_252.75)] hover:bg-blue-100 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Session</span>
                  </button>
                </div>

                {currentDayDrafts.map((draft, sIdx) => (
                  <div
                    key={draft.localId}
                    className="p-4 md:p-5 rounded-2xl border border-gray-200 bg-gray-50/40 space-y-4"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-gray-700 uppercase tracking-wider">
                        Day {currentDay.dayNumber} • Session {sIdx + 1}
                      </span>
                      {currentDayDrafts.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeDraftForDay(currentDay.date, draft.localId)}
                          className="text-xs text-red-500 hover:text-red-700 inline-flex items-center gap-1 font-medium cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Remove</span>
                        </button>
                      )}
                    </div>

                    {/* Session Title */}
                    <div className="space-y-1.5">
                      <Label required>Session Title</Label>
                      <Input
                        placeholder="e.g. Opening Keynote"
                        value={draft.sessionTitle}
                        onChange={(e) =>
                          updateDraftField(
                            currentDay.date,
                            draft.localId,
                            "sessionTitle",
                            e.target.value
                          )
                        }
                        className="bg-white border-gray-200"
                      />
                    </div>

                    {/* Speaker Name & Role */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <Label required>Speaker Name</Label>
                        <Input
                          placeholder="e.g. Elena Rostova"
                          value={draft.speakerName}
                          onChange={(e) =>
                            updateDraftField(
                              currentDay.date,
                              draft.localId,
                              "speakerName",
                              e.target.value
                            )
                          }
                          className="bg-white border-gray-200"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label>Speaker Role</Label>
                        <Input
                          placeholder="e.g. Keynote Speaker"
                          value={draft.speakerRole}
                          onChange={(e) =>
                            updateDraftField(
                              currentDay.date,
                              draft.localId,
                              "speakerRole",
                              e.target.value
                            )
                          }
                          className="bg-white border-gray-200"
                        />
                      </div>
                    </div>

                    {/* Start Time, End Time, Venue */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div className="space-y-1.5">
                        <Label required>Start Time</Label>
                        <input
                          type="time"
                          value={draft.startTime}
                          onChange={(e) =>
                            updateDraftField(
                              currentDay.date,
                              draft.localId,
                              "startTime",
                              e.target.value
                            )
                          }
                          className="flex h-11 w-full rounded-full border border-gray-200 bg-white px-4 py-2 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-[oklch(0.48_0.1394_252.75)]"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label>End Time</Label>
                        <input
                          type="time"
                          value={draft.endTime}
                          onChange={(e) =>
                            updateDraftField(
                              currentDay.date,
                              draft.localId,
                              "endTime",
                              e.target.value
                            )
                          }
                          className="flex h-11 w-full rounded-full border border-gray-200 bg-white px-4 py-2 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-[oklch(0.48_0.1394_252.75)]"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label required>Venue</Label>
                        <Input
                          placeholder="e.g. Main Auditorium"
                          value={draft.venue}
                          onChange={(e) =>
                            updateDraftField(
                              currentDay.date,
                              draft.localId,
                              "venue",
                              e.target.value
                            )
                          }
                          className="bg-white border-gray-200"
                        />
                      </div>
                    </div>

                    {/* Description */}
                    <div className="space-y-1.5">
                      <Label>Session Description</Label>
                      <textarea
                        rows={3}
                        placeholder="Brief summary of the session agenda..."
                        value={draft.description}
                        onChange={(e) =>
                          updateDraftField(
                            currentDay.date,
                            draft.localId,
                            "description",
                            e.target.value
                          )
                        }
                        className="w-full rounded-2xl border border-gray-200 bg-white p-4 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-[oklch(0.48_0.1394_252.75)]"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Wizard Navigation / Submit Actions */}
            <div className="pt-4 flex flex-col sm:flex-row items-center gap-3">
              {currentDayIndex > 0 && (
                <button
                  type="button"
                  onClick={handlePrevDay}
                  className="w-full sm:w-auto px-6 h-12 rounded-full border border-gray-300 bg-white text-gray-700 hover:bg-gray-50 font-semibold text-sm transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <ArrowLeft className="h-4 w-4" />
                  <span>Day {currentDayIndex}</span>
                </button>
              )}

              {!isLastDay && eventDays.length > 1 ? (
                <Button
                  type="button"
                  onClick={handleNextDay}
                  className="w-full sm:w-auto flex-1 h-12 rounded-full font-semibold text-base inline-flex items-center justify-center gap-2"
                >
                  <span>Next: Day {currentDayIndex + 2}</span>
                  <ArrowRight className="h-4 w-4" />
                </Button>
              ) : (
                <Button
                  type="submit"
                  disabled={submitting}
                  className="w-full sm:w-auto flex-1 h-12 rounded-full font-semibold text-base"
                >
                  {submitting ? "Creating Schedule..." : "Create Schedule"}
                </Button>
              )}

              <button
                type="button"
                onClick={handleClose}
                className="w-full sm:w-auto px-6 h-12 rounded-full border border-gray-300 bg-white text-gray-700 hover:bg-gray-50 font-semibold text-sm transition-colors cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
