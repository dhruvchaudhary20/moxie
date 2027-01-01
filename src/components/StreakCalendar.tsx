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

/** Glowing animated fireball SVG (inspired by Duolingo streak flame). */
export function GlowingFireball({
  active,
  size = 24,
}: {
  active: boolean;
  size?: number;
}) {
  const [pulse] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!active) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 1100,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 1100,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [active, pulse]);

  const scale = active
    ? pulse.interpolate({ inputRange: [0, 1], outputRange: [0.95, 1.09] })
    : 1;
  const glowOpacity = active
    ? pulse.interpolate({ inputRange: [0, 1], outputRange: [0.28, 0.65] })
    : 0;

  return (
    <View style={{ width: size + 8, height: size + 8, alignItems: "center", justifyContent: "center" }}>
      {active && (
        <Animated.View
          style={{
            position: "absolute",
            width: size + 6,
            height: size + 6,
            borderRadius: 999,
            backgroundColor: "#FF8C32",
            opacity: glowOpacity,
            transform: [{ scale }],
          }}
        />
      )}
      <Animated.View style={{ transform: [{ scale }] }}>
        <Svg width={size} height={size} viewBox="0 0 32 32">
          <Defs>
            <LinearGradient id="moxieFlame" x1="0" y1="1" x2="0" y2="0">
              <Stop offset="0%" stopColor={active ? "#E25E30" : "#6D6257"} />
              <Stop offset="55%" stopColor={active ? "#FF9233" : "#7F7265"} />
              <Stop offset="100%" stopColor={active ? "#FFD35C" : "#968879"} />
            </LinearGradient>
          </Defs>
          <Path
            d="M16 3C16 3 25 10.5 25 19.2C25 24.7 20.9 29 16 29C11.1 29 7 24.7 7 19.2C7 15.2 9.2 12.1 10.8 10.2C10.9 12.6 12.3 13.7 13.4 13.9C12.8 9.2 16 3 16 3Z"
            fill="url(#moxieFlame)"
          />
          <Path
            d="M16 14.5C16 14.5 20 18 20 21.8C20 24.3 18.2 26.2 16 26.2C13.8 26.2 12 24.3 12 21.8C12 19.3 16 14.5 16 14.5Z"
            fill={active ? "#FFE88A" : "#A6998C"}
          />
        </Svg>
      </Animated.View>
    </View>
  );
}

/**
 * Computes Sunday-start week strip (7 cells for current week Su -> Sa)
 * with continuous streak pill connectors.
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
      active: Boolean(entry?.mood || entry?.activityId || entry?.journal),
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
          <GlowingFireball active={streak > 0} size={22} />
          <Text style={[s.streakText, { color: textCol }]}>
            {streak > 0 ? `${streak} day streak` : "Start your streak"}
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
                  { color: day.isToday ? (darkCard ? palette.amber : palette.terracotta) : mutedCol },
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
                        backgroundColor: "#F08338",
                        left: edges.left ? 0 : 4,
                        right: edges.right ? 0 : 4,
                        borderTopLeftRadius: edges.left ? 0 : 999,
                        borderBottomLeftRadius: edges.left ? 0 : 999,
                        borderTopRightRadius: edges.right ? 0 : 999,
                        borderBottomRightRadius: edges.right ? 0 : 999,
                      },
                    ]}
                  />
                )}
                <View
                  style={[
                    s.dayCircle,
                    day.active
                      ? {
                          backgroundColor: "#FFAD4A",
                          borderColor: "#FFF2C2",
                          borderWidth: day.isToday ? 2 : 0,
                        }
                      : {
                          backgroundColor: darkCard ? "#2C231C" : palette.canvas,
                          borderColor: day.isToday
                            ? darkCard
                              ? palette.amber
                              : palette.terracotta
                            : darkCard
                              ? "#57483B"
                              : palette.border,
                          borderWidth: 1,
                        },
                  ]}
                >
                  {m ? (
                    <MoodIconSvg mood={m.id} size={14} />
                  ) : day.active ? (
                    <GlowingFireball active size={14} />
                  ) : (
                    <Text
                      style={{
                        fontSize: 11,
                        fontWeight: "600",
                        color: day.isFuture ? mutedCol : textCol,
                        opacity: day.isFuture ? 0.45 : 0.75,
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
    const offset = first.getDay(); // 0 = Sunday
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
        active: Boolean(entry?.mood || entry?.activityId || entry?.journal),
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
          <View style={s.headerRow}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <GlowingFireball active={streak > 0} size={32} />
              <View>
                <Text style={[s.modalTitle, { color: palette.ink }]}>
                  {streak > 0 ? `${streak} day streak!` : "Streak Calendar"}
                </Text>
                <Text style={{ fontSize: 12, color: palette.muted }}>
                  Browse months &amp; years
                </Text>
              </View>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close calendar"
              onPress={onClose}
              style={{ padding: 6 }}
            >
              <Icon name="x" size={20} color={palette.ink} />
            </Pressable>
          </View>

          {/* Year + Month controls */}
          <View style={s.navRow}>
            <Pressable onPress={() => shiftYear(-1)} style={[s.navPill, { borderColor: palette.border }]}>
              <Text style={{ fontSize: 11, fontWeight: "700", color: palette.muted }}>« {cursor.year - 1}</Text>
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
            <Pressable onPress={() => shiftYear(1)} style={[s.navPill, { borderColor: palette.border }]}>
              <Text style={{ fontSize: 11, fontWeight: "700", color: palette.muted }}>{cursor.year + 1} »</Text>
            </Pressable>
          </View>

          <View style={s.weekRow}>
            {WEEKDAYS_SUN.map((d) => (
              <Text key={d} style={[s.weekdayLabel, { flex: 1, textAlign: "center", color: palette.muted }]}>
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
                              height: 32,
                              backgroundColor: isDark ? "#E0752D" : "#F18C3D",
                              left: prevActive ? 0 : 3,
                              right: nextActive ? 0 : 3,
                              borderTopLeftRadius: prevActive ? 0 : 999,
                              borderBottomLeftRadius: prevActive ? 0 : 999,
                              borderTopRightRadius: nextActive ? 0 : 999,
                              borderBottomRightRadius: nextActive ? 0 : 999,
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
                          cell.isToday && { borderWidth: 2, borderColor: "#FFE89A" },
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
  streakText: { fontSize: 14, fontWeight: "700" },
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
    height: 30,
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
    padding: 20,
    gap: 16,
    width: "100%",
    maxWidth: 460,
    alignSelf: "center",
  },
  modalTitle: { fontFamily: serif, fontSize: 22, fontWeight: "700" },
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
