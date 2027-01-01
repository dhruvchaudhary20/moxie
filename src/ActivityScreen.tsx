import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { ActivityArtSvg, DotGridTexture } from "./artwork";
import { BreatheActivity } from "./activities/BreatheActivity";
import { DoodleActivity } from "./activities/DoodleActivity";
import { HelloActivity } from "./activities/HelloActivity";
import { MusicActivity } from "./activities/MusicActivity";
import { NoticeActivity } from "./activities/NoticeActivity";
import { StretchActivity } from "./activities/StretchActivity";
import { WalkActivity } from "./activities/WalkActivity";
import { WriteActivity } from "./activities/WriteActivity";
import type { Activity, Mood } from "./domain";
import { useTheme } from "./theme";
import { AmbientOrbs, Button, cardShadow, Icon, serif, useLayout } from "./ui";
import type { ActivityLog } from "./usePreferences";

export function ActivityScreen({
  activity,
  mood = null,
  initialJournal = "",
  onSaveJournal,
  onOpenCommunity,
  onComplete,
  onBack,
}: {
  activity: Activity;
  mood?: Mood | null;
  initialJournal?: string;
  onSaveJournal?: (note: string) => void;
  onOpenCommunity?: () => void;
  onComplete: (activityId: string, log?: ActivityLog) => void;
  onBack: () => void;
}) {
  const { palette } = useTheme();
  const { isWide } = useLayout();
  const [doneSummary, setDoneSummary] = useState<string | null>(null);

  if (doneSummary) {
    return (
      <View
        style={[
          s.doneCard,
          { backgroundColor: palette.card, borderColor: palette.border },
        ]}
      >
        <AmbientOrbs compact />
        <DotGridTexture opacity={0.14} />
        <View style={[s.doneOrb, { backgroundColor: palette.accent }]}>
          <Icon name="check" size={40} color="#FFFBF0" />
        </View>
        <Text style={[s.doneTitle, { color: palette.ink }]}>
          A little time, well spent.
        </Text>
        <Text style={[s.doneSummary, { color: palette.ink }]}>
          {doneSummary}
        </Text>
        <Button title="Back to my day" onPress={onBack} />
      </View>
    );
  }

  const handleFinish = (summary: string, log: ActivityLog) => {
    setDoneSummary(summary);
    onComplete(activity.id, log);
  };

  const sharedProps = {
    activity,
    mood,
    initialJournal,
    onSaveJournal: onSaveJournal ?? (() => {}),
    onOpenCommunity,
    onFinish: handleFinish,
  };

  const activeWidget = (() => {
    switch (activity.id) {
      case "walk":
        return <WalkActivity {...sharedProps} />;
      case "breathe":
        return <BreatheActivity {...sharedProps} />;
      case "doodle":
        return <DoodleActivity {...sharedProps} />;
      case "music":
        return <MusicActivity {...sharedProps} />;
      case "stretch":
        return <StretchActivity {...sharedProps} />;
      case "hello":
        return <HelloActivity {...sharedProps} />;
      case "notice":
        return <NoticeActivity {...sharedProps} />;
      case "write":
        return <WriteActivity {...sharedProps} />;
      default:
        return <NoticeActivity {...sharedProps} />;
    }
  })();

  const tintKey = activity.id as keyof typeof palette.tints;
  const headerTint = palette.tints[tintKey] ?? palette.sageMist;

  const infoColumn = (
    <View style={[{ gap: 16 }, isWide && { flex: 0.85 }]}>
      <View
        style={[
          s.heroHeader,
          { backgroundColor: headerTint, borderColor: palette.border },
        ]}
      >
        <DotGridTexture opacity={0.14} />
        <View
          style={[
            s.badge,
            { backgroundColor: palette.card, borderColor: palette.border },
          ]}
        >
          <Text style={[s.badgeText, { color: palette.ink }]}>
            {activity.category.toUpperCase()} · {activity.minutes} MIN
          </Text>
        </View>
        <ActivityArtSvg id={activity.id} size={92} />
        <Text style={[s.title, { color: palette.ink }]}>{activity.title}</Text>
        <Text style={[s.subtitle, { color: palette.muted }]}>
          {activity.subtitle}
        </Text>
      </View>

      <View
        style={[
          s.stepsCard,
          { backgroundColor: palette.card, borderColor: palette.border },
        ]}
      >
        <Text style={[s.eyebrow, { color: palette.accent }]}>
          ACTIVITY GUIDE
        </Text>
        {activity.steps.map((step, index) => (
          <View key={step} style={s.stepRow}>
            <View
              style={[s.stepNumBox, { backgroundColor: palette.sageMist }]}
            >
              <Text style={[s.stepNum, { color: palette.ink }]}>
                {index + 1}
              </Text>
            </View>
            <Text style={[s.stepText, { color: palette.ink }]}>{step}</Text>
          </View>
        ))}
        <Text style={{ fontSize: 12, color: palette.muted, lineHeight: 18 }}>
          Finish unlocks once you actively engage with the task. All logs stay
          privately on your device.
        </Text>
      </View>
    </View>
  );

  return (
    <View style={[s.layout, isWide && s.layoutWide]}>
      {infoColumn}
      <View style={isWide ? { flex: 1.15 } : undefined}>{activeWidget}</View>
    </View>
  );
}

const s = StyleSheet.create({
  layout: { gap: 18 },
  layoutWide: { flexDirection: "row", alignItems: "flex-start", gap: 24 },
  heroHeader: {
    borderRadius: 26,
    borderWidth: 1,
    padding: 24,
    alignItems: "center",
    gap: 10,
    overflow: "hidden",
    ...cardShadow,
  },
  badge: {
    paddingHorizontal: 11,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  badgeText: { fontSize: 10, fontWeight: "700", letterSpacing: 1.4 },
  title: {
    fontFamily: serif,
    fontSize: 27,
    fontWeight: "700",
    textAlign: "center",
  },
  subtitle: { fontSize: 13, textAlign: "center", lineHeight: 20 },
  stepsCard: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 20,
    gap: 13,
    ...cardShadow,
  },
  eyebrow: { fontSize: 10, fontWeight: "700", letterSpacing: 1.6 },
  stepRow: { flexDirection: "row", gap: 12, alignItems: "flex-start" },
  stepNumBox: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  stepNum: { fontSize: 12, fontWeight: "700" },
  stepText: { fontSize: 14, lineHeight: 20, flex: 1 },
  doneCard: {
    borderRadius: 28,
    borderWidth: 1,
    padding: 36,
    alignItems: "center",
    gap: 16,
    overflow: "hidden",
    ...cardShadow,
  },
  doneOrb: {
    width: 88,
    height: 88,
    borderRadius: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  doneTitle: { fontFamily: serif, fontSize: 28, fontWeight: "700" },
  doneSummary: {
    fontSize: 14,
    textAlign: "center",
    lineHeight: 21,
    maxWidth: 380,
  },
});
