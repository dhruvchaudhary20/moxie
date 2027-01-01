import React from "react";
import { Image, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Circle, Path } from "react-native-svg";
import { useTheme } from "../theme";

export const AVATAR_PRESETS = [
  { id: "preset:sage", label: "Leaf", bg: "#DCE2C1", fg: "#5C683B" },
  { id: "preset:sun", label: "Sun", bg: "#F8E6B3", fg: "#B9721B" },
  { id: "preset:moon", label: "Moon", bg: "#2E323C", fg: "#F5E29C" },
  { id: "preset:clay", label: "Bloom", bg: "#F2D7CD", fg: "#A34F37" },
  { id: "preset:wave", label: "Calm", bg: "#D4E1E3", fg: "#466E78" },
  { id: "preset:plum", label: "Dusk", bg: "#E7DCE6", fg: "#72526B" },
] as const;

// Harmonious close-analogous gradients (subtle shift within one hue family)
// paired with balanced high-contrast foreground text colors.
const INITIAL_GRADIENTS: readonly {
  colors: readonly [string, string];
  fg: string;
}[] = [
  { colors: ["#1E263B", "#303D59"], fg: "#DCE3EF" },
  { colors: ["#4A3528", "#624837"], fg: "#F8EBCE" },
  { colors: ["#5E6E3F", "#768752"], fg: "#FBF7E4" },
  { colors: ["#9E4E3B", "#B9644E"], fg: "#FFF4E8" },
  { colors: ["#3C566C", "#526F88"], fg: "#EDF4FA" },
  { colors: ["#5E4158", "#77556F"], fg: "#F8ECF5" },
  { colors: ["#E6D3A2", "#F1E1B8"], fg: "#4A3420" },
  { colors: ["#CBD7E5", "#DEE7F2"], fg: "#1E2D42" },
  { colors: ["#DDD0BA", "#EAE0CD"], fg: "#3F2F21" },
  { colors: ["#C5D6C0", "#D7E5D3"], fg: "#283B25" },
];

function pickAvatarPalette(name: string) {
  let hash = 0;
  const src = (name || "M").trim().toLowerCase();
  for (let i = 0; i < src.length; i++) {
    hash = (hash * 31 + src.charCodeAt(i)) >>> 0;
  }
  return INITIAL_GRADIENTS[hash % INITIAL_GRADIENTS.length];
}

export function AvatarView({
  name,
  avatarUrl,
  size = 44,
}: {
  name: string;
  avatarUrl?: string | null;
  size?: number;
}) {
  const { palette } = useTheme();
  const initial = ((name || "M").trim()[0] || "M").toUpperCase();

  if (
    avatarUrl &&
    (avatarUrl.startsWith("data:image/") || avatarUrl.startsWith("https://"))
  ) {
    return (
      <Image
        source={{ uri: avatarUrl }}
        accessibilityLabel={`${name} avatar`}
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          borderWidth: 1,
          borderColor: palette.border,
        }}
      />
    );
  }

  const preset = AVATAR_PRESETS.find((p) => p.id === avatarUrl);
  if (preset) {
    return (
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: preset.bg,
          borderWidth: 1,
          borderColor: palette.border,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Svg width={size * 0.62} height={size * 0.62} viewBox="0 0 24 24">
          {preset.id === "preset:sage" && (
            <Path
              d="M19 5C12 5 6 9 6 17c8 0 13-5 13-12ZM6 17c2-4 5-7 9-9"
              stroke={preset.fg}
              strokeWidth={2}
              strokeLinecap="round"
              fill="none"
            />
          )}
          {preset.id === "preset:sun" && (
            <>
              <Circle cx="12" cy="12" r="4.5" fill={preset.fg} />
              <Path
                d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M18.4 5.6l-1.8 1.8M7.4 16.6l-1.8 1.8"
                stroke={preset.fg}
                strokeWidth={2}
                strokeLinecap="round"
              />
            </>
          )}
          {preset.id === "preset:moon" && (
            <Path
              d="M18.5 14.5A7 7 0 0 1 9.5 5.5a7 7 0 1 0 9 9Z"
              fill={preset.fg}
            />
          )}
          {preset.id === "preset:clay" && (
            <>
              <Circle cx="12" cy="12" r="6" fill={preset.fg} opacity={0.28} />
              <Circle cx="12" cy="12" r="3.4" fill={preset.fg} />
            </>
          )}
          {preset.id === "preset:wave" && (
            <Path
              d="M3 13c2.5-3 5-3 7.5 0s5 3 7.5 0 2.5-1.5 3-1"
              stroke={preset.fg}
              strokeWidth={2.2}
              strokeLinecap="round"
              fill="none"
            />
          )}
          {preset.id === "preset:plum" && (
            <Path
              d="M12 4l2.1 5.9L20 12l-5.9 2.1L12 20l-2.1-5.9L4 12l5.9-2.1Z"
              fill={preset.fg}
            />
          )}
        </Svg>
      </View>
    );
  }

  const grad = pickAvatarPalette(name);
  return (
    <LinearGradient
      colors={[grad.colors[0], grad.colors[1]]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Text
        style={{
          fontSize: Math.max(12, Math.round(size * 0.44)),
          fontWeight: "700",
          color: grad.fg,
        }}
      >
        {initial}
      </Text>
    </LinearGradient>
  );
}
