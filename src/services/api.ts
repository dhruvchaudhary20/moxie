import type { Mood } from "../domain";
import type { UserRole } from "../../shared/community.mjs";

export const apiBase = (process.env.EXPO_PUBLIC_API_URL || "").replace(
  /\/$/,
  "",
);

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

export async function api<T>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    token?: string;
    signal?: AbortSignal;
  } = {},
): Promise<T> {
  if (!apiBase)
    throw new ApiError(
      "Community is not configured for this build yet.",
      503,
    );
  const controller = new AbortController();
  const abort = () => controller.abort();
  options.signal?.addEventListener("abort", abort);
  if (options.signal?.aborted) controller.abort();
  const timer = setTimeout(abort, 30000);
  try {
    const response = await fetch(`${apiBase}${path}`, {
      method: options.method || "GET",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
      },
      ...(options.body !== undefined
        ? { body: JSON.stringify(options.body) }
        : {}),
    });
    const data = await response.json();
    if (!response.ok)
      throw new ApiError(data.error || "Please try again.", response.status);
    return data as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(
      "Could not reach Moxie. Check your connection and try again.",
      0,
    );
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener("abort", abort);
  }
}

export type VerificationStatus = "none" | "pending" | "verified" | "rejected";

export type Peer = {
  id: string;
  name: string;
  role: UserRole;
  specialty: string | null;
  bio: string | null;
  isVerifiedGuide: boolean;
  verificationStatus?: VerificationStatus;
  publicKey?: string | null;
  avatarUrl?: string | null;
};

export type UserProfile = Peer & {
  email: string | null;
  phone: string | null;
  emailVerified: boolean;
  phoneVerified: boolean;
  dob: string | null;
  age: number | null;
  gender: string | null;
  notificationsSilent: boolean;
  licenseNumber: string | null;
  verificationNote: string | null;
  mood: Mood | null;
  discoverable: boolean;
};

export type Connection = {
  id: string;
  status: "pending" | "accepted";
  incoming: boolean;
  peer: Peer;
};

export type ChatMessage = {
  id: number;
  sender: string;
  body: string;
  encrypted?: boolean;
  created: number;
};

export type GroupMessage = {
  id: number;
  senderId: string;
  body: string;
  created: number;
  sender: {
    id: string;
    name: string;
    role: UserRole;
    specialty: string | null;
    isVerifiedGuide: boolean;
  };
};

export type CircleSummary = {
  id: string;
  title: string;
  description: string;
  moodTag: Mood;
  created: number;
  creator: Peer | null;
  memberCount: number;
  guideCount: number;
  joined: boolean;
  isCreator: boolean;
};

export type GuidePostKind = "guidance" | "video" | "image" | "faq";

export type CircleGuide = {
  id: string;
  kind: GuidePostKind;
  title: string;
  body: string;
  mediaUrl: string | null;
  mediaMime: string | null;
  pinned: boolean;
  created: number;
  author: {
    id: string;
    name: string;
    specialty: string | null;
    isVerifiedGuide: boolean;
  };
};

export type MoodRoom = {
  id: string;
  code: string;
  name: string;
  mood: Mood;
  tags: string[];
  isPrivate: boolean;
  maxMembers: number;
  memberCount: number;
  joined: boolean;
  expiresAt: number;
  created: number;
};

export type InboxNotification = {
  id: string;
  kind: string;
  title: string;
  body: string;
  refType: string | null;
  refId: string | null;
  isRead: boolean;
  created: number;
};

export type FaqItem = {
  id: string;
  source: "guide" | "qa";
  kind: GuidePostKind;
  circleId: string;
  circleTitle: string;
  moodTag: Mood;
  category: string;
  title: string;
  body: string;
  mediaUrl: string | null;
  pinned: boolean;
  authorName: string;
  authorSpecialty: string | null;
  created: number;
  score: number;
};

export type GuideMessage = {
  id: string;
  senderRole: "admin" | "user";
  senderName: string;
  body: string;
  hasAttachment: boolean;
  attachmentName: string | null;
  attachmentMime: string | null;
  created: number;
};

export type GuideMessagesResponse = {
  application: {
    id: string;
    fullName: string;
    specialty: string;
    licenseNumber: string;
    status: string;
    adminNote: string | null;
    docName: string;
    submittedAt: number;
    reviewedAt: number | null;
  } | null;
  messages: GuideMessage[];
};

export type SupportTicket = {
  id: string;
  category: string;
  subject: string;
  body: string;
  status: string;
  adminReply: string | null;
  created: number;
  updatedAt: number;
};
