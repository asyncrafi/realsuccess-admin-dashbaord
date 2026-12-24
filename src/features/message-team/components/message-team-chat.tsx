"use client";

import { useState, useRef, useEffect } from "react";
import {
  Search,
  Calendar,
  Paperclip,
  SendHorizontal,
  MessageSquare,
  X,
  FileText,
  Loader2,
  ArrowLeft,
  Trash2,
  PanelLeftClose,
  PanelLeftOpen,
  Phone,
  PhoneOff,
  PhoneIncoming,
  PhoneOutgoing,
  PhoneMissed,
  Video,
  History,
  Mic,
  MicOff,
} from "lucide-react";
import { useMessageTeam } from "../hooks/use-message-team";
import { messageTeamService } from "../services/message-team.service";
import { CallLogEntry } from "../types/message-team.types";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

function normalizeChatAvatar(url?: string | null): string {
  if (!url || url === "/fallback_avatar.png") return "";
  if (url.startsWith("http://api.ourrealsuccess.com")) {
    return url.replace("http://", "https://");
  }
  if (url.startsWith("/media/")) {
    return `https://api.ourrealsuccess.com${url}`;
  }
  return url;
}

export function MessageTeamChat() {
  const {
    members,
    activeMember,
    activeMemberId,
    setActiveMemberId,
    contactSearch,
    setContactSearch,
    inputMessage,
    setInputMessage,
    pendingAttachment,
    isUploadingAttachment,
    handleAttachmentUpload,
    clearPendingAttachment,
    handleSendMessage,
    handleDeleteMessage,
    totalUnreadCount,
    callState,
    incomingCall,
    callPeerName,
    callDurationSec,
    isMuted,
    remoteAudioRef,
    startCall,
    answerCall,
    rejectCall,
    endCall,
    toggleMute,
    liveTypingDrafts,
  } = useMessageTeam();

  const fileInputRef = useRef<HTMLInputElement>(null);

  const [headerSearch, setHeaderSearch] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [mobileShowChat, setMobileShowChat] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);

  const datePickerRef = useRef<HTMLDivElement>(null);
  const chatContainerRef = useRef<HTMLDivElement>(null);
  const chatMessagesEndRef = useRef<HTMLDivElement>(null);

  const [chatTab, setChatTab] = useState<"messages" | "calls">("messages");
  const [callHistory, setCallHistory] = useState<CallLogEntry[]>([]);
  const [isLoadingCalls, setIsLoadingCalls] = useState(false);

  useEffect(() => {
    if (chatTab !== "calls" || !activeMember?.id) return;
    let cancelled = false;
    const cleanConvId = activeMember.id.replace(/^conv-/, "");
    setIsLoadingCalls(true);
    messageTeamService.getCallHistory(cleanConvId).then((logs) => {
      if (!cancelled) {
        setCallHistory(logs);
        setIsLoadingCalls(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [chatTab, activeMember?.id, callState]);

  // Auto-scroll chat container to bottom when opening chat or receiving new messages
  useEffect(() => {
    if (chatContainerRef.current) {
      chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
    }
  }, [activeMember?.messages?.length, activeMemberId, mobileShowChat]);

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

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const isDateFilterActive = Boolean(startDate || endDate);

  return (
    <div className="w-full space-y-6">
      {/* Top Header & Filter Controls Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <h2 className="text-xl md:text-2xl font-bold text-gray-900">
          Message Team
        </h2>

        <div className="flex flex-wrap items-center gap-3">
          {/* Search Input */}
          <div className="w-56 md:w-64">
            <Input
              placeholder="Search..."
              value={headerSearch}
              onChange={(e) => setHeaderSearch(e.target.value)}
              rightIcon={<Search className="h-4 w-4 text-gray-400" />}
              className="h-10 text-sm bg-white border-gray-200"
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
                    Select Chat History Date
                  </span>
                  {isDateFilterActive && (
                    <button
                      onClick={() => {
                        setStartDate("");
                        setEndDate("");
                      }}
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
                  <button
                    onClick={() => setShowDatePicker(false)}
                    className="w-full h-9 text-xs rounded-full bg-[oklch(0.48_0.1394_252.75)] text-white font-semibold hover:bg-[oklch(0.40_0.1394_252.75)] transition-colors cursor-pointer"
                  >
                    Apply Filter
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Main Messaging Interface Container */}
      <div className="bg-white rounded-3xl border border-gray-200/80 shadow-xs overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[540px] lg:min-h-[640px]">
        {/* Left Column: Conversations Panel (4 cols) */}
        <div
          className={cn(
            "lg:col-span-4 border-r border-gray-100 p-4 md:p-5 space-y-4 flex-col bg-gray-50/30",
            mobileShowChat ? "hidden" : "flex",
            isSidebarOpen ? "lg:flex" : "lg:hidden"
          )}
        >
          {/* Search Box */}
          <div className="relative">
            <Input
              placeholder="Search Message ..."
              value={contactSearch}
              onChange={(e) => setContactSearch(e.target.value)}
              leftIcon={<Search className="h-4 w-4 text-gray-400" />}
              className="h-11 rounded-full text-xs bg-white border-gray-200 pl-10"
            />
          </div>

          {/* Members Conversation List */}
          <div className="space-y-2 overflow-y-auto flex-1 max-h-[500px] pr-1">
            {members.length === 0 ? (
              <div className="py-8 text-center text-xs text-gray-400 font-medium">
                No chats found in this category.
              </div>
            ) : (
              members.map((member) => {
                const isActive = member.id === activeMemberId;
                return (
                  <button
                    key={member.id}
                    type="button"
                    onClick={() => {
                      setActiveMemberId(member.id);
                      setMobileShowChat(true);
                    }}
                    className={cn(
                      "w-full p-3.5 rounded-2xl transition-all duration-200 text-left flex items-start gap-3 cursor-pointer relative",
                      isActive
                        ? "bg-blue-50/80 border border-blue-100 shadow-2xs"
                        : "hover:bg-gray-100/70"
                    )}
                  >
                    {/* Avatar */}
                    <div className="relative h-11 w-11 rounded-full overflow-hidden flex-shrink-0 border border-gray-200 bg-blue-50 flex items-center justify-center">
                      {normalizeChatAvatar(member.avatar) ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={normalizeChatAvatar(member.avatar)}
                          alt={member.displayName || "Avatar"}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <span className="text-sm font-bold text-[oklch(0.48_0.1394_252.75)]">
                          {(member.displayName || member.name || "U").charAt(0).toUpperCase()}
                        </span>
                      )}
                    </div>

                    {/* Member Info */}
                    <div className="flex-1 min-w-0 space-y-0.5">
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <h4 className="text-sm font-bold text-gray-900 truncate">
                            {member.displayName}
                          </h4>
                          {member.channelType === "event-group" && (
                            <span className="px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider rounded-full bg-blue-100 text-blue-700 flex-shrink-0">
                              Group
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] text-gray-400 font-medium flex-shrink-0">
                          {member.lastMessageTime}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-1.5">
                        <p className="text-xs text-gray-500 truncate font-normal">
                          {member.lastMessage || member.role}
                        </p>
                        {(member.unreadCount || 0) > 0 && (
                          <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[oklch(0.48_0.1394_252.75)] text-white text-[10px] font-bold flex items-center justify-center flex-shrink-0">
                            {member.unreadCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Column: Active Chat Box (8 cols or full 12 cols when sidebar collapsed) */}
        <div
          className={cn(
            "flex-col justify-between p-4 md:p-6 bg-white min-h-[520px] lg:min-h-[600px]",
            isSidebarOpen ? "lg:col-span-8" : "lg:col-span-12",
            mobileShowChat ? "flex" : "hidden lg:flex"
          )}
        >
          {activeMember ? (
            <>
              {/* Active Chat Header */}
              <div className="flex items-center justify-between border-b border-gray-100 pb-4">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setMobileShowChat(false)}
                    className="lg:hidden p-2 rounded-full bg-gray-100 text-gray-700 hover:bg-gray-200 cursor-pointer"
                    aria-label="Back to conversations"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsSidebarOpen((prev) => !prev)}
                    className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-2 rounded-full border border-gray-200 bg-gray-50 text-gray-600 hover:bg-gray-100 hover:text-gray-900 transition-colors cursor-pointer relative"
                    title={isSidebarOpen ? "Close conversations sidebar" : "Open conversations sidebar"}
                  >
                    {isSidebarOpen ? (
                      <PanelLeftClose className="h-4 w-4" />
                    ) : (
                      <>
                        <PanelLeftOpen className="h-4 w-4" />
                        <span className="text-xs font-semibold">Chats</span>
                        {totalUnreadCount > 0 && (
                          <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[oklch(0.48_0.1394_252.75)] text-white text-[10px] font-bold flex items-center justify-center">
                            {totalUnreadCount}
                          </span>
                        )}
                      </>
                    )}
                  </button>
                  <div className="relative h-11 w-11 rounded-full overflow-hidden border border-gray-200 flex-shrink-0 bg-blue-50 flex items-center justify-center">
                    {normalizeChatAvatar(activeMember.avatar) ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={normalizeChatAvatar(activeMember.avatar)}
                        alt={activeMember.displayName || "Avatar"}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span className="text-sm font-bold text-[oklch(0.48_0.1394_252.75)]">
                        {(activeMember.displayName || activeMember.name || "U").charAt(0).toUpperCase()}
                      </span>
                    )}
                  </div>
                  <div className="space-y-0.5 text-left">
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-bold text-gray-900 leading-tight">
                        {activeMember.displayName}
                      </h3>
                      {activeMember.channelType === "event-group" && (
                        <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded-full bg-blue-100 text-blue-700">
                          Event Group
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-gray-500 font-normal">
                      {activeMember.channelType === "event-group"
                        ? activeMember.role
                        : activeMember.eventName || activeMember.role}
                    </p>
                  </div>
                </div>

                {/* 1-on-1 P2P Audio Call Action & Messages/Calls Tab */}
                <div className="flex items-center gap-2">
                  <div className="inline-flex items-center rounded-full bg-gray-100 p-0.5 border border-gray-200">
                    <button
                      type="button"
                      onClick={() => setChatTab("messages")}
                      className={cn(
                        "inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer",
                        chatTab === "messages"
                          ? "bg-white text-gray-900 shadow-2xs"
                          : "text-gray-500 hover:text-gray-800"
                      )}
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Messages</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setChatTab("calls")}
                      className={cn(
                        "inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer",
                        chatTab === "calls"
                          ? "bg-white text-gray-900 shadow-2xs"
                          : "text-gray-500 hover:text-gray-800"
                      )}
                    >
                      <History className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Call History</span>
                    </button>
                  </div>
                  {callState === "idle" ? (
                    <button
                      type="button"
                      onClick={startCall}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-green-50 text-green-700 border border-green-200 hover:bg-green-100 text-xs font-semibold transition-colors cursor-pointer"
                      title="Call attendee"
                    >
                      <Phone className="h-3.5 w-3.5" />
                      <span>Call</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={endCall}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-red-500 text-white hover:bg-red-600 text-xs font-semibold transition-colors cursor-pointer"
                    >
                      <PhoneOff className="h-3.5 w-3.5" />
                      <span>End Call</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Hidden Audio Element for WebRTC Remote Stream */}
              <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />

              {/* Incoming / Active P2P Call Bar */}
              {callState !== "idle" && (() => {
                const callPeerMember = incomingCall
                  ? members.find(
                      (m) =>
                        String((m as any).userId || "") === String(incomingCall.fromUserId) ||
                        String(m.id).replace(/^conv-/, "") === String(incomingCall.conversationId || "")
                    ) || activeMember
                  : activeMember;
                const callAvatar = normalizeChatAvatar(callPeerMember?.avatar);
                const callDisplayName = callPeerName || callPeerMember?.displayName || "Attendee";
                return (
                <div className="mt-3 px-4 py-3 rounded-2xl bg-blue-50 border border-blue-200 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="relative h-10 w-10 rounded-full overflow-hidden border border-blue-200 bg-white flex items-center justify-center flex-shrink-0">
                      {callAvatar ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={callAvatar}
                          alt={callDisplayName}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <span className="text-xs font-bold text-[oklch(0.48_0.1394_252.75)]">
                          {callDisplayName.charAt(0).toUpperCase()}
                        </span>
                      )}
                      <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-green-500 ring-2 ring-blue-50 animate-pulse" />
                    </div>
                    <div className="text-left">
                      <p className="text-xs font-bold text-gray-900">
                        {callState === "ringing"
                          ? `Incoming call from ${incomingCall?.fromName || callPeerName}`
                          : callState === "calling"
                          ? `Calling ${callPeerName}...`
                          : `On call with ${callPeerName} (${String(Math.floor(callDurationSec / 60)).padStart(2, "0")}:${String(callDurationSec % 60).padStart(2, "0")})`}
                      </p>
                      <p className="text-[11px] text-gray-500">1-on-1 P2P Audio Call</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {callState === "ringing" ? (
                      <>
                        <button
                          type="button"
                          onClick={answerCall}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-green-600 text-white hover:bg-green-700 text-xs font-semibold cursor-pointer"
                        >
                          <Phone className="h-3.5 w-3.5" />
                          <span>Answer</span>
                        </button>
                        <button
                          type="button"
                          onClick={rejectCall}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-red-600 text-white hover:bg-red-700 text-xs font-semibold cursor-pointer"
                        >
                          <PhoneOff className="h-3.5 w-3.5" />
                          <span>Decline</span>
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={toggleMute}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white border border-gray-200 text-gray-700 hover:bg-gray-100 text-xs font-semibold cursor-pointer"
                        >
                          {isMuted ? <MicOff className="h-3.5 w-3.5 text-red-500" /> : <Mic className="h-3.5 w-3.5" />}
                          <span>{isMuted ? "Unmute" : "Mute"}</span>
                        </button>
                        <button
                          type="button"
                          onClick={endCall}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-red-600 text-white hover:bg-red-700 text-xs font-semibold cursor-pointer"
                        >
                          <PhoneOff className="h-3.5 w-3.5" />
                          <span>Hang Up</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
                );
              })()}

              {/* Chat Messages OR Call History Area */}
              {chatTab === "calls" ? (
                <div className="flex-1 overflow-y-auto py-4 max-h-[520px] px-2">
                  {isLoadingCalls ? (
                    <div className="h-full flex items-center justify-center py-12 text-gray-400 text-xs gap-2">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Loading call history...</span>
                    </div>
                  ) : callHistory.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center py-12 text-center space-y-2 text-gray-400">
                      <Phone className="h-8 w-8 opacity-40" />
                      <p className="text-sm font-semibold text-gray-600">No calls yet</p>
                      <p className="text-xs text-gray-400">
                        Audio and video calls with {activeMember.displayName} will appear here.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {callHistory.map((log) => {
                        const isMissedOrDeclined = log.status === "missed" || log.status === "declined";
                        const IconComp = isMissedOrDeclined
                          ? PhoneMissed
                          : log.direction === "outgoing"
                          ? PhoneOutgoing
                          : PhoneIncoming;
                        const formattedDate = log.started_at
                          ? new Date(log.started_at).toLocaleString([], {
                              month: "short",
                              day: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                            })
                          : "";
                        return (
                          <div
                            key={log.id}
                            className="flex items-center justify-between gap-3 p-3.5 rounded-2xl border border-gray-100 bg-gray-50/70 hover:bg-gray-50 transition-colors"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div
                                className={cn(
                                  "h-10 w-10 rounded-full flex items-center justify-center flex-shrink-0",
                                  isMissedOrDeclined
                                    ? "bg-red-50 text-red-600"
                                    : log.direction === "outgoing"
                                    ? "bg-blue-50 text-blue-600"
                                    : "bg-green-50 text-green-600"
                                )}
                              >
                                <IconComp className="h-4 w-4" />
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-sm font-semibold text-gray-900">
                                    {log.direction === "outgoing" ? "Outgoing" : "Incoming"}{" "}
                                    {log.call_type === "video" ? "Video Call" : "Audio Call"}
                                  </span>
                                  {log.call_type === "video" && (
                                    <Video className="h-3.5 w-3.5 text-gray-400" />
                                  )}
                                </div>
                                <div className="flex items-center gap-2 text-xs text-gray-500">
                                  <span
                                    className={cn(
                                      "font-medium",
                                      isMissedOrDeclined ? "text-red-600" : "text-gray-600"
                                    )}
                                  >
                                    {log.duration_display}
                                  </span>
                                  <span>•</span>
                                  <span>{formattedDate}</span>
                                </div>
                              </div>
                            </div>
                            {callState === "idle" && (
                              <button
                                type="button"
                                onClick={() => {
                                  setChatTab("messages");
                                  startCall();
                                }}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-green-50 text-green-700 border border-green-200 hover:bg-green-100 text-xs font-semibold cursor-pointer flex-shrink-0"
                              >
                                <Phone className="h-3.5 w-3.5" />
                                <span>Call</span>
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                <>
              {/* Chat Messages Stream Area */}
              <div
                ref={chatContainerRef}
                className="flex-1 overflow-y-auto py-4 max-h-[460px] px-2"
              >
                <div className="flex flex-col justify-end min-h-full space-y-4">
                  {(headerSearch.trim()
                    ? activeMember.messages.filter((m) =>
                        (m.text || "").toLowerCase().includes(headerSearch.trim().toLowerCase()) ||
                        (m.senderName || "").toLowerCase().includes(headerSearch.trim().toLowerCase())
                      )
                    : activeMember.messages
                  ).map((msg) => (
                  <div
                    key={msg.id}
                    className={cn(
                      "group flex flex-col max-w-lg space-y-1",
                      msg.isSender ? "ml-auto items-end text-right" : "items-start text-left"
                    )}
                  >
                    {/* Sender Tag & Unsend Action */}
                    <div className="flex items-center gap-1.5 px-1">
                      <span className="text-[10px] font-bold text-gray-400">
                        {msg.senderName}
                      </span>
                      {msg.isSender && !String(msg.id).startsWith("temp-") && (
                        <button
                          type="button"
                          onClick={() => handleDeleteMessage(msg.id)}
                          className="opacity-0 group-hover:opacity-100 transition-opacity text-gray-400 hover:text-red-500 cursor-pointer"
                          title="Delete / Unsend message"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>

                    {/* Message Bubble */}
                    <div
                      className={cn(
                        "px-5 py-3.5 text-xs md:text-sm font-normal shadow-2xs leading-relaxed space-y-2",
                        msg.isSender
                          ? "bg-[oklch(0.48_0.1394_252.75)] text-white rounded-[24px] rounded-tr-xs"
                          : "bg-white text-gray-800 border border-gray-200/90 rounded-[24px] rounded-tl-xs"
                      )}
                    >
                      {msg.attachment_url && (
                        /\.(png|jpe?g|gif|webp)$/i.test(msg.attachment_url) ? (
                          <a
                            href={msg.attachment_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="block rounded-xl overflow-hidden border border-black/10 max-w-[240px]"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={msg.attachment_url}
                              alt="Attachment"
                              className="w-full h-auto object-cover"
                            />
                          </a>
                        ) : (
                          <a
                            href={msg.attachment_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={cn(
                              "flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium underline",
                              msg.isSender
                                ? "bg-white/15 text-white"
                                : "bg-gray-100 text-gray-700"
                            )}
                          >
                            <FileText className="h-4 w-4 flex-shrink-0" />
                            <span className="truncate max-w-[200px]">
                              {msg.attachment_url.split("/").pop() || "View Attachment"}
                            </span>
                          </a>
                        )
                      )}

                      {msg.text && <p>{msg.text}</p>}

                      <span
                        className={cn(
                          "block text-[10px] mt-1 font-medium",
                          msg.isSender ? "text-blue-100" : "text-gray-400"
                        )}
                      >
                        {msg.timestamp}
                      </span>
                    </div>
                  </div>
                ))}
                  <div ref={chatMessagesEndRef} />
                </div>
              </div>

              {/* Live Typing Draft Visibility (shows attendee's real-time un-sent text) */}
              {(() => {
                const cleanConvId = String(activeMember.id || "").replace(/^conv-/, "");
                const memberUserId = (activeMember as any)?.userId ? Number((activeMember as any).userId) : undefined;
                const draft =
                  liveTypingDrafts?.[cleanConvId] ||
                  (memberUserId ? liveTypingDrafts?.[`user-${memberUserId}`] : undefined) ||
                  (memberUserId
                    ? Object.values(liveTypingDrafts || {}).find((d) => d.userId === memberUserId)
                    : undefined);
                if (!draft || !draft.text) return null;
                return (
                  <div className="mb-2 px-3.5 py-2.5 rounded-2xl border border-dashed border-emerald-300 bg-emerald-50/70 flex items-start gap-2.5 animate-in fade-in duration-150">
                    <span className="mt-1.5 h-2 w-2 rounded-full bg-emerald-500 animate-pulse flex-shrink-0" />
                    <div className="min-w-0 flex-1 text-left">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                        Live typing — {draft.name || activeMember.displayName} (not sent yet)
                      </p>
                      <p className="text-xs md:text-sm text-emerald-950 break-words whitespace-pre-wrap">
                        {draft.text}
                      </p>
                    </div>
                  </div>
                );
              })()}

              {/* Pending Attachment Preview */}
              {(pendingAttachment || isUploadingAttachment) && (
                <div className="pt-2 pb-1 flex items-center gap-2">
                  <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-blue-50 border border-blue-200 text-xs text-blue-800 font-medium">
                    {isUploadingAttachment ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>Uploading attachment...</span>
                      </>
                    ) : pendingAttachment ? (
                      <>
                        <FileText className="h-3.5 w-3.5" />
                        <span className="truncate max-w-[220px]">{pendingAttachment.filename}</span>
                        <button
                          type="button"
                          onClick={clearPendingAttachment}
                          className="ml-1 text-blue-600 hover:text-blue-900 cursor-pointer"
                          title="Remove attachment"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </>
                    ) : null}
                  </div>
                </div>
              )}

              {/* Bottom Chat Message Input Bar */}
              <div className="pt-4 border-t border-gray-100 flex items-center gap-3">
                <input
                  ref={fileInputRef}
                  type="file"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      handleAttachmentUpload(file);
                    }
                    e.target.value = "";
                  }}
                />
                <div className="relative flex-1">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isUploadingAttachment}
                    className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-[oklch(0.48_0.1394_252.75)] transition-colors cursor-pointer disabled:opacity-50"
                    title="Attach file or image"
                  >
                    {isUploadingAttachment ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Paperclip className="h-4 w-4" />
                    )}
                  </button>
                  <input
                    type="text"
                    placeholder="Type a message..."
                    value={inputMessage}
                    onChange={(e) => setInputMessage(e.target.value)}
                    onKeyDown={handleKeyDown}
                    className="w-full h-12 rounded-full border border-gray-300 bg-white pl-11 pr-4 text-xs md:text-sm text-gray-800 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-[oklch(0.48_0.1394_252.75)]"
                  />
                </div>

                <button
                  type="button"
                  onClick={handleSendMessage}
                  disabled={isUploadingAttachment}
                  className="h-12 w-12 rounded-full bg-[oklch(0.48_0.1394_252.75)] hover:bg-[oklch(0.40_0.1394_252.75)] text-white flex items-center justify-center shadow-md transition-colors cursor-pointer flex-shrink-0 disabled:opacity-50"
                  title="Send Message"
                >
                  <SendHorizontal className="h-5 w-5" />
                </button>
              </div>
              </>
              )}
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-8 space-y-3">
              <div className="p-4 rounded-full bg-gray-50 border border-gray-100 text-gray-400">
                <MessageSquare className="h-8 w-8" />
              </div>
              <h3 className="text-base font-bold text-gray-800">No Active Chat</h3>
              <p className="text-xs text-gray-400 max-w-sm">
                No active conversations yet. Conversations between attendees and staff will appear here once initiated.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
