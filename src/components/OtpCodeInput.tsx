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
import { useTheme } from "../theme";
import { Icon } from "../ui";

/**
 * Animated 6-digit OTP box input with individual digit pops, paste support,
 * error shake, and cascading success pulse.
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
  const [pops] = useState(() =>
    Array.from({ length }, () => new Animated.Value(1)),
  );
  const [shakeX] = useState(() => new Animated.Value(0));
  const [checkScale] = useState(() => new Animated.Value(0));
  const prevLenRef = useRef(value.length);

  useEffect(() => {
    if (value.length > prevLenRef.current) {
      const idx = Math.min(length - 1, value.length - 1);
      pops[idx].setValue(0.84);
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
    if (status === "error") {
      shakeX.setValue(0);
      Animated.sequence([
        Animated.timing(shakeX, { toValue: 10, duration: 50, useNativeDriver: true }),
        Animated.timing(shakeX, { toValue: -10, duration: 50, useNativeDriver: true }),
        Animated.timing(shakeX, { toValue: 7, duration: 45, useNativeDriver: true }),
        Animated.timing(shakeX, { toValue: -7, duration: 45, useNativeDriver: true }),
        Animated.spring(shakeX, { toValue: 0, damping: 16, stiffness: 320, useNativeDriver: true }),
      ]).start();
    } else if (status === "success") {
      pops.forEach((p, idx) => {
        p.setValue(0.9);
        Animated.sequence([
          Animated.delay(idx * 55),
          Animated.spring(p, { toValue: 1.08, damping: 10, stiffness: 280, useNativeDriver: true }),
          Animated.spring(p, { toValue: 1, damping: 14, stiffness: 260, useNativeDriver: true }),
        ]).start();
      });
      checkScale.setValue(0);
      Animated.timing(checkScale, {
        toValue: 1,
        duration: 320,
        easing: Easing.out(Easing.back(1.6)),
        useNativeDriver: true,
      }).start();
    }
  }, [status, pops, shakeX, checkScale]);

  const clean = value.replace(/\D/g, "").slice(0, length);

  return (
    <View style={{ gap: 10, alignItems: "center" }}>
      <Pressable
        onPress={() => inputRef.current?.focus()}
        accessibilityRole="button"
        accessibilityLabel="Enter 6-digit verification code"
        style={{ width: "100%" }}
      >
        <Animated.View style={[s.boxRow, { transform: [{ translateX: shakeX }] }]}>
          {Array.from({ length }, (_, idx) => {
            const digit = clean[idx] || "";
            const isActive = focused && idx === Math.min(clean.length, length - 1);
            const borderColor =
              status === "error"
                ? palette.error
                : status === "success"
                  ? palette.success
                  : isActive
                    ? palette.terracotta
                    : digit
                      ? palette.accent
                      : palette.border;
            const bg =
              status === "success"
                ? isDark
                  ? "#1F2E1E"
                  : "#EDF4E6"
                : status === "error"
                  ? isDark
                    ? "#311E1B"
                    : "#FCF0ED"
                  : palette.surface;
            return (
              <Animated.View
                key={idx}
                style={[
                  s.box,
                  {
                    backgroundColor: bg,
                    borderColor,
                    borderWidth: isActive || digit ? 2 : 1,
                    transform: [{ scale: pops[idx] }],
                  },
                ]}
              >
                <Text style={[s.digit, { color: palette.ink }]}>
                  {digit || (isActive ? "│" : "")}
                </Text>
              </Animated.View>
            );
          })}
        </Animated.View>
      </Pressable>

      <TextInput
        ref={inputRef}
        value={clean}
        onChangeText={(next) => onChange(next.replace(/\D/g, "").slice(0, length))}
        keyboardType="number-pad"
        maxLength={length}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={s.hiddenInput}
      />

      {status === "success" && (
        <Animated.View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 6,
            transform: [{ scale: checkScale }],
          }}
        >
          <Icon name="check-circle" size={16} color={palette.success} />
          <Text style={{ fontSize: 12.5, fontWeight: "700", color: palette.success }}>
            Code verified
          </Text>
        </Animated.View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  boxRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 8,
  },
  box: {
    flex: 1,
    height: 52,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  digit: {
    fontSize: 22,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  hiddenInput: {
    position: "absolute",
    opacity: 0,
    width: 1,
    height: 1,
  },
});
