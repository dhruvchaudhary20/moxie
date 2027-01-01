import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { api, type FaqItem } from "../services/api";
import { useTheme } from "../theme";
import { cardShadow, Icon } from "../ui";

export function FaqSearchView({
  token,
  onOpenCircleId,
}: {
  token: string;
  onOpenCircleId: (circleId: string) => void;
}) {
  const { palette } = useTheme();
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<FaqItem[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [selectedCat, setSelectedCat] = useState<string>("All");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setLoading(true);
      api<{ items: FaqItem[]; categories: string[] }>(
        `/api/faqs?q=${encodeURIComponent(query.trim())}`,
        { token, signal: controller.signal },
      )
        .then((res) => {
          if (controller.signal.aborted) return;
          setItems(res.items);
          setCategories(res.categories);
        })
        .catch(() => {})
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, 220);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, token]);

  const visible =
    selectedCat === "All"
      ? items
      : items.filter((i) => i.category === selectedCat);

  return (
    <View style={{ gap: 12 }}>
      <View
        style={[
          s.searchBox,
          { backgroundColor: palette.card, borderColor: palette.border },
        ]}
      >
        <Icon name="search" size={16} color={palette.muted} />
        <TextInput
          placeholder="Search issues or rephrase (e.g., “can’t sleep”, “exam stress”)…"
          placeholderTextColor={palette.muted}
          value={query}
          onChangeText={setQuery}
          style={[s.searchInput, { color: palette.ink }]}
        />
        {query.length > 0 && (
          <Pressable onPress={() => setQuery("")} style={{ padding: 4 }}>
            <Icon name="x" size={15} color={palette.muted} />
          </Pressable>
        )}
      </View>

      {categories.length > 0 && (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 7 }}>
          {["All", ...categories].map((cat) => {
            const active = selectedCat === cat;
            return (
              <Pressable
                key={cat}
                onPress={() => setSelectedCat(cat)}
                style={[
                  s.catChip,
                  {
                    backgroundColor: active ? palette.accent : palette.surface,
                    borderColor: active ? palette.accent : palette.border,
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: 11.5,
                    fontWeight: "700",
                    color: active ? "#FFFBF0" : palette.ink,
                  }}
                >
                  {cat}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}

      {loading && <ActivityIndicator color={palette.accent} />}

      {!loading && visible.length === 0 ? (
        <View
          style={[
            s.card,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <Text style={{ fontSize: 13, color: palette.muted }}>
            No matching FAQs or Guidance yet. Try a different keyword or browse a Circle.
          </Text>
        </View>
      ) : (
        visible.map((item) => (
          <Pressable
            key={item.id}
            onPress={() => onOpenCircleId(item.circleId)}
            style={[
              s.card,
              {
                backgroundColor: palette.surface,
                borderColor: item.pinned ? palette.accent : palette.border,
              },
            ]}
          >
            <View style={s.topRow}>
              <Text style={[s.catPill, { backgroundColor: palette.sageMist, color: palette.ink }]}>
                {item.category}
              </Text>
              <Text style={{ fontSize: 11, fontWeight: "700", color: palette.terracotta }}>
                {item.source === "qa" ? "Q&A" : item.kind.toUpperCase()}
              </Text>
            </View>
            <Text style={{ fontSize: 15, fontWeight: "700", color: palette.ink }}>
              {item.title}
            </Text>
            <Text style={{ fontSize: 13, color: palette.muted, lineHeight: 19 }} numberOfLines={4}>
              {item.body}
            </Text>
            <Text style={{ fontSize: 11.5, color: palette.accent, fontWeight: "600" }}>
              {item.circleTitle} · {item.authorName}
              {item.authorSpecialty ? ` (${item.authorSpecialty})` : ""} ↗
            </Text>
          </Pressable>
        ))
      )}
    </View>
  );
}

const s = StyleSheet.create({
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 13,
    paddingVertical: 10,
  },
  searchInput: { flex: 1, fontSize: 14, backgroundColor: "transparent" },
  catChip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  card: {
    borderWidth: 1,
    borderRadius: 18,
    padding: 15,
    gap: 8,
    ...cardShadow,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  catPill: {
    fontSize: 10.5,
    fontWeight: "700",
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    overflow: "hidden",
  },
});
