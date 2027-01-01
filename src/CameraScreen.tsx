import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  Image,
  Linking,
  Platform,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import { manipulateAsync, SaveFormat } from "expo-image-manipulator";
import { deleteAsync } from "expo-file-system/legacy";
import { Detector } from "./inference/Detector";
import type { DetectorHandle, DetectorMessage } from "./inference/types";
import { useTheme } from "./theme";
import {
  AmbientOrbs,
  Button,
  cardShadow,
  Icon,
  PulseDot,
  styles as ui,
  useLayout,
} from "./ui";
import { interpretExpression, type ExpressionResult } from "./domain";

export function CameraScreen({
  onResult,
  onManual,
}: {
  onResult: (result: ExpressionResult) => void;
  onManual: () => void;
}) {
  const { palette } = useTheme();
  const { isWide } = useLayout();
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const detector = useRef<DetectorHandle>(null);
  const [modelReady, setModelReady] = useState(false);
  const [modelStatus, setModelStatus] = useState(
    "Loading on-device expression model…",
  );
  const [cameraReady, setCameraReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [active, setActive] = useState(AppState.currentState === "active");
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  const [fatal, setFatal] = useState(false);
  const pending = useRef<string | null>(null);
  const mounted = useRef(true);
  const captureLock = useRef(false);
  const timeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    mounted.current = true;
    const listener = AppState.addEventListener("change", (state) => {
      setActive(state === "active");
      if (state !== "active") setCameraReady(false);
    });
    return () => {
      mounted.current = false;
      pending.current = null;
      if (timeout.current) clearTimeout(timeout.current);
      listener.remove();
    };
  }, []);

  useEffect(() => {
    if (!permission?.granted || modelReady || fatal) return;
    const timer = setTimeout(() => {
      setError(
        "The expression reader is taking too long to start. Choose your mood or reopen the camera.",
      );
      setFatal(true);
    }, 600000);
    return () => clearTimeout(timer);
  }, [permission?.granted, modelReady, fatal]);

  function handleMessage(message: DetectorMessage) {
    if (!mounted.current || message.channel !== "moxie-detector") return;
    if (message.type === "progress") {
      setModelStatus(message.message ?? "Loading on-device expression model…");
      return;
    }
    if (message.type === "ready") {
      setModelReady(true);
      return;
    }
    if (message.code === "model") {
      setError(message.message ?? "The reader could not start.");
      setFatal(true);
      setBusy(false);
      captureLock.current = false;
      return;
    }
    if (!pending.current || message.id !== pending.current) return;
    if (timeout.current) clearTimeout(timeout.current);
    pending.current = null;
    captureLock.current = false;
    setBusy(false);
    if (message.type === "result" && message.scores)
      onResult({
        ...interpretExpression(message.scores, message.consistent),
        scores: message.scores,
        consistent: message.consistent,
        model: message.model,
      });
    else setError(message.message ?? "Please try another selfie.");
  }

  async function capture() {
    if (captureLock.current || !cameraReady || !modelReady || !camera.current)
      return;
    captureLock.current = true;
    setBusy(true);
    setError("");
    setPreview(null);
    const id = `${Date.now()}`;
    pending.current = id;
    const temporary: string[] = [];
    timeout.current = setTimeout(() => {
      pending.current = null;
      setBusy(false);
      setFatal(true);
      setError(
        "The scan timed out. Choose your mood or reopen the camera to try again.",
      );
    }, 30000);
    try {
      const photo = await camera.current.takePictureAsync({
        quality: 1,
        skipProcessing: false,
        shutterSound: false,
        ...(Platform.OS === "web" ? { isImageMirror: true } : {}),
      });
      if (!photo) throw new Error("The camera did not capture a photo.");
      temporary.push(photo.uri);
      const small = await manipulateAsync(
        photo.uri,
        [
          {
            resize:
              photo.width > photo.height
                ? { width: Math.min(photo.width, 960) }
                : { height: Math.min(photo.height, 960) },
          },
        ],
        { base64: true, compress: 0.95, format: SaveFormat.JPEG },
      );
      temporary.push(small.uri);
      if (!small.base64) throw new Error("The photo could not be prepared.");
      if (mounted.current && pending.current === id) {
        const data = `data:image/jpeg;base64,${small.base64}`;
        setPreview(data);
        detector.current?.analyze(data, id);
      }
    } catch {
      if (mounted.current && pending.current === id) {
        if (timeout.current) clearTimeout(timeout.current);
        pending.current = null;
        captureLock.current = false;
        setBusy(false);
        setError(
          "Could not take a selfie. Please try again or choose your mood.",
        );
      }
    } finally {
      if (Platform.OS !== "web")
        await Promise.all(
          temporary.map((uri) =>
            deleteAsync(uri, { idempotent: true }).catch(() => undefined),
          ),
        );
    }
  }

  const infoSide = (
    <View
      style={[
        s.infoCol,
        { backgroundColor: palette.card, borderColor: palette.border },
        isWide && { flex: 0.85 },
      ]}
    >
      <View style={[s.badge, { backgroundColor: palette.sageMist }]}>
        <PulseDot color={palette.terracotta} size={7} />
        <Text style={[s.badgeText, { color: palette.ink }]}>
          100% ON-DEVICE SANDBOX
        </Text>
      </View>
      <Text style={[ui.title, { color: palette.ink }]}>Let’s check in.</Text>
      <Text style={[ui.body, { color: palette.muted }]}>
        A selfie can suggest a visible expression using two slightly different
        face crops — you always decide how you’re actually feeling.
      </Text>
      <View
        style={[
          s.tips,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        <Text style={[s.tipTitle, { color: palette.ink }]}>
          For a clearer check
        </Text>
        {[
          "Face soft front light and hold the camera still",
          "When centered, tap Take a selfie to snap & analyze",
          "Nothing is uploaded or saved",
        ].map((tip) => (
          <View key={tip} style={s.tipRow}>
            <Icon name="check" size={14} color={palette.accent} />
            <Text style={[s.tipText, { color: palette.muted }]}>{tip}</Text>
          </View>
        ))}
      </View>
      <Button
        secondary
        title="I’ll choose my mood instead"
        onPress={onManual}
      />
      <View style={s.privacyRow}>
        <Icon name="shield" size={13} color={palette.muted} />
        <Text style={{ color: palette.muted, fontSize: 12 }}>
          No uploads. No facial identity tracking.
        </Text>
      </View>
    </View>
  );

  const cameraSide = !permission?.granted ? (
    <View
      style={[
        s.permission,
        { backgroundColor: palette.card, borderColor: palette.border },
        isWide && { flex: 1.15 },
      ]}
    >
      <AmbientOrbs compact />
      <View style={[s.camIconOrb, { backgroundColor: palette.terracotta }]}>
        <Icon name="camera" size={32} color="#FFFBF0" />
      </View>
      <Text
        style={[
          ui.title,
          { color: palette.ink, fontSize: 22, textAlign: "center" },
        ]}
      >
        Your camera, your choice.
      </Text>
      <Text
        style={[
          ui.body,
          { color: palette.muted, textAlign: "center", maxWidth: 320 },
        ]}
      >
        Use your front camera for a one-time expression check. The photo is
        processed entirely on this device.
      </Text>
      <Button
        terracotta
        title={
          permission && !permission.canAskAgain
            ? "Open camera settings"
            : "Allow camera"
        }
        onPress={() => {
          if (permission && !permission.canAskAgain) {
            if (Platform.OS === "web")
              setError(
                "Enable camera access in your browser’s site settings, then reload this page.",
              );
            else
              Linking.openSettings().catch(() =>
                setError("Please enable the camera in your phone’s settings."),
              );
          } else
            requestPermission().catch(() =>
              setError(
                "Camera permission could not be requested. Choose your mood instead.",
              ),
            );
        }}
      />
      {!!error && (
        <Text
          accessibilityRole="alert"
          style={{ color: palette.error, lineHeight: 20, textAlign: "center" }}
        >
          {error}
        </Text>
      )}
    </View>
  ) : (
    <View style={[s.camCol, isWide && { flex: 1.15 }]}>
      <Detector ref={detector} onMessage={handleMessage} />
      <View
        style={[
          s.cameraFrame,
          { backgroundColor: palette.anchorBg, borderColor: palette.border },
          isWide && { height: 420 },
        ]}
      >
        {active && (
          <CameraView
            ref={camera}
            style={StyleSheet.absoluteFill}
            facing="front"
            mode="picture"
            mirror
            onCameraReady={() => setCameraReady(true)}
            onMountError={() => {
              setCameraReady(false);
              setError(
                "Your camera is unavailable. Check permissions or choose your mood.",
              );
            }}
          />
        )}
        {preview && (
          <Image
            accessibilityLabel="The selfie being checked"
            source={{ uri: preview }}
            style={StyleSheet.absoluteFill}
            resizeMode="contain"
          />
        )}
        <View style={s.cameraCaption}>
          <Text style={{ color: "#FAF6E6", fontSize: 12, fontWeight: "600", textAlign: "center" }}>
            Hold still to frame your face, then tap Take a selfie below.
          </Text>
        </View>
        {busy && (
          <View style={s.busy}>
            <ActivityIndicator size="large" color="#FAF6E6" />
            <Text style={{ color: "#FAF6E6", marginTop: 12, textAlign: "center", paddingHorizontal: 20 }}>
              Analyzing your framing &amp; expression on-device…
            </Text>
          </View>
        )}
      </View>
      {!preview && (
        <Button
          terracotta
          title={
            busy
              ? "Reading your expression…"
              : !modelReady && !fatal
                ? "Loading on-device model…"
                : "Take a selfie"
          }
          icon="camera"
          onPress={capture}
          disabled={!modelReady || !cameraReady || busy || fatal || !active}
        />
      )}
      {!modelReady && !fatal && (
        <Text
          accessibilityLiveRegion="polite"
          style={[ui.body, { color: palette.muted }]}
        >
          {modelStatus}
        </Text>
      )}
      {preview && !busy && (
        <Button
          terracotta
          icon="refresh-cw"
          title="Retake photo"
          onPress={() => {
            setPreview(null);
            setError("");
          }}
        />
      )}
      {!!error && (
        <Text
          accessibilityRole="alert"
          style={{ color: palette.error, lineHeight: 20 }}
        >
          {error}
        </Text>
      )}
    </View>
  );

  return (
    <View style={[s.layout, isWide && s.layoutWide]}>
      {isWide ? (
        <>
          {cameraSide}
          {infoSide}
        </>
      ) : (
        <>
          <View style={{ gap: 6 }}>
            <Text style={[ui.eyebrow, { color: palette.terracotta }]}>
              A MOMENT FOR YOU
            </Text>
            <Text style={[ui.title, { color: palette.ink }]}>
              Let’s check in.
            </Text>
            <Text style={[ui.body, { color: palette.muted }]}>
              A selfie can suggest a visible expression. You decide how you’re
              actually feeling.
            </Text>
          </View>
          {cameraSide}
          <Button
            secondary
            title="I’ll choose my mood instead"
            onPress={onManual}
          />
          <View style={s.privacyRow}>
            <Icon name="shield" size={13} color={palette.muted} />
            <Text style={{ color: palette.muted, fontSize: 12 }}>
              No uploads. No facial identity tracking.
            </Text>
          </View>
        </>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  layout: { gap: 18 },
  layoutWide: { flexDirection: "row", alignItems: "flex-start", gap: 26 },
  camCol: { gap: 14 },
  infoCol: {
    borderWidth: 1,
    borderRadius: 24,
    padding: 24,
    gap: 16,
    ...cardShadow,
  },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    alignSelf: "flex-start",
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  badgeText: { fontSize: 10, fontWeight: "700", letterSpacing: 1 },
  tips: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 15,
    gap: 8,
  },
  tipTitle: { fontSize: 13, fontWeight: "700" },
  tipRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  tipText: { fontSize: 13, flex: 1 },
  permission: {
    borderRadius: 26,
    padding: 32,
    borderWidth: 1,
    gap: 16,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    minHeight: 330,
    ...cardShadow,
  },
  camIconOrb: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  cameraFrame: {
    height: 360,
    borderRadius: 26,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    ...cardShadow,
  },
  cameraCaption: {
    position: "absolute",
    bottom: 14,
    backgroundColor: "#2E241ECC",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
  },
  busy: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: "#2E241ECC",
    alignItems: "center",
    justifyContent: "center",
  },
  privacyRow: {
    flexDirection: "row",
    gap: 7,
    alignItems: "center",
    justifyContent: "center",
  },
});
