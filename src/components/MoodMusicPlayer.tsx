import React, { useCallback, useEffect, useState } from "react";
import { Linking, Pressable, StyleSheet, Text, View } from "react-native";
import {
  playlistsByMood,
  spotifySearch,
  type MoodPlaylist,
} from "../../shared/music.mjs";
import { soundEngine } from "../audio/soundEngine";
import { formatClock } from "../activities/helpers";
import type { Mood } from "../domain";
import { useTheme } from "../theme";
import { cardShadow, Icon, serif } from "../ui";

type LoopMode = "off" | "all" | "one";

export function MoodMusicPlayer({
  mood,
  onPlaybackStart,
  compact = false,
}: {
  mood: Mood;
  onPlaybackStart?: (trackTitle: string) => void;
  compact?: boolean;
}) {
  const { palette } = useTheme();
  const playlists = playlistsByMood[mood];

  const [state, setState] = useState<{
    mood: Mood;
    playlistIdx: 0 | 1;
    trackIdx: number;
  }>({ mood, playlistIdx: 0, trackIdx: 0 });

  const playlistIdx: 0 | 1 = state.mood === mood ? state.playlistIdx : 0;
  const trackIdx = state.mood === mood ? state.trackIdx : 0;
  const playlist: MoodPlaylist = playlists[playlistIdx];
  const currentTrack =
    playlist.tracks[trackIdx % playlist.tracks.length] ?? playlist.tracks[0];

  const [playing, setPlaying] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [loopMode, setLoopMode] = useState<LoopMode>("all");
  const [volume, setVolume] = useState(0.5);
  const [elapsed, setElapsed] = useState(0);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    return () => {
      soundEngine.stopTrack();
    };
  }, []);

  const accentColor =
    playlist.accent === "amber"
      ? palette.amber
      : playlist.accent === "slate"
        ? palette.slate
        : playlist.accent === "plum"
          ? palette.plum
          : playlist.accent === "terracotta"
            ? palette.terracotta
            : palette.accent;

  const startTrackAt = useCallback(
    (pIdx: 0 | 1, tIdx: number) => {
      const pl = playlistsByMood[mood][pIdx];
      const track = pl.tracks[tIdx % pl.tracks.length];
      setState({ mood, playlistIdx: pIdx, trackIdx: tIdx % pl.tracks.length });
      setElapsed(0);
      if (!soundEngine.supported) {
        setPlaying(false);
        setNotice(
          "Built-in audio plays in the web browser. Tap Open in Spotify for full mobile playback.",
        );
        onPlaybackStart?.(track.title);
        return;
      }
      soundEngine.stopNoise();
      const ok = soundEngine.startTrack(track, volume);
      setPlaying(ok);
      setNotice(ok ? "" : "Browser audio is blocked until you tap play.");
      if (ok) onPlaybackStart?.(track.title);
    },
    [mood, volume, onPlaybackStart],
  );

  const handleNext = useCallback(() => {
    const len = playlist.tracks.length;
    if (loopMode === "one") {
      startTrackAt(playlistIdx, trackIdx);
      return;
    }
    if (shuffle && len > 1) {
      let nextIdx = trackIdx;
      while (nextIdx === trackIdx) nextIdx = Math.floor(Math.random() * len);
      startTrackAt(playlistIdx, nextIdx);
      return;
    }
    if (trackIdx + 1 < len) {
      startTrackAt(playlistIdx, trackIdx + 1);
    } else if (loopMode === "all") {
      startTrackAt(playlistIdx, 0);
    } else {
      soundEngine.stopTrack();
      setPlaying(false);
      setElapsed(0);
    }
  }, [playlist.tracks.length, playlistIdx, trackIdx, shuffle, loopMode, startTrackAt]);

  const handlePrev = () => {
    if (elapsed > 4) {
      setElapsed(0);
      return;
    }
    const len = playlist.tracks.length;
    const prevIdx = (trackIdx - 1 + len) % len;
    startTrackAt(playlistIdx, prevIdx);
  };

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => {
      setElapsed((prev) => {
        if (prev + 1 >= currentTrack.duration) {
          handleNext();
          return 0;
        }
        return prev + 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [playing, currentTrack.duration, handleNext]);

  const togglePlay = () => {
    if (playing) {
      soundEngine.stopTrack();
      setPlaying(false);
    } else {
      startTrackAt(playlistIdx, trackIdx);
    }
  };

  const adjustVolume = (delta: number) => {
    const next = Math.max(0.05, Math.min(1, Number((volume + delta).toFixed(2))));
    setVolume(next);
    soundEngine.setMusicVolume(next);
  };

  const openSpotify = async () => {
    onPlaybackStart?.(playlist.title);
    try {
      await Linking.openURL(spotifySearch(playlist.query));
    } catch {
      setNotice("Could not open Spotify. Check your connection.");
    }
  };

  const cycleLoop = () =>
    setLoopMode((m) => (m === "off" ? "all" : m === "all" ? "one" : "off"));

  const pct = Math.min(100, (elapsed / Math.max(1, currentTrack.duration)) * 100);

  return (
    <View
      style={[
        s.card,
        { backgroundColor: palette.surface, borderColor: palette.border },
      ]}
    >
      {/* Two Distinct Playlist Switcher */}
      <View style={s.plRow}>
        {playlists.map((pl, idx) => {
          const i = idx as 0 | 1;
          const active = playlistIdx === i;
          return (
            <Pressable
              key={pl.id}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => {
                if (playing) startTrackAt(i, 0);
                else {
                  setState({ mood, playlistIdx: i, trackIdx: 0 });
                  setElapsed(0);
                }
              }}
              style={[
                s.plTab,
                {
                  backgroundColor: active ? accentColor : palette.card,
                  borderColor: active ? accentColor : palette.border,
                },
              ]}
            >
              <Text
                style={{
                  fontSize: 10,
                  fontWeight: "700",
                  letterSpacing: 1,
                  color: active ? "#FBF6EB" : palette.muted,
                }}
              >
                PLAYLIST {idx + 1} · {pl.vibe.toUpperCase()}
              </Text>
              <Text
                style={{
                  fontSize: 14,
                  fontWeight: "700",
                  color: active ? "#FFFBF0" : palette.ink,
                }}
                numberOfLines={1}
              >
                {pl.title}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={{ fontSize: 12, color: palette.muted, lineHeight: 18 }}>
        {playlist.subtitle}
      </Text>

      {/* Active Now Playing Deck */}
      <View
        style={[
          s.deck,
          { backgroundColor: palette.card, borderColor: palette.border },
        ]}
      >
        <View style={s.deckTop}>
          <View style={[s.disc, { backgroundColor: accentColor }]}>
            <Icon name="disc" size={20} color="#FFFBF0" />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[s.nowTitle, { color: palette.ink }]}>
              {currentTrack.title}
            </Text>
            <Text style={{ fontSize: 11, color: palette.muted }}>
              {currentTrack.artist} · On-site audio
            </Text>
          </View>
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={`Open ${playlist.title} in Spotify`}
            onPress={() => void openSpotify()}
            style={[
              s.spotifyPill,
              {
                backgroundColor: palette.sageMist,
                borderColor: palette.border,
              },
            ]}
          >
            <Text style={{ fontSize: 11, fontWeight: "700", color: palette.success }}>
              Spotify ↗
            </Text>
          </Pressable>
        </View>

        <View style={{ gap: 4 }}>
          <View style={[s.trackBar, { backgroundColor: palette.border }]}>
            <View
              style={[
                s.trackFill,
                { width: `${pct}%`, backgroundColor: accentColor },
              ]}
            />
          </View>
          <View style={s.timeRow}>
            <Text style={[s.timeTxt, { color: palette.muted }]}>
              {formatClock(elapsed)}
            </Text>
            <Text style={[s.timeTxt, { color: palette.muted }]}>
              {formatClock(currentTrack.duration)}
            </Text>
          </View>
        </View>

        {/* Controls: Shuffle, Prev, Play/Pause, Next, Loop, Volume (NO speed!) */}
        <View style={s.ctrlRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={shuffle ? "Shuffle on" : "Shuffle off"}
            accessibilityState={{ selected: shuffle }}
            onPress={() => setShuffle((v) => !v)}
            style={[
              s.iconCtrl,
              {
                backgroundColor: shuffle ? palette.sageMist : "transparent",
                borderColor: shuffle ? palette.accent : "transparent",
              },
            ]}
          >
            <Icon
              name="shuffle"
              size={16}
              color={shuffle ? palette.accent : palette.muted}
            />
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Previous song"
            onPress={handlePrev}
            style={s.iconCtrl}
          >
            <Icon name="skip-back" size={18} color={palette.ink} />
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={playing ? "Pause song" : "Play song"}
            onPress={togglePlay}
            style={[s.mainPlay, { backgroundColor: accentColor }]}
          >
            <Icon
              name={playing ? "pause" : "play"}
              size={20}
              color="#FFFBF0"
            />
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Next song"
            onPress={handleNext}
            style={s.iconCtrl}
          >
            <Icon name="skip-forward" size={18} color={palette.ink} />
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Loop mode: ${loopMode}`}
            onPress={cycleLoop}
            style={[
              s.iconCtrl,
              {
                backgroundColor:
                  loopMode !== "off" ? palette.sageMist : "transparent",
                borderColor:
                  loopMode !== "off" ? palette.accent : "transparent",
              },
            ]}
          >
            <Icon
              name="repeat"
              size={16}
              color={loopMode !== "off" ? palette.accent : palette.muted}
            />
            {loopMode === "one" && (
              <Text style={[s.oneBadge, { color: palette.accent }]}>1</Text>
            )}
          </Pressable>

          {!compact && (
            <View style={s.volWrap}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Lower volume"
                onPress={() => adjustVolume(-0.15)}
                style={s.volBtn}
              >
                <Icon name="volume-1" size={14} color={palette.muted} />
              </Pressable>
              <View style={[s.volTrack, { backgroundColor: palette.border }]}>
                <View
                  style={[
                    s.volFill,
                    { width: `${volume * 100}%`, backgroundColor: accentColor },
                  ]}
                />
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Raise volume"
                onPress={() => adjustVolume(0.15)}
                style={s.volBtn}
              >
                <Icon name="volume-2" size={14} color={palette.muted} />
              </Pressable>
            </View>
          )}
        </View>
      </View>

      {/* Playlist Tracklist */}
      <View style={{ gap: 6 }}>
        {playlist.tracks.map((track, idx) => {
          const active = idx === trackIdx;
          return (
            <Pressable
              key={track.id}
              accessibilityRole="button"
              accessibilityLabel={`Play ${track.title}`}
              onPress={() => startTrackAt(playlistIdx, idx)}
              style={[
                s.trackRow,
                {
                  backgroundColor: active ? palette.card : "transparent",
                  borderColor: active ? accentColor : palette.border,
                },
              ]}
            >
              <Icon
                name={active && playing ? "pause-circle" : "play-circle"}
                size={16}
                color={active ? accentColor : palette.muted}
              />
              <Text
                style={{
                  flex: 1,
                  fontSize: 13,
                  fontWeight: active ? "700" : "500",
                  color: palette.ink,
                }}
                numberOfLines={1}
              >
                {track.title}
              </Text>
              <Text style={[s.timeTxt, { color: palette.muted }]}>
                {formatClock(track.duration)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {!!notice && (
        <Text style={{ fontSize: 11, color: palette.muted }}>{notice}</Text>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: 20,
    padding: 16,
    gap: 12,
    ...cardShadow,
  },
  plRow: { flexDirection: "row", gap: 10 },
  plTab: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    padding: 11,
    gap: 2,
  },
  deck: {
    borderWidth: 1,
    borderRadius: 18,
    padding: 14,
    gap: 12,
  },
  deckTop: { flexDirection: "row", alignItems: "center", gap: 11 },
  disc: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
  },
  nowTitle: { fontFamily: serif, fontSize: 17, fontWeight: "700" },
  spotifyPill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  trackBar: { height: 5, borderRadius: 3, overflow: "hidden" },
  trackFill: { height: 5, borderRadius: 3 },
  timeRow: { flexDirection: "row", justifyContent: "space-between" },
  timeTxt: { fontSize: 11, fontVariant: ["tabular-nums"] },
  ctrlRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    flexWrap: "wrap",
  },
  iconCtrl: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: "transparent",
    alignItems: "center",
    justifyContent: "center",
  },
  mainPlay: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: "center",
    justifyContent: "center",
  },
  oneBadge: {
    position: "absolute",
    top: 3,
    right: 4,
    fontSize: 8,
    fontWeight: "800",
  },
  volWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginLeft: 6,
  },
  volBtn: { padding: 4 },
  volTrack: { width: 48, height: 4, borderRadius: 2, overflow: "hidden" },
  volFill: { height: 4, borderRadius: 2 },
  trackRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
  },
});
