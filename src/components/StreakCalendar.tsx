import React, { useEffect, useMemo, useState } from "react";
import {
  Animated,
  Easing,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Svg, { Defs, LinearGradient, Path, Stop } from "react-native-svg";
import { localDateKey, moods, type CheckInEntry } from "../domain";
import { MoodIconSvg } from "../artwork";
import { useI18n } from "../i18n";
import { useTheme } from "../theme";
import { Icon, serif } from "../ui";

const WEEKDAYS_SUN = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/**
 * Realistic multi-layer animated flame with 3 independent swaying tongues,
 * organic crimson -> amber -> white-gold heat core, and 2 rising sparks.
 * Accepts `variant` so multiple flames on screen never animate in sync!
 */
export function GlowingFireball({
  active,
  size = 24,
  variant = 0,
}: {
  active: boolean;
  size?: number;
  variant?: number;
}) {
  const [outerAnim] = useState(() => new Animated.Value(0));
  const [midAnim] = useState(() => new Animated.Value(0));
  const [coreAnim] = useState(() => new Animated.Value(0));
  const [sparkAnim] = useState(() => new Animated.Value(0));
  const gradSuffix = useMemo(() => `f${variant}-${Math.round(size)}`, [variant, size]);

  useEffect(() => {
    if (!active) return;
    // Different prime-ish periods & starting delays keep every flame completely unsynced
    const shift = (variant % 5) * 190;
    const oDur = 760 + (variant % 3) * 130;
    const mDur = 530 + (variant % 4) * 95;
    const cDur = 410 + (variant % 3) * 75;
    const sDur = 1450 + (variant % 3) * 260;

    const l1 = Animated.loop(
      Animated.sequence([
        Animated.delay(shift),
        Animated.timing(outerAnim, { toValue: 1, duration: oDur, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(outerAnim, { toValue: -1, duration: oDur * 0.9, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(outerAnim, { toValue: 0, duration: oDur * 0.75, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    const l2 = Animated.loop(
      Animated.sequence([
        Animated.delay((shift + 240) % 500),
        Animated.timing(midAnim, { toValue: -1, duration: mDur, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(midAnim, { toValue: 1, duration: mDur * 1.1, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(midAnim, { toValue: 0, duration: mDur * 0.8, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    const l3 = Animated.loop(
      Animated.sequence([
        Animated.timing(coreAnim, { toValue: 1, duration: cDur, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(coreAnim, { toValue: 0, duration: cDur * 1.15, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    const l4 = Animated.loop(
      Animated.sequence([
        Animated.delay((shift + 310) % 700),
        Animated.timing(sparkAnim, { toValue: 1, duration: sDur, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(sparkAnim, { toValue: 0, duration: 0, useNativeDriver: true }),
      ]),
    );
    l1.start();
    l2.start();
    l3.start();
    l4.start();
    return () => {
      l1.stop();
      l2.stop();
      l3.stop();
      l4.stop();
    };
  }, [active, variant, outerAnim, midAnim, coreAnim, sparkAnim]);

  const outerScaleY = active ? outerAnim.interpolate({ inputRange: [-1, 0, 1], outputRange: [0.95, 1.0, 1.1] }) : 1;
  const outerTilt = active ? outerAnim.interpolate({ inputRange: [-1, 0, 1], outputRange: ["-6deg", "0deg", "6deg"] }) : "0deg";
  const midScaleY = active ? midAnim.interpolate({ inputRange: [-1, 0, 1], outputRange: [1.08, 0.98, 1.04] }) : 1;
  const midShiftX = active ? midAnim.interpolate({ inputRange: [-1, 0, 1], outputRange: [-1.2, 0, 1.4] }) : 0;
  const coreScale = active ? coreAnim.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1.08] }) : 1;
  const sparkY = active ? sparkAnim.interpolate({ inputRange: [0, 1], outputRange: [0, -size * 0.42] }) : 0;
  const sparkOpacity = active ? sparkAnim.interpolate({ inputRange: [0, 0.25, 0.85, 1], outputRange: [0, 0.95, 0.35, 0] }) : 0;

  return (
    <View style={{ width: size + 4, height: size + 6, alignItems: "center", justifyContent: "flex-end" }}>
      {active && (
        <>
          <Animated.View
            pointerEvents="none"
            style={{
              position: "absolute",
              top: size * 0.22,
              left: size * (variant % 2 === 0 ? 0.24 : 0.62),
              width: 3,
              height: 3,
              borderRadius: 1.5,
              backgroundColor: "#FFD454",
              opacity: sparkOpacity,
              transform: [{ translateY: sparkY }],
            }}
          />
          <Animated.View
            pointerEvents="none"
            style={{
              position: "absolute",
              top: size * 0.35,
              left: size * (variant % 2 === 0 ? 0.66 : 0.28),
              width: 2.2,
              height: 2.2,
              borderRadius: 1.1,
              backgroundColor: "#FF8424",
              opacity: sparkOpacity,
              transform: [{ translateY: sparkY }],
            }}
          />
        </>
      )}

      {/* Layer 1: Outer crimson-orange organic tongue */}
      <Animated.View
        style={{
          position: "absolute",
          bottom: 1,
          transform: [{ scaleY: outerScaleY }, { rotate: outerTilt }],
        }}
      >
        <Svg width={size} height={size} viewBox="0 0 36 36">
          <Defs>
            <LinearGradient id={`outer-${gradSuffix}`} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0%" stopColor={active ? "#D92A0B" : "#665C52"} />
              <Stop offset="50%" stopColor={active ? "#FF5C0A" : "#786C61"} />
              <Stop offset="100%" stopColor={active ? "#FF9200" : "#8B7F73"} />
            </LinearGradient>
          </Defs>
          <Path
            d="M18.4 1.8C18 6.4 24.4 9.6 26.8 15.2C29.4 21.1 26.6 31.8 18 33.4C9.5 32.1 6.4 22.8 9 16.4C10.5 12.6 13.4 11.4 13.8 8.2C15.2 10.6 15.8 12.1 16.8 11.8C17.2 8.2 16.6 4.5 18.4 1.8Z"
            fill={`url(#outer-${gradSuffix})`}
          />
        </Svg>
      </Animated.View>

      {/* Layer 2: Independent swaying amber-orange mid flame */}
      <Animated.View
        style={{
          position: "absolute",
          bottom: 2,
          transform: [{ scaleY: midScaleY }, { translateX: midShiftX }],
        }}
      >
        <Svg width={size * 0.72} height={size * 0.76} viewBox="0 0 28 30">
          <Defs>
            <LinearGradient id={`mid-${gradSuffix}`} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0%" stopColor={active ? "#FF7E14" : "#8D8074"} />
              <Stop offset="65%" stopColor={active ? "#FFB400" : "#9E9185"} />
              <Stop offset="100%" stopColor={active ? "#FFE066" : "#ACA093"} />
            </LinearGradient>
          </Defs>
          <Path
            d="M14.2 1.5C15.8 6.5 22.2 11.4 22.4 18.2C22.6 24 18.8 28.4 14 28.8C9.2 28.4 5.4 24 5.8 18C6.2 12.2 11.2 8 14.2 1.5Z"
            fill={`url(#mid-${gradSuffix})`}
          />
        </Svg>
      </Animated.View>

      {/* Layer 3: Pulsing bright white-gold inner core */}
      <Animated.View
        style={{
          position: "absolute",
          bottom: 3,
          transform: [{ scale: coreScale }],
        }}
      >
        <Svg width={size * 0.42} height={size * 0.44} viewBox="0 0 18 20">
          <Path
            d="M9 1C11 5.2 15.2 8.8 15 13.4C14.8 16.8 12.3 19 9 19C5.7 19 3.2 16.8 3 13.4C2.8 8.8 7 5.2 9 1Z"
            fill={active ? "#FFF6BF" : "#C4B9AE"}
            opacity={active ? 0.96 : 0.6}
          />
        </Svg>
      </Animated.View>
    </View>
  );
}

/**
 * Computes Sunday-start week strip (7 cells for current week Su -> Sa)
 * with continuous Duolingo-style streak pill connectors.
 */
export function currentSundayWeek(checkIns: CheckInEntry[], today = new Date()) {
  const byDate = new Map(checkIns.map((e) => [e.date, e]));
  const start = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate() - today.getDay(),
  );
  const todayKey = localDateKey(today);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    const key = localDateKey(d);
    const entry = byDate.get(key);
    return {
      date: key,
      dayNum: d.getDate(),
      weekday: WEEKDAYS_SUN[i],
      isToday: key === todayKey,
      isFuture: d > today,
      mood: entry?.mood ?? null,
      hasJournal: Boolean(entry?.journal?.trim()),
      active: Boolean(entry?.mood || entry?.activityId || entry?.journal?.trim()),
    };
  });
}

function buildStreakBarEdges(days: { active: boolean }[], idx: number) {
  const cur = days[idx]?.active;
  if (!cur) return { left: false, right: false };
  const prev = idx > 0 ? days[idx - 1].active : false;
  const next = idx < days.length - 1 ? days[idx + 1].active : false;
  return { left: prev, right: next };
}

export function CompactStreakStrip({
  checkIns,
  streak,
  onExpand,
  darkCard = false,
}: {
  checkIns: CheckInEntry[];
  streak: number;
  onExpand: () => void;
  darkCard?: boolean;
}) {
  const { palette } = useTheme();
  const { t } = useI18n();
  const week = useMemo(() => currentSundayWeek(checkIns), [checkIns]);
  const textCol = darkCard ? palette.anchorText : palette.ink;
  const mutedCol = darkCard ? palette.anchorMuted : palette.muted;

  return (
    <View style={{ gap: 12 }}>
      <View style={s.headerRow}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <GlowingFireball active={streak > 0} size={26} variant={1} />
          <Text style={[s.streakText, { color: textCol }]}>
            {streak > 0
              ? `${streak} ${t.dayStreakExcl}`
              : t.startYourStreak}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Expand streak calendar to months and years"
          onPress={onExpand}
          style={[
            s.expandBtn,
            {
              backgroundColor: darkCard ? "#3A2F26" : palette.canvas,
              borderColor: darkCard ? "#5A493A" : palette.border,
            },
          ]}
        >
          <Icon name="calendar" size={14} color={darkCard ? palette.amber : palette.ink} />
          <Icon name="maximize-2" size={12} color={mutedCol} />
        </Pressable>
      </View>

      <View style={s.weekRow}>
        {week.map((day, i) => {
          const edges = buildStreakBarEdges(week, i);
          const m = moods.find((x) => x.id === day.mood);
          return (
            <View key={day.date} style={s.weekCol}>
              <Text
                style={[
                  s.weekdayLabel,
                  {
                    color: day.isToday
                      ? "#FFAA33"
                      : mutedCol,
                  },
                ]}
              >
                {t.weekdays[i]}
              </Text>
              <View style={s.pillCellWrap}>
                {day.active && (
                  <View
                    style={[
                      s.connectorBar,
                      {
                        backgroundColor: "#FF8424",
                        left: edges.left ? 0 : 4,
                        right: edges.right ? 0 : 4,
                        borderTopLeftRadius: edges.left ? 0 : 999,
                        borderBottomLeftRadius: edges.left ? 0 : 999,
                        borderTopRightRadius: edges.right ? 0 : 999,
                        borderBottomRightRadius: edges.right ? 0 : 999,
                        borderColor: "#FFD44A",
                        borderTopWidth: 1.5,
                        borderBottomWidth: 1.5,
                        borderLeftWidth: edges.left ? 0 : 1.5,
                        borderRightWidth: edges.right ? 0 : 1.5,
                      },
                    ]}
                  />
                )}
                <View
                  style={[
                    s.dayCircle,
                    day.active
                      ? {
                          backgroundColor: day.isToday ? "#FFAF2E" : "transparent",
                          borderColor: day.isToday ? "#FFFFFF" : "transparent",
                          borderWidth: day.isToday ? 2 : 0,
                        }
                      : {
                          backgroundColor: darkCard ? "#2C231C" : palette.canvas,
                          borderColor: day.isToday
                            ? "#FFAA33"
                            : darkCard
                              ? "#57483B"
                              : palette.border,
                          borderWidth: day.isToday ? 1.5 : 1,
                        },
                  ]}
                >
                  {day.active && m && !day.isToday ? (
                    <MoodIconSvg mood={m.id} size={14} />
                  ) : (
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: day.active || day.isToday ? "800" : "600",
                        color: day.active
                          ? "#2A1506"
                          : day.isFuture
                            ? mutedCol
                            : textCol,
                        opacity: !day.active && day.isFuture ? 0.45 : 1,
                      }}
                    >
                      {day.dayNum}
                    </Text>
                  )}
                </View>
              </View>
              {day.hasJournal && (
                <View style={[s.journalPip, { backgroundColor: palette.terracotta }]} />
              )}
            </View>
          );
        })}
      </View>
    </View>
  );
}

export function StreakCalendarModal({
  visible,
  onClose,
  checkIns,
  streak,
}: {
  visible: boolean;
  onClose: () => void;
  checkIns: CheckInEntry[];
  streak: number;
}) {
  const { palette, isDark } = useTheme();
  const { t } = useI18n();
  const today = new Date();
  const todayKey = localDateKey(today);
  const [cursor, setCursor] = useState({
    year: today.getFullYear(),
    month: today.getMonth(),
  });
  const [selectedKey, setSelectedKey] = useState<string | null>(todayKey);

  const byDate = useMemo(
    () => new Map(checkIns.map((e) => [e.date, e])),
    [checkIns],
  );

  const rows = useMemo(() => {
    const now = new Date();
    const first = new Date(cursor.year, cursor.month, 1);
    const totalDays = new Date(cursor.year, cursor.month + 1, 0).getDate();
    const offset = first.getDay();
    const cells: ({
      key: string;
      dayNum: number;
      active: boolean;
      isToday: boolean;
      isFuture: boolean;
      entry?: CheckInEntry;
    } | null)[] = [];
    for (let i = 0; i < offset; i++) cells.push(null);
    for (let d = 1; d <= totalDays; d++) {
      const dt = new Date(cursor.year, cursor.month, d);
      const key = localDateKey(dt);
      const entry = byDate.get(key);
      cells.push({
        key,
        dayNum: d,
        active: Boolean(entry?.mood || entry?.activityId || entry?.journal?.trim()),
        isToday: key === todayKey,
        isFuture: dt > now,
        entry,
      });
    }
    while (cells.length % 7 !== 0) cells.push(null);
    const weeks = [];
    for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
    return weeks;
  }, [cursor, byDate, todayKey]);

  const selectedEntry = selectedKey ? byDate.get(selectedKey) : undefined;
  const selectedMood = moods.find((m) => m.id === selectedEntry?.mood);

  const shiftMonth = (delta: number) => {
    setCursor((prev) => {
      const d = new Date(prev.year, prev.month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  };
  const shiftYear = (delta: number) => {
    setCursor((prev) => ({ year: prev.year + delta, month: prev.month }));
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={s.backdrop}>
        <View
          style={[
            s.modalCard,
            { backgroundColor: palette.card, borderColor: palette.border },
          ]}
        >
          {/* Warm Duolingo-inspired Streak Hero Banner */}
          <View style={s.streakBanner}>
            <View style={{ flex: 1 }}>
              <Text style={s.bannerNum}>{streak}</Text>
              <Text style={s.bannerSub}>{t.dayStreakExcl}</Text>
            </View>
            <GlowingFireball active={streak > 0} size={58} variant={2} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close calendar"
              onPress={onClose}
              style={s.bannerClose}
            >
              <Icon name="x" size={19} color="#FFFBF0" />
            </Pressable>
          </View>

          <View style={s.navRow}>
            <Pressable
              onPress={() => shiftYear(-1)}
              style={[s.navPill, { borderColor: palette.border }]}
            >
              <Text style={{ fontSize: 11, fontWeight: "700", color: palette.muted }}>
                « {cursor.year - 1}
              </Text>
            </Pressable>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <Pressable accessibilityLabel="Previous month" onPress={() => shiftMonth(-1)} style={{ padding: 6 }}>
                <Icon name="chevron-left" size={18} color={palette.ink} />
              </Pressable>
              <Text style={{ fontFamily: serif, fontSize: 17, fontWeight: "700", color: palette.ink }}>
                {MONTH_NAMES[cursor.month]} {cursor.year}
              </Text>
              <Pressable accessibilityLabel="Next month" onPress={() => shiftMonth(1)} style={{ padding: 6 }}>
                <Icon name="chevron-right" size={18} color={palette.ink} />
              </Pressable>
            </View>
            <Pressable
              onPress={() => shiftYear(1)}
              style={[s.navPill, { borderColor: palette.border }]}
            >
              <Text style={{ fontSize: 11, fontWeight: "700", color: palette.muted }}>
                {cursor.year + 1} »
              </Text>
            </Pressable>
          </View>

          <View style={s.weekRow}>
            {t.weekdays.map((d, idx) => (
              <Text
                key={`${d}-${idx}`}
                style={[s.weekdayLabel, { flex: 1, textAlign: "center", color: palette.muted }]}
              >
                {d}
              </Text>
            ))}
          </View>

          <View style={{ gap: 6 }}>
            {rows.map((week, wIdx) => (
              <View key={wIdx} style={s.weekRow}>
                {week.map((cell, cIdx) => {
                  if (!cell) return <View key={`e-${cIdx}`} style={{ flex: 1, height: 38 }} />;
                  const prevActive = cIdx > 0 && Boolean(week[cIdx - 1]?.active);
                  const nextActive = cIdx < 6 && Boolean(week[cIdx + 1]?.active);
                  const isSelected = selectedKey === cell.key;
                  return (
                    <Pressable
                      key={cell.key}
                      onPress={() => setSelectedKey(cell.key)}
                      style={s.pillCellWrap}
                    >
                      {cell.active && (
                        <View
                          style={[
                            s.connectorBar,
                            {
                              height: 34,
                              backgroundColor: isDark ? "#FF8424" : "#FF922B",
                              left: prevActive ? 0 : 3,
                              right: nextActive ? 0 : 3,
                              borderTopLeftRadius: prevActive ? 0 : 999,
                              borderBottomLeftRadius: prevActive ? 0 : 999,
                              borderTopRightRadius: nextActive ? 0 : 999,
                              borderBottomRightRadius: nextActive ? 0 : 999,
                              borderColor: "#FFD44A",
                              borderTopWidth: 2,
                              borderBottomWidth: 2,
                              borderLeftWidth: prevActive ? 0 : 2,
                              borderRightWidth: nextActive ? 0 : 2,
                            },
                          ]}
                        />
                      )}
                      <View
                        style={[
                          s.calDayCircle,
                          cell.active
                            ? { backgroundColor: isSelected ? "#FFE27B" : "transparent" }
                            : isSelected
                              ? { backgroundColor: palette.sageMist }
                              : undefined,
                          cell.isToday && !cell.active && {
                            borderWidth: 1.5,
                            borderColor: "#FFAA33",
                          },
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: 13,
                            fontWeight: cell.active || cell.isToday ? "800" : "500",
                            color: cell.active
                              ? "#2B180B"
                              : cell.isFuture
                                ? palette.muted
                                : palette.ink,
                            opacity: cell.isFuture && !cell.active ? 0.45 : 1,
                          }}
                        >
                          {cell.dayNum}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            ))}
          </View>

          {selectedKey && (
            <View
              style={[
                s.detailBox,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              <Text style={{ fontSize: 12, fontWeight: "700", color: palette.terracotta }}>
                {selectedKey}
              </Text>
              <Text style={{ fontSize: 13, color: palette.ink }}>
                {selectedMood
                  ? `Mood: ${selectedMood.label}`
                  : selectedEntry?.activityId
                    ? "Completed an activity"
                    : "No check-in logged on this day."}
              </Text>
              {!!selectedEntry?.journal && (
                <Text style={{ fontSize: 12, color: palette.muted, lineHeight: 18 }}>
                  “{selectedEntry.journal}”
                </Text>
              )}
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  streakText: { fontSize: 15, fontWeight: "800" },
  expandBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  weekRow: { flexDirection: "row", alignItems: "center" },
  weekCol: { flex: 1, alignItems: "center", gap: 6 },
  weekdayLabel: { fontSize: 11, fontWeight: "700" },
  pillCellWrap: {
    flex: 1,
    width: "100%",
    height: 36,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  connectorBar: {
    position: "absolute",
    height: 32,
  },
  dayCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 2,
  },
  calDayCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 2,
  },
  journalPip: { width: 5, height: 5, borderRadius: 3 },
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.68)",
    justifyContent: "center",
    padding: 18,
  },
  modalCard: {
    borderWidth: 1,
    borderRadius: 24,
    padding: 18,
    gap: 14,
    width: "100%",
    maxWidth: 460,
    alignSelf: "center",
    overflow: "hidden",
  },
  streakBanner: {
    margin: -18,
    marginBottom: 4,
    paddingHorizontal: 22,
    paddingVertical: 20,
    backgroundColor: "#C87000",
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  bannerNum: {
    fontSize: 42,
    lineHeight: 46,
    fontWeight: "800",
    color: "#FFFFFF",
    fontVariant: ["tabular-nums"],
  },
  bannerSub: {
    fontSize: 18,
    fontWeight: "700",
    color: "#FFF4D2",
  },
  bannerClose: {
    position: "absolute",
    top: 12,
    right: 12,
    padding: 8,
    borderRadius: 999,
    backgroundColor: "rgba(0,0,0,0.22)",
  },
  navRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 6,
  },
  navPill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  detailBox: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    gap: 4,
  },
});
