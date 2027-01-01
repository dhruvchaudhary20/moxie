import React from "react";
import { Image, Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { useTheme } from "../theme";
import { Icon } from "../ui";
import type { CircleGuide } from "../services/api";

export function GuideMediaCard({ guide }: { guide: CircleGuide }) {
  const { palette } = useTheme();
  if (!guide.mediaUrl) return null;

  if (guide.kind === "image") {
    return (
      <View
        style={[
          s.frame,
          { backgroundColor: palette.canvas, borderColor: palette.border },
        ]}
      >
        <Image
          source={{ uri: guide.mediaUrl }}
          accessibilityLabel={guide.title}
          resizeMode="cover"
          style={s.img}
        />
      </View>
    );
  }

  if (guide.kind === "video") {
    return (
      <Pressable
        accessibilityRole="link"
        onPress={() => {
          if (guide.mediaUrl) void Linking.openURL(guide.mediaUrl).catch(() => {});
        }}
        style={[
          s.videoBanner,
          { backgroundColor: palette.anchorBg, borderColor: palette.border },
        ]}
      >
        <View style={[s.playCircle, { backgroundColor: palette.terracotta }]}>
          <Icon name="play" size={20} color="#FFFBF0" />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ fontSize: 13, fontWeight: "700", color: palette.anchorText }}>
            Guided Video Attached
          </Text>
          <Text style={{ fontSize: 11.5, color: palette.anchorMuted }} numberOfLines={1}>
            {guide.mediaUrl.startsWith("data:")
              ? "Uploaded exercise video clip"
              : guide.mediaUrl}
          </Text>
        </View>
        {guide.mediaUrl.startsWith("http") && (
          <Icon name="external-link" size={16} color={palette.amber} />
        )}
      </Pressable>
    );
  }

  return null;
}

const s = StyleSheet.create({
  frame: {
    borderWidth: 1,
    borderRadius: 16,
    overflow: "hidden",
    width: "100%",
    height: 220,
  },
  img: { width: "100%", height: "100%" },
  videoBanner: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  playCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
  },
});
