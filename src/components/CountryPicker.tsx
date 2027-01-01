import React, { useMemo, useState } from "react";
import {
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { countries } from "../../shared/countries.mjs";
import { useTheme } from "../theme";
import { Icon, serif } from "../ui";

export type CountryOption = (typeof countries)[number];

export function CountryPickerButton({
  selected,
  onSelect,
}: {
  selected: CountryOption;
  onSelect: (next: CountryOption) => void;
}) {
  const { palette } = useTheme();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return countries;
    return countries.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.dial.includes(q) ||
        c.code.toLowerCase().includes(q),
    );
  }, [query]);

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Country code ${selected.name} ${selected.dial}`}
        onPress={() => setOpen(true)}
        style={[
          s.trigger,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        <Text style={{ fontSize: 18 }}>{selected.flag}</Text>
        <Text style={{ fontSize: 13, fontWeight: "700", color: palette.ink }}>
          {selected.dial}
        </Text>
        <Icon name="chevron-down" size={14} color={palette.muted} />
      </Pressable>

      <Modal
        visible={open}
        transparent
        animationType="fade"
        onRequestClose={() => setOpen(false)}
      >
        <View style={s.backdrop}>
          <View
            style={[
              s.sheet,
              { backgroundColor: palette.card, borderColor: palette.border },
            ]}
          >
            <View style={s.sheetHeader}>
              <Text style={[s.sheetTitle, { color: palette.ink }]}>
                Select country code
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close country picker"
                onPress={() => setOpen(false)}
                style={s.closeBtn}
              >
                <Icon name="x" size={18} color={palette.ink} />
              </Pressable>
            </View>
            <TextInput
              placeholder="Search country or dial code (+91, US…)"
              placeholderTextColor={palette.muted}
              value={query}
              onChangeText={setQuery}
              style={[
                s.search,
                {
                  backgroundColor: palette.surface,
                  borderColor: palette.border,
                  color: palette.ink,
                },
              ]}
            />
            <FlatList
              data={filtered}
              keyExtractor={(item) => item.code}
              style={{ maxHeight: 340 }}
              renderItem={({ item }) => {
                const active = item.code === selected.code;
                return (
                  <Pressable
                    onPress={() => {
                      onSelect(item);
                      setOpen(false);
                      setQuery("");
                    }}
                    style={[
                      s.row,
                      {
                        backgroundColor: active
                          ? palette.sageMist
                          : "transparent",
                        borderBottomColor: palette.border,
                      },
                    ]}
                  >
                    <Text style={{ fontSize: 20 }}>{item.flag}</Text>
                    <Text
                      style={{
                        flex: 1,
                        fontSize: 14,
                        fontWeight: active ? "700" : "500",
                        color: palette.ink,
                      }}
                    >
                      {item.name}
                    </Text>
                    <Text
                      style={{
                        fontSize: 13,
                        fontWeight: "700",
                        color: palette.muted,
                      }}
                    >
                      {item.dial}
                    </Text>
                  </Pressable>
                );
              }}
            />
          </View>
        </View>
      </Modal>
    </>
  );
}

const s = StyleSheet.create({
  trigger: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1,
  },
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.62)",
    justifyContent: "center",
    padding: 20,
  },
  sheet: {
    borderWidth: 1,
    borderRadius: 24,
    padding: 18,
    gap: 12,
    maxWidth: 440,
    width: "100%",
    alignSelf: "center",
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  sheetTitle: { fontFamily: serif, fontSize: 20, fontWeight: "700" },
  closeBtn: { padding: 6 },
  search: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 11,
    paddingHorizontal: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});
