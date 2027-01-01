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
import { useTheme } from "../theme";
import { Icon, serif } from "../ui";

const WEEKDAYS_SUN = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/**
 * Chunky rounded white-outlined animated fireball inspired by Duolingo's
 * streak flame, with warm pulsing aura + gentle flicker wiggle.
 */
export function GlowingFireball({
  active,
  size = 24,
}: {
  active: boolean;
  size?: number;
}) {
  const [pulse] = useState(() => new Animated.Value(0));
  const [flicker] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!active) return;
    const pLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 950,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 950,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    const fLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(flicker, {
          toValue: 1,
          duration: 620,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(flicker, {
          toValue: -1,
          duration: 680,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(flicker, {
          toValue: 0,
          duration: 540,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
    );
    pLoop.start();
    fLoop.start();
    return () => {
      pLoop.stop();
      fLoop.stop();
    };
  }, [active, pulse, flicker]);

  const scaleY = active
    ? pulse.interpolate({ inputRange: [0, 1], outputRange: [0.97, 1.09] })
    : 1;
  const scaleX = active
    ? pulse.interpolate({ inputRange: [0, 1], outputRange: [1.03, 0.96] })
    : 1;
  const tilt = active
    ? flicker.interpolate({ inputRange: [-1, 1], outputRange: ["-4deg", "4deg"] })
    : "0deg";
  const auraOpacity = active
    ? pulse.interpolate({ inputRange: [0, 1], outputRange: [0.22, 0.55] })
    : 0;
  const auraScale = active
    ? pulse.interpolate({ inputRange: [0, 1], outputRange: [0.95, 1.32] })
    : 1;

  return (
    <View
      style={{
        width: size + 10,
        height: size + 10,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {active && (
        <Animated.View
          style={{
            position: "absolute",
            width: size + 4,
            height: size + 4,
            borderRadius: 999,
            backgroundColor: "#FF961F",
            opacity: auraOpacity,
            transform: [{ scale: auraScale }],
          }}
        />
      )}
      <Animated.View style={{ transform: [{ scaleX }, { scaleY }, { rotate: tilt }] }}>
        <Svg width={size} height={size} viewBox="0 0 36 36">
          <Defs>
            <LinearGradient id="duoOuterFlame" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0%" stopColor={active ? "#FF6B1A" : "#6F6459"} />
              <Stop offset="55%" stopColor={active ? "#FF9600" : "#7E7165"} />
              <Stop offset="100%" stopColor={active ? "#FFB800" : "#908377"} />
            </LinearGradient>
            <LinearGradient id="duoInnerFlame" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0%" stopColor={active ? "#FFF3A1" : "#B5A89B"} />
              <Stop offset="100%" stopColor={active ? "#FFD000" : "#9E9184"} />
            </LinearGradient>
          </Defs>
          {/* Crisp white sticker outline like Duolingo */}
          <Path
            d="M17.8 2.6C17.8 2.6 26.8 9.2 28.4 17.8C29.7 25.1 24.7 32.8 18 32.8C11.1 32.8 6.4 27.6 6.8 20.6C7 16.5 8.8 12.8 11.4 10.6C12 12.9 13.1 14 14.2 14.1C13.6 9.3 17.8 2.6 17.8 2.6Z"
            fill="url(#duoOuterFlame)"
            stroke={active ? "#FFFFFF" : "rgba(255,255,255,0.22)"}
            strokeWidth={active ? 2.4 : 1.2}
            strokeLinejoin="round"
          />
          {/* Inner glowing gold teardrop */}
          <Path
            d="M18 15.8C18 15.8 22.8 20.1 22.6 24.3C22.4 27.5 20.4 29.4 18 29.4C15.6 29.4 13.6 27.5 13.5 24.3C13.3 20.2 18 15.8 18 15.8Z"
            fill="url(#duoInnerFlame)"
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
  const week = useMemo(() => currentSundayWeek(checkIns), [checkIns]);
  const textCol = darkCard ? palette.anchorText : palette.ink;
  const mutedCol = darkCard ? palette.anchorMuted : palette.muted;

  return (
    <View style={{ gap: 12 }}>
      <View style={s.headerRow}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <GlowingFireball active={streak > 0} size={26} />
          <Text style={[s.streakText, { color: textCol }]}>
            {streak > 0
              ? `${streak} day streak!`
              : "Start your streak"}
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
                {day.weekday}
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
              <Text style={s.bannerSub}>day streak!</Text>
            </View>
            <GlowingFireball active={streak > 0} size={58} />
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
            {WEEKDAYS_SUN.map((d) => (
              <Text
                key={d}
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
