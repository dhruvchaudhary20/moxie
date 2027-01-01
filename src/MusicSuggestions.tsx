import React, { useEffect, useState } from "react";
import { Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { musicByMood, spotifySearch } from "../shared/music.mjs";
import { AmbientNoisePlayer } from "./components/AmbientNoisePlayer";
import { MoodMusicPlayer } from "./components/MoodMusicPlayer";
import { moods, type Mood } from "./domain";
import { api, apiBase } from "./services/api";
import { useTheme } from "./theme";
import { Button, cardShadow, Icon, styles as ui, useLayout } from "./ui";

type Track = { id: string; name: string; artist: string; url: string };

export function MusicSuggestions({
  mood,
  columns = false,
}: {
  mood: Mood;
  columns?: boolean;
}) {
  const { palette, isDark } = useTheme();
  const { isWide } = useLayout();
  const useGrid = columns && isWide;
  const [audioTab, setAudioTab] = useState<"none" | "playlists" | "noises">("none");
  const [selection, setSelection] = useState<{
    mood: Mood;
    index: 0 | 1 | 2;
  }>({
    mood,
    index: 0,
  });
  const selectedIndex: 0 | 1 | 2 =
    selection.mood === mood ? selection.index : 0;
  const [catalog, setCatalog] = useState<{
    mood: Mood;
    queryIndex: number;
    tracks: Track[];
    revision: number;
    reason?: string;
    status: string;
  } | null>(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    if (!apiBase) return;
    api<{ source: string; tracks: Track[]; reason?: string }>(
      `/api/music?mood=${mood}&queryIndex=${selectedIndex}`,
      { signal: controller.signal },
    )
      .then((data) => {
        if (controller.signal.aborted) return;
        const directionTitle = musicByMood[mood][selectedIndex].title;
        setCatalog({
          mood,
          queryIndex: selectedIndex,
          tracks: data.tracks,
          revision: retry,
          reason: data.reason,
          status: data.tracks.length
            ? `Songs from Spotify · ${directionTitle}`
            : "",
        });
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setCatalog({
            mood,
            queryIndex: selectedIndex,
            tracks: [],
            revision: retry,
            reason: "offline",
            status: "",
          });
      });
    return () => controller.abort();
  }, [mood, selectedIndex, retry]);

  async function open(url: string) {
    try {
      await Linking.openURL(url);
      setError("");
    } catch {
      setError(
        "Spotify could not open. Please check your internet connection.",
      );
    }
  }

  const current =
    catalog?.mood === mood &&
    catalog.queryIndex === selectedIndex &&
    catalog.revision === retry
      ? catalog
      : null;
  const tracks = current?.tracks ?? [];

  return (
    <View
      testID="music-suggestions"
      style={[
        s.wrapper,
        { backgroundColor: palette.surface, borderColor: palette.border },
      ]}
    >
      <View style={ui.row}>
        <Text style={[ui.eyebrow, { color: palette.accent }]}>
          A SOUNDTRACK FOR YOU
        </Text>
        <View style={[s.badge, { backgroundColor: palette.accent }]}>
          <Icon name="headphones" size={14} color={isDark ? "#14110E" : "#FFFBF0"} />
        </View>
      </View>
      <Text style={[ui.title, { color: palette.ink }]}>
        Music for {moods.find((item) => item.id === mood)!.label.toLowerCase()}{" "}
        moments.
      </Text>

      {/* Spotify playlists FIRST */}
      <Text style={[ui.eyebrow, { color: palette.terracotta }]}>
        SPOTIFY PLAYLISTS
      </Text>
      <View style={[s.list, useGrid && s.grid]}>
        {musicByMood[mood].map((item, idx) => {
          const index = idx as 0 | 1 | 2;
          const active = selectedIndex === index;
          return (
            <View
              key={item.query}
              style={[
                s.card,
                {
                  backgroundColor: palette.card,
                  borderColor: active ? palette.accent : palette.border,
                },
                useGrid && { flex: 1, minWidth: 190 },
              ]}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                accessibilityLabel={`Load songs for ${item.title}`}
                onPress={() => {
                  if (apiBase) setSelection({ mood, index });
                  else void open(spotifySearch(item.query));
                }}
                style={s.cardMain}
              >
                <View
                  style={[
                    s.icon,
                    {
                      backgroundColor: active
                        ? palette.accent
                        : palette.sageMist,
                    },
                  ]}
                >
                  <Icon
                    name={item.icon}
                    size={17}
                    color={
                      active
                        ? isDark
                          ? "#14110E"
                          : "#FFFBF0"
                        : palette.accent
                    }
                  />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[s.title, { color: palette.ink }]}>
                    {item.title}
                  </Text>
                  <Text style={[s.note, { color: palette.muted }]}>
                    {item.note}
                  </Text>
                </View>
                <Pressable
                  accessibilityRole="link"
                  accessibilityLabel={`Open ${item.title} in Spotify`}
                  onPress={() => void open(spotifySearch(item.query))}
                  style={({ pressed }) => [
                    s.openPill,
                    {
                      backgroundColor: palette.accent,
                      borderColor: palette.accent,
                      opacity: pressed ? 0.84 : 1,
                    },
                  ]}
                >
                  <Text style={[s.spotifyBtnText, { color: isDark ? "#14110E" : "#FFFBF0" }]}>
                    Spotify
                  </Text>
                  <Icon
                    name="arrow-up-right"
                    size={18}
                    color={isDark ? "#14110E" : "#FFFBF0"}
                  />
                </Pressable>
              </Pressable>
            </View>
          );
        })}
      </View>

      {!!current?.status && (
        <Text style={[s.note, { color: palette.muted }]}>{current.status}</Text>
      )}
      {tracks.length > 0 && (
        <View style={[s.list, useGrid && s.grid]}>
          {tracks.map((track) => (
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={`Listen to ${track.name} on Spotify`}
              key={track.id}
              onPress={() => void open(track.url)}
              style={[
                s.trackCard,
                {
                  backgroundColor: palette.card,
                  borderColor: palette.border,
                },
                useGrid && { flexBasis: "48%", flexGrow: 1 },
              ]}
            >
              <View style={[s.playPill, { backgroundColor: palette.accent }]}>
                <Icon name="play" size={14} color={isDark ? "#14110E" : "#FFFBF0"} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[s.title, { color: palette.ink }]}>
                  {track.name}
                </Text>
                <Text style={[s.note, { color: palette.muted }]}>
                  {track.artist}
                </Text>
              </View>
              <View
                style={[
                  s.trackArrowPill,
                  { backgroundColor: palette.sageMist, borderColor: palette.accent },
                ]}
              >
                <Icon name="arrow-up-right" size={19} color={palette.accent} />
              </View>
            </Pressable>
          ))}
        </View>
      )}
      {!!apiBase && current !== null && tracks.length > 0 && (
        <View style={{ alignSelf: "flex-start" }}>
          <Button
            compact
            subtle
            icon="refresh-cw"
            title="Refresh songs"
            onPress={() => setRetry((value) => value + 1)}
          />
        </View>
      )}

      {/* Built-in Playlists & Colored Noises — Player stays hidden until chosen */}
      <Text style={[ui.eyebrow, { color: palette.muted, marginTop: 6 }]}>
        BUILT-IN AUDIO &amp; NOISES
      </Text>
      <View
        style={[
          s.modeSwitch,
          { backgroundColor: palette.card, borderColor: palette.border },
        ]}
      >
        {(
          [
            { id: "playlists", label: "Mood Playlists", icon: "music" },
            { id: "noises", label: "Ambient Noises", icon: "wind" },
          ] as const
        ).map((tab) => {
          const active = audioTab === tab.id;
          return (
            <Pressable
              key={tab.id}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() =>
                setAudioTab((prev) => (prev === tab.id ? "none" : tab.id))
              }
              style={[
                s.modeTab,
                active && { backgroundColor: palette.accent },
              ]}
            >
              <Icon
                name={tab.icon}
                size={13}
                color={active ? (isDark ? "#14110E" : "#FFFBF0") : palette.ink}
              />
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: "700",
                  color: active ? (isDark ? "#14110E" : "#FFFBF0") : palette.ink,
                }}
              >
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {audioTab === "playlists" && <MoodMusicPlayer mood={mood} requireSelection />}
      {audioTab === "noises" && (
        <AmbientNoisePlayer
          defaultNoise={mood === "tense" || mood === "low" ? "brown" : "green"}
        />
      )}

      {!!error && (
        <Text
          accessibilityRole="alert"
          style={[s.error, { color: palette.error }]}
        >
          {error}
        </Text>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  wrapper: {
    borderWidth: 1,
    borderRadius: 24,
    padding: 18,
    gap: 12,
    ...cardShadow,
  },
  badge: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  modeSwitch: {
    flexDirection: "row",
    gap: 6,
    padding: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  modeTab: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: 999,
  },
  list: { gap: 10 },
  grid: { flexDirection: "row", flexWrap: "wrap" },
  card: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 12,
  },
  cardMain: { flexDirection: "row", alignItems: "center", gap: 12 },
  trackCard: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  playPill: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  icon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  openPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
    borderWidth: 1,
  },
  trackArrowPill: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  spotifyBtnText: { fontSize: 13, fontWeight: "800" },
  title: { fontSize: 14, fontWeight: "700" },
  note: { fontSize: 12, lineHeight: 17 },
  spotify: { fontSize: 18, fontWeight: "800" },
  error: { lineHeight: 20 },
});
