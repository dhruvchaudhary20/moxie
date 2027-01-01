import React, { useState } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";
import { useTheme } from "../theme";
import { AmbientNoisePlayer } from "../components/AmbientNoisePlayer";
import { Button, cardShadow, Icon } from "../ui";
import type { ActivityViewProps } from "./types";

export function NoticeActivity({ onFinish }: ActivityViewProps) {
  const { palette } = useTheme();
  const [see, setSee] = useState("");
  const [hear, setHear] = useState("");
  const [feel, setFeel] = useState("");

  const filledCount = [see, hear, feel].filter((v) => v.trim().length > 0).length;
  const unlocked = filledCount === 3;

  const fields = [
    {
      key: "see",
      label: "1 thing you see",
      placeholder: "e.g., Warm light hitting the edge of my desk",
      icon: "eye" as const,
      tint: palette.amber,
      value: see,
      onChange: setSee,
    },
    {
      key: "hear",
      label: "1 thing you hear",
      placeholder: "e.g., Ceiling fan humming or distant birds",
      icon: "volume-2" as const,
      tint: palette.slate,
      value: hear,
      onChange: setHear,
    },
    {
      key: "feel",
      label: "1 texture or sensation you feel",
      placeholder: "e.g., Cool mug in my hands or feet on the floor",
      icon: "feather" as const,
      tint: palette.terracotta,
      value: feel,
      onChange: setFeel,
    },
  ];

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
            3-DETAIL GROUNDING LOG
          </Text>
          <Text style={[s.count, { color: palette.ink }]}>
            {filledCount} / 3 logged
          </Text>
        </View>

        {fields.map((field) => {
          const done = field.value.trim().length > 0;
          return (
            <View
              key={field.key}
              style={[
                s.inputCard,
                {
                  backgroundColor: palette.card,
                  borderColor: done ? palette.accent : palette.border,
                },
              ]}
            >
              <View style={s.labelRow}>
                <View
                  style={[
                    s.iconDot,
                    { backgroundColor: field.tint + "28" },
                  ]}
                >
                  <Icon name={field.icon} size={14} color={field.tint} />
                </View>
                <Text style={[s.label, { color: palette.ink }]}>
                  {field.label}
                </Text>
                {done && (
                  <Icon
                    name="check-circle"
                    size={15}
                    color={palette.accent}
                  />
                )}
              </View>
              <TextInput
                accessibilityLabel={field.label}
                placeholder={field.placeholder}
                placeholderTextColor={palette.muted}
                value={field.value}
                onChangeText={field.onChange}
                maxLength={140}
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
          );
        })}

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
            : `Log ${3 - filledCount} more sensory ${3 - filledCount === 1 ? "detail" : "details"}`
        }
        disabled={!unlocked}
        onPress={() =>
          onFinish(`Grounded with 3 details: ${see.trim()}, ${hear.trim()}, ${feel.trim()}.`, {
            type: "notice",
            timestamp: Date.now(),
            see: see.trim(),
            hear: hear.trim(),
            feel: feel.trim(),
          })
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
  label: { fontSize: 13, fontWeight: "700", flex: 1 },
  input: {
    padding: 11,
    borderRadius: 12,
    borderWidth: 1,
    fontSize: 14,
  },
});
