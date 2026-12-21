"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Bell, Phone, PhoneOff } from "lucide-react";
import { toast } from "sonner";
import { messageTeamService } from "@/features/message-team/services/message-team.service";

interface GlobalIncomingCall {
  fromUserId: number | string;
  fromName: string;
  fromAvatar?: string;
  callType?: string;
  conversationId?: string;
}

let sharedAudioCtx: AudioContext | null = null;

function getUnlockedAudioCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === "suspended") {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

function playChime(isCall = false) {
  try {
    const ctx = getUnlockedAudioCtx();
    if (!ctx) return;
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
        gain.gain.setValueAtTime(0.09, ctx.currentTime + b.start);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + b.start + b.dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + b.start);
        osc.stop(ctx.currentTime + b.start + b.dur);
      }
    }
  } catch {
    // Ignore browser autoplay restrictions
  }
}

function showBrowserNotification(title: string, body: string, onClickUrl: string) {
  if (typeof window === "undefined" || !("Notification" in window)) return;
  if (Notification.permission === "granted") {
    try {
      const n = new Notification(title, { body, icon: "/favicon.ico" });
      n.onclick = () => {
        window.focus();
        window.location.href = onClickUrl;
      };
    } catch {
      // Ignore
    }
  }
}

export function GlobalChatNotifier() {
  const pathname = usePathname();
  const router = useRouter();
  const [unreadBadge, setUnreadBadge] = useState(0);
  const [incomingCall, setIncomingCall] = useState<GlobalIncomingCall | null>(null);
  const wsRef = useRef<WebSocket | null>(null);

  const pathnameRef = useRef(pathname);
  useEffect(() => {
    pathnameRef.current = pathname;
    if (pathname?.startsWith("/message-team")) {
      setUnreadBadge(0);
      setIncomingCall(null);
    }
  }, [pathname]);

  // Unlock shared Web Audio context on first user interaction anywhere on the dashboard
  // so incoming call ringtones play audibly on every page.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const unlock = () => {
      getUnlockedAudioCtx();
    };
    window.addEventListener("pointerdown", unlock, { passive: true });
    window.addEventListener("keydown", unlock, { passive: true });
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);

  // Continuous ringtone loop while an incoming call popup is active
  useEffect(() => {
    if (!incomingCall) return;
    playChime(true);
    const ringInterval = setInterval(() => {
      playChime(true);
    }, 2200);
    return () => clearInterval(ringInterval);
  }, [incomingCall]);

  useEffect(() => {
    if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "default") {
      Notification.requestPermission().catch(() => {});
    }

    let isUnmounted = false;
    let ws: WebSocket | null = null;
    let pingTimer: ReturnType<typeof setInterval> | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      const wsUrl = messageTeamService.getWebSocketUrl();
      if (!wsUrl || isUnmounted) return;

      try {
        ws = new WebSocket(wsUrl);
        wsRef.current = ws;

        ws.onopen = () => {
          if (pingTimer) clearInterval(pingTimer);
          pingTimer = setInterval(() => {
            if (ws?.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ type: "ping" }));
            }
          }, 25000);
        };

        ws.onmessage = (event) => {
          if (pathnameRef.current?.startsWith("/message-team")) return;
          try {
            const data = JSON.parse(event.data);
            if (data.type === "new_message" && !data.message?.isSender) {
              const sender = data.message?.senderName || data.attendee_display_name || "Attendee";
              const text = data.message?.text || (data.message?.attachment_url ? "Sent an attachment" : "New message");
              playChime(false);
              setUnreadBadge((c) => c + 1);
              showBrowserNotification(`Message from ${sender}`, text, "/message-team");
              toast.info(`${sender}: ${text}`, {
                action: {
                  label: "Open Chat",
                  onClick: () => router.push("/message-team"),
                },
              });
            } else if (data.type === "call_offer" && data.from_user_id) {
              const caller = data.from_name || "Attendee";
              setIncomingCall({
                fromUserId: data.from_user_id,
                fromName: caller,
                fromAvatar: data.from_avatar || "",
                callType: data.call_type || "audio",
                conversationId: data.conversation_id || "",
              });
              setUnreadBadge((c) => c + 1);
              showBrowserNotification(`Incoming Call from ${caller}`, "Click to answer in Message Team", "/message-team");
            } else if (
              data.type === "call_end" ||
              data.type === "call_reject" ||
              data.type === "call_answer"
            ) {
              setIncomingCall(null);
            }
          } catch {
            // Ignore malformed JSON
          }
        };

        ws.onclose = () => {
          if (pingTimer) {
            clearInterval(pingTimer);
            pingTimer = null;
          }
          if (!isUnmounted) {
            reconnectTimer = setTimeout(connect, 4000);
          }
        };

        ws.onerror = () => {
          ws?.close();
        };
      } catch {
        // Ignore
      }
    };

    connect();

    return () => {
      isUnmounted = true;
      if (pingTimer) clearInterval(pingTimer);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      wsRef.current = null;
      ws?.close();
    };
  }, [router]);

  const handleDeclineCall = () => {
    if (incomingCall && wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: "call_reject",
          target_user_id: incomingCall.fromUserId,
          conversation_id: incomingCall.conversationId,
        })
      );
    }
    setIncomingCall(null);
  };

  const handleAnswerCall = () => {
    try {
      sessionStorage.setItem("rs_auto_answer_call", "1");
    } catch {
      // Ignore storage errors
    }
    setIncomingCall(null);
    setUnreadBadge(0);
    router.push("/message-team");
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setUnreadBadge(0);
          router.push("/message-team");
        }}
        className="relative p-2 rounded-full border border-gray-200 bg-gray-50 text-gray-600 hover:bg-gray-100 hover:text-gray-900 transition-colors cursor-pointer"
        title="Messages & Notifications"
      >
        <Bell className="h-4 w-4" />
        {unreadBadge > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center">
            {unreadBadge > 99 ? "99+" : unreadBadge}
          </span>
        )}
      </button>

      {incomingCall && (
        <div className="fixed bottom-6 right-6 z-[9999] w-80 rounded-2xl bg-slate-900 text-white shadow-2xl border border-slate-700 p-4 flex flex-col gap-3">
          <div className="flex items-center gap-3">
            <div className="relative h-12 w-12 rounded-full overflow-hidden bg-blue-600/30 border border-blue-400/50 flex items-center justify-center flex-shrink-0">
              {incomingCall.fromAvatar ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={incomingCall.fromAvatar}
                  alt={incomingCall.fromName}
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="text-base font-bold text-white">
                  {incomingCall.fromName.charAt(0).toUpperCase()}
                </span>
              )}
              <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full bg-green-400 ring-2 ring-slate-900 animate-pulse" />
            </div>
            <div className="min-w-0 flex-1 text-left">
              <p className="text-sm font-bold truncate">{incomingCall.fromName}</p>
              <p className="text-xs text-slate-300">
                Incoming {incomingCall.callType === "video" ? "video" : "audio"} call...
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDeclineCall}
              className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-full bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer transition-colors"
            >
              <PhoneOff className="h-3.5 w-3.5" />
              <span>Decline</span>
            </button>
            <button
              type="button"
              onClick={handleAnswerCall}
              className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-full bg-green-600 hover:bg-green-700 text-white text-xs font-semibold cursor-pointer transition-colors"
            >
              <Phone className="h-3.5 w-3.5" />
              <span>Answer</span>
            </button>
          </div>
        </div>
      )}
    </>
  );
}
