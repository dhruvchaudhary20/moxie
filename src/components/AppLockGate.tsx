import React, { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Crypto from "expo-crypto";
import Svg, { Path } from "react-native-svg";
import { useI18n } from "../i18n";
import { useTheme } from "../theme";
import { triggerHaptic } from "../services/haptics";
import { Icon, MoxieMark, serif } from "../ui";

const LOCK_ENABLED_KEY = "moxie.applock.enabled.v1";
const LOCK_PIN_HASH_KEY = "moxie.applock.pinhash.v1";
const LOCK_BIO_KEY = "moxie.applock.bio.v1";
const LOCK_TIMEOUT_KEY = "moxie.applock.timeout.v1";

export const LOCK_TIMEOUT_OPTIONS: { ms: number; label: string }[] = [
  { ms: 0, label: "Never (fresh launch only)" },
  { ms: 30_000, label: "After 30 sec" },
  { ms: 60_000, label: "After 1 min" },
  { ms: 300_000, label: "After 5 min" },
  { ms: 900_000, label: "After 15 min" },
];

export type LockPrefs = {
  enabled: boolean;
  hasPin: boolean;
  biometrics: boolean;
  biometricType: string;
  timeoutMs: number;
};

// Temporarily skip auto-lock when launching OS media pickers / camera / file browser
let suppressUntil = 0;
export function suppressNextAutoLock(durationMs = 120_000) {
  suppressUntil = Date.now() + durationMs;
}
export function clearAutoLockSuppression() {
  suppressUntil = 0;
}

function FingerprintGlyph({ color, size = 24 }: { color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M12 11v4" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
      <Path d="M9.5 19.5c.8-2 1-4.3.7-6.8" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
      <Path d="M14.8 18.8c.5-1.9.6-3.9.2-5.8" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
      <Path d="M7.2 17.5c-.6-2-.5-4.3.4-6.4a4.7 4.7 0 0 1 8.8 0c.5 1.1.7 2.4.7 3.7" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
      <Path d="M4.8 15a8 8 0 0 1 13.7-5.6" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
      <Path d="M19.3 12.2c.2 1.2.1 2.4-.2 3.6" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
      <Path d="M6.3 7.6a9.5 9.5 0 0 1 11.4 0" stroke={color} strokeWidth={1.6} strokeLinecap="round" opacity={0.75} />
    </Svg>
  );
}

async function hashPin(pin: string) {
  return await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    `moxie-lock:${pin}`,
  );
}

export async function getBiometricLabel(): Promise<string> {
  if (Platform.OS === "web") return "Not available on web";
  try {
    const LA = await import("expo-local-authentication");
    const has = await LA.hasHardwareAsync();
    const enrolled = await LA.isEnrolledAsync();
    if (!has || !enrolled) return "Unavailable on this device";
    const types = await LA.supportedAuthenticationTypesAsync();
    // Always prioritize Fingerprint over Face unlock!
    if (types.includes(LA.AuthenticationType.FINGERPRINT)) return "Fingerprint";
    if (types.includes(LA.AuthenticationType.FACIAL_RECOGNITION)) return "Fingerprint / Biometrics";
    return "Device biometrics";
  } catch {
    return "Unavailable";
  }
}

export async function loadLockPrefs(): Promise<LockPrefs> {
  const [en, pinHash, bio, timeoutRaw, bioLabel] = await Promise.all([
    AsyncStorage.getItem(LOCK_ENABLED_KEY).catch(() => null),
    AsyncStorage.getItem(LOCK_PIN_HASH_KEY).catch(() => null),
    AsyncStorage.getItem(LOCK_BIO_KEY).catch(() => null),
    AsyncStorage.getItem(LOCK_TIMEOUT_KEY).catch(() => null),
    getBiometricLabel(),
  ]);
  const parsed = timeoutRaw !== null ? Number(timeoutRaw) : 60_000;
  const timeoutMs = Number.isFinite(parsed) && parsed >= 0 ? parsed : 60_000;
  return {
    enabled: en === "1",
    hasPin: Boolean(pinHash),
    biometrics: bio !== "0",
    biometricType: bioLabel,
    timeoutMs,
  };
}

export async function saveAppLockPin(pin: string) {
  const digest = await hashPin(pin);
  await AsyncStorage.setItem(LOCK_PIN_HASH_KEY, digest);
  await AsyncStorage.setItem(LOCK_ENABLED_KEY, "1");
}

export async function setAppLockEnabled(next: boolean) {
  await AsyncStorage.setItem(LOCK_ENABLED_KEY, next ? "1" : "0");
}

export async function setAppLockBiometrics(next: boolean) {
  await AsyncStorage.setItem(LOCK_BIO_KEY, next ? "1" : "0");
}

export async function setAppLockTimeout(ms: number) {
  await AsyncStorage.setItem(LOCK_TIMEOUT_KEY, String(Math.max(0, ms)));
}

export function AppLockGate({ children }: { children: React.ReactNode }) {
  const { palette } = useTheme();
  const { t } = useI18n();
  const [ready, setReady] = useState(false);
  const [locked, setLocked] = useState(false);
  const [pinInput, setPinInput] = useState("");
  const [errMsg, setErrMsg] = useState("");
  const [bioAllowed, setBioAllowed] = useState(true);
  const pinRef = useRef("");
  const backgroundAtRef = useRef<number | null>(null);

  useEffect(() => {
    pinRef.current = pinInput;
  }, [pinInput]);

  const promptBiometrics = useCallback(async () => {
    if (Platform.OS === "web") return;
    try {
      const LA = await import("expo-local-authentication");
      const ok = await LA.hasHardwareAsync();
      const enrolled = await LA.isEnrolledAsync();
      if (!ok || !enrolled) return;
      const res = await LA.authenticateAsync({
        promptMessage: "Unlock Moxie with Fingerprint",
        fallbackLabel: "Use passcode",
        biometricsSecurityLevel: "strong",
        disableDeviceFallback: false,
      });
      if (res.success) {
        void triggerHaptic("success");
        setLocked(false);
        setPinInput("");
        pinRef.current = "";
        setErrMsg("");
      }
    } catch {
      // Fall back to PIN pad
    }
  }, []);

  useEffect(() => {
    let active = true;
    void loadLockPrefs().then((p) => {
      if (!active) return;
      setBioAllowed(p.biometrics);
      if (p.enabled && p.hasPin) {
        setLocked(true);
        if (p.biometrics && Platform.OS !== "web") void promptBiometrics();
      }
      setReady(true);
    });

    const sub = AppState.addEventListener("change", (state) => {
      if (state === "background") {
        backgroundAtRef.current = Date.now();
        return;
      }
      if (state === "active") {
        const bgAt = backgroundAtRef.current;
        backgroundAtRef.current = null;
        // Skip auto-lock when returning from media/document/camera pickers
        if (Date.now() < suppressUntil) {
          suppressUntil = 0;
          return;
        }
        if (bgAt === null) return;
        const awayMs = Date.now() - bgAt;
        void loadLockPrefs().then((p) => {
          setBioAllowed(p.biometrics);
          if (!p.enabled || !p.hasPin) return;
          // timeoutMs === 0 means "Never lock after leaving app (only on fresh launch)"
          if (p.timeoutMs === 0) return;
          if (awayMs >= p.timeoutMs) {
            setLocked(true);
            setPinInput("");
            pinRef.current = "";
            setErrMsg("");
            if (p.biometrics && Platform.OS !== "web") void promptBiometrics();
          }
        });
      }
    });
    return () => {
      active = false;
      sub.remove();
    };
  }, [promptBiometrics]);

  const checkPin = useCallback(
    async (code: string) => {
      const saved = await AsyncStorage.getItem(LOCK_PIN_HASH_KEY);
      if (!saved) {
        setLocked(false);
        return;
      }
      const candidate = await hashPin(code);
      if (candidate === saved) {
        void triggerHaptic("success");
        setLocked(false);
        setPinInput("");
        pinRef.current = "";
        setErrMsg("");
      } else {
        void triggerHaptic("error");
        setErrMsg(t.incorrectPasscode);
        setPinInput("");
        pinRef.current = "";
      }
    },
    [t.incorrectPasscode],
  );

  // Web physical keyboard support (0-9, Backspace/Delete, Escape, Enter)
  useEffect(() => {
    if (Platform.OS !== "web" || !ready || !locked) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        const next = `${pinRef.current}${e.key}`.slice(0, 4);
        pinRef.current = next;
        setPinInput(next);
        setErrMsg("");
        if (next.length === 4) void checkPin(next);
      } else if (e.key === "Backspace" || e.key === "Delete") {
        e.preventDefault();
        const next = pinRef.current.slice(0, -1);
        pinRef.current = next;
        setPinInput(next);
        setErrMsg("");
      } else if (e.key === "Escape") {
        e.preventDefault();
        pinRef.current = "";
        setPinInput("");
        setErrMsg("");
      } else if (e.key === "Enter" && pinRef.current.length === 4) {
        e.preventDefault();
        void checkPin(pinRef.current);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [ready, locked, checkPin]);

  if (!ready || !locked) return <>{children}</>;

  return (
    <View style={[s.lockWrap, { backgroundColor: palette.canvas }]}>
      <MoxieMark size={74} />
      <Text style={[s.title, { color: palette.ink }]}>{t.moxieLocked}</Text>
      <Text style={{ fontSize: 13, color: palette.muted }}>
        {t.enterPasscode}
      </Text>

      <View style={s.dotRow}>
        {[0, 1, 2, 3].map((i) => (
          <View
            key={i}
            style={[
              s.dot,
              {
                backgroundColor:
                  i < pinInput.length ? palette.terracotta : "transparent",
                borderColor: errMsg ? palette.error : palette.border,
              },
            ]}
          />
        ))}
      </View>

      {!!errMsg && (
        <Text style={{ color: palette.error, fontSize: 12.5, fontWeight: "600" }}>
          {errMsg}
        </Text>
      )}

      <View style={s.pad}>
        {["1", "2", "3", "4", "5", "6", "7", "8", "9", "bio", "0", "del"].map((k) => {
          if (k === "bio") {
            return (
              <Pressable
                key={k}
                accessibilityRole="button"
                accessibilityLabel="Unlock with fingerprint"
                disabled={!bioAllowed || Platform.OS === "web"}
                onPress={() => void promptBiometrics()}
                style={[
                  s.key,
                  {
                    backgroundColor: palette.surface,
                    borderColor: palette.border,
                    opacity: !bioAllowed || Platform.OS === "web" ? 0.35 : 1,
                  },
                ]}
              >
                <FingerprintGlyph color={palette.accent} size={24} />
              </Pressable>
            );
          }
          if (k === "del") {
            return (
              <Pressable
                key={k}
                onPress={() => setPinInput((p) => p.slice(0, -1))}
                style={[s.key, { backgroundColor: palette.surface, borderColor: palette.border }]}
              >
                <Icon name="delete" size={19} color={palette.ink} />
              </Pressable>
            );
          }
          return (
            <Pressable
              key={k}
              onPress={() => {
                void triggerHaptic("selection");
                const next = `${pinRef.current}${k}`.slice(0, 4);
                pinRef.current = next;
                setPinInput(next);
                setErrMsg("");
                if (next.length === 4) void checkPin(next);
              }}
              style={[s.key, { backgroundColor: palette.card, borderColor: palette.border }]}
            >
              <Text style={{ fontSize: 22, fontWeight: "600", color: palette.ink }}>
                {k}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  lockWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 16,
    padding: 24,
  },
  title: { fontFamily: serif, fontSize: 26, fontWeight: "700" },
  dotRow: { flexDirection: "row", gap: 14, marginVertical: 6 },
  dot: { width: 16, height: 16, borderRadius: 8, borderWidth: 2 },
  pad: {
    width: 264,
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: 12,
    marginTop: 10,
  },
  key: {
    width: 78,
    height: 62,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
});
