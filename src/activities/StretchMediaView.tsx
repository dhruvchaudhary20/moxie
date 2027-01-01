import React, { useEffect, useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { useVideoPlayer, VideoView } from "expo-video";
import { ActivityArtSvg } from "../artwork";
import { useTheme } from "../theme";
import { Icon } from "../ui";
import { hasMediaSource, type StretchMediaAsset } from "./stretchMedia";

function NativeVideo({ source, onError }: { source: number; onError: () => void }) {
  const player = useVideoPlayer(source, (p) => {
    p.loop = true;
    p.muted = true;
    p.play();
  });

  useEffect(() => {
    try {
      player.play();
    } catch {
      onError();
    }
  }, [player, onError]);

  return (
    <VideoView
      player={player}
      style={StyleSheet.absoluteFill}
      contentFit="contain"
      nativeControls={false}
    />
  );
}

export function StretchMediaView({
  item,
}: {
  item: StretchMediaAsset;
  playing: boolean;
}) {
  const { palette } = useTheme();
  const [viewMode, setViewMode] = useState<"video" | "guide">("video");
  const [videoFailed, setVideoFailed] = useState(false);
  const [guideFailed, setGuideFailed] = useState(false);

  const hasVideo = hasMediaSource(item.video) && !videoFailed;
  const hasGuide = hasMediaSource(item.guide) && !guideFailed;

  const showFallback =
    (viewMode === "video" && !hasVideo) ||
    (viewMode === "guide" && !hasGuide);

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
        ) : viewMode === "video" && typeof item.video === "number" ? (
          <NativeVideo
            key={item.key}
            source={item.video}
            onError={() => setVideoFailed(true)}
          />
        ) : hasMediaSource(item.guide) && !guideFailed ? (
          <Image
            accessibilityLabel={`${item.title} step-by-step posture guide`}
            source={item.guide}
            style={{ width: "100%", height: "100%" }}
            resizeMode="contain"
            onError={() => setGuideFailed(true)}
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
