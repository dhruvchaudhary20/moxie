import React, { useMemo, useState } from "react";
import {
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useTheme } from "../theme";
import { Icon, serif } from "../ui";

const MONTHS = [
  { value: "01", label: "Jan" },
  { value: "02", label: "Feb" },
  { value: "03", label: "Mar" },
  { value: "04", label: "Apr" },
  { value: "05", label: "May" },
  { value: "06", label: "Jun" },
  { value: "07", label: "Jul" },
  { value: "08", label: "Aug" },
  { value: "09", label: "Sep" },
  { value: "10", label: "Oct" },
  { value: "11", label: "Nov" },
  { value: "12", label: "Dec" },
];

type Part = "day" | "month" | "year" | null;

function daysInMonth(year: number, monthNum: number) {
  return new Date(year, monthNum, 0).getDate();
}

export function DobPicker({
  value,
  onChange,
  label = "Date of birth",
}: {
  value: string; // YYYY-MM-DD or ""
  onChange: (nextIso: string) => void;
  label?: string;
}) {
  const { palette } = useTheme();
  const [openPart, setOpenPart] = useState<Part>(null);

  const nowYear = new Date().getFullYear();
  const years = useMemo(
    () =>
      Array.from({ length: 88 }, (_, i) => String(nowYear - 13 - i)),
    [nowYear],
  );

  const isoParts = /^\d{4}-\d{2}-\d{2}$/.test(value) ? value.split("-") : null;
  const [draft, setDraft] = useState({ year: "", month: "", day: "" });
  const year = isoParts ? isoParts[0] : draft.year;
  const month = isoParts ? isoParts[1] : draft.month;
  const day = isoParts ? isoParts[2] : draft.day;

  const maxDay =
    year && month ? daysInMonth(Number(year), Number(month)) : 31;
  const days = useMemo(
    () =>
      Array.from({ length: maxDay }, (_, i) =>
        String(i + 1).padStart(2, "0"),
      ),
    [maxDay],
  );

  const commit = (nextD: string, nextM: string, nextY: string) => {
    let clampedD = nextD;
    if (nextY && nextM && nextD) {
      const limit = daysInMonth(Number(nextY), Number(nextM));
      if (Number(nextD) > limit) clampedD = String(limit).padStart(2, "0");
    }
    setDraft({ year: nextY, month: nextM, day: clampedD });
    if (nextY && nextM && clampedD) {
      onChange(`${nextY}-${nextM}-${clampedD}`);
    } else {
      onChange("");
    }
  };

  const monthLabel = MONTHS.find((m) => m.value === month)?.label || "Month";
  const agePreview = (() => {
    if (!year || !month || !day) return null;
    const today = new Date();
    let age = today.getFullYear() - Number(year);
    const md = today.getMonth() + 1 - Number(month);
    if (md < 0 || (md === 0 && today.getDate() < Number(day))) age--;
    return age >= 13 && age <= 120 ? age : null;
  })();

  const items =
    openPart === "day"
      ? days.map((d) => ({ value: d, label: d }))
      : openPart === "month"
        ? MONTHS.map((m) => ({ value: m.value, label: `${m.label} (${m.value})` }))
        : years.map((y) => ({ value: y, label: y }));

  return (
    <View style={{ gap: 6 }}>
      <View style={s.labelRow}>
        <Text style={{ fontSize: 12, fontWeight: "700", color: palette.ink }}>
          {label}
        </Text>
        {agePreview !== null && (
          <Text style={{ fontSize: 11.5, fontWeight: "700", color: palette.accent }}>
            Age {agePreview}
          </Text>
        )}
      </View>

      {/* Day · Month · Year dropdown triggers */}
      <View style={s.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Select day of birth"
          onPress={() => setOpenPart("day")}
          style={[
            s.pill,
            { flex: 0.9, backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <Text style={{ fontSize: 14, color: day ? palette.ink : palette.muted, fontWeight: day ? "600" : "400" }}>
            {day || "Day"}
          </Text>
          <Icon name="chevron-down" size={14} color={palette.muted} />
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Select month of birth"
          onPress={() => setOpenPart("month")}
          style={[
            s.pill,
            { flex: 1.15, backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <Text style={{ fontSize: 14, color: month ? palette.ink : palette.muted, fontWeight: month ? "600" : "400" }}>
            {monthLabel}
          </Text>
          <Icon name="chevron-down" size={14} color={palette.muted} />
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Select year of birth"
          onPress={() => setOpenPart("year")}
          style={[
            s.pill,
            { flex: 1.1, backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <Text style={{ fontSize: 14, color: year ? palette.ink : palette.muted, fontWeight: year ? "600" : "400" }}>
            {year || "Year"}
          </Text>
          <Icon name="chevron-down" size={14} color={palette.muted} />
        </Pressable>
      </View>

      <Modal
        visible={openPart !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setOpenPart(null)}
      >
        <View style={s.backdrop}>
          <View
            style={[
              s.sheet,
              { backgroundColor: palette.card, borderColor: palette.border },
            ]}
          >
            <View style={s.sheetHeader}>
              <Text style={[s.title, { color: palette.ink }]}>
                Choose {openPart === "day" ? "Day" : openPart === "month" ? "Month" : "Year"}
              </Text>
              <Pressable onPress={() => setOpenPart(null)} style={{ padding: 6 }}>
                <Icon name="x" size={19} color={palette.ink} />
              </Pressable>
            </View>
            <FlatList
              data={items}
              keyExtractor={(i) => i.value}
              style={{ maxHeight: 320 }}
              renderItem={({ item }) => {
                const active =
                  (openPart === "day" && item.value === day) ||
                  (openPart === "month" && item.value === month) ||
                  (openPart === "year" && item.value === year);
                return (
                  <Pressable
                    onPress={() => {
                      if (openPart === "day") commit(item.value, month, year);
                      else if (openPart === "month") commit(day, item.value, year);
                      else if (openPart === "year") commit(day, month, item.value);
                      setOpenPart(null);
                    }}
                    style={[
                      s.option,
                      {
                        backgroundColor: active ? palette.sageMist : "transparent",
                        borderBottomColor: palette.border,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 15,
                        fontWeight: active ? "700" : "500",
                        color: palette.ink,
                      }}
                    >
                      {item.label}
                    </Text>
                    {active && <Icon name="check" size={16} color={palette.accent} />}
                  </Pressable>
                );
              }}
            />
          </View>
        </View>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  labelRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  row: { flexDirection: "row", gap: 8 },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.65)",
    justifyContent: "center",
    padding: 20,
  },
  sheet: {
    borderWidth: 1,
    borderRadius: 24,
    padding: 18,
    gap: 10,
    maxWidth: 360,
    width: "100%",
    alignSelf: "center",
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  title: { fontFamily: serif, fontSize: 20, fontWeight: "700" },
  option: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});
