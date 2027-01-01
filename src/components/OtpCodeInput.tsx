import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import Svg, { Circle } from "react-native-svg";
import { useTheme } from "../theme";

// Crisp 5x7 LED dot-matrix bitmaps for digits 0-9 (matches reference style).
const MATRIX_DIGITS: Record<string, string[]> = {
  "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
  "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["00110", "01000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
  "✓": ["00000", "00001", "00010", "10100", "01000", "00000", "00000"],
  "✕": ["10001", "01010", "00100", "00100", "01010", "10001", "00000"],
};

function DotMatrixGlyph({
  char,
  activeColor,
  offColor,
  size = 34,
}: {
  char: string;
  activeColor: string;
  offColor: string;
  size?: number;
}) {
  const rows = MATRIX_DIGITS[char];
  const cols = 5;
  const rowCount = 7;
  const cellW = size / cols;
  const h = cellW * rowCount;
  const r = cellW * 0.36;

  return (
    <Svg width={size} height={h} viewBox={`0 0 ${size} ${h}`}>
      {Array.from({ length: rowCount }, (_, ry) =>
        Array.from({ length: cols }, (_, cx) => {
          const lit = rows ? rows[ry][cx] === "1" : false;
          return (
            <Circle
              key={`${ry}-${cx}`}
              cx={cx * cellW + cellW / 2}
              cy={ry * cellW + cellW / 2}
              r={lit ? r : r * 0.72}
              fill={lit ? activeColor : offColor}
            />
          );
        }),
      )}
    </Svg>
  );
}

/**
 * 6-slot LED Dot-Matrix OTP Input:
 * - Lit dots glow in the theme accent while typing.
 * - On success/error: flashes green/red briefly, then collapses all 6 slots
 *   together into a crisp dot-matrix ✓ Tick or ✕ Cross!
 */
export function OtpCodeInput({
  value,
  onChange,
  length = 6,
  status = "idle",
}: {
  value: string;
  onChange: (next: string) => void;
  length?: number;
  status?: "idle" | "error" | "success";
}) {
  const { palette, isDark } = useTheme();
  const inputRef = useRef<React.ElementRef<typeof TextInput>>(null);
  const [focused, setFocused] = useState(false);
  const [mergedStatus, setMergedStatus] = useState<"error" | "success" | null>(null);
  const [mergeAnim] = useState(() => new Animated.Value(0));
  const [badgeScale] = useState(() => new Animated.Value(0));
  const [shakeX] = useState(() => new Animated.Value(0));
  const [pops] = useState(() =>
    Array.from({ length }, () => new Animated.Value(1)),
  );
  const prevLenRef = useRef(value.length);

  useEffect(() => {
    if (value.length > prevLenRef.current) {
      const idx = Math.min(length - 1, value.length - 1);
      pops[idx].setValue(0.86);
      Animated.spring(pops[idx], {
        toValue: 1,
        damping: 10,
        stiffness: 320,
        useNativeDriver: true,
      }).start();
    }
    prevLenRef.current = value.length;
  }, [value, length, pops]);

  useEffect(() => {
    if (status === "idle") {
      mergeAnim.setValue(0);
      badgeScale.setValue(0);
      return;
    }

    // Step 1: hold red/green flash briefly (320ms), then merge slots into ✓/✕
    const t = setTimeout(() => {
      Animated.timing(mergeAnim, {
        toValue: 1,
        duration: 300,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: true,
      }).start(() => {
        setMergedStatus(status);
        badgeScale.setValue(0.35);
        Animated.spring(badgeScale, {
          toValue: 1,
          damping: 10,
          stiffness: 260,
          useNativeDriver: true,
        }).start();
      });
    }, 320);

    if (status === "error") {
      shakeX.setValue(0);
      Animated.sequence([
        Animated.timing(shakeX, { toValue: 8, duration: 50, useNativeDriver: true }),
        Animated.timing(shakeX, { toValue: -8, duration: 50, useNativeDriver: true }),
        Animated.timing(shakeX, { toValue: 5, duration: 45, useNativeDriver: true }),
        Animated.timing(shakeX, { toValue: -5, duration: 45, useNativeDriver: true }),
        Animated.spring(shakeX, { toValue: 0, damping: 16, stiffness: 320, useNativeDriver: true }),
      ]).start();
    }

    return () => clearTimeout(t);
  }, [status, mergeAnim, badgeScale, shakeX]);

  const clean = value.replace(/\D/g, "").slice(0, length);
  const dotActive =
    status === "success"
      ? "#43C46C"
      : status === "error"
        ? "#F0564A"
        : isDark
          ? "#E4886A"
          : palette.accent;
  const dotOff = isDark ? "rgba(243,234,219,0.12)" : "rgba(78,58,45,0.13)";
  const slotBg =
    status === "success"
      ? isDark
        ? "#182A1D"
        : "#EAF6EE"
      : status === "error"
        ? isDark
          ? "#2F1A18"
          : "#FCECEB"
        : isDark
          ? "#171412"
          : "#F3EEE1";

  const mid = (length - 1) / 2;
  const showMerged = status !== "idle" && mergedStatus === status;

  return (
    <View style={{ gap: 8, alignItems: "center", width: "100%" }}>
      {showMerged ? (
        <Pressable
          onPress={() => {
            setMergedStatus(null);
            mergeAnim.setValue(0);
            inputRef.current?.focus();
          }}
          style={{ alignItems: "center", gap: 8, paddingVertical: 6 }}
        >
          <Animated.View
            style={[
              s.mergedBadge,
              {
                backgroundColor: slotBg,
                borderColor: dotActive,
                transform: [{ scale: badgeScale }],
              },
            ]}
          >
            <DotMatrixGlyph
              char={status === "success" ? "✓" : "✕"}
              activeColor={dotActive}
              offColor={dotOff}
              size={38}
            />
          </Animated.View>
          <Text style={{ fontSize: 12.5, fontWeight: "700", color: dotActive }}>
            {status === "success" ? "Verified" : "Incorrect code — tap to retry"}
          </Text>
        </Pressable>
      ) : (
        <Pressable
          onPress={() => inputRef.current?.focus()}
          accessibilityRole="button"
          accessibilityLabel="Enter 6-digit verification code"
          style={{ width: "100%" }}
        >
          <Animated.View
            style={[s.boxRow, { transform: [{ translateX: shakeX }] }]}
          >
            {Array.from({ length }, (_, idx) => {
              const digit = clean[idx] || "";
              const isActive =
                status === "idle" &&
                focused &&
                idx === Math.min(clean.length, length - 1);
              const shiftX = mergeAnim.interpolate({
                inputRange: [0, 1],
                outputRange: [0, (mid - idx) * 44],
              });
              const slotOpacity = mergeAnim.interpolate({
                inputRange: [0, 0.85, 1],
                outputRange: [1, 0.4, 0],
              });
              const borderColor =
                status !== "idle"
                  ? dotActive
                  : isActive
                    ? dotActive
                    : digit
                      ? palette.border
                      : palette.border;
              return (
                <Animated.View
                  key={idx}
                  style={[
                    s.box,
                    {
                      backgroundColor: slotBg,
                      borderColor,
                      borderWidth: isActive || status !== "idle" ? 1.8 : 1,
                      opacity: slotOpacity,
                      transform: [{ translateX: shiftX }, { scale: pops[idx] }],
                    },
                  ]}
                >
                  <DotMatrixGlyph
                    char={digit}
                    activeColor={dotActive}
                    offColor={dotOff}
                    size={28}
                  />
                </Animated.View>
              );
            })}
          </Animated.View>
        </Pressable>
      )}

      <TextInput
        ref={inputRef}
        value={clean}
        onChangeText={(next) =>
          onChange(next.replace(/\D/g, "").slice(0, length))
        }
        keyboardType="number-pad"
        maxLength={length}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={s.hiddenInput}
      />
    </View>
  );
}

const s = StyleSheet.create({
  boxRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 7,
    width: "100%",
  },
  box: {
    flex: 1,
    height: 60,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  mergedBadge: {
    width: 72,
    height: 72,
    borderRadius: 22,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  hiddenInput: {
    position: "absolute",
    opacity: 0,
    width: 1,
    height: 1,
  },
});
