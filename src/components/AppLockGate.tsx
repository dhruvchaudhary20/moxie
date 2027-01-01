import React, { useEffect, useState } from "react";
import { AppState, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Crypto from "expo-crypto";
import { useTheme } from "../theme";
import { triggerHaptic } from "../services/haptics";
import { Icon, MoxieMark, serif } from "../ui";

const LOCK_ENABLED_KEY = "moxie.applock.enabled.v1";
const LOCK_PIN_HASH_KEY = "moxie.applock.pinhash.v1";
const LOCK_BIO_KEY = "moxie.applock.bio.v1";

export type LockPrefs = {
  enabled: boolean;
  hasPin: boolean;
  biometrics: boolean;
  biometricType: string;
};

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
    if (types.includes(LA.AuthenticationType.FACIAL_RECOGNITION)) return "Face unlock";
    if (types.includes(LA.AuthenticationType.FINGERPRINT)) return "Fingerprint";
    return "Device biometrics";
  } catch {
    return "Unavailable";
  }
}

export async function loadLockPrefs(): Promise<LockPrefs> {
  const [en, pinHash, bio, bioLabel] = await Promise.all([
    AsyncStorage.getItem(LOCK_ENABLED_KEY).catch(() => null),
    AsyncStorage.getItem(LOCK_PIN_HASH_KEY).catch(() => null),
    AsyncStorage.getItem(LOCK_BIO_KEY).catch(() => null),
    getBiometricLabel(),
  ]);
  return {
    enabled: en === "1",
    hasPin: Boolean(pinHash),
    biometrics: bio !== "0",
    biometricType: bioLabel,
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

export function AppLockGate({ children }: { children: React.ReactNode }) {
  const { palette } = useTheme();
  const [ready, setReady] = useState(false);
  const [locked, setLocked] = useState(false);
  const [pinInput, setPinInput] = useState("");
  const [errMsg, setErrMsg] = useState("");
  const [bioAllowed, setBioAllowed] = useState(true);
  const [bioLabel, setBioLabel] = useState("Biometrics");

  const promptBiometrics = async () => {
    if (Platform.OS === "web") return;
    try {
      const LA = await import("expo-local-authentication");
      const ok = await LA.hasHardwareAsync();
      const enrolled = await LA.isEnrolledAsync();
      if (!ok || !enrolled) return;
      const res = await LA.authenticateAsync({
        promptMessage: "Unlock Moxie",
        fallbackLabel: "Use passcode",
      });
      if (res.success) {
        void triggerHaptic("success");
        setLocked(false);
        setPinInput("");
        setErrMsg("");
      }
    } catch {
      // Fall back to PIN
    }
  };

  useEffect(() => {
    let active = true;
    void loadLockPrefs().then((p) => {
      if (!active) return;
      setBioAllowed(p.biometrics);
      setBioLabel(p.biometricType);
      if (p.enabled && p.hasPin) {
        setLocked(true);
        if (p.biometrics && Platform.OS !== "web") void promptBiometrics();
      }
      setReady(true);
    });

    const sub = AppState.addEventListener("change", (state) => {
      if (state === "background") {
        void loadLockPrefs().then((p) => {
          if (p.enabled && p.hasPin) {
            setLocked(true);
            setPinInput("");
            setErrMsg("");
          }
        });
      }
    });
    return () => {
      active = false;
      sub.remove();
    };
  }, []);

  const checkPin = async (code: string) => {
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
      setErrMsg("");
    } else {
      void triggerHaptic("error");
      setErrMsg("Incorrect passcode.");
      setPinInput("");
    }
  };

  if (!ready || !locked) return <>{children}</>;

  return (
    <View style={[s.lockWrap, { backgroundColor: palette.canvas }]}>
      <MoxieMark size={74} />
      <Text style={[s.title, { color: palette.ink }]}>Moxie is locked</Text>
      <Text style={{ fontSize: 13, color: palette.muted }}>
        Enter your 4-digit passcode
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
                <Icon
                  name={bioLabel.toLowerCase().includes("face") ? "smile" : "lock"}
                  size={20}
                  color={palette.accent}
                />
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
                const next = `${pinInput}${k}`.slice(0, 4);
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
