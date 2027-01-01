import React, { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { ProgressRingSvg } from "../artwork";
import { MoodMusicPlayer } from "../components/MoodMusicPlayer";
import { useTheme } from "../theme";
import { Button, cardShadow, Icon } from "../ui";
import { formatClock } from "./helpers";
import type { ActivityViewProps } from "./types";

const LISTEN_GOAL_SECONDS = 60;
const REFLECTION_CHIPS = ["Calmer", "Energized", "Nostalgic", "Focused"];

export function MusicActivity({ mood, onFinish }: ActivityViewProps) {
  const { palette } = useTheme();
  const activeMood = mood ?? "calm";

  const [selectedTitle, setSelectedTitle] = useState("");
  const [started, setStarted] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [tags, setTags] = useState<string[]>([]);
  const [note, setNote] = useState("");

  useEffect(() => {
    if (!started || elapsed >= LISTEN_GOAL_SECONDS) return;
    const timer = setInterval(() => {
      setElapsed((prev) => Math.min(LISTEN_GOAL_SECONDS, prev + 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [started, elapsed]);

  const toggleChip = (chip: string) => {
    setTags((prev) =>
      prev.includes(chip)
        ? prev.filter((c) => c !== chip)
        : prev.length < 2
          ? [...prev, chip]
          : prev,
    );
  };

  const listenedDone = elapsed >= LISTEN_GOAL_SECONDS;
  const reflected = tags.length > 0 || note.trim().length > 0;
  const unlocked = started && listenedDone && reflected;

  return (
    <View style={{ gap: 14 }}>
      <View
        style={[
          s.card,
          {
            backgroundColor: palette.tints.music,
            borderColor: palette.border,
          },
        ]}
      >
        <View style={s.topRow}>
          <Text style={[s.eyebrow, { color: palette.plum }]}>
            ACTIVE LISTENING CHECK-IN
          </Text>
          <ProgressRingSvg
            size={48}
            strokeWidth={5}
            progress={elapsed / LISTEN_GOAL_SECONDS}
            duration={started && !listenedDone ? 960 : 320}
            linear={started && !listenedDone}
            color={palette.plum}
            trackColor={palette.border}
          >
            <Text style={[s.ringTxt, { color: palette.ink }]}>
              {Math.max(0, LISTEN_GOAL_SECONDS - elapsed)}
            </Text>
          </ProgressRingSvg>
        </View>

        <View style={s.stepChecklist}>
          {[
            { ok: started, text: "1. Play a song right here or open Spotify" },
            {
              ok: listenedDone,
              text: `2. Listen for ${LISTEN_GOAL_SECONDS}s (${formatClock(elapsed)} / 01:00)`,
            },
            { ok: reflected, text: "3. Pick a reflection or add a 1-line note" },
          ].map((item) => (
            <View key={item.text} style={s.checkRow}>
              <Icon
                name={item.ok ? "check-circle" : "circle"}
                size={15}
                color={item.ok ? palette.accent : palette.muted}
              />
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: item.ok ? "700" : "500",
                  color: item.ok ? palette.ink : palette.muted,
                }}
              >
                {item.text}
              </Text>
            </View>
          ))}
        </View>

        <MoodMusicPlayer
          mood={activeMood}
          compact
          onPlaybackStart={(title) => {
            setSelectedTitle(title);
            setStarted(true);
          }}
        />

        <View style={{ gap: 8 }}>
          <Text style={[s.label, { color: palette.ink }]}>
            How did the music feel? (pick 1–2)
          </Text>
          <View style={s.chipWrap}>
            {REFLECTION_CHIPS.map((chip) => {
              const active = tags.includes(chip);
              return (
                <Pressable
                  key={chip}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => toggleChip(chip)}
                  style={[
                    s.chip,
                    {
                      backgroundColor: active ? palette.plum : palette.card,
                      borderColor: active ? palette.plum : palette.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: "700",
                      color: active ? "#FFFBF0" : palette.ink,
                    }}
                  >
                    {chip}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <TextInput
            accessibilityLabel="One-line song reflection"
            placeholder="Optional 1-line note about the track…"
            placeholderTextColor={palette.muted}
            value={note}
            onChangeText={setNote}
            maxLength={160}
            style={[
              s.input,
              {
                backgroundColor: palette.surface,
                borderColor: palette.border,
                color: palette.ink,
              },
            ]}
          />
        </View>
      </View>

      <Button
        icon="check"
        title={unlocked ? "Finish activity" : "Complete all 3 check-in steps"}
        disabled={!unlocked}
        onPress={() =>
          onFinish(
            `Listened to "${selectedTitle || "mood track"}" (${tags.join(", ") || "reflected"}).`,
            {
              type: "music",
              timestamp: Date.now(),
              trackTitle: selectedTitle || "Selected track",
              tags,
              note: note.trim(),
              listenedSeconds: elapsed,
            },
          )
        }
      />
    </View>
  );
}

const s = StyleSheet.create({
  card: {
    borderRadius: 26,
    borderWidth: 1,
    padding: 20,
    gap: 15,
    ...cardShadow,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  eyebrow: { fontSize: 10, fontWeight: "700", letterSpacing: 1.6 },
  ringTxt: { fontSize: 12, fontWeight: "700", fontVariant: ["tabular-nums"] },
  stepChecklist: { gap: 6 },
  checkRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  label: { fontSize: 12, fontWeight: "700" },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  input: {
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    fontSize: 14,
  },
});
