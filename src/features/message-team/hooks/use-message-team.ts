"use client";

import { useState, useMemo, useEffect, useCallback, useRef } from "react";
import { toast } from "sonner";
import { messageTeamService } from "../services/message-team.service";
import { ChatMessage, TeamMember } from "../types/message-team.types";

export interface PendingAttachment {
  url: string;
  filename: string;
}

export type CallState = "idle" | "calling" | "ringing" | "connected";

export interface IncomingCallInfo {
  fromUserId: number | string;
  fromName: string;
  callType: "audio" | "video";
  sdp: RTCSessionDescriptionInit;
  conversationId?: string;
}

function playNotificationChime(isCall = false) {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    if (!isCall) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(660, ctx.currentTime);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.18);
      return;
    }

    // Classic dual-burst phone ringtone pulse (lasts ~1.2s, repeated by ringtone interval)
    const bursts = [
      { start: 0.0, dur: 0.42 },
      { start: 0.55, dur: 0.42 },
    ];
    for (const b of bursts) {
      for (const freq of [440, 480]) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, ctx.currentTime + b.start);
        gain.gain.setValueAtTime(0.07, ctx.currentTime + b.start);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + b.start + b.dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + b.start);
        osc.stop(ctx.currentTime + b.start + b.dur);
      }
    }
  } catch {
    // Ignore autoplay restrictions
  }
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
  const [liveTypingDrafts, setLiveTypingDrafts] = useState<
    Record<string, { text: string; userId?: number; name?: string }>
  >({});

  // WebRTC P2P Call States
  const [callState, setCallState] = useState<CallState>("idle");
  const [incomingCall, setIncomingCall] = useState<IncomingCallInfo | null>(null);
  const [callPeerName, setCallPeerName] = useState<string>("");
  const [isMuted, setIsMuted] = useState(false);
  const [callDurationSec, setCallDurationSec] = useState(0);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const callTargetUserIdRef = useRef<number | string | null>(null);
  const pendingIceCandidatesRef = useRef<RTCIceCandidateInit[]>([]);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeMemberIdRef = useRef<string>("");
  const callStateRef = useRef<CallState>("idle");

  useEffect(() => {
    activeMemberIdRef.current = activeMemberId;
  }, [activeMemberId]);

  useEffect(() => {
    callStateRef.current = callState;
  }, [callState]);

  useEffect(() => {
    if (callState !== "ringing" && callState !== "calling") return;
    playNotificationChime(true);
    const ringInterval = setInterval(() => {
      playNotificationChime(true);
    }, 2200);
    return () => clearInterval(ringInterval);
  }, [callState]);

  useEffect(() => {
    if (callState !== "connected") {
      setCallDurationSec(0);
      return;
    }
    const timer = setInterval(() => {
      setCallDurationSec((s) => s + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [callState]);

  const cleanupCall = useCallback(() => {
    if (pcRef.current) {
      pcRef.current.close();
      pcRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    if (remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = null;
    }
    pendingIceCandidatesRef.current = [];
    callTargetUserIdRef.current = null;
    setCallState("idle");
    setIncomingCall(null);
    setCallPeerName("");
    setIsMuted(false);
  }, []);

  const createPeerConnection = useCallback((targetUserId: number | string) => {
    const pc = new RTCPeerConnection({
      iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
    });

    pc.onicecandidate = (event) => {
      if (event.candidate && wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            type: "call_ice_candidate",
            target_user_id: targetUserId,
            candidate: event.candidate.toJSON(),
          })
        );
      }
    };

    pc.ontrack = (event) => {
      if (remoteAudioRef.current && event.streams[0]) {
        remoteAudioRef.current.srcObject = event.streams[0];
        remoteAudioRef.current.play().catch(() => {});
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "disconnected" || pc.connectionState === "failed" || pc.connectionState === "closed") {
        cleanupCall();
      }
    };

    pcRef.current = pc;
    return pc;
  }, [cleanupCall]);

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
              if (!data.message?.isSender) {
                playNotificationChime(false);
                // Clear live typing draft once the message is actually sent
                const convKey = String(data.conversation_id || "").replace(/^conv-/, "");
                if (convKey) {
                  setLiveTypingDrafts((prev) => {
                    if (!prev[convKey]) return prev;
                    const next = { ...prev };
                    delete next[convKey];
                    return next;
                  });
                }
              }
              handleIncomingWsMessage(data);
            } else if (data.type === "live_typing") {
              const convKey = String(data.conversation_id || "").replace(/^conv-/, "");
              const draftText = String(data.text || "");
              const userId = data.user_id ? Number(data.user_id) : undefined;
              setLiveTypingDrafts((prev) => {
                const key = convKey || (userId ? `user-${userId}` : "");
                if (!key) return prev;
                if (!draftText.trim()) {
                  if (!prev[key]) return prev;
                  const next = { ...prev };
                  delete next[key];
                  return next;
                }
                return {
                  ...prev,
                  [key]: {
                    text: draftText,
                    userId,
                    name: data.attendee_display_name || "Attendee",
                  },
                };
              });
            } else if (data.type === "message_deleted") {
              handleIncomingWsDeleted(data);
            } else if (data.type === "call_offer") {
              if (data.sdp && data.from_user_id) {
                if (callStateRef.current !== "idle") {
                  if (wsRef.current?.readyState === WebSocket.OPEN) {
                    wsRef.current.send(
                      JSON.stringify({
                        type: "call_reject",
                        target_user_id: data.from_user_id,
                        conversation_id: data.conversation_id,
                        reason: "busy",
                      })
                    );
                  }
                  toast.info(`Missed call from ${data.from_name || "Attendee"} (Line busy)`);
                  return;
                }
                playNotificationChime(true);
                setIncomingCall({
                  fromUserId: data.from_user_id,
                  fromName: data.from_name || "Attendee",
                  callType: data.call_type || "audio",
                  sdp: data.sdp,
                  conversationId: data.conversation_id,
                });
                setCallState("ringing");
                setCallPeerName(data.from_name || "Attendee");
              }
            } else if (data.type === "call_answer") {
              if (pcRef.current && data.sdp) {
                pcRef.current
                  .setRemoteDescription(new RTCSessionDescription(data.sdp))
                  .then(async () => {
                    for (const c of pendingIceCandidatesRef.current) {
                      await pcRef.current?.addIceCandidate(new RTCIceCandidate(c));
                    }
                    pendingIceCandidatesRef.current = [];
                    setCallState("connected");
                  })
                  .catch(() => {});
              }
            } else if (data.type === "call_ice_candidate") {
              if (data.candidate) {
                if (pcRef.current && pcRef.current.remoteDescription) {
                  pcRef.current.addIceCandidate(new RTCIceCandidate(data.candidate)).catch(() => {});
                } else {
                  pendingIceCandidatesRef.current.push(data.candidate);
                }
              }
            } else if (data.type === "call_reject" || data.type === "call_end") {
              const fromId = String(data.from_user_id || "");
              const activePeerId = String(callTargetUserIdRef.current || "");
              const ringingPeerId = String(incomingCall?.fromUserId || "");
              if (activePeerId && fromId && fromId !== activePeerId && fromId !== ringingPeerId) {
                return;
              }
              toast.info(
                data.type === "call_reject"
                  ? data.reason === "busy"
                    ? "Line is busy."
                    : "Call declined."
                  : "Call ended."
              );
              cleanupCall();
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

  const startCall = useCallback(async () => {
    const targetUserId = (activeMember as any)?.userId;
    if (!targetUserId) {
      toast.error("Cannot place call: attendee user ID not found.");
      return;
    }
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      toast.error("WebSocket is disconnected. Please wait a moment and try again.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      localStreamRef.current = stream;
      callTargetUserIdRef.current = targetUserId;
      setCallPeerName(activeMember?.displayName || "Attendee");
      setCallState("calling");

      const pc = createPeerConnection(targetUserId);
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      wsRef.current.send(
        JSON.stringify({
          type: "call_offer",
          target_user_id: targetUserId,
          call_type: "audio",
          sdp: { type: offer.type, sdp: offer.sdp },
          conversation_id: (activeMember as any)?.conversationId,
        })
      );
    } catch (err: any) {
      toast.error(err?.message || "Microphone access is required for calling.");
      cleanupCall();
    }
  }, [activeMember, cleanupCall, createPeerConnection]);

  const answerCall = useCallback(async () => {
    if (!incomingCall) return;
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      toast.error("WebSocket disconnected.");
      cleanupCall();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      localStreamRef.current = stream;
      callTargetUserIdRef.current = incomingCall.fromUserId;

      const pc = createPeerConnection(incomingCall.fromUserId);
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));

      await pc.setRemoteDescription(new RTCSessionDescription(incomingCall.sdp));
      for (const c of pendingIceCandidatesRef.current) {
        await pc.addIceCandidate(new RTCIceCandidate(c));
      }
      pendingIceCandidatesRef.current = [];

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      wsRef.current.send(
        JSON.stringify({
          type: "call_answer",
          target_user_id: incomingCall.fromUserId,
          sdp: { type: answer.type, sdp: answer.sdp },
          conversation_id: incomingCall.conversationId,
        })
      );
      setIncomingCall(null);
      setCallState("connected");
    } catch (err: any) {
      toast.error(err?.message || "Failed to answer call.");
      cleanupCall();
    }
  }, [incomingCall, cleanupCall, createPeerConnection]);

  // If the admin already clicked "Answer" on the global incoming call popup
  // from another dashboard page, connect immediately without asking twice.
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (callState !== "ringing" || !incomingCall) return;
    try {
      if (sessionStorage.getItem("rs_auto_answer_call") === "1") {
        sessionStorage.removeItem("rs_auto_answer_call");
        answerCall();
      }
    } catch {
      // Ignore storage errors
    }
  }, [callState, incomingCall, answerCall]);

  const rejectCall = useCallback(() => {
    if (incomingCall && wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: "call_reject",
          target_user_id: incomingCall.fromUserId,
          conversation_id: incomingCall.conversationId,
        })
      );
    }
    cleanupCall();
  }, [incomingCall, cleanupCall]);

  const endCall = useCallback(() => {
    if (callTargetUserIdRef.current && wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: "call_end",
          target_user_id: callTargetUserIdRef.current,
        })
      );
    }
    cleanupCall();
  }, [cleanupCall]);

  const toggleMute = useCallback(() => {
    if (!localStreamRef.current) return;
    const nextMuted = !isMuted;
    localStreamRef.current.getAudioTracks().forEach((t) => {
      t.enabled = !nextMuted;
    });
    setIsMuted(nextMuted);
  }, [isMuted]);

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
  };
}
