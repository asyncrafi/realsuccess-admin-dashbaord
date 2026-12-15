"use client";

import { useState, useMemo, useEffect, useCallback, useRef } from "react";
import { toast } from "sonner";
import { messageTeamService } from "../services/message-team.service";
import { ChatMessage, TeamMember } from "../types/message-team.types";

export interface PendingAttachment {
  url: string;
  filename: string;
}

export function useMessageTeam() {
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [activeMemberId, setActiveMemberId] = useState<string>("");
  const [contactSearch, setContactSearch] = useState("");
  const [inputMessage, setInputMessage] = useState("");
  const [pendingAttachment, setPendingAttachment] = useState<PendingAttachment | null>(null);
  const [isUploadingAttachment, setIsUploadingAttachment] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isWsConnected, setIsWsConnected] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeMemberIdRef = useRef<string>("");

  useEffect(() => {
    activeMemberIdRef.current = activeMemberId;
  }, [activeMemberId]);

  const fetchMembers = useCallback(async () => {
    try {
      const data = await messageTeamService.getTeamMembers();
      if (data && Array.isArray(data)) {
        const directChats = data.filter((m) => m.channelType !== "event-group");
        setMembers(directChats);
        setActiveMemberId((prev) => {
          if (prev && directChats.some((m) => String(m.id) === String(prev))) {
            return prev;
          }
          return directChats[0]?.id ? String(directChats[0].id) : "";
        });
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Handle incoming real-time WebSocket message
  const handleIncomingWsMessage = useCallback((payload: any) => {
    if (!payload || payload.type !== "new_message" || !payload.message) return;
    if (payload.channel_type === "event-group") return;

    const incomingMsg: ChatMessage = payload.message;
    const targetId = String(payload.attendee_id || `conv-${payload.conversation_id}`);

    setMembers((prevMembers) => {
      const existingIndex = prevMembers.findIndex(
        (m) =>
          String(m.id) === targetId ||
          (payload.conversation_id && String((m as any).conversationId) === String(payload.conversation_id))
      );

      const previewText = incomingMsg.text || (incomingMsg.attachment_url ? "📎 Attachment" : "");

      if (existingIndex !== -1) {
        const updated = [...prevMembers];
        const target = updated[existingIndex];
        const existingMsgs = target.messages || [];

        if (existingMsgs.some((m) => String(m.id) === String(incomingMsg.id))) {
          return prevMembers;
        }

        const cleanedMsgs = existingMsgs.filter(
          (m) =>
            !(
              String(m.id).startsWith("temp-") &&
              m.text === incomingMsg.text &&
              (m.attachment_url || "") === (incomingMsg.attachment_url || "") &&
              m.isSender === incomingMsg.isSender
            )
        );

        const isCurrentlyOpen = String(target.id) === String(activeMemberIdRef.current);
        const nextUnread =
          incomingMsg.isSender || isCurrentlyOpen ? 0 : (target.unreadCount || 0) + 1;

        if (!incomingMsg.isSender && isCurrentlyOpen && payload.conversation_id) {
          messageTeamService.markAsRead(String(payload.conversation_id));
        }

        const nextMember: TeamMember = {
          ...target,
          lastMessage: incomingMsg.isSender ? `Staff: ${previewText}` : previewText,
          lastMessageTime: incomingMsg.timestamp,
          unreadCount: nextUnread,
          messages: [...cleanedMsgs, incomingMsg],
        };

        updated.splice(existingIndex, 1);
        return [nextMember, ...updated];
      }

      const newMember: TeamMember = {
        id: targetId,
        name: payload.attendee_email || payload.attendee_display_name || "Attendee",
        displayName: payload.attendee_display_name || "Attendee",
        email: payload.attendee_email || "",
        avatar: payload.attendee_avatar || "/fallback_avatar.png",
        role: payload.attendee_role || "Attendee",
        online: true,
        channelType: payload.channel_type || "direct-staff",
        eventName: payload.event_name || undefined,
        lastMessage: previewText,
        lastMessageTime: incomingMsg.timestamp,
        unreadCount: incomingMsg.isSender ? 0 : 1,
        messages: [incomingMsg],
      };

      return [newMember, ...prevMembers];
    });
  }, []);

  const handleIncomingWsDeleted = useCallback((payload: any) => {
    if (!payload || payload.type !== "message_deleted" || !payload.message_id) return;
    const deletedId = String(payload.message_id);
    const targetId = String(payload.attendee_id || `conv-${payload.conversation_id}`);

    setMembers((prevMembers) =>
      prevMembers.map((m) => {
        const matchesConv =
          String(m.id) === targetId ||
          (payload.conversation_id && String((m as any).conversationId) === String(payload.conversation_id));
        if (!matchesConv) return m;

        const nextMsgs = (m.messages || []).filter((msg) => String(msg.id) !== deletedId);
        return {
          ...m,
          lastMessage: payload.last_message ?? m.lastMessage,
          lastMessageTime: payload.last_message_time ?? m.lastMessageTime,
          messages: nextMsgs,
        };
      })
    );
  }, []);

  useEffect(() => {
    fetchMembers();

    let isUnmounted = false;
    let pingTimer: ReturnType<typeof setInterval> | null = null;

    const connectWebSocket = () => {
      const wsUrl = messageTeamService.getWebSocketUrl();
      if (!wsUrl || isUnmounted) return;

      try {
        const ws = new WebSocket(wsUrl);
        wsRef.current = ws;

        ws.onopen = () => {
          if (!isUnmounted) {
            setIsWsConnected(true);
            if (pingTimer) clearInterval(pingTimer);
            pingTimer = setInterval(() => {
              if (ws.readyState === WebSocket.OPEN) {
                ws.send(JSON.stringify({ type: "ping" }));
              }
            }, 25000);
          }
        };

        ws.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data);
            if (data.type === "new_message") {
              handleIncomingWsMessage(data);
            } else if (data.type === "message_deleted") {
              handleIncomingWsDeleted(data);
            } else if (data.type === "error") {
              toast.error(data.message || "Unable to send message. Please log in again.");
            }
          } catch (err) {
            console.error("Failed to parse WebSocket message:", err);
          }
        };

        ws.onclose = () => {
          if (pingTimer) {
            clearInterval(pingTimer);
            pingTimer = null;
          }
          if (!isUnmounted) {
            setIsWsConnected(false);
            wsRef.current = null;
            reconnectTimerRef.current = setTimeout(connectWebSocket, 3000);
          }
        };

        ws.onerror = () => {
          ws.close();
        };
      } catch (err) {
        console.error("WebSocket connection error:", err);
      }
    };

    connectWebSocket();
    const fallbackInterval = setInterval(fetchMembers, 30000);

    return () => {
      isUnmounted = true;
      clearInterval(fallbackInterval);
      if (pingTimer) clearInterval(pingTimer);
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [fetchMembers, handleIncomingWsMessage, handleIncomingWsDeleted]);

  const activeMember = useMemo(() => {
    return members.find((m) => String(m.id) === String(activeMemberId)) || members[0] || null;
  }, [members, activeMemberId]);

  const filteredMembers = useMemo(() => {
    return members.filter((m) => {
      const q = contactSearch.toLowerCase();
      return (
        (m.displayName || "").toLowerCase().includes(q) ||
        (m.name || "").toLowerCase().includes(q) ||
        (m.lastMessage || "").toLowerCase().includes(q)
      );
    });
  }, [members, contactSearch]);

  const handleAttachmentUpload = async (file: File) => {
    setIsUploadingAttachment(true);
    try {
      const uploaded = await messageTeamService.uploadAttachment(file);
      if (uploaded) {
        setPendingAttachment(uploaded);
      }
    } finally {
      setIsUploadingAttachment(false);
    }
  };

  const clearPendingAttachment = () => {
    setPendingAttachment(null);
  };

  const handleSendMessage = async () => {
    const textToSend = inputMessage.trim();
    const attachmentUrl = pendingAttachment?.url || "";

    if ((!textToSend && !attachmentUrl) || !activeMemberId) return;

    const token =
      typeof window !== "undefined"
        ? localStorage.getItem("token") || localStorage.getItem("accessToken")
        : null;
    if (!token) {
      toast.error("Your admin session is missing or expired. Please log in again.");
      return;
    }

    setInputMessage("");
    setPendingAttachment(null);

    const previewText = textToSend || "📎 Attachment";

    // Optimistic UI update
    const tempMsg: ChatMessage = {
      id: `temp-${Date.now()}`,
      senderId: "admin",
      senderName: "RealSuccess Staff",
      text: textToSend,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      isSender: true,
      attachment_url: attachmentUrl,
    };

    setMembers((prevMembers) =>
      prevMembers.map((m) => {
        if (String(m.id) === String(activeMemberId)) {
          return {
            ...m,
            lastMessage: `Staff: ${previewText}`,
            lastMessageTime: tempMsg.timestamp,
            messages: [...(m.messages || []), tempMsg],
          };
        }
        return m;
      })
    );

    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: "chat_message",
          member_id: activeMemberId,
          text: textToSend,
          attachment_url: attachmentUrl,
        })
      );
    } else {
      const sent = await messageTeamService.sendMessage(activeMemberId, textToSend, attachmentUrl);
      if (sent) {
        fetchMembers();
      } else {
        toast.error("Failed to send message. Please refresh or log in again.");
      }
    }
  };

  const handleDeleteMessage = async (messageId: string | number) => {
    const strId = String(messageId);
    if (!strId || strId.startsWith("temp-")) return;

    // Optimistically remove from current conversation
    setMembers((prevMembers) =>
      prevMembers.map((m) => {
        if (String(m.id) !== String(activeMemberId)) return m;
        const nextMsgs = (m.messages || []).filter((msg) => String(msg.id) !== strId);
        const lastMsg = nextMsgs[nextMsgs.length - 1];
        return {
          ...m,
          lastMessage: lastMsg
            ? `${lastMsg.senderName ? `${lastMsg.senderName}: ` : ""}${lastMsg.text || (lastMsg.attachment_url ? "📎 Attachment" : "")}`
            : "",
          lastMessageTime: lastMsg?.timestamp || "",
          messages: nextMsgs,
        };
      })
    );

    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: "delete_message",
          message_id: Number(messageId),
        })
      );
    } else {
      const ok = await messageTeamService.deleteMessage(messageId);
      if (!ok) {
        toast.error("Failed to delete message.");
        fetchMembers();
      }
    }
  };

  const selectMember = useCallback((memberId: string) => {
    setActiveMemberId(memberId);
    setMembers((prev) =>
      prev.map((m) => {
        if (String(m.id) !== String(memberId)) return m;
        if ((m.unreadCount || 0) > 0) {
          const convId = (m as any).conversationId || String(m.id);
          messageTeamService.markAsRead(convId);
        }
        return { ...m, unreadCount: 0 };
      })
    );
  }, []);

  const totalUnreadCount = useMemo(
    () => members.reduce((sum, m) => sum + (m.unreadCount || 0), 0),
    [members]
  );

  return {
    members: filteredMembers,
    activeMember,
    activeMemberId,
    setActiveMemberId: selectMember,
    totalUnreadCount,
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
    isLoading,
    isWsConnected,
  };
}
