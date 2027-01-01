import React, { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import {
  type Expression,
  type ExpressionResult,
  expressionLabels,
  type Mood,
  moods,
  moodToExpressions,
  normalizeScores,
  refineExpressionScores,
} from "./domain";
import { useTheme } from "./theme";
import { cardShadow, Icon, styles as ui } from "./ui";

export function ExpressionSummary({
  result,
  adjustedMood = null,
  onResetAdjustment,
}: {
  result: ExpressionResult;
  adjustedMood?: Mood | null;
  onResetAdjustment?: () => void;
}) {
  const { palette } = useTheme();
  const [expanded, setExpanded] = useState(true);
  const neutral = result.label === "neutral";
  const hasScores = Object.values(result.scores ?? {}).some((v) =>
    Number.isFinite(v),
  );
  const rawNormalized = hasScores ? normalizeScores(result.scores ?? {}) : null;
  const activeScores =
    rawNormalized && adjustedMood
      ? refineExpressionScores(result.scores ?? {}, adjustedMood)
      : rawNormalized;

  const targetKeys = new Set<Expression>(
    adjustedMood ? moodToExpressions[adjustedMood] : [],
  );
  const displayedEntries = activeScores
    ? (() => {
        const sorted = (Object.entries(activeScores) as [Expression, number][])
          .sort((a, b) => b[1] - a[1]);
        const top = sorted.slice(0, 4);
        if (adjustedMood) {
          const primaryTarget = moodToExpressions[adjustedMood][0];
          if (!top.some(([k]) => targetKeys.has(k))) {
            const match = sorted.find(([k]) => k === primaryTarget);
            if (match) top[top.length - 1] = match;
          }
        }
        return top;
      })()
    : [];

  const adjustedLabel = adjustedMood
    ? moods.find((m) => m.id === adjustedMood)?.label ?? adjustedMood
    : null;

  return (
    <View
      style={[
        s.card,
        { backgroundColor: palette.card, borderColor: palette.border },
      ]}
    >
      <View style={s.topRow}>
        <Text style={[ui.eyebrow, { color: palette.terracotta }]}>
          {adjustedMood ? "ADJUSTED ANALYSIS" : "VISIBLE EXPRESSION · AUTO"}
        </Text>
        {adjustedMood && onResetAdjustment && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Reset to raw scan"
            onPress={onResetAdjustment}
            style={[
              s.resetPill,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <Icon name="rotate-ccw" size={11} color={palette.muted} />
            <Text style={[s.resetText, { color: palette.muted }]}>Reset</Text>
          </Pressable>
        )}
      </View>

      {result.model && (
        <View style={[s.metaPill, { backgroundColor: palette.sageMist }]}>
          <Icon name="shield" size={12} color={palette.ink} />
          <Text style={[s.metaText, { color: palette.ink }]}>
            On-device · {result.model}
            {result.consistent === true ? " · Checks agreed" : ""}
            {adjustedLabel ? ` · Refined with ${adjustedLabel}` : ""}
          </Text>
        </View>
      )}

      <Text style={[ui.title, { color: palette.ink }]}>
        {adjustedLabel
          ? `Blended with your input: ${adjustedLabel}.`
          : neutral
            ? "Neutral-looking, not necessarily calm."
            : result.label
              ? `We noticed ${expressionLabels[result.label]}.`
              : "No clear expression match."}
      </Text>

      <Text style={[ui.body, { color: palette.muted }]}>
        {adjustedLabel
          ? `We weighted your ${adjustedLabel.toLowerCase()} check-in into the original scan scores and scaled the rest down proportionally. Your activities and music are updated on the right.`
          : neutral
            ? "We started you with a calm/balanced set of picks automatically. If you feel happy, low, tense, or restless, tap below to blend that into the analysis."
            : result.consistent === false
              ? "Two slightly different face crops disagreed, so we picked a gentle starting point. Tap how you feel below to refine the result."
              : "Your activities and music are ready right away. Tap a mood below anytime to blend your actual feeling into these scores."}
      </Text>

      {displayedEntries.length > 0 && (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Show expression details"
            accessibilityState={{ expanded }}
            onPress={() => setExpanded((value) => !value)}
            style={s.toggle}
          >
            <Icon
              name={expanded ? "chevron-up" : "chevron-down"}
              size={16}
              color={palette.terracotta}
            />
            <Text style={[s.toggleText, { color: palette.terracotta }]}>
              {adjustedLabel
                ? "Refined expression breakdown"
                : "What the expression model saw"}
            </Text>
          </Pressable>
          {expanded && (
            <View
              style={[
                s.detailBox,
                {
                  backgroundColor: palette.surface,
                  borderColor: palette.border,
                },
              ]}
            >
              <Text style={[ui.body, { fontSize: 12, color: palette.muted }]}>
                {adjustedLabel
                  ? "Updated from the original two-crop scan using your feedback."
                  : "Averaged scores across two on-device crops — tap a mood below to refine."}
              </Text>
              {displayedEntries.map(([label, score]) => {
                const pct = Math.round(score * 100);
                const rawPct = rawNormalized
                  ? Math.round(rawNormalized[label] * 100)
                  : pct;
                const delta = adjustedMood ? pct - rawPct : 0;
                const isBoosted = adjustedMood !== null && targetKeys.has(label);
                return (
                  <View key={label} style={{ gap: 5 }}>
                    <View style={ui.row}>
                      <View style={s.labelWrap}>
                        <Text style={[s.scoreLabel, { color: palette.ink }]}>
                          {label}
                        </Text>
                        {isBoosted && (
                          <View
                            style={[
                              s.boostTag,
                              { backgroundColor: palette.sageMist },
                            ]}
                          >
                            <Text
                              style={[s.boostTagText, { color: palette.accent }]}
                            >
                              Your input
                            </Text>
                          </View>
                        )}
                      </View>
                      <View style={s.pctWrap}>
                        {delta !== 0 && (
                          <Text
                            style={[
                              s.deltaText,
                              {
                                color:
                                  delta > 0 ? palette.accent : palette.muted,
                              },
                            ]}
                          >
                            {delta > 0 ? `+${delta}%` : `${delta}%`}
                          </Text>
                        )}
                        <Text
                          style={[
                            s.scorePct,
                            {
                              color: isBoosted
                                ? palette.accent
                                : palette.terracotta,
                            },
                          ]}
                        >
                          {pct}%
                        </Text>
                      </View>
                    </View>
                    <View
                      style={[s.barTrack, { backgroundColor: palette.canvas }]}
                    >
                      <View
                        style={[
                          s.barFill,
                          {
                            backgroundColor: isBoosted
                              ? palette.accent
                              : palette.terracotta,
                            width: `${Math.max(4, Math.min(100, pct))}%`,
                          },
                        ]}
                      />
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: 24,
    padding: 20,
    gap: 11,
    ...cardShadow,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  resetPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  resetText: { fontSize: 11, fontWeight: "700" },
  metaPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    alignSelf: "flex-start",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  metaText: { fontSize: 11, fontWeight: "700" },
  toggle: {
    paddingVertical: 6,
    flexDirection: "row",
    gap: 6,
    alignItems: "center",
    alignSelf: "flex-start",
  },
  toggleText: { fontSize: 13, fontWeight: "700" },
  detailBox: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
    gap: 10,
  },
  labelWrap: { flexDirection: "row", alignItems: "center", gap: 6 },
  boostTag: { borderRadius: 999, paddingHorizontal: 7, paddingVertical: 2 },
  boostTagText: { fontSize: 10, fontWeight: "700" },
  pctWrap: { flexDirection: "row", alignItems: "center", gap: 6 },
  deltaText: { fontSize: 11, fontWeight: "700" },
  scoreLabel: {
    textTransform: "capitalize",
    fontWeight: "600",
    fontSize: 13,
  },
  scorePct: { fontWeight: "700", fontSize: 13 },
  barTrack: { height: 7, borderRadius: 4, overflow: "hidden" },
  barFill: { height: 7, borderRadius: 4 },
});
