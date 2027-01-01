import React, { useEffect, useState } from "react";
import { Animated, Easing, StyleSheet, Text, View } from "react-native";
import { useTheme } from "../theme";

export function TypingDots({ label }: { label?: string }) {
  const { palette } = useTheme();
  const [dots] = useState(() => [
    new Animated.Value(0),
    new Animated.Value(0),
    new Animated.Value(0),
  ]);

  useEffect(() => {
    const loops = dots.map((anim, i) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(i * 150),
          Animated.timing(anim, {
            toValue: -5,
            duration: 280,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.timing(anim, {
            toValue: 0,
            duration: 280,
            easing: Easing.in(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.delay(Math.max(0, (2 - i) * 150)),
        ]),
      ),
    );
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [dots]);

  return (
    <View style={[s.wrap, { backgroundColor: palette.card, borderColor: palette.border }]}>
      <View style={s.dotRow}>
        {dots.map((anim, i) => (
          <Animated.View
            key={i}
            style={[
              s.dot,
              {
                backgroundColor: palette.accent,
                transform: [{ translateY: anim }],
              },
            ]}
          />
        ))}
      </View>
      {!!label && (
        <Text style={{ fontSize: 11.5, color: palette.muted, fontWeight: "600" }}>
          {label}
        </Text>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    alignSelf: "flex-start",
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 13,
    paddingVertical: 9,
  },
  dotRow: { flexDirection: "row", alignItems: "center", gap: 4, height: 14 },
  dot: { width: 6, height: 6, borderRadius: 3 },
});
