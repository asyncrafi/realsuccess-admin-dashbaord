"use client";

import { useEffect, useState, useCallback } from "react";
import { Menu } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { GlobalChatNotifier } from "./global-chat-notifier";

interface HeaderProps {
  onMenuClick?: () => void;
}

function normalizeAvatarUrl(url?: string | null): string {
  if (!url) return "/fallback_avatar.png";
  if (url.startsWith("http://api.ourrealsuccess.com")) {
    return url.replace("http://", "https://");
  }
  if (url.startsWith("/media/")) {
    return `https://api.ourrealsuccess.com${url}`;
  }
  return url;
}

export function Header({ onMenuClick }: HeaderProps) {
  const [adminName, setAdminName] = useState("Real Success Admin");
  const [avatar, setAvatar] = useState("/fallback_avatar.png");

  const loadProfile = useCallback(async () => {
    try {
      const stored = localStorage.getItem("user");
      if (stored) {
        const u = JSON.parse(stored);
        if (u.name) setAdminName(u.name);
        if (u.profile_picture || u.avatar) {
          setAvatar(normalizeAvatarUrl(u.profile_picture || u.avatar));
        }
      }
    } catch {}

    try {
      const res: any = await apiClient("/auth/profile/");
      const profile = res?.data;
      if (profile) {
        if (profile.name) setAdminName(profile.name);
        if (profile.profile_picture) {
          setAvatar(normalizeAvatarUrl(profile.profile_picture));
        }
      }
    } catch {
      // ignore if unauthenticated
    }
  }, []);

  useEffect(() => {
    loadProfile();

    const handleProfileUpdated = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      if (detail?.name) setAdminName(detail.name);
      if (detail?.avatar) setAvatar(normalizeAvatarUrl(detail.avatar));
      loadProfile();
    };

    window.addEventListener("profileUpdated", handleProfileUpdated);
    return () => {
      window.removeEventListener("profileUpdated", handleProfileUpdated);
    };
  }, [loadProfile]);

  return (
    <header className="w-full flex items-center justify-between gap-3 px-4 sm:px-6 py-4 sm:py-5 bg-white border-b border-gray-100/80">
      {/* Left: Hamburger + Greeting Title */}
      <div className="flex items-center gap-3 min-w-0">
        {onMenuClick && (
          <button
            type="button"
            onClick={onMenuClick}
            className="lg:hidden p-2 rounded-xl border border-gray-200 bg-gray-50 text-gray-700 hover:bg-gray-100 transition-colors cursor-pointer flex-shrink-0"
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </button>
        )}
        <h1 className="text-base sm:text-xl md:text-2xl font-bold text-gray-900 truncate">
          <span className="sm:hidden">RealSuccess Dashboard</span>
          <span className="hidden sm:inline">Welcome to real success dashboard</span>
        </h1>
      </div>

      {/* Right User Controls */}
      <div className="flex items-center gap-3 flex-shrink-0">
        <GlobalChatNotifier />
        <div className="flex items-center gap-3">
          <div className="relative h-9 w-9 sm:h-10 sm:w-10 rounded-full overflow-hidden border border-gray-200 shadow-xs bg-gray-100">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={avatar}
              alt={adminName}
              className="h-full w-full object-cover"
              onError={() => setAvatar("/fallback_avatar.png")}
            />
          </div>
          <span className="text-base font-bold text-gray-900 hidden sm:inline-block">
            {adminName}
          </span>
        </div>
      </div>
    </header>
  );
}
