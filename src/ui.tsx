import React, { useEffect, useState } from "react";
import {
  Animated,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Feather from "@expo/vector-icons/Feather";
import { useTheme } from "./theme";

// Static fallback tokens matching light mode for any legacy style blocks.
export const colors = {
  ink: "#4E3A2D",
  inkDark: "#2E241E",
  muted: "#776657",
  accent: "#7E834B",
  accentDark: "#636738",
  sage: "#C5C598",
  sageMist: "#E6E8CF",
  cream: "#F6F0D8",
  creamDeep: "#EBE2C1",
  card: "#FBF8EC",
  honey: "#F8E8BE",
  clay: "#F5DED4",
  border: "#DDD5BA",
  white: "#FFFFFF",
  error: "#A34132",
  success: "#4E6B3B",
};

export const serif = Platform.select({
  ios: "Georgia",
  android: "serif",
  default: "Georgia, 'Times New Roman', serif",
});

export function useLayout() {
  const { width, height } = useWindowDimensions();
  const isWide = width >= 760;
  const isDesktop = width >= 1060;
  const isTablet = width >= 760 && width < 1060;
  return { width, height, isWide, isDesktop, isTablet };
}

export function Icon({
  name,
  size = 20,
  color,
}: {
  name: React.ComponentProps<typeof Feather>["name"];
  size?: number;
  color?: string;
}) {
  const { palette } = useTheme();
  return <Feather name={name} size={size} color={color ?? palette.ink} />;
}

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const { isDark, toggleTheme, palette } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Switch to ${isDark ? "light" : "dark"} mode`}
      onPress={toggleTheme}
      style={({ pressed }) => [
        {
          flexDirection: "row",
          alignItems: "center",
          gap: 7,
          paddingHorizontal: compact ? 10 : 12,
          paddingVertical: compact ? 7 : 8,
          borderRadius: 999,
          backgroundColor: isDark ? "#2D251E" : palette.surface,
          borderWidth: 1,
          borderColor: palette.border,
        },
        pressed && { opacity: 0.78 },
      ]}
    >
      <Icon
        name={isDark ? "sun" : "moon"}
        size={15}
        color={isDark ? palette.amber : palette.slate}
      />
      {!compact && (
        <Text style={{ fontSize: 12, fontWeight: "700", color: palette.ink }}>
          {isDark ? "Light mode" : "Dark mode"}
        </Text>
      )}
    </Pressable>
  );
}

export function PulseDot({
  color,
  size = 8,
}: {
  color?: string;
  size?: number;
}) {
  const { palette } = useTheme();
  const fill = color ?? palette.accent;
  const [pulse] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 1400,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 1400,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  const haloScale = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 2.2],
  });
  const haloOpacity = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.55, 0],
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
      <Animated.View
        style={{
          position: "absolute",
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: fill,
          transform: [{ scale: haloScale }],
          opacity: haloOpacity,
        }}
      />
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: fill,
        }}
      />
    </View>
  );
}

export function AmbientOrbs({ compact = false }: { compact?: boolean }) {
  const { palette, isDark } = useTheme();
  const [driftA] = useState(() => new Animated.Value(0));
  const [driftB] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const loopA = Animated.loop(
      Animated.sequence([
        Animated.timing(driftA, {
          toValue: 1,
          duration: 6200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(driftA, {
          toValue: 0,
          duration: 6200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    const loopB = Animated.loop(
      Animated.sequence([
        Animated.timing(driftB, {
          toValue: 1,
          duration: 7800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(driftB, {
          toValue: 0,
          duration: 7800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    loopA.start();
    loopB.start();
    return () => {
      loopA.stop();
      loopB.stop();
    };
  }, [driftA, driftB]);

  const txA = driftA.interpolate({ inputRange: [0, 1], outputRange: [-10, 14] });
  const tyA = driftA.interpolate({ inputRange: [0, 1], outputRange: [8, -12] });
  const txB = driftB.interpolate({ inputRange: [0, 1], outputRange: [12, -14] });
  const tyB = driftB.interpolate({ inputRange: [0, 1], outputRange: [-10, 10] });

  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={StyleSheet.absoluteFill}
    >
      <Animated.View
        style={{
          position: "absolute",
          top: compact ? -38 : -54,
          right: compact ? -32 : -40,
          width: compact ? 150 : 210,
          height: compact ? 150 : 210,
          borderRadius: 999,
          backgroundColor: palette.terracotta,
          opacity: isDark ? 0.14 : 0.16,
          transform: [{ translateX: txA }, { translateY: tyA }],
        }}
      />
      <Animated.View
        style={{
          position: "absolute",
          bottom: compact ? -42 : -60,
          left: compact ? -28 : -36,
          width: compact ? 136 : 196,
          height: compact ? 136 : 196,
          borderRadius: 999,
          backgroundColor: palette.amber,
          opacity: isDark ? 0.12 : 0.22,
          transform: [{ translateX: txB }, { translateY: tyB }],
        }}
      />
    </View>
  );
}

export function FadeSlideIn({
  children,
  delay = 0,
  gap = 20,
  style,
}: {
  children: React.ReactNode;
  delay?: number;
  gap?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const [opacity] = useState(() => new Animated.Value(0));
  const [translateY] = useState(() => new Animated.Value(12));
  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 340,
        delay,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: 360,
        delay,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [opacity, translateY, delay]);
  return (
    <Animated.View
      style={[{ opacity, transform: [{ translateY }], gap }, style]}
    >
      {children}
    </Animated.View>
  );
}

export function HoverCard({
  children,
  style,
  onPress,
  accessibilityLabel,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  accessibilityLabel?: string;
}) {
  const { palette } = useTheme();
  const [lift] = useState(() => new Animated.Value(0));
  const [hovered, setHovered] = useState(false);

  const animateTo = (value: number) =>
    Animated.spring(lift, {
      toValue: value,
      useNativeDriver: true,
      speed: 28,
      bounciness: 4,
    }).start();

  const translateY = lift.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -3],
  });
  const scale = lift.interpolate({
    inputRange: [-1, 0, 1],
    outputRange: [0.985, 1, 1.006],
  });

  if (!onPress) {
    return (
      <Animated.View style={[style, { transform: [{ translateY }, { scale }] }]}>
        {children}
      </Animated.View>
    );
  }

  return (
    <Animated.View style={{ transform: [{ translateY }, { scale }] }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        onPress={onPress}
        onHoverIn={() => {
          setHovered(true);
          animateTo(1);
        }}
        onHoverOut={() => {
          setHovered(false);
          animateTo(0);
        }}
        onPressIn={() => animateTo(-1)}
        onPressOut={() => animateTo(hovered ? 1 : 0)}
        style={[style, hovered && { borderColor: palette.terracotta }]}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
}

export function Button({
  title,
  onPress,
  secondary = false,
  subtle = false,
  dark = false,
  cream = false,
  terracotta = false,
  danger = false,
  disabled = false,
  icon,
  compact = false,
}: {
  title: string;
  onPress: () => void;
  secondary?: boolean;
  subtle?: boolean;
  dark?: boolean;
  cream?: boolean;
  terracotta?: boolean;
  danger?: boolean;
  disabled?: boolean;
  icon?: React.ComponentProps<typeof Feather>["name"];
  compact?: boolean;
}) {
  const { palette, isDark } = useTheme();
  const [scale] = useState(() => new Animated.Value(1));
  const [hovered, setHovered] = useState(false);

  const pressTo = (value: number) =>
    Animated.spring(scale, {
      toValue: value,
      useNativeDriver: true,
      speed: 45,
      bounciness: 0,
    }).start();

  let bg = palette.accent;
  let fg = isDark ? "#14110E" : "#FBF8EC";
  let borderColor: string | undefined;

  if (terracotta) {
    bg = palette.terracotta;
    fg = "#FFF9F0";
  } else if (dark) {
    bg = palette.anchorBg;
    fg = palette.anchorText;
  } else if (cream) {
    bg = "#FBF5E4";
    fg = "#2E241E";
  } else if (secondary) {
    bg = isDark ? "#333827" : palette.sageMist;
    fg = palette.ink;
    borderColor = palette.border;
  } else if (subtle) {
    bg = palette.surface;
    fg = palette.ink;
    borderColor = palette.border;
  } else if (danger) {
    bg = isDark ? "#331F1B" : "#FBF2F0";
    fg = palette.error;
    borderColor = isDark ? "#5E322B" : "#E0B6AE";
  }

  if (disabled) {
    bg = isDark ? "#2A241E" : "#E5DEC8";
    fg = isDark ? "#A99B89" : "#6F6254";
    borderColor = isDark ? "#40362C" : "#CFC6AA";
  }

  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={title}
        disabled={disabled}
        onPress={onPress}
        onHoverIn={() => setHovered(true)}
        onHoverOut={() => setHovered(false)}
        onPressIn={() => pressTo(0.98)}
        onPressOut={() => pressTo(1)}
        style={({ pressed }) => [
          styles.button,
          compact && styles.buttonCompact,
          {
            backgroundColor: bg,
            borderWidth: borderColor ? 1 : 0,
            borderColor:
              hovered && !disabled && borderColor
                ? palette.accent
                : borderColor,
          },
          hovered && !disabled && !borderColor && { opacity: 0.92 },
          pressed && { opacity: 0.85 },
        ]}
      >
        {icon && <Icon name={icon} size={compact ? 16 : 18} color={fg} />}
        <Text
          style={[
            styles.buttonText,
            compact && { fontSize: 13 },
            { color: fg },
          ]}
        >
          {title}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

export function IconButton({
  name,
  label,
  onPress,
}: {
  name: React.ComponentProps<typeof Feather>["name"];
  label: string;
  onPress: () => void;
}) {
  const { palette } = useTheme();
  const [hovered, setHovered] = useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={({ pressed }) => [
        styles.iconButton,
        {
          backgroundColor: hovered ? palette.surface : palette.card,
          borderColor: hovered ? palette.accent : palette.border,
        },
        pressed && { opacity: 0.78 },
      ]}
    >
      <Icon name={name} size={19} color={palette.ink} />
    </Pressable>
  );
}

export function MoxieMark({
  small = false,
  animated = false,
  size,
}: {
  small?: boolean;
  animated?: boolean;
  size?: number;
}) {
  const { palette } = useTheme();
  const target = size ?? (small ? 36 : 148);
  const scaleFactor = target / 148;
  const [floatAnim] = useState(() => new Animated.Value(0));
  const [spinAnim] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!animated) return;
    const fLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(floatAnim, {
          toValue: 1,
          duration: 3200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(floatAnim, {
          toValue: 0,
          duration: 3200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    const sLoop = Animated.loop(
      Animated.timing(spinAnim, {
        toValue: 1,
        duration: 28000,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    fLoop.start();
    sLoop.start();
    return () => {
      fLoop.stop();
      sLoop.stop();
    };
  }, [animated, floatAnim, spinAnim]);

  const translateY = animated
    ? floatAnim.interpolate({ inputRange: [0, 1], outputRange: [4, -5] })
    : 0;
  const rotate = animated
    ? spinAnim.interpolate({
        inputRange: [0, 1],
        outputRange: ["0deg", "360deg"],
      })
    : "0deg";

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: target,
        height: target,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Animated.View
        style={{
          width: 148,
          height: 148,
          transform: [{ scale: scaleFactor }, { translateY }],
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Animated.View
          style={{
            position: "absolute",
            width: 138,
            height: 138,
            borderRadius: 69,
            borderWidth: 1.5,
            borderStyle: "dashed",
            borderColor: palette.terracotta,
            opacity: animated ? 0.5 : 0.28,
            transform: [{ rotate }],
          }}
        />
        <View
          style={{
            position: "absolute",
            width: 118,
            height: 118,
            borderRadius: 59,
            backgroundColor: palette.card,
            borderWidth: 1.5,
            borderColor: palette.border,
          }}
        />
        <View
          style={{
            position: "absolute",
            width: 46,
            height: 78,
            borderTopLeftRadius: 42,
            borderTopRightRadius: 8,
            borderBottomLeftRadius: 8,
            borderBottomRightRadius: 42,
            backgroundColor: palette.sage,
            transform: [
              { translateX: 20 },
              { translateY: -4 },
              { rotate: "20deg" },
            ],
          }}
        />
        <View
          style={{
            position: "absolute",
            width: 46,
            height: 78,
            borderTopLeftRadius: 8,
            borderTopRightRadius: 42,
            borderBottomLeftRadius: 42,
            borderBottomRightRadius: 8,
            backgroundColor: palette.accent,
            transform: [
              { translateX: -20 },
              { translateY: -4 },
              { rotate: "-20deg" },
            ],
          }}
        />
        <View
          style={{
            width: 38,
            height: 38,
            borderRadius: 19,
            backgroundColor: palette.amber,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <View
            style={{
              width: 12,
              height: 12,
              borderRadius: 6,
              backgroundColor: palette.inkStrong,
            }}
          />
        </View>
      </Animated.View>
    </View>
  );
}

export function GuideBadge({ specialty }: { specialty?: string | null }) {
  const { palette } = useTheme();
  return (
    <View
      style={[
        styles.guideBadge,
        { backgroundColor: palette.terracotta },
      ]}
    >
      <Icon name="award" size={11} color="#FFF9F0" />
      <Text style={styles.guideBadgeText}>
        {specialty ? `Guide · ${specialty}` : "Guide"}
      </Text>
    </View>
  );
}

export function ShakeView({
  trigger,
  children,
  style,
}: {
  trigger: number;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const [translateX] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (trigger <= 0) return;
    translateX.setValue(0);
    Animated.sequence([
      Animated.timing(translateX, { toValue: 11, duration: 55, useNativeDriver: true }),
      Animated.timing(translateX, { toValue: -11, duration: 55, useNativeDriver: true }),
      Animated.timing(translateX, { toValue: 8, duration: 50, useNativeDriver: true }),
      Animated.timing(translateX, { toValue: -8, duration: 50, useNativeDriver: true }),
      Animated.timing(translateX, { toValue: 4, duration: 45, useNativeDriver: true }),
      Animated.timing(translateX, { toValue: -4, duration: 45, useNativeDriver: true }),
      Animated.spring(translateX, {
        toValue: 0,
        damping: 18,
        stiffness: 320,
        useNativeDriver: true,
      }),
    ]).start();
  }, [trigger, translateX]);

  return (
    <Animated.View style={[style, { transform: [{ translateX }] }]}>
      {children}
    </Animated.View>
  );
}

export function AnimatedNotice({
  tone,
  message,
}: {
  tone: "error" | "success";
  message: string;
}) {
  const { palette, isDark } = useTheme();
  const [opacity] = useState(() => new Animated.Value(0));
  const [ty] = useState(() => new Animated.Value(-8));

  useEffect(() => {
    if (!message) return;
    opacity.setValue(0);
    ty.setValue(-8);
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 220,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.spring(ty, {
        toValue: 0,
        damping: 20,
        stiffness: 260,
        useNativeDriver: true,
      }),
    ]).start();
  }, [message, opacity, ty]);

  if (!message) return null;
  const isError = tone === "error";
  const fg = isError ? palette.error : palette.success;
  const bg = isError
    ? isDark
      ? "#311E1B"
      : "#FCF0ED"
    : isDark
      ? "#202B1D"
      : "#EDF4E6";
  const border = isError
    ? isDark
      ? "#63352D"
      : "#E6BEB6"
    : isDark
      ? "#3A5032"
      : "#C3D6B4";

  return (
    <Animated.View
      accessibilityRole={isError ? "alert" : undefined}
      accessibilityLiveRegion={isError ? undefined : "polite"}
      style={{
        opacity,
        transform: [{ translateY: ty }],
        flexDirection: "row",
        alignItems: "center",
        gap: 9,
        backgroundColor: bg,
        borderColor: border,
        borderWidth: 1,
        borderRadius: 14,
        paddingHorizontal: 13,
        paddingVertical: 10,
      }}
    >
      <Icon
        name={isError ? "alert-circle" : "check-circle"}
        size={16}
        color={fg}
      />
      <Text style={{ flex: 1, color: fg, fontSize: 13, fontWeight: "600", lineHeight: 18 }}>
        {message}
      </Text>
    </Animated.View>
  );
}

export function GentleFloat({
  amplitude = 5,
  duration = 3400,
  children,
}: {
  amplitude?: number;
  duration?: number;
  children: React.ReactNode;
}) {
  const [drift] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(drift, {
          toValue: 1,
          duration,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(drift, {
          toValue: 0,
          duration,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [drift, duration]);

  const translateY = drift.interpolate({
    inputRange: [0, 1],
    outputRange: [-amplitude, amplitude],
  });

  return (
    <Animated.View style={{ transform: [{ translateY }] }}>
      {children}
    </Animated.View>
  );
}

export function StatPop({
  value,
  color,
  style,
}: {
  value: number;
  color: string;
  style?: StyleProp<import("react-native").TextStyle>;
}) {
  const [scale] = useState(() => new Animated.Value(0.88));
  const [shown, setShown] = useState(value);

  useEffect(() => {
    scale.setValue(0.88);
    Animated.spring(scale, {
      toValue: 1,
      friction: 6,
      tension: 120,
      useNativeDriver: true,
    }).start();

    if (value <= 0) {
      const id = setTimeout(() => setShown(0), 0);
      return () => clearTimeout(id);
    }
    const steps = Math.min(18, Math.max(6, value));
    let step = 0;
    const timer = setInterval(() => {
      step++;
      const next = Math.round((step / steps) * value);
      setShown(next);
      if (step >= steps) clearInterval(timer);
    }, 28);
    return () => clearInterval(timer);
  }, [value, scale]);

  return (
    <Animated.Text style={[style, { color, transform: [{ scale }] }]}>
      {shown}
    </Animated.Text>
  );
}

export const cardShadow: ViewStyle = Platform.select({
  ios: {
    shadowColor: "#231914",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 14,
  },
  android: { elevation: 2 },
  default: {
    shadowColor: "#231914",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.07,
    shadowRadius: 18,
  },
}) as ViewStyle;

export const styles = StyleSheet.create({
  button: {
    minHeight: 48,
    borderRadius: 999,
    paddingHorizontal: 22,
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 8,
  },
  buttonCompact: {
    minHeight: 38,
    paddingHorizontal: 15,
    paddingVertical: 8,
  },
  buttonText: { fontSize: 14, fontWeight: "700", letterSpacing: 0.1 },
  iconButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontSize: 28,
    lineHeight: 34,
    fontFamily: serif,
    fontWeight: "700",
    color: colors.ink,
    letterSpacing: -0.5,
  },
  body: { fontSize: 14, lineHeight: 22, color: colors.muted },
  eyebrow: {
    fontSize: 10,
    letterSpacing: 1.9,
    fontWeight: "700",
    color: colors.accent,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  guideBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    alignSelf: "flex-start",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  guideBadgeText: {
    color: "#FFF9F0",
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.3,
  },
});
