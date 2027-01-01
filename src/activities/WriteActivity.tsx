import React, { useState } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";
import { useTheme } from "../theme";
import { AmbientNoisePlayer } from "../components/AmbientNoisePlayer";
import { Button, cardShadow, Icon } from "../ui";
import { countWords } from "./helpers";
import type { ActivityViewProps } from "./types";

const TARGET_WORDS = 25;

export function WriteActivity({
  initialJournal,
  onSaveJournal,
  onFinish,
}: ActivityViewProps) {
  const { palette } = useTheme();
  const [text, setText] = useState(initialJournal);
  const [savedFlag, setSavedFlag] = useState(false);

  const words = countWords(text);
  const progress = Math.min(1, words / TARGET_WORDS);
  const unlocked = words >= TARGET_WORDS;

  return (
    <View style={{ gap: 14 }}>
      <View
        style={[
          s.card,
          {
            backgroundColor: palette.tints.write,
            borderColor: palette.border,
          },
        ]}
      >
        <View style={s.topRow}>
          <Text style={[s.eyebrow, { color: palette.ink }]}>
            MICRO-JOURNAL · ON-DEVICE
          </Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Icon name="lock" size={12} color={palette.muted} />
            <Text style={[s.count, { color: unlocked ? palette.accent : palette.ink }]}>
              {words} / {TARGET_WORDS} words
            </Text>
          </View>
        </View>

        <View style={[s.progressTrack, { backgroundColor: palette.border }]}>
          <View
            style={[
              s.progressFill,
              {
                width: `${progress * 100}%`,
                backgroundColor: unlocked ? palette.accent : palette.terracotta,
              },
            ]}
          />
        </View>

        <TextInput
          accessibilityLabel="Micro-journal note"
          multiline
          maxLength={2000}
          placeholder="Right now, I notice…"
          placeholderTextColor={palette.muted}
          value={text}
          onChangeText={(value) => {
            setText(value);
            setSavedFlag(false);
          }}
          style={[
            s.input,
            {
              backgroundColor: palette.surface,
              borderColor: unlocked ? palette.accent : palette.border,
              color: palette.ink,
            },
          ]}
          textAlignVertical="top"
        />

        <Button
          compact
          subtle
          icon={savedFlag ? "check" : "bookmark"}
          title={savedFlag ? "Draft saved locally" : "Save draft locally"}
          onPress={() => {
            onSaveJournal(text);
            setSavedFlag(true);
          }}
        />
        <Text style={{ fontSize: 12, color: palette.muted }}>
          Saved strictly in AsyncStorage on this device and viewable in your You
          tab history.
        </Text>
      </View>

      <AmbientNoisePlayer defaultNoise="pink" compact />

      <Button
        icon="check"
        title={
          unlocked
            ? "Finish activity"
            : `Write ${TARGET_WORDS - words} more ${TARGET_WORDS - words === 1 ? "word" : "words"} to unlock`
        }
        disabled={!unlocked}
        onPress={() => {
          onSaveJournal(text);
          onFinish(`Saved ${words}-word private journal entry.`, {
            type: "write",
            timestamp: Date.now(),
            wordCount: words,
            excerpt: text.trim().slice(0, 120),
          });
        }}
      />
    </View>
  );
}

const s = StyleSheet.create({
  card: {
    borderRadius: 26,
    borderWidth: 1,
    padding: 20,
    gap: 13,
    ...cardShadow,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 6,
  },
  eyebrow: { fontSize: 10, fontWeight: "700", letterSpacing: 1.6 },
  count: { fontSize: 12, fontWeight: "700", fontVariant: ["tabular-nums"] },
  progressTrack: { height: 7, borderRadius: 4, overflow: "hidden" },
  progressFill: { height: 7, borderRadius: 4 },
  input: {
    minHeight: 175,
    padding: 15,
    borderRadius: 16,
    borderWidth: 1.5,
    fontSize: 15,
    lineHeight: 23,
  },
});
