import React, { useState } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";
import { useTheme } from "../theme";
import { AmbientNoisePlayer } from "../components/AmbientNoisePlayer";
import { Button, cardShadow, Icon } from "../ui";
import type { ActivityViewProps } from "./types";

export function NoticeActivity({ onFinish }: ActivityViewProps) {
  const { palette } = useTheme();
  const [see, setSee] = useState<[string, string, string]>(["", "", ""]);
  const [hear, setHear] = useState<[string, string]>(["", ""]);
  const [touch, setTouch] = useState("");

  const allValues = [...see, ...hear, touch];
  const filledCount = allValues.filter((v) => v.trim().length > 0).length;
  const unlocked = filledCount === 6;

  const updateSee = (idx: 0 | 1 | 2, val: string) =>
    setSee((prev) => {
      const next: [string, string, string] = [...prev];
      next[idx] = val;
      return next;
    });
  const updateHear = (idx: 0 | 1, val: string) =>
    setHear((prev) => {
      const next: [string, string] = [...prev];
      next[idx] = val;
      return next;
    });

  return (
    <View style={{ gap: 14 }}>
      <View
        style={[
          s.card,
          {
            backgroundColor: palette.tints.notice,
            borderColor: palette.border,
          },
        ]}
      >
        <View style={s.topRow}>
          <Text style={[s.eyebrow, { color: palette.accent }]}>
            3-2-1 GROUNDING LOG
          </Text>
          <Text style={[s.count, { color: palette.ink }]}>
            {filledCount} / 6 logged
          </Text>
        </View>

        {/* 3 things you see */}
        <View
          style={[
            s.inputCard,
            {
              backgroundColor: palette.card,
              borderColor: see.every((v) => v.trim()) ? palette.accent : palette.border,
            },
          ]}
        >
          <View style={s.labelRow}>
            <View style={[s.iconDot, { backgroundColor: palette.amber + "28" }]}>
              <Icon name="eye" size={15} color={palette.amber} />
            </View>
            <Text style={[s.label, { color: palette.ink }]}>3 things you see</Text>
            {see.every((v) => v.trim()) && (
              <Icon name="check-circle" size={15} color={palette.accent} />
            )}
          </View>
          {([0, 1, 2] as const).map((i) => (
            <TextInput
              key={`see-${i}`}
              accessibilityLabel={`Thing you see ${i + 1}`}
              placeholder={
                i === 0
                  ? "1. e.g., Sunlight on the wall"
                  : i === 1
                    ? "2. e.g., A coffee mug on the table"
                    : "3. e.g., Leaves moving outside"
              }
              placeholderTextColor={palette.muted}
              value={see[i]}
              onChangeText={(v) => updateSee(i, v)}
              maxLength={120}
              style={[
                s.input,
                { backgroundColor: palette.surface, borderColor: palette.border, color: palette.ink },
              ]}
            />
          ))}
        </View>

        {/* 2 things you hear */}
        <View
          style={[
            s.inputCard,
            {
              backgroundColor: palette.card,
              borderColor: hear.every((v) => v.trim()) ? palette.accent : palette.border,
            },
          ]}
        >
          <View style={s.labelRow}>
            <View style={[s.iconDot, { backgroundColor: palette.slate + "28" }]}>
              <Icon name="volume-2" size={15} color={palette.slate} />
            </View>
            <Text style={[s.label, { color: palette.ink }]}>2 things you hear</Text>
            {hear.every((v) => v.trim()) && (
              <Icon name="check-circle" size={15} color={palette.accent} />
            )}
          </View>
          {([0, 1] as const).map((i) => (
            <TextInput
              key={`hear-${i}`}
              accessibilityLabel={`Thing you hear ${i + 1}`}
              placeholder={
                i === 0
                  ? "1. e.g., Ceiling fan humming"
                  : "2. e.g., Distant traffic or birds"
              }
              placeholderTextColor={palette.muted}
              value={hear[i]}
              onChangeText={(v) => updateHear(i, v)}
              maxLength={120}
              style={[
                s.input,
                { backgroundColor: palette.surface, borderColor: palette.border, color: palette.ink },
              ]}
            />
          ))}
        </View>

        {/* 1 thing you touch */}
        <View
          style={[
            s.inputCard,
            {
              backgroundColor: palette.card,
              borderColor: touch.trim() ? palette.accent : palette.border,
            },
          ]}
        >
          <View style={s.labelRow}>
            <View style={[s.iconDot, { backgroundColor: palette.terracotta + "28" }]}>
              <Icon name="feather" size={15} color={palette.terracotta} />
            </View>
            <Text style={[s.label, { color: palette.ink }]}>1 thing you touch</Text>
            {touch.trim().length > 0 && (
              <Icon name="check-circle" size={15} color={palette.accent} />
            )}
          </View>
          <TextInput
            accessibilityLabel="1 thing you touch"
            placeholder="1. e.g., Cool desk surface or feet flat on the floor"
            placeholderTextColor={palette.muted}
            value={touch}
            onChangeText={setTouch}
            maxLength={140}
            style={[
              s.input,
              { backgroundColor: palette.surface, borderColor: palette.border, color: palette.ink },
            ]}
          />
        </View>

        <Text style={{ fontSize: 12, color: palette.muted }}>
          Saved privately on this device alongside today’s check-in.
        </Text>
      </View>

      <AmbientNoisePlayer defaultNoise="green" compact />

      <Button
        icon="check"
        title={
          unlocked
            ? "Finish activity"
            : `Log ${6 - filledCount} more sensory ${6 - filledCount === 1 ? "detail" : "details"}`
        }
        disabled={!unlocked}
        onPress={() => {
          const seeJoin = see.map((x) => x.trim()).join("; ");
          const hearJoin = hear.map((x) => x.trim()).join("; ");
          const touchVal = touch.trim();
          onFinish(
            `3-2-1 grounding complete — Saw: ${seeJoin} · Heard: ${hearJoin} · Touched: ${touchVal}.`,
            {
              type: "notice",
              timestamp: Date.now(),
              see: seeJoin,
              hear: hearJoin,
              feel: touchVal,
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
  },
  eyebrow: { fontSize: 10, fontWeight: "700", letterSpacing: 1.6 },
  count: { fontSize: 12, fontWeight: "700", fontVariant: ["tabular-nums"] },
  inputCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 13,
    gap: 9,
  },
  labelRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  iconDot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  label: { fontSize: 13.5, fontWeight: "700", flex: 1 },
  input: {
    padding: 11,
    borderRadius: 12,
    borderWidth: 1,
    fontSize: 14,
  },
});
