export type MusicSuggestion = {
  title: string;
  query: string;
  note: string;
  icon: "sun" | "music" | "headphones" | "cloud" | "heart" | "wind";
};

export type MoodTrack = {
  id: string;
  title: string;
  artist: string;
  duration: number;
  bpm: number;
  rootHz: number;
  style: "bright" | "warm" | "soft" | "ambient";
};

export type MoodPlaylist = {
  id: string;
  title: string;
  subtitle: string;
  query: string;
  vibe: string;
  accent: "amber" | "accent" | "slate" | "plum" | "terracotta";
  tracks: MoodTrack[];
};

export type NoiseId = "brown" | "green" | "pink" | "white" | "black" | "blue";

export type NoiseProfile = {
  id: NoiseId;
  label: string;
  shortUse: string;
  description: string;
  hex: string;
};

type MoodKey = "happy" | "calm" | "low" | "tense" | "restless";

export const musicByMood: Record<MoodKey, MusicSuggestion[]>;
export const playlistsByMood: Record<MoodKey, [MoodPlaylist, MoodPlaylist]>;
export const noiseCatalog: NoiseProfile[];
export function spotifySearch(query: string): string;
