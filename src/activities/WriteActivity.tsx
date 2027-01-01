import React, { useState } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";
import { useTheme } from "../theme";
import { AmbientNoisePlayer } from "../components/AmbientNoisePlayer";
import { Button, cardShadow, Icon } from "../ui";
import { countWords } from "./helpers";
import type { ActivityViewProps } from "./types";

export function WriteActivity({
  initialJournal,
  onSaveJournal,
  onFinish,
}: ActivityViewProps) {
  const { palette } = useTheme();
  const [text, setText] = useState(initialJournal);
  const [savedFlag, setSavedFlag] = useState(false);

  const words = countWords(text);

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
            <Icon name="book-open" size={13} color={palette.muted} />
            <Text style={[s.count, { color: palette.ink }]}>
              {words} {words === 1 ? "word" : "words"}
            </Text>
          </View>
        </View>

        <TextInput
          accessibilityLabel="Micro-journal note"
          multiline
          placeholder="Write as little or as much as you like…"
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
              borderColor: palette.border,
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
          No word limits — saved strictly on this device in your You tab history.
        </Text>
      </View>

      <AmbientNoisePlayer defaultNoise="pink" compact />

      <Button
        icon="check"
        title="Finish activity"
        onPress={() => {
          onSaveJournal(text);
          onFinish(
            words > 0
              ? `Saved ${words}-word private journal entry.`
              : "Completed quiet reflection page.",
            {
              type: "write",
              timestamp: Date.now(),
              wordCount: words,
              excerpt: text.trim().slice(0, 120),
            },
          );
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
  input: {
    minHeight: 195,
    padding: 15,
    borderRadius: 16,
    borderWidth: 1.5,
    fontSize: 15,
    lineHeight: 23,
  },
});
