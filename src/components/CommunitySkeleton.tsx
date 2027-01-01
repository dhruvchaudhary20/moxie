import React, { useEffect, useState } from "react";
import { Animated, Easing, StyleSheet, Text, View } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { useTheme } from "../theme";

/** Subtle rotating Moxie center target ring indicator */
export function MoxieCenterSpinner({ size = 26 }: { size?: number }) {
  const { palette } = useTheme();
  const [spin] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(spin, {
        toValue: 1,
        duration: 1200,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [spin]);

  const rotate = spin.interpolate({
    inputRange: [0, 1],
    outputRange: ["0deg", "360deg"],
  });

  return (
    <Animated.View style={{ width: size, height: size, transform: [{ rotate }] }}>
      <Svg width={size} height={size} viewBox="0 0 32 32">
        <Circle
          cx="16"
          cy="16"
          r="11"
          fill="none"
          stroke={palette.border}
          strokeWidth="3.5"
        />
        <Circle
          cx="16"
          cy="16"
          r="11"
          fill="none"
          stroke="#DC8F4D"
          strokeWidth="3.5"
          strokeDasharray="24 46"
          strokeLinecap="round"
        />
        <Circle cx="16" cy="16" r="4" fill={palette.inkStrong} />
      </Svg>
    </Animated.View>
  );
}

/** Staggered shimmer glare bar that sweeps smoothly from left to right */
function ShimmerBlock({
  height,
  width = "100%",
  radius = 16,
  delay = 0,
}: {
  height: number;
  width?: number | `${number}%`;
  radius?: number;
  delay?: number;
}) {
  const { isDark, palette } = useTheme();
  const [sweep] = useState(() => new Animated.Value(-1));
  const [fade] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const appear = Animated.timing(fade, {
      toValue: 1,
      duration: 280,
      delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    const glare = Animated.loop(
      Animated.timing(sweep, {
        toValue: 1.5,
        duration: 1350,
        delay,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: true,
      }),
    );
    appear.start();
    glare.start();
    return () => {
      appear.stop();
      glare.stop();
    };
  }, [sweep, fade, delay]);

  const tx = sweep.interpolate({
    inputRange: [-1, 1.5],
    outputRange: [-220, 420],
  });

  return (
    <Animated.View
      style={{
        height,
        width,
        borderRadius: radius,
        opacity: fade,
        overflow: "hidden",
        backgroundColor: isDark ? "#26201A" : "#EAE2CA",
        borderWidth: 1,
        borderColor: palette.border,
      }}
    >
      <Animated.View
        pointerEvents="none"
        style={[
          s.glareStripe,
          {
            backgroundColor: isDark
              ? "rgba(255, 240, 210, 0.08)"
              : "rgba(255, 255, 255, 0.55)",
            transform: [{ translateX: tx }, { skewX: "-18deg" }],
          },
        ]}
      />
    </Animated.View>
  );
}

/** Staggered top-to-bottom placeholder layout for Community tab */
export function CommunitySkeleton() {
  const { palette } = useTheme();
  return (
    <View style={{ gap: 14 }}>
      <View style={s.spinnerRow}>
        <MoxieCenterSpinner size={24} />
        <Text style={{ fontSize: 13, fontWeight: "600", color: palette.muted }}>
          Loading Community…
        </Text>
      </View>

      {/* Top profile bar placeholder */}
      <ShimmerBlock height={62} radius={16} delay={0} />
      {/* Segmented tab bar placeholder */}
      <ShimmerBlock height={44} radius={14} delay={110} />
      {/* Mood filter pills row placeholder */}
      <View style={{ flexDirection: "row", gap: 8 }}>
        <ShimmerBlock height={32} width={78} radius={999} delay={210} />
        <ShimmerBlock height={32} width={68} radius={999} delay={260} />
        <ShimmerBlock height={32} width={64} radius={999} delay={310} />
      </View>
      {/* Card 1 */}
      <ShimmerBlock height={124} radius={22} delay={380} />
      {/* Card 2 */}
      <ShimmerBlock height={124} radius={22} delay={520} />
    </View>
  );
}

const s = StyleSheet.create({
  spinnerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 2,
  },
  glareStripe: {
    position: "absolute",
    top: -10,
    bottom: -10,
    width: 96,
  },
});
