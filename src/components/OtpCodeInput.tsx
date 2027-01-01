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
import Svg, { Rect } from "react-native-svg";
import { useTheme } from "../theme";

// Crisp 5x7 square-pixel LED dot-matrix digits (dim grid visible in digit slots)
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
};

// Larger 9x9 crisp square-dot Tick & Cross — NO background off-grid!
const MATRIX_BIG_GLYPH: Record<"tick" | "cross", string[]> = {
  tick: [
    "000000000",
    "000000010",
    "000000111",
    "000001110",
    "010011100",
    "111111000",
    "011110000",
    "001100000",
    "000000000",
  ],
  cross: [
    "110000011",
    "111000111",
    "011101110",
    "001111100",
    "000111000",
    "001111100",
    "011101110",
    "111000111",
    "110000011",
  ],
};

function DotMatrixDigit({
  char,
  activeColor,
  offColor,
  size = 28,
}: {
  char: string;
  activeColor: string;
  offColor: string;
  size?: number;
}) {
  const rows = MATRIX_DIGITS[char];
  const cols = 5;
  const rowCount = 7;
  const cell = size / cols;
  const h = cell * rowCount;
  const sq = cell * 0.72;
  const offSq = cell * 0.54;

  return (
    <Svg width={size} height={h} viewBox={`0 0 ${size} ${h}`}>
      {Array.from({ length: rowCount }, (_, ry) =>
        Array.from({ length: cols }, (_, cx) => {
          const lit = rows ? rows[ry][cx] === "1" : false;
          const dim = lit ? sq : offSq;
          return (
            <Rect
              key={`${ry}-${cx}`}
              x={cx * cell + (cell - dim) / 2}
              y={ry * cell + (cell - dim) / 2}
              width={dim}
              height={dim}
              rx={1.1}
              fill={lit ? activeColor : offColor}
            />
          );
        }),
      )}
    </Svg>
  );
}

function DotMatrixStatusGlyph({
  kind,
  color,
  size = 58,
}: {
  kind: "tick" | "cross";
  color: string;
  size?: number;
}) {
  const rows = MATRIX_BIG_GLYPH[kind];
  const n = 9;
  const cell = size / n;
  const sq = cell * 0.76;

  return (
    <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      {rows.map((row, ry) =>
        row.split("").map((ch, cx) =>
          ch === "1" ? (
            <Rect
              key={`${ry}-${cx}`}
              x={cx * cell + (cell - sq) / 2}
              y={ry * cell + (cell - sq) / 2}
              width={sq}
              height={sq}
              rx={1.3}
              fill={color}
            />
          ) : null,
        ),
      )}
    </Svg>
  );
}

/**
 * Square LED Dot-Matrix 6-digit OTP input:
 * - Lit dots glow in theme accent while typing; recessed grid visible in slots.
 * - On result: flashes green/red briefly, merges all 6 slots into a large
 *   border-framed dotted ✓ Tick or ✕ Cross (NO background grid behind ✓/✕).
 * - On wrong code: auto-returns cleanly to editable OTP boxes after ~1.1s!
 * - Pressing Enter submits cleanly.
 */
export function OtpCodeInput({
  value,
  onChange,
  length = 6,
  status = "idle",
  onSubmit,
  onAutoReset,
}: {
  value: string;
  onChange: (next: string) => void;
  length?: number;
  status?: "idle" | "error" | "success";
  onSubmit?: () => void;
  onAutoReset?: () => void;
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

    const mergeTimer = setTimeout(() => {
      Animated.timing(mergeAnim, {
        toValue: 1,
        duration: 280,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: true,
      }).start(() => {
        setMergedStatus(status);
        badgeScale.setValue(0.3);
        Animated.spring(badgeScale, {
          toValue: 1,
          damping: 10,
          stiffness: 260,
          useNativeDriver: true,
        }).start();
      });
    }, 280);

    let resetTimer: ReturnType<typeof setTimeout> | undefined;
    if (status === "error") {
      shakeX.setValue(0);
      Animated.sequence([
        Animated.timing(shakeX, { toValue: 8, duration: 48, useNativeDriver: true }),
        Animated.timing(shakeX, { toValue: -8, duration: 48, useNativeDriver: true }),
        Animated.timing(shakeX, { toValue: 5, duration: 42, useNativeDriver: true }),
        Animated.timing(shakeX, { toValue: -5, duration: 42, useNativeDriver: true }),
        Animated.spring(shakeX, { toValue: 0, damping: 16, stiffness: 320, useNativeDriver: true }),
      ]).start();

      // Auto-return to OTP boxes shortly after flashing the error cross
      resetTimer = setTimeout(() => {
        setMergedStatus(null);
        mergeAnim.setValue(0);
        onAutoReset?.();
        inputRef.current?.focus();
      }, 1350);
    }

    return () => {
      clearTimeout(mergeTimer);
      if (resetTimer) clearTimeout(resetTimer);
    };
  }, [status, mergeAnim, badgeScale, shakeX, onAutoReset]);

  const clean = value.replace(/\D/g, "").slice(0, length);
  const dotActive =
    status === "success"
      ? "#43C46C"
      : status === "error"
        ? "#F0564A"
        : isDark
          ? "#E4886A"
          : palette.accent;
  const dotOff = isDark ? "rgba(243,234,219,0.12)" : "rgba(78,58,45,0.12)";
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
        <View style={{ alignItems: "center", gap: 8, paddingVertical: 4 }}>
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
            <DotMatrixStatusGlyph
              kind={status === "success" ? "tick" : "cross"}
              color={dotActive}
              size={58}
            />
          </Animated.View>
          <Text style={{ fontSize: 12.5, fontWeight: "700", color: dotActive }}>
            {status === "success" ? "Verified" : "Incorrect code"}
          </Text>
        </View>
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
                outputRange: [1, 0.35, 0],
              });
              const borderColor =
                status !== "idle"
                  ? dotActive
                  : isActive
                    ? dotActive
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
                  <DotMatrixDigit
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
        returnKeyType="done"
        onSubmitEditing={() => {
          if (clean.length === length) onSubmit?.();
        }}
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
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  mergedBadge: {
    width: 90,
    height: 90,
    borderRadius: 26,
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
