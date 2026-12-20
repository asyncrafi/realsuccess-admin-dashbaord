import { apiClient } from "@/lib/api-client";
import { ChatMessage, TeamMember, CallLogEntry } from "../types/message-team.types";

const API_BASE = (process.env.NEXT_PUBLIC_API_URL || "https://api.ourrealsuccess.com/api").replace(/\/+$/, "");

export const messageTeamService = {
  /**
   * Build authenticated WebSocket URL for real-time chat
   */
  getWebSocketUrl(): string | null {
    if (typeof window === "undefined") return null;
    const token = localStorage.getItem("token") || localStorage.getItem("accessToken");
    if (!token) return null;

    // Convert https://api.ourrealsuccess.com/api -> wss://api.ourrealsuccess.com/ws/chat/?token=...
    const wsOrigin = API_BASE.replace(/\/api$/, "").replace(/^http/, "ws");
    return `${wsOrigin}/ws/chat/?token=${encodeURIComponent(token)}`;
  },

  /**
   * Fetch attendee conversations list in admin mode
   */
  async getTeamMembers(): Promise<TeamMember[]> {
    try {
      const res: any = await apiClient("/chat/team/?mode=admin");
      if (res && res.data) {
        return res.data;
      }
      return Array.isArray(res) ? res : [];
    } catch (error) {
      console.error("Failed to load team members from API:", error);
      return [];
    }
  },

  /**
   * Upload an attachment file and return its public URL & filename
   */
  async uploadAttachment(file: File): Promise<{ url: string; filename: string } | null> {
    try {
      const formData = new FormData();
      formData.append("file", file);

      const res: any = await apiClient("/chat/upload/", {
        method: "POST",
        data: formData,
      });

      if (res?.data?.url) {
        return {
          url: res.data.url,
          filename: res.data.filename || file.name,
        };
      }
      return null;
    } catch (error) {
      console.error("Failed to upload chat attachment:", error);
      return null;
    }
  },

  /**
   * Send a message to team member or attendee conversation (REST fallback)
   */
  async sendMessage(memberId: string, text: string, attachmentUrl = ""): Promise<ChatMessage | null> {
    try {
      const res: any = await apiClient("/chat/messages/", {
        method: "POST",
        data: {
          member_id: memberId,
          text,
          attachment_url: attachmentUrl,
        },
      });
      return res?.data || null;
    } catch (error) {
      console.error("Failed to send message via API:", error);
      return null;
    }
  },

  /**
   * Delete (unsend) a chat message by ID
   */
  async deleteMessage(messageId: string | number): Promise<boolean> {
    try {
      await apiClient(`/chat/messages/${messageId}/`, {
        method: "DELETE",
      });
      return true;
    } catch (error) {
      console.error("Failed to delete message via API:", error);
      return false;
    }
  },

  /**
   * Fetch 1-on-1 call history (optionally scoped to a conversation)
   */
  async getCallHistory(conversationId?: string): Promise<CallLogEntry[]> {
    try {
      const qs = conversationId ? `?conversation_id=${encodeURIComponent(conversationId)}` : "";
      const res: any = await apiClient(`/chat/call-history/${qs}`);
      if (res && Array.isArray(res.data)) {
        return res.data;
      }
      return Array.isArray(res) ? res : [];
    } catch (error) {
      console.error("Failed to load call history:", error);
      return [];
    }
  },

  /**
   * Mark all messages in a conversation as read
   */
  async markAsRead(conversationId: string): Promise<void> {
    try {
      const cleanId = conversationId.replace(/^conv-/, "");
      await apiClient(`/chat/conversations/${cleanId}/read/`, {
        method: "POST",
      });
    } catch {
      // Non-critical
    }
  },
};
