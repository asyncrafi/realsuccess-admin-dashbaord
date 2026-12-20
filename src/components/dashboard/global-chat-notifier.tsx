"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Bell } from "lucide-react";
import { toast } from "sonner";
import { messageTeamService } from "@/features/message-team/services/message-team.service";

function playChime(isCall = false) {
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

    const bursts = [
      { start: 0.0, dur: 0.42 },
      { start: 0.55, dur: 0.42 },
      { start: 1.5, dur: 0.42 },
      { start: 2.05, dur: 0.42 },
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

  const pathnameRef = useRef(pathname);
  useEffect(() => {
    pathnameRef.current = pathname;
    if (pathname?.startsWith("/message-team")) {
      setUnreadBadge(0);
    }
  }, [pathname]);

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
            } else if (data.type === "call_offer") {
              const caller = data.from_name || "Attendee";
              playChime(true);
              setUnreadBadge((c) => c + 1);
              showBrowserNotification(`Incoming Call from ${caller}`, "Click to answer in Message Team", "/message-team");
              toast.success(`Incoming call from ${caller}`, {
                duration: 10000,
                action: {
                  label: "Answer",
                  onClick: () => router.push("/message-team"),
                },
              });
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
      ws?.close();
    };
  }, [router]);

  return (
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
  );
}
