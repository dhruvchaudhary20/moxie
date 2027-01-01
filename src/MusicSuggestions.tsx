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
  const [audioTab, setAudioTab] = useState<"playlists" | "noises">("playlists");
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
            : data.reason === "not_configured"
              ? "Tap any direction above to open curated mixes in Spotify."
              : "Live Spotify previews are busy right now. Tap any direction above to open Spotify.",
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
            status:
              "Live search is offline — tap any direction above to open Spotify.",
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
  const status = !apiBase
    ? "Tap any direction above to open curated mixes in Spotify."
    : current?.status ??
      `Loading Spotify mixes for ${musicByMood[mood][selectedIndex].title}…`;

  return (
    <View
      testID="music-suggestions"
      style={[
        s.wrapper,
        { backgroundColor: palette.plumSoft, borderColor: palette.border },
      ]}
    >
      <View style={ui.row}>
        <Text style={[ui.eyebrow, { color: palette.plum }]}>
          A SOUNDTRACK FOR YOU
        </Text>
        <View style={[s.badge, { backgroundColor: palette.plum }]}>
          <Icon name="headphones" size={14} color="#FFFBF0" />
        </View>
      </View>
      <Text style={[ui.title, { color: palette.ink }]}>
        Music for {moods.find((item) => item.id === mood)!.label.toLowerCase()}{" "}
        moments.
      </Text>
      <Text style={[ui.body, { color: palette.muted }]}>
        Play two mood-tailored playlists right here, switch to colored noises
        for focus & meditation, or open Spotify.
      </Text>

      {/* Switcher: In-Site Dual Playlists vs Colored Noises */}
      <View
        style={[
          s.modeSwitch,
          { backgroundColor: palette.card, borderColor: palette.border },
        ]}
      >
        {(
          [
            { id: "playlists", label: "2 Playlists (In-Site)", icon: "music" },
            { id: "noises", label: "Ambient Noises", icon: "wind" },
          ] as const
        ).map((tab) => {
          const active = audioTab === tab.id;
          return (
            <Pressable
              key={tab.id}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => setAudioTab(tab.id)}
              style={[
                s.modeTab,
                active && { backgroundColor: palette.plum },
              ]}
            >
              <Icon
                name={tab.icon}
                size={13}
                color={active ? "#FFFBF0" : palette.ink}
              />
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: "700",
                  color: active ? "#FFFBF0" : palette.ink,
                }}
              >
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {audioTab === "playlists" ? (
        <MoodMusicPlayer mood={mood} />
      ) : (
        <AmbientNoisePlayer defaultNoise={mood === "tense" || mood === "low" ? "brown" : "green"} />
      )}

      {/* Spotify Directions & Web Player Fallback Links */}
      <Text style={[ui.eyebrow, { color: palette.plum, marginTop: 4 }]}>
        OPEN IN SPOTIFY WEB PLAYER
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
                  backgroundColor: active ? palette.card : palette.surface,
                  borderColor: active ? palette.plum : palette.border,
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
                        ? palette.plum
                        : isDark
                          ? "#3C2D38"
                          : palette.plumSoft,
                    },
                  ]}
                >
                  <Icon
                    name={item.icon}
                    size={18}
                    color={active ? "#FFFBF0" : palette.plum}
                  />
                </View>
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={[s.title, { color: palette.ink }]}>
                    {item.title}
                  </Text>
                  <Text style={[s.note, { color: palette.muted }]}>
                    {item.note}
                  </Text>
                </View>
              </Pressable>
              <Pressable
                accessibilityRole="link"
                accessibilityLabel={`Open ${item.title} in Spotify`}
                onPress={() => void open(spotifySearch(item.query))}
                style={s.linkBtn}
              >
                <Text style={[s.spotify, { color: palette.success }]}>
                  Search on Spotify ↗
                </Text>
              </Pressable>
            </View>
          );
        })}
      </View>

      <Text style={[s.note, { color: palette.muted }]}>{status}</Text>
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
                  backgroundColor: palette.surface,
                  borderColor: palette.border,
                },
                useGrid && { flexBasis: "48%", flexGrow: 1 },
              ]}
            >
              <View style={[s.playPill, { backgroundColor: palette.plum }]}>
                <Icon name="play" size={14} color="#FFFBF0" />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[s.title, { color: palette.ink }]}>
                  {track.name}
                </Text>
                <Text style={[s.note, { color: palette.muted }]}>
                  {track.artist}
                </Text>
              </View>
              <Text style={[s.spotify, { color: palette.success }]}>↗</Text>
            </Pressable>
          ))}
        </View>
      )}
      {!!apiBase && current !== null && current.reason !== "not_configured" && (
        <View style={{ alignSelf: "flex-start" }}>
          <Button
            compact
            subtle
            icon="refresh-cw"
            title="Refresh song suggestions"
            onPress={() => setRetry((value) => value + 1)}
          />
        </View>
      )}
      {!!error && (
        <Text
          accessibilityRole="alert"
          style={[s.error, { color: palette.error }]}
        >
          {error}
        </Text>
      )}
      <Text style={[s.note, { color: palette.muted }]}>
        Built-in playlists & noises play right in Moxie (no account needed).
        Spotify links open the Spotify web player. No selfie is sent.
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  wrapper: {
    borderWidth: 1,
    borderRadius: 24,
    padding: 20,
    gap: 13,
    ...cardShadow,
  },
  badge: {
    width: 32,
    height: 32,
    borderRadius: 16,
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
    borderRadius: 18,
    padding: 14,
    gap: 10,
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
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  title: { fontSize: 14, fontWeight: "700" },
  note: { fontSize: 12, lineHeight: 18 },
  linkBtn: { alignSelf: "flex-start", paddingLeft: 52, paddingVertical: 2 },
  spotify: { fontSize: 12, fontWeight: "700" },
  error: { lineHeight: 20 },
});
