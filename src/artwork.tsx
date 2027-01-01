import React, { useEffect, useState } from "react";
import { Animated, Easing, View } from "react-native";
import Svg, {
  Circle,
  Defs,
  Ellipse,
  G,
  Line,
  LinearGradient,
  Path,
  Rect,
  Stop,
} from "react-native-svg";
import type { Mood } from "./domain";
import { useTheme } from "./theme";

export function DotGridTexture({
  width = 400,
  height = 240,
  opacity = 0.25,
}: {
  width?: number;
  height?: number;
  opacity?: number;
}) {
  const { palette } = useTheme();
  const dots: React.ReactNode[] = [];
  const step = 26;
  for (let y = 13; y < height; y += step) {
    for (let x = 13; x < width; x += step) {
      dots.push(
        <Circle
          key={`${x}-${y}`}
          cx={x}
          cy={y}
          r={1.1}
          fill={palette.ink}
          opacity={opacity}
        />,
      );
    }
  }
  return (
    <View
      pointerEvents="none"
      style={{
        position: "absolute",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        overflow: "hidden",
      }}
    >
      <Svg width="100%" height="100%" viewBox={`0 0 ${width} ${height}`}>
        {dots}
      </Svg>
    </View>
  );
}

export function HeroLandscapeSvg({ size = 210 }: { size?: number }) {
  const { palette, isDark } = useTheme();
  return (
    <Svg width={size} height={size * 0.86} viewBox="0 0 240 206">
      <Defs>
        <LinearGradient id="skyGrad" x1="0" y1="0" x2="0" y2="1">
          <Stop
            offset="0%"
            stopColor={isDark ? "#232F3B" : "#F8E8BE"}
            stopOpacity="0.95"
          />
          <Stop
            offset="100%"
            stopColor={isDark ? "#332820" : "#F5DED4"}
            stopOpacity="0.85"
          />
        </LinearGradient>
        <LinearGradient id="sunGrad" x1="0" y1="0" x2="1" y2="1">
          <Stop
            offset="0%"
            stopColor={isDark ? "#F5E2B8" : "#F4C25B"}
          />
          <Stop
            offset="100%"
            stopColor={isDark ? "#E4886A" : "#C8674B"}
          />
        </LinearGradient>
      </Defs>

      {/* Arch Window Frame */}
      <Path
        d="M 32 186 L 32 104 A 88 88 0 0 1 208 104 L 208 186 Z"
        fill="url(#skyGrad)"
        stroke={palette.border}
        strokeWidth="1.5"
      />
      {/* Delicate outer orbit arc */}
      <Path
        d="M 16 112 A 104 104 0 0 1 224 112"
        fill="none"
        stroke={palette.accent}
        strokeWidth="1"
        strokeDasharray="3 5"
        opacity="0.55"
      />

      {/* Celestial Body: Sun (light) or Crescent Moon + Stars (dark) */}
      {isDark ? (
        <G>
          <Circle cx="144" cy="78" r="24" fill="#F4E3B4" opacity="0.16" />
          <Path
            d="M 149 58 A 20 20 0 1 0 163 92 A 16 16 0 1 1 149 58 Z"
            fill="#F6E3B2"
          />
          <Circle cx="82" cy="64" r="2" fill="#F6E3B2" opacity="0.9" />
          <Circle cx="106" cy="48" r="1.4" fill="#F6E3B2" opacity="0.7" />
          <Circle cx="182" cy="66" r="1.8" fill="#E4886A" opacity="0.85" />
          <Circle cx="72" cy="96" r="1.3" fill="#87A6C0" opacity="0.8" />
          <Path
            d="M 118 76 L 120 71 L 122 76 L 127 78 L 122 80 L 120 85 L 118 80 L 113 78 Z"
            fill="#F6E3B2"
            opacity="0.85"
          />
        </G>
      ) : (
        <G>
          <Circle cx="120" cy="92" r="44" fill="#F4C25B" opacity="0.18" />
          <Circle cx="120" cy="92" r="30" fill="url(#sunGrad)" />
          <Line
            x1="120"
            y1="44"
            x2="120"
            y2="52"
            stroke="#CE9334"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <Line
            x1="82"
            y1="62"
            x2="88"
            y2="68"
            stroke="#CE9334"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <Line
            x1="158"
            y1="62"
            x2="152"
            y2="68"
            stroke="#CE9334"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </G>
      )}

      {/* Layered Hills */}
      <Path
        d="M 32 142 Q 86 108 136 136 T 208 128 L 208 186 L 32 186 Z"
        fill={isDark ? "#384336" : "#B9BF8E"}
      />
      <Path
        d="M 32 158 Q 78 138 128 156 T 208 148 L 208 186 L 32 186 Z"
        fill={isDark ? "#28352D" : "#7E834B"}
      />
      <Path
        d="M 32 170 Q 108 154 208 172 L 208 186 L 32 186 Z"
        fill={isDark ? "#1C241E" : "#3B5440"}
      />

      {/* Terracotta Winding Path */}
      <Path
        d="M 118 186 C 110 172, 134 164, 124 150 C 118 142, 132 138, 138 134"
        fill="none"
        stroke={isDark ? "#E4886A" : "#F5DED4"}
        strokeWidth="3.5"
        strokeLinecap="round"
        opacity="0.8"
      />

      {/* Minimalist Botanical Stems */}
      <Path
        d="M 54 186 C 50 158, 44 140, 38 124"
        fill="none"
        stroke={palette.ink}
        strokeWidth="1.4"
        strokeLinecap="round"
        opacity="0.55"
      />
      <Ellipse
        cx="46"
        cy="148"
        rx="7"
        ry="3.5"
        fill={palette.terracotta}
        opacity="0.85"
        transform="rotate(-35 46 148)"
      />
      <Ellipse
        cx="40"
        cy="132"
        rx="6"
        ry="3"
        fill={palette.amber}
        opacity="0.9"
        transform="rotate(-15 40 132)"
      />

      {/* Grounding Baseline */}
      <Line
        x1="20"
        y1="186"
        x2="220"
        y2="186"
        stroke={palette.border}
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </Svg>
  );
}

export function MoodIconSvg({
  mood,
  size = 20,
  color,
}: {
  mood: Mood;
  size?: number;
  color?: string;
}) {
  const { palette } = useTheme();
  const stroke = color ?? palette.ink;
  switch (mood) {
    case "happy":
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Circle cx="12" cy="12" r="4.5" fill={palette.amber} stroke={stroke} strokeWidth="1.5" />
          <Line x1="12" y1="2.5" x2="12" y2="5" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" />
          <Line x1="12" y1="19" x2="12" y2="21.5" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" />
          <Line x1="2.5" y1="12" x2="5" y2="12" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" />
          <Line x1="19" y1="12" x2="21.5" y2="12" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" />
          <Line x1="5.3" y1="5.3" x2="7.1" y2="7.1" stroke={stroke} strokeWidth="1.5" strokeLinecap="round" />
          <Line x1="16.9" y1="16.9" x2="18.7" y2="18.7" stroke={stroke} strokeWidth="1.5" strokeLinecap="round" />
          <Line x1="18.7" y1="5.3" x2="16.9" y2="7.1" stroke={stroke} strokeWidth="1.5" strokeLinecap="round" />
          <Line x1="7.1" y1="16.9" x2="5.3" y2="18.7" stroke={stroke} strokeWidth="1.5" strokeLinecap="round" />
        </Svg>
      );
    case "calm":
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path d="M 3 13 Q 7.5 8 12 13 T 21 13" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" />
          <Path d="M 5 17.5 Q 8.5 14.5 12 17.5 T 19 17.5" stroke={palette.accent} strokeWidth="1.8" strokeLinecap="round" />
          <Circle cx="12" cy="6.5" r="2.2" fill={palette.forest} opacity="0.8" />
        </Svg>
      );
    case "low":
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path
            d="M 6.5 15.5 H 17.5 A 3.5 3.5 0 0 0 18 8.6 A 5.2 5.2 0 0 0 8.2 7.2 A 4 4 0 0 0 6.5 15.5 Z"
            fill={palette.slateSoft}
            stroke={stroke}
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <Circle cx="9.5" cy="19.5" r="1.3" fill={palette.slate} />
          <Circle cx="14.5" cy="19.5" r="1.3" fill={palette.slate} />
        </Svg>
      );
    case "tense":
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path d="M 3 8 L 7 5 L 11 9 L 15 5 L 19 9 L 21 7" stroke={palette.terracotta} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          <Path d="M 3 13.5 L 7 10.5 L 11 14.5 L 15 10.5 L 19 14.5 L 21 12.5" stroke={stroke} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
          <Line x1="4" y1="19" x2="20" y2="19" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" opacity="0.6" />
        </Svg>
      );
    case "restless":
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path
            d="M 12 3 L 14.3 9.7 L 21 12 L 14.3 14.3 L 12 21 L 9.7 14.3 L 3 12 L 9.7 9.7 Z"
            fill={palette.plumSoft}
            stroke={palette.plum}
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <Circle cx="18.5" cy="5.5" r="1.5" fill={palette.amber} />
        </Svg>
      );
  }
}

export function ActivityArtSvg({
  id,
  size = 64,
}: {
  id: string;
  size?: number;
}) {
  const { palette } = useTheme();
  switch (id) {
    case "walk":
      return (
        <Svg width={size} height={size} viewBox="0 0 64 64" fill="none">
          <Circle cx="46" cy="18" r="7" fill={palette.amber} opacity="0.9" />
          <Path d="M 6 48 Q 22 30 38 42 T 58 34 L 58 56 L 6 56 Z" fill={palette.accent} opacity="0.5" />
          <Path d="M 28 56 C 24 44, 38 40, 34 28" stroke={palette.ink} strokeWidth="2.8" strokeLinecap="round" strokeDasharray="4 4" />
          <Path d="M 18 42 L 14 48 L 22 48 Z" fill={palette.forest} />
          <Path d="M 18 36 L 15 43 L 21 43 Z" fill={palette.forest} />
        </Svg>
      );
    case "breathe":
      return (
        <Svg width={size} height={size} viewBox="0 0 64 64" fill="none">
          <Circle cx="32" cy="32" r="24" stroke={palette.slate} strokeWidth="1.2" opacity="0.3" />
          <Circle cx="32" cy="32" r="17" stroke={palette.slate} strokeWidth="1.8" opacity="0.55" />
          <Circle cx="32" cy="32" r="10" fill={palette.slate} opacity="0.35" />
          <Circle cx="32" cy="32" r="4.5" fill={palette.slate} />
          <Path d="M 32 8 Q 38 18 32 28 Q 26 18 32 8 Z" fill={palette.amber} opacity="0.65" />
        </Svg>
      );
    case "doodle":
      return (
        <Svg width={size} height={size} viewBox="0 0 64 64" fill="none">
          <Path
            d="M 12 46 C 14 22, 34 14, 36 32 C 38 48, 52 38, 52 20"
            stroke={palette.terracotta}
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <Circle cx="52" cy="20" r="4" fill={palette.amber} />
          <Path d="M 12 52 L 26 52" stroke={palette.ink} strokeWidth="2" strokeLinecap="round" opacity="0.5" />
          <Path d="M 32 52 L 50 52" stroke={palette.accent} strokeWidth="2" strokeLinecap="round" opacity="0.6" />
        </Svg>
      );
    case "music":
      return (
        <Svg width={size} height={size} viewBox="0 0 64 64" fill="none">
          <Circle cx="28" cy="34" r="19" fill={palette.plum} opacity="0.22" stroke={palette.plum} strokeWidth="1.8" />
          <Circle cx="28" cy="34" r="11" stroke={palette.ink} strokeWidth="1" opacity="0.35" />
          <Circle cx="28" cy="34" r="5" fill={palette.plum} />
          <Path d="M 48 16 A 22 22 0 0 1 54 36" stroke={palette.terracotta} strokeWidth="2.2" strokeLinecap="round" />
          <Path d="M 44 21 A 15 15 0 0 1 48 35" stroke={palette.amber} strokeWidth="2.2" strokeLinecap="round" />
        </Svg>
      );
    case "stretch":
      return (
        <Svg width={size} height={size} viewBox="0 0 64 64" fill="none">
          <Circle cx="32" cy="18" r="5.5" fill={palette.amber} stroke={palette.ink} strokeWidth="1.6" />
          <Path d="M 16 26 Q 32 14 48 26" stroke={palette.terracotta} strokeWidth="3" strokeLinecap="round" />
          <Line x1="32" y1="24" x2="32" y2="42" stroke={palette.ink} strokeWidth="3" strokeLinecap="round" />
          <Path d="M 22 54 L 32 41 L 42 54" stroke={palette.ink} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
          <Path d="M 10 54 L 54 54" stroke={palette.accent} strokeWidth="2" strokeLinecap="round" opacity="0.6" />
        </Svg>
      );
    case "hello":
      return (
        <Svg width={size} height={size} viewBox="0 0 64 64" fill="none">
          <Rect x="10" y="18" width="44" height="30" rx="6" fill={palette.card} stroke={palette.ink} strokeWidth="1.8" />
          <Path d="M 11 20 L 32 36 L 53 20" stroke={palette.ink} strokeWidth="1.8" strokeLinejoin="round" />
          <Circle cx="32" cy="36" r="7" fill={palette.terracotta} />
          <Path d="M 32 39 C 28 36 28.5 33 30.5 33 C 31.5 33 32 34 32 34 C 32 34 32.5 33 33.5 33 C 35.5 33 36 36 32 39 Z" fill="#FFF7EC" />
        </Svg>
      );
    case "notice":
      return (
        <Svg width={size} height={size} viewBox="0 0 64 64" fill="none">
          <Path d="M 10 32 Q 32 14 54 32 Q 32 50 10 32 Z" fill={palette.sageMist} stroke={palette.ink} strokeWidth="1.8" />
          <Circle cx="32" cy="32" r="8" fill={palette.accent} opacity="0.85" />
          <Circle cx="32" cy="32" r="3" fill={palette.card} />
          <Circle cx="48" cy="16" r="2.5" fill={palette.amber} />
          <Circle cx="16" cy="48" r="2" fill={palette.terracotta} />
        </Svg>
      );
    case "write":
    default:
      return (
        <Svg width={size} height={size} viewBox="0 0 64 64" fill="none">
          <Rect x="14" y="10" width="32" height="44" rx="5" fill={palette.card} stroke={palette.ink} strokeWidth="1.8" />
          <Line x1="21" y1="22" x2="39" y2="22" stroke={palette.border} strokeWidth="2.2" strokeLinecap="round" />
          <Line x1="21" y1="30" x2="39" y2="30" stroke={palette.border} strokeWidth="2.2" strokeLinecap="round" />
          <Line x1="21" y1="38" x2="31" y2="38" stroke={palette.accent} strokeWidth="2.2" strokeLinecap="round" />
          <Path d="M 41 44 L 54 20 L 49 17 L 36 41 L 35 48 Z" fill={palette.terracotta} stroke={palette.ink} strokeWidth="1.2" strokeLinejoin="round" />
        </Svg>
      );
  }
}

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export function ProgressRingSvg({
  size = 120,
  strokeWidth = 9,
  progress,
  duration = 420,
  linear = false,
  color,
  trackColor,
  children,
}: {
  size?: number;
  strokeWidth?: number;
  progress: number; // 0..1
  duration?: number;
  linear?: boolean;
  color?: string;
  trackColor?: string;
  children?: React.ReactNode;
}) {
  const { palette } = useTheme();
  const clamped = Math.max(0, Math.min(1, progress));
  const [anim] = useState(() => new Animated.Value(clamped));

  useEffect(() => {
    Animated.timing(anim, {
      toValue: clamped,
      duration,
      easing: linear ? Easing.linear : Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [clamped, duration, linear, anim]);

  const r = (size - strokeWidth) / 2;
  const c = 2 * Math.PI * r;
  const dashOffset = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [c, 0],
    extrapolate: "clamp",
  });
  return (
    <View
      style={{
        width: size,
        height: size,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Svg
        width={size}
        height={size}
        style={{ position: "absolute", transform: [{ rotate: "-90deg" }] }}
      >
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={trackColor ?? palette.border}
          strokeWidth={strokeWidth}
          fill="none"
        />
        <AnimatedCircle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color ?? palette.accent}
          strokeWidth={strokeWidth}
          fill="none"
          strokeDasharray={`${c}`}
          strokeDashoffset={dashOffset}
          strokeLinecap="round"
        />
      </Svg>
      {children}
    </View>
  );
}
