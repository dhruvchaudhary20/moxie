import React from "react";
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { DotGridTexture, HeroLandscapeSvg } from "../artwork";
import { useTheme } from "../theme";
import {
  AmbientOrbs,
  Button,
  cardShadow,
  FadeSlideIn,
  GentleFloat,
  Icon,
  MoxieMark,
  serif,
  ThemeToggle,
  useLayout,
} from "../ui";

const APK_URL =
  "https://github.com/dhruvchaudhary20/moxie/releases/latest";

export function WebLandingPage({ onEnter }: { onEnter: () => void }) {
  const { palette, isDark } = useTheme();
  const { isWide } = useLayout();

  return (
    <View style={[s.root, { backgroundColor: palette.canvas }]}>
      <DotGridTexture width={1400} height={900} opacity={0.11} />
      <AmbientOrbs />

      <ScrollView
        contentContainerStyle={s.scroll}
        showsVerticalScrollIndicator={false}
      >
        {/* Minimal Landing Header */}
        <View style={[s.nav, { borderBottomColor: palette.border }]}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <MoxieMark size={38} />
            <Text style={[s.brand, { color: palette.ink }]}>
              moxie<Text style={{ color: palette.terracotta }}>.</Text>
            </Text>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <ThemeToggle compact />
            <Button compact secondary title="Open Web App" onPress={onEnter} />
          </View>
        </View>

        {/* Hero Section */}
        <FadeSlideIn gap={24} style={[s.hero, isWide && s.heroWide]}>
          <View style={[{ gap: 16 }, isWide && { flex: 1.15 }]}>
            <View
              style={[
                s.badge,
                { backgroundColor: palette.card, borderColor: palette.border },
              ]}
            >
              <Text style={[s.badgeText, { color: palette.terracotta }]}>
                PRIVATE ON-DEVICE WELLNESS
              </Text>
            </View>
            <Text
              style={[
                s.headline,
                { color: palette.ink },
                isWide && { fontSize: 54, lineHeight: 60 },
              ]}
            >
              A quieter place to{" "}
              <Text style={{ color: palette.terracotta, fontStyle: "italic" }}>
                check in
              </Text>{" "}
              with yourself.
            </Text>
            <Text style={[s.sub, { color: palette.muted }]}>
              On-device expression scans with zero selfie uploads, 8 actively
              monitored resets, connected check-in streaks, verified Guide
              Circles, and end-to-end encrypted peer chats.
            </Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12, paddingTop: 4 }}>
              <Button
                terracotta
                icon="arrow-right"
                title="Enter Moxie"
                onPress={onEnter}
              />
              <Button
                subtle
                icon="download"
                title="Get Android APK"
                onPress={() => void Linking.openURL(APK_URL)}
              />
            </View>
          </View>

          <View
            style={[
              s.artCard,
              { backgroundColor: palette.card, borderColor: palette.border },
              isWide && { flex: 0.85 },
            ]}
          >
            <GentleFloat amplitude={6} duration={3600}>
              <HeroLandscapeSvg size={isWide ? 280 : 210} />
            </GentleFloat>
            <Text style={{ fontSize: 12, color: palette.muted, textAlign: "center" }}>
              Daylight &amp; Candlelit themes · Built for calm focus
            </Text>
          </View>
        </FadeSlideIn>

        {/* Feature Trio */}
        <FadeSlideIn delay={120} gap={14} style={[isWide && s.featuresWide]}>
          {[
            {
              icon: "shield" as const,
              title: "Private by design",
              body: "Selfies, walks, doodles, and micro-journals stay strictly on your device — never uploaded.",
            },
            {
              icon: "activity" as const,
              title: "Active resets",
              body: "Touch-synced breathing, step & motion walking, drawing canvas, guided stretches, and mood audio.",
            },
            {
              icon: "lock" as const,
              title: "Guide Circles & E2EE",
              body: "Manually verified Guides share videos, routines, and searchable FAQs. Peer chats are end-to-end encrypted.",
            },
          ].map((feat) => (
            <View
              key={feat.title}
              style={[
                s.featCard,
                { backgroundColor: palette.surface, borderColor: palette.border },
                isWide && { flex: 1 },
              ]}
            >
              <View
                style={[
                  s.featIcon,
                  { backgroundColor: isDark ? "#333827" : palette.sageMist },
                ]}
              >
                <Icon name={feat.icon} size={18} color={palette.accent} />
              </View>
              <Text style={[s.featTitle, { color: palette.ink }]}>
                {feat.title}
              </Text>
              <Text style={{ fontSize: 13, color: palette.muted, lineHeight: 20 }}>
                {feat.body}
              </Text>
            </View>
          ))}
        </FadeSlideIn>

        {/* Dedicated Android App Download Card */}
        <FadeSlideIn delay={150}>
          <View
            style={[
              s.androidCard,
              {
                backgroundColor: isDark ? "#232B1D" : palette.sageMist,
                borderColor: palette.accent,
              },
            ]}
          >
            <View style={{ flex: 1, gap: 6 }}>
              <Text style={[s.badgeText, { color: palette.accent }]}>
                ANDROID APP · V1.6.0
              </Text>
              <Text style={[s.featTitle, { color: palette.ink, fontSize: 23 }]}>
                Carry Moxie in your pocket.
              </Text>
              <Text style={{ fontSize: 13.5, color: palette.muted, lineHeight: 20 }}>
                Install the standalone Android APK (Android 7.0+) for step
                tracking, motion stretches, fingerprint App Lock, haptic
                feedback, and private on-device expression scans.
              </Text>
            </View>
            <Button
              icon="download"
              title="Download Android APK"
              onPress={() => void Linking.openURL(APK_URL)}
            />
          </View>
        </FadeSlideIn>

        {/* Footer */}
        <View style={[s.footer, { borderTopColor: palette.border }]}>
          <Text style={{ fontSize: 12, color: palette.muted }}>
            Moxie v1.6.0 · Grounded everyday wellness
          </Text>
          <View style={{ flexDirection: "row", gap: 16 }}>
            <Pressable onPress={onEnter}>
              <Text style={{ fontSize: 12, fontWeight: "700", color: palette.ink }}>
                Web App
              </Text>
            </Pressable>
            <Pressable onPress={() => void Linking.openURL(APK_URL)}>
              <Text style={{ fontSize: 12, fontWeight: "700", color: palette.ink }}>
                Android APK
              </Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, overflow: "hidden" },
  scroll: {
    width: "100%",
    maxWidth: 1120,
    alignSelf: "center",
    paddingHorizontal: 24,
    paddingBottom: 44,
    gap: 36,
  },
  nav: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 18,
    borderBottomWidth: 1,
  },
  brand: { fontSize: 22, fontWeight: "700", letterSpacing: -0.6 },
  hero: { paddingTop: 12 },
  heroWide: { flexDirection: "row", alignItems: "center", gap: 36, paddingTop: 26 },
  badge: {
    alignSelf: "flex-start",
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 13,
    paddingVertical: 6,
  },
  badgeText: { fontSize: 10.5, fontWeight: "800", letterSpacing: 1.5 },
  headline: {
    fontFamily: serif,
    fontSize: 38,
    lineHeight: 44,
    fontWeight: "700",
    letterSpacing: -0.8,
  },
  sub: { fontSize: 15, lineHeight: 24, maxWidth: 500 },
  artCard: {
    borderWidth: 1,
    borderRadius: 30,
    padding: 32,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    ...cardShadow,
  },
  featuresWide: { flexDirection: "row", gap: 18 },
  featCard: {
    borderWidth: 1,
    borderRadius: 22,
    padding: 22,
    gap: 10,
    ...cardShadow,
  },
  featIcon: {
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  featTitle: { fontFamily: serif, fontSize: 19, fontWeight: "700" },
  androidCard: {
    borderWidth: 1,
    borderRadius: 26,
    padding: 24,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 18,
    ...cardShadow,
  },
  footer: {
    borderTopWidth: 1,
    paddingTop: 20,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 12,
  },
});
