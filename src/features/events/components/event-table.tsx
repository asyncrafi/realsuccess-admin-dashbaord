"use client";

import { useState, useRef, useEffect, Suspense } from "react";
import { useRouter } from "next/navigation";
import {
  Search,
  Calendar,
  Eye,
  Pencil,
  ChevronLeft,
  ChevronRight,
  Plus,
  X,
  QrCode,
  Trash2,
  AlertTriangle,
  UserPlus,
} from "lucide-react";
import { toast } from "sonner";
import { MOCK_EVENTS } from "../mock-data/events.data";
import { EventItem } from "../types/events.types";
import { CreateEventModal } from "./create-event-modal";
import { EventDetailsModal } from "./event-details-modal";
import { QrModal } from "./qr-modal";
import { AssignMembersModal } from "./assign-members-modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SelectDropdown } from "@/components/ui/select-dropdown";
import { apiClient } from "@/lib/api-client";
import { cn } from "@/lib/utils";

// Helper to parse date string like "12 July 2026" to JS Date object
function parseEventDate(dateStr: string): Date {
  return new Date(dateStr);
}

export function EventTable() {
  const router = useRouter();
  const [events, setEvents] = useState<EventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("All");
  const [selectedDetailsEvent, setSelectedDetailsEvent] = useState<EventItem | null>(null);
  const [selectedQrEvent, setSelectedQrEvent] = useState<EventItem | null>(null);
  const [eventToDelete, setEventToDelete] = useState<EventItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [assignSourceEvent, setAssignSourceEvent] = useState<EventItem | null>(null);
  const [currentPage, setCurrentPage] = useState(1);

  // Date Range Filter States
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [startDate, setStartDate] = useState<string>("");
  const [endDate, setEndDate] = useState<string>("");
  const datePickerRef = useRef<HTMLDivElement>(null);

  const fetchEvents = async () => {
    try {
      setLoading(true);
      const res: any = await apiClient("/events/");
      const items = res?.data || res;
      if (Array.isArray(items)) {
        const formatted: EventItem[] = items.map((it: any) => {
          const numPrice = parseFloat(it.price ?? "0") || 0;
          const isFree = it.is_free ?? numPrice <= 0;
          return {
            id: String(it.id),
            name: it.name,
            description: it.description || "",
            date:
              it.date ||
              (it.start_date
                ? new Date(it.start_date).toLocaleDateString("en-GB", {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  })
                : "Upcoming"),
            venue: it.venue || "RealSuccess Center",
            attendees: it.attendees ?? null,
            tickets: it.total_tickets || it.tickets || 400,
            price: numPrice,
            isFree,
            priceDisplay: it.price_display || (isFree ? "Free" : `$${numPrice.toFixed(2)}`),
            status: it.status || "Active",
            accessCode: it.access_code,
            qrRegistrationToken: it.qr_registration_token,
            qrCodeUrl: it.qr_code_url,
            startTimeDisplay: it.start_time_display,
            endTimeDisplay: it.end_time_display,
            checkInTimeDisplay: it.check_in_time_display,
            checkInEarlyMinutes: it.check_in_early_minutes ?? 30,
          };
        });
        setEvents(formatted);
      }
    } catch {
      // fallback
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEvents();
    const handleRefresh = () => fetchEvents();
    window.addEventListener("eventUpdated", handleRefresh);
    window.addEventListener("focus", handleRefresh);
    return () => {
      window.removeEventListener("eventUpdated", handleRefresh);
      window.removeEventListener("focus", handleRefresh);
    };
  }, []);

  // Close Date Picker when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        datePickerRef.current &&
        !datePickerRef.current.contains(event.target as Node)
      ) {
        setShowDatePicker(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Filter events based on search, status & date range
  const filteredEvents = events.filter((evt) => {
    const matchesSearch =
      evt.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      evt.venue.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesStatus =
      statusFilter === "All" ||
      evt.status.toLowerCase() === statusFilter.toLowerCase();

    let matchesDateRange = true;
    const eventDate = parseEventDate(evt.date);

    if (startDate) {
      const start = new Date(startDate);
      start.setHours(0, 0, 0, 0);
      if (eventDate < start) matchesDateRange = false;
    }

    if (endDate) {
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      if (eventDate > end) matchesDateRange = false;
    }

    return matchesSearch && matchesStatus && matchesDateRange;
  });

  const handleClearDateFilter = () => {
    setStartDate("");
    setEndDate("");
  };

  const isDateFilterActive = Boolean(startDate || endDate);

  return (
    <div className="w-full space-y-6">
      {/* Top Header & Filter Controls Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <h2 className="text-xl md:text-2xl font-bold text-gray-900">
          Event Management
        </h2>

        <div className="flex flex-wrap items-center gap-3">
          {/* Search Input */}
          <div className="w-56 md:w-64">
            <Input
              placeholder="Search..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              rightIcon={<Search className="h-4 w-4 text-gray-400" />}
              className="h-10 text-sm bg-white border-gray-200"
            />
          </div>

          {/* Status Filter */}
          <div className="w-44">
            <SelectDropdown
              value={statusFilter}
              onChange={(val) => setStatusFilter(val)}
              className="h-10 bg-white border-gray-200"
              options={[
                { label: "Status : All", value: "All" },
                { label: "Active", value: "Active" },
                { label: "Upcoming", value: "Upcoming" },
                { label: "Completed", value: "Completed" },
              ]}
            />
          </div>

          {/* Date Range Filter Button & Popover */}
          <div className="relative" ref={datePickerRef}>
            <button
              onClick={() => setShowDatePicker(!showDatePicker)}
              className={cn(
                "h-10 px-4 rounded-full border border-gray-200 bg-white text-sm font-medium transition-colors flex items-center gap-2 cursor-pointer",
                isDateFilterActive
                  ? "border-[oklch(0.48_0.1394_252.75)] text-[oklch(0.48_0.1394_252.75)] bg-blue-50/50"
                  : "text-gray-600 hover:bg-gray-50"
              )}
            >
              <span>
                {isDateFilterActive
                  ? `${startDate || "Start"} to ${endDate || "End"}`
                  : "Filter by date range"}
              </span>
              <Calendar className="h-4 w-4 text-gray-400" />
            </button>

            {/* Date Range Popover Dropdown */}
            {showDatePicker && (
              <div className="absolute right-0 mt-2 w-72 bg-white rounded-2xl border border-gray-200 shadow-xl p-4 z-40 space-y-4 animate-in fade-in zoom-in-95 duration-150">
                <div className="flex items-center justify-between border-b border-gray-100 pb-2">
                  <span className="text-xs font-bold text-gray-800 uppercase tracking-wider">
                    Select Date Range
                  </span>
                  {isDateFilterActive && (
                    <button
                      onClick={handleClearDateFilter}
                      className="text-xs text-red-500 hover:underline font-semibold"
                    >
                      Reset
                    </button>
                  )}
                </div>

                <div className="space-y-3 text-xs">
                  <div>
                    <label className="block text-gray-600 font-semibold mb-1">
                      From Date
                    </label>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="w-full h-9 px-3 rounded-xl border border-gray-200 bg-gray-50 text-gray-800 focus:outline-none focus:ring-2 focus:ring-[oklch(0.48_0.1394_252.75)]"
                    />
                  </div>

                  <div>
                    <label className="block text-gray-600 font-semibold mb-1">
                      To Date
                    </label>
                    <input
                      type="date"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="w-full h-9 px-3 rounded-xl border border-gray-200 bg-gray-50 text-gray-800 focus:outline-none focus:ring-2 focus:ring-[oklch(0.48_0.1394_252.75)]"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <Button
                    onClick={() => setShowDatePicker(false)}
                    className="w-full h-9 text-xs rounded-full"
                  >
                    Apply Filter
                  </Button>
                </div>
              </div>
            )}
          </div>

          {/* Active Filter Clear Badge */}
          {isDateFilterActive && (
            <button
              onClick={handleClearDateFilter}
              className="h-8 px-3 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-medium flex items-center gap-1 transition-colors cursor-pointer"
            >
              <span>Clear Date</span>
              <X className="h-3 w-3" />
            </button>
          )}

          {/* Assign Members Action Button */}
          <button
            type="button"
            onClick={() => {
              setAssignSourceEvent(null);
              setAssignModalOpen(true);
            }}
            className="w-full sm:w-auto h-10 px-4 rounded-full border border-[oklch(0.48_0.1394_252.75)]/30 bg-blue-50/70 hover:bg-blue-100/80 text-[oklch(0.48_0.1394_252.75)] font-semibold text-sm flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <UserPlus className="h-4 w-4" />
            Assign Members
          </button>

          {/* Create Event Action Button */}
          <Button
            type="button"
            onClick={() => router.push("/events?action=create", { scroll: false })}
            className="w-full sm:w-auto h-10 px-5 rounded-full font-semibold text-sm flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
          >
            <Plus className="h-4 w-4 stroke-[3]" />
            Create Event
          </Button>
        </div>
      </div>

      {/* Mobile Card List (< md) */}
      <div className="md:hidden space-y-3">
        {filteredEvents.length === 0 ? (
          <div className="bg-white rounded-2xl border border-gray-200/80 p-8 text-center text-sm text-gray-400 font-medium">
            No events found matching your filter criteria.
          </div>
        ) : (
          filteredEvents.map((evt) => (
            <div
              key={evt.id}
              className="bg-white rounded-2xl border border-gray-200/80 shadow-xs p-4 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="font-bold text-gray-900 text-base truncate">
                    {evt.name}
                  </h3>
                  <p className="text-xs text-gray-500 truncate">
                    {evt.venue} · {evt.date}
                  </p>
                </div>
                <span
                  className={cn(
                    "inline-block font-semibold text-[11px] px-2.5 py-1 rounded-full flex-shrink-0",
                    evt.status === "Active" && "text-emerald-600 bg-emerald-50",
                    evt.status === "Upcoming" && "text-sky-500 bg-sky-50",
                    evt.status === "Completed" && "text-emerald-500 bg-emerald-50/60"
                  )}
                >
                  {evt.status}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center bg-gray-50 rounded-xl p-2.5 border border-gray-100 text-xs">
                <div>
                  <span className="block text-[10px] text-gray-400 uppercase font-bold">Price</span>
                  <span className="font-bold text-gray-900">{evt.priceDisplay}</span>
                </div>
                <div>
                  <span className="block text-[10px] text-gray-400 uppercase font-bold">Attendees</span>
                  <span className="font-bold text-gray-900">
                    {evt.status === "Upcoming" || evt.attendees === null ? "-" : evt.attendees}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] text-gray-400 uppercase font-bold">Tickets</span>
                  <span className="font-bold text-gray-900">{evt.tickets}</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setSelectedQrEvent(evt)}
                  className="px-3 py-1.5 rounded-full bg-blue-50 text-[oklch(0.48_0.1394_252.75)] hover:bg-blue-100 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <QrCode className="h-3.5 w-3.5" />
                  QR Code
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedDetailsEvent(evt)}
                  className="px-3 py-1.5 rounded-full bg-amber-50 text-amber-700 hover:bg-amber-100 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Eye className="h-3.5 w-3.5" />
                  Details
                </button>
                <button
                  type="button"
                  onClick={() =>
                    router.push(`/events?action=edit&id=${evt.id}`, { scroll: false })
                  }
                  className="px-3 py-1.5 rounded-full bg-gray-100 text-gray-700 hover:bg-gray-200 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAssignSourceEvent(evt);
                    setAssignModalOpen(true);
                  }}
                  className="px-3 py-1.5 rounded-full bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Assign
                </button>
                <button
                  type="button"
                  onClick={() => setEventToDelete(evt)}
                  className="px-3 py-1.5 rounded-full bg-red-50 text-red-600 hover:bg-red-100 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Desktop / Tablet Table Card (>= md) */}
      <div className="hidden md:block bg-white rounded-2xl border border-gray-200/80 shadow-xs overflow-hidden">
        <div className="overflow-x-auto w-full touch-pan-x">
          <table className="w-full min-w-[760px] text-left border-collapse">
            <thead>
              <tr className="bg-[oklch(0.48_0.1394_252.75)] text-white text-xs font-bold uppercase tracking-wider">
                <th className="py-3.5 px-6">Event</th>
                <th className="py-3.5 px-6">Date</th>
                <th className="py-3.5 px-6">Venue</th>
                <th className="py-3.5 px-6 text-center">Price</th>
                <th className="py-3.5 px-6 text-center">Attendees</th>
                <th className="py-3.5 px-6 text-center">Tickets</th>
                <th className="py-3.5 px-6 text-center">Status</th>
                <th className="py-3.5 px-6 text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-sm text-gray-700">
              {filteredEvents.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-gray-400 font-medium">
                    No events found matching your filter criteria.
                  </td>
                </tr>
              ) : (
                filteredEvents.map((evt) => (
                  <tr
                    key={evt.id}
                    className="hover:bg-gray-50/70 transition-colors"
                  >
                    {/* Event Name */}
                    <td className="py-4 px-6 font-semibold text-gray-900 max-w-xs">
                      {evt.name}
                    </td>

                    {/* Date */}
                    <td className="py-4 px-6 text-gray-600 whitespace-nowrap">
                      {evt.date}
                    </td>

                    {/* Venue */}
                    <td className="py-4 px-6 text-gray-600">
                      {evt.venue}
                    </td>

                    {/* Price */}
                    <td className="py-4 px-6 text-center whitespace-nowrap">
                      <span
                        className={cn(
                          "inline-block font-bold text-xs px-2.5 py-1 rounded-full",
                          evt.isFree
                            ? "text-emerald-700 bg-emerald-50"
                            : "text-blue-700 bg-blue-50"
                        )}
                      >
                        {evt.priceDisplay}
                      </span>
                    </td>

                    {/* Attendees (Blank "-" if Upcoming or null) */}
                    <td className="py-4 px-6 text-center font-medium">
                      {evt.status === "Upcoming" || evt.attendees === null
                        ? "-"
                        : evt.attendees}
                    </td>

                    {/* Tickets */}
                    <td className="py-4 px-6 text-center font-medium">
                      {evt.tickets}
                    </td>

                    {/* Status Badge */}
                    <td className="py-4 px-6 text-center whitespace-nowrap">
                      <span
                        className={cn(
                          "inline-block font-semibold text-xs px-3 py-1 rounded-full",
                          evt.status === "Active" && "text-emerald-600 bg-emerald-50",
                          evt.status === "Upcoming" && "text-sky-500 bg-sky-50",
                          evt.status === "Completed" && "text-emerald-500 bg-emerald-50/60"
                        )}
                      >
                        {evt.status}
                      </span>
                    </td>

                    {/* Action Column (QR, View Details & Edit) */}
                    <td className="py-4 px-6 text-center">
                      <div className="flex items-center justify-center gap-1">
                        {/* Event QR Code Button */}
                        <button
                          type="button"
                          onClick={() => setSelectedQrEvent(evt)}
                          className="p-1.5 text-[oklch(0.48_0.1394_252.75)] hover:bg-blue-50 rounded-full transition-colors cursor-pointer inline-flex items-center justify-center"
                          title="Event Registration QR Code"
                        >
                          <QrCode className="h-4 w-4" />
                        </button>

                        {/* Eye Details Button */}
                        <button
                          type="button"
                          onClick={() => setSelectedDetailsEvent(evt)}
                          className="p-1.5 text-amber-500/90 hover:text-amber-600 hover:bg-amber-50 rounded-full transition-colors cursor-pointer inline-flex items-center justify-center"
                          title="View Event Details"
                        >
                          <Eye className="h-4 w-4" />
                        </button>

                        {/* Edit Button */}
                        <button
                          type="button"
                          onClick={() =>
                            router.push(`/events?action=edit&id=${evt.id}`, { scroll: false })
                          }
                          className="p-1.5 text-blue-600 hover:text-blue-700 hover:bg-blue-50 rounded-full transition-colors cursor-pointer inline-flex items-center justify-center"
                          title="Edit Event"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>

                        {/* Assign Members Button */}
                        <button
                          type="button"
                          onClick={() => {
                            setAssignSourceEvent(evt);
                            setAssignModalOpen(true);
                          }}
                          className="p-1.5 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 rounded-full transition-colors cursor-pointer inline-flex items-center justify-center"
                          title="Assign Members to Another Event"
                        >
                          <UserPlus className="h-4 w-4" />
                        </button>

                        {/* Delete Button */}
                        <button
                          type="button"
                          onClick={() => setEventToDelete(evt)}
                          className="p-1.5 text-red-500 hover:text-red-700 hover:bg-red-50 rounded-full transition-colors cursor-pointer inline-flex items-center justify-center"
                          title="Delete Event"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pagination Bar */}
      <div className="flex items-center justify-end gap-2 pt-2">
        <button
          onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
          className="h-9 w-9 rounded-full border border-gray-200 flex items-center justify-center text-gray-600 hover:bg-gray-100 transition-colors cursor-pointer"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>

        {[1, 2, 3, 4].map((page) => (
          <button
            key={page}
            onClick={() => setCurrentPage(page)}
            className={cn(
              "h-9 w-9 rounded-lg text-sm font-semibold transition-colors cursor-pointer",
              currentPage === page
                ? "bg-[oklch(0.48_0.1394_252.75)] text-white shadow-xs"
                : "text-gray-700 hover:bg-gray-100"
            )}
          >
            {page}
          </button>
        ))}
        <span className="text-gray-400 px-1">...</span>
        <button
          onClick={() => setCurrentPage(30)}
          className={cn(
            "h-9 w-9 rounded-lg text-sm font-semibold transition-colors cursor-pointer",
            currentPage === 30
              ? "bg-[oklch(0.48_0.1394_252.75)] text-white"
              : "text-gray-700 hover:bg-gray-100"
          )}
        >
          30
        </button>

        <button
          onClick={() => setCurrentPage((p) => Math.min(30, p + 1))}
          className="h-9 w-9 rounded-full border border-gray-200 flex items-center justify-center text-gray-600 hover:bg-gray-100 transition-colors cursor-pointer"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      {/* Event Details View Modal Popup */}
      <EventDetailsModal
        event={selectedDetailsEvent}
        onClose={() => setSelectedDetailsEvent(null)}
      />

      {/* Event Registration QR Modal */}
      <QrModal
        event={selectedQrEvent}
        onClose={() => setSelectedQrEvent(null)}
      />

      {/* URL-Based Create / Edit Event Modal Popup */}
      <Suspense fallback={null}>
        <CreateEventModal />
      </Suspense>

      {/* Assign Members to Event Modal */}
      <AssignMembersModal
        isOpen={assignModalOpen}
        initialSourceEvent={assignSourceEvent}
        events={events}
        onClose={() => {
          setAssignModalOpen(false);
          setAssignSourceEvent(null);
        }}
      />

      {/* Confirm Delete Event Modal */}
      {eventToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl border border-gray-100 shadow-2xl w-full max-w-md p-6 md:p-7 space-y-5 text-center relative">
            <button
              type="button"
              onClick={() => !deleting && setEventToDelete(null)}
              className="absolute top-4 right-4 p-2 text-gray-400 hover:text-gray-600 rounded-full hover:bg-gray-100 transition-colors cursor-pointer"
              aria-label="Close"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="mx-auto w-14 h-14 rounded-full bg-red-50 border border-red-100 flex items-center justify-center text-red-600">
              <AlertTriangle className="h-7 w-7" />
            </div>

            <div className="space-y-2">
              <h3 className="text-xl font-bold text-gray-900">
                Are you sure you want to delete this?
              </h3>
              <p className="text-sm text-gray-600 leading-relaxed">
                You are about to delete{" "}
                <span className="font-bold text-gray-900">&ldquo;{eventToDelete.name}&rdquo;</span>.
                This will permanently remove the event along with its tickets, schedule sessions, and group chat.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setEventToDelete(null)}
                className="w-full sm:flex-1 h-11 rounded-full border border-gray-300 bg-white text-gray-700 hover:bg-gray-50 font-semibold text-sm transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={async () => {
                  if (!eventToDelete) return;
                  setDeleting(true);
                  try {
                    await apiClient(`/events/${eventToDelete.id}/`, {
                      method: "DELETE",
                    });
                    setEvents((prev) => prev.filter((e) => e.id !== eventToDelete.id));
                    toast.success("Event deleted successfully!");
                    setEventToDelete(null);
                    window.dispatchEvent(new CustomEvent("eventUpdated"));
                  } catch (err: any) {
                    toast.error(err?.message || "Failed to delete event");
                  } finally {
                    setDeleting(false);
                  }
                }}
                className="w-full sm:flex-1 h-11 rounded-full bg-red-600 hover:bg-red-700 text-white font-semibold text-sm transition-colors cursor-pointer shadow-xs disabled:opacity-50"
              >
                {deleting ? "Deleting..." : "Confirm Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
