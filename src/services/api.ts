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
  const timer = setTimeout(abort, 25000);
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

export type Peer = {
  id: string;
  name: string;
  role: UserRole;
  specialty: string | null;
  bio: string | null;
  isVerifiedGuide: boolean;
};

export type UserProfile = Peer & {
  email: string;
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

export type CircleGuide = {
  id: string;
  title: string;
  body: string;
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
