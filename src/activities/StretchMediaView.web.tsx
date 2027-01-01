import React, { useMemo, useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { Asset } from "expo-asset";
import { ActivityArtSvg } from "../artwork";
import { useTheme } from "../theme";
import { Icon } from "../ui";
import { hasMediaSource, type StretchMediaAsset } from "./stretchMedia";

function resolveWebUri(source: unknown): string | undefined {
  if (!hasMediaSource(source)) return undefined;
  if (typeof source === "string") return source;
  if (typeof source === "number") return Asset.fromModule(source).uri;
  if (source && typeof source === "object") {
    const obj = source as { uri?: string; default?: string };
    return obj.uri ?? obj.default;
  }
  return undefined;
}

export function StretchMediaView({
  item,
}: {
  item: StretchMediaAsset;
  playing: boolean;
}) {
  const { palette } = useTheme();
  const [viewMode, setViewMode] = useState<"video" | "guide">("video");
  const [failedKeys, setFailedKeys] = useState<Record<string, boolean>>({});

  const videoUri = useMemo(() => resolveWebUri(item.video), [item.video]);
  const posterUri = useMemo(() => resolveWebUri(item.guide), [item.guide]);

  const videoFailed = Boolean(failedKeys[`v:${item.key}`]) || !videoUri;
  const guideFailed =
    Boolean(failedKeys[`g:${item.key}`]) || !hasMediaSource(item.guide);

  const markFailed = (slot: "v" | "g") =>
    setFailedKeys((prev) => ({ ...prev, [`${slot}:${item.key}`]: true }));

  const showFallback =
    (viewMode === "video" && videoFailed) ||
    (viewMode === "guide" && guideFailed);

  return (
    <View style={s.wrap}>
      <View
        style={[
          s.frame,
          { backgroundColor: "#EFE8CE", borderColor: palette.border },
        ]}
      >
        {showFallback ? (
          <View style={s.fallback}>
            <ActivityArtSvg id="stretch" size={90} />
            <Text style={[s.fallbackText, { color: "#4E3A2D" }]}>
              {item.title} preview is temporarily unavailable
            </Text>
          </View>
        ) : viewMode === "video" ? (
          <video
            key={videoUri}
            src={videoUri}
            poster={posterUri}
            autoPlay
            loop
            muted
            playsInline
            onError={() => markFailed("v")}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "contain",
              display: "block",
              backgroundColor: "#EFE8CE",
            }}
          />
        ) : hasMediaSource(item.guide) ? (
          <Image
            accessibilityLabel={`${item.title} step-by-step posture guide`}
            source={item.guide}
            style={{ width: "100%", height: "100%" }}
            resizeMode="contain"
            onError={() => markFailed("g")}
          />
        ) : null}
      </View>

      <View
        style={[
          s.switcher,
          { backgroundColor: palette.card, borderColor: palette.border },
        ]}
      >
        {(["video", "guide"] as const).map((mode) => {
          const active = viewMode === mode;
          return (
            <Pressable
              key={mode}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => setViewMode(mode)}
              style={[
                s.switchBtn,
                active && { backgroundColor: palette.amber },
              ]}
            >
              <Icon
                name={mode === "video" ? "play-circle" : "image"}
                size={13}
                color={active ? "#2B2118" : palette.muted}
              />
              <Text
                style={[
                  s.switchText,
                  { color: active ? "#2B2118" : palette.ink },
                ]}
              >
                {mode === "video" ? "Animation" : "4-Step Guide"}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { width: "100%", gap: 10 },
  frame: {
    width: "100%",
    aspectRatio: 16 / 10,
    borderRadius: 18,
    overflow: "hidden",
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  fallback: {
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    padding: 18,
  },
  fallbackText: { fontSize: 12, fontWeight: "600", textAlign: "center" },
  switcher: {
    flexDirection: "row",
    padding: 4,
    borderRadius: 999,
    borderWidth: 1,
    gap: 4,
    alignSelf: "center",
  },
  switchBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
  },
  switchText: { fontSize: 12, fontWeight: "700" },
});
