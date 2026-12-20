export type ChatChannelType = "event-group" | "direct-staff";

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  timestamp: string;
  isSender: boolean; // true if sent by RealSuccess Staff / Admin
  attachment_url?: string;
}

export interface TeamMember {
  id: string;
  name: string; // Full name internally
  displayName: string; // Privacy formatted name per client rule 7: e.g. "Elena R."
  email: string;
  avatar: string;
  role: string;
  online: boolean;
  channelType: ChatChannelType;
  eventName?: string;
  lastMessage: string;
  lastMessageTime: string;
  unreadCount?: number;
  messages: ChatMessage[];
}

export interface CallLogEntry {
  id: string;
  conversation_id: string | null;
  call_type: "audio" | "video";
  status: "ringing" | "answered" | "missed" | "declined" | "ended";
  initiated_by_staff: boolean;
  direction: "incoming" | "outgoing";
  peer_user_id: number | null;
  peer_name: string;
  peer_email: string;
  peer_avatar: string;
  duration_seconds: number;
  duration_display: string;
  started_at: string | null;
  answered_at: string | null;
  ended_at: string | null;
}
