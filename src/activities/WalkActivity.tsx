import React, { useEffect, useRef, useState } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";
import * as Location from "expo-location";
import { Accelerometer, Pedometer } from "expo-sensors";
import { ActivityArtSvg, ProgressRingSvg } from "../artwork";
import { useTheme } from "../theme";
import { Button, cardShadow, Icon, PulseDot, serif } from "../ui";
import { formatClock, haversineMeters } from "./helpers";
import type { ActivityViewProps } from "./types";

const TARGET_METERS = 200;
const TARGET_STEPS = 250;
const PARTIAL_METERS = 50;
const PARTIAL_STEPS = 60;
const IDLE_TIMEOUT_MS = 12000;
const STRIDE_METERS = 0.75; // average adult walking stride for indoor fusion
const MAX_GPS_ACCURACY_M = 28; // ignore noisy indoor cell/Wi-Fi drift

export function WalkActivity({ activity, onFinish }: ActivityViewProps) {
  const { palette } = useTheme();
  const [tracking, setTracking] = useState(false);
  const [gpsDistance, setGpsDistance] = useState(0);
  const [steps, setSteps] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [statusNote, setStatusNote] = useState(
    "Uses Physical Activity step tracking + motion fusion + filtered GPS.",
  );
  const [sensorLabel, setSensorLabel] = useState("READY");
  const [moving, setMoving] = useState(false);
  const [sensorError, setSensorError] = useState("");
  const [hasFix, setHasFix] = useState(false);

  const lastCoord = useRef<{ lat: number; lon: number } | null>(null);
  const lastProgressAt = useRef<number>(0);
  const lastStepAt = useRef<number>(0);
  const accumulatedSec = useRef<number>(0);
  const segmentStartMs = useRef<number>(0);
  const baseStepsRef = useRef<number>(0);
  const hardwareStepsRef = useRef<number>(0);
  const accelStepsRef = useRef<number>(0);
  const usingHardwarePed = useRef<boolean>(false);

  // Accelerometer low-pass gravity filter + peak hysteresis for gait detection
  const gravityRef = useRef<number>(1.0);
  const aboveThresholdRef = useRef<boolean>(false);
  const lastPeakAtRef = useRef<number>(0);

  const locSub = useRef<{ remove: () => void } | null>(null);
  const pedSub = useRef<{ remove: () => void } | null>(null);
  const accelSub = useRef<{ remove: () => void } | null>(null);
  const webWatchId = useRef<number | null>(null);

  const recordStepBump = (nextTotal: number) => {
    setSteps((prev) => {
      if (nextTotal > prev) {
        const now = Date.now();
        lastStepAt.current = now;
        lastProgressAt.current = now;
        setMoving(true);
        return nextTotal;
      }
      return prev;
    });
  };

  const addGpsDistance = (meters: number) => {
    if (!Number.isFinite(meters) || meters < 2 || meters > 120) return;
    // Reject tiny indoor drift unless corroborated by recent physical steps.
    const recentlyStepped = Date.now() - lastStepAt.current < 8000;
    if (!recentlyStepped && meters < 7) return;
    setGpsDistance((prev) => prev + meters);
    lastProgressAt.current = Date.now();
    setMoving(true);
  };

  const stopSubscriptions = () => {
    locSub.current?.remove();
    locSub.current = null;
    pedSub.current?.remove();
    pedSub.current = null;
    accelSub.current?.remove();
    accelSub.current = null;
    if (
      Platform.OS === "web" &&
      webWatchId.current !== null &&
      typeof navigator !== "undefined" &&
      navigator.geolocation
    ) {
      navigator.geolocation.clearWatch(webWatchId.current);
      webWatchId.current = null;
    }
  };

  useEffect(() => {
    return () => stopSubscriptions();
  }, []);

  useEffect(() => {
    if (!tracking) return;
    const interval = setInterval(() => {
      const segSec = Math.floor((Date.now() - segmentStartMs.current) / 1000);
      setElapsed(accumulatedSec.current + segSec);
      if (Date.now() - lastProgressAt.current > IDLE_TIMEOUT_MS) {
        setMoving(false);
      }
    }, 500);
    return () => clearInterval(interval);
  }, [tracking]);

  async function startWalk() {
    setSensorError("");
    stopSubscriptions();
    segmentStartMs.current = Date.now();
    lastProgressAt.current = Date.now();
    lastCoord.current = null;
    baseStepsRef.current = steps;
    hardwareStepsRef.current = 0;
    accelStepsRef.current = 0;
    usingHardwarePed.current = false;
    setTracking(true);
    setMoving(true);

    if (Platform.OS === "web") {
      setSensorLabel("GPS (WEB)");
      if (typeof navigator === "undefined" || !navigator.geolocation) {
        setStatusNote(
          "GPS is unavailable in this browser. Use Demo Walk (+50m) below to test the flow.",
        );
        return;
      }
      setStatusNote(
        "Listening to browser geolocation. If your desktop lacks GPS, use Demo Walk (+50m).",
      );
      try {
        webWatchId.current = navigator.geolocation.watchPosition(
          (pos) => {
            if (
              typeof pos.coords.accuracy === "number" &&
              pos.coords.accuracy > MAX_GPS_ACCURACY_M
            ) {
              return;
            }
            setHasFix(true);
            const { latitude, longitude } = pos.coords;
            if (lastCoord.current) {
              const d = haversineMeters(
                lastCoord.current.lat,
                lastCoord.current.lon,
                latitude,
                longitude,
              );
              if (d >= 3) {
                setGpsDistance((prev) => prev + d);
                lastProgressAt.current = Date.now();
                setMoving(true);
                lastCoord.current = { lat: latitude, lon: longitude };
              }
            } else {
              lastCoord.current = { lat: latitude, lon: longitude };
            }
          },
          () => {
            setSensorError(
              "Browser GPS unavailable or denied. Use Demo Walk (+50m) to preview completion on desktop.",
            );
          },
          { enableHighAccuracy: true, maximumAge: 3000, timeout: 10000 },
        );
      } catch {
        setSensorError(
          "Could not start geolocation. Use Demo Walk (+50m) on desktop.",
        );
      }
      return;
    }

    // Native Android / iOS: request Physical Activity (ACTIVITY_RECOGNITION) first!
    const warnings: string[] = [];
    let hasPed = false;
    let hasAccel = false;
    let hasGps = false;

    try {
      const pedAvail = await Pedometer.isAvailableAsync();
      if (pedAvail) {
        const pedPerm = await Pedometer.requestPermissionsAsync();
        if (pedPerm.status === "granted") {
          pedSub.current = Pedometer.watchStepCount((result) => {
            if (result.steps > 0) {
              usingHardwarePed.current = true;
              hardwareStepsRef.current = result.steps;
              recordStepBump(baseStepsRef.current + result.steps);
            }
          });
          hasPed = true;
        } else {
          warnings.push(
            "Physical activity permission denied — falling back to motion sensor.",
          );
        }
      }
    } catch {
      // Hardware step counter optional when accelerometer fallback runs
    }

    // Accelerometer gait detector: works indoors & backs up hardware Pedometer immediately
    try {
      const accelAvail = await Accelerometer.isAvailableAsync();
      if (accelAvail) {
        Accelerometer.setUpdateInterval(80);
        accelSub.current = Accelerometer.addListener(({ x, y, z }) => {
          const mag = Math.hypot(x, y, z);
          gravityRef.current = 0.85 * gravityRef.current + 0.15 * mag;
          const linear = mag - gravityRef.current;
          const now = Date.now();
          if (
            linear > 0.18 &&
            !aboveThresholdRef.current &&
            now - lastPeakAtRef.current > 320
          ) {
            aboveThresholdRef.current = true;
            lastPeakAtRef.current = now;
            accelStepsRef.current += 1;
            if (!usingHardwarePed.current) {
              recordStepBump(baseStepsRef.current + accelStepsRef.current);
            }
          } else if (linear < 0.08) {
            aboveThresholdRef.current = false;
          }
        });
        hasAccel = true;
      }
    } catch {
      // Accelerometer optional
    }

    // Filtered foreground GPS fusion (accuracy <= 28m)
    try {
      const locPerm = await Location.requestForegroundPermissionsAsync();
      if (locPerm.status === "granted") {
        locSub.current = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.High,
            distanceInterval: 3,
            timeInterval: 2000,
          },
          (location) => {
            const acc = location.coords.accuracy;
            if (typeof acc === "number" && acc > MAX_GPS_ACCURACY_M) return;
            setHasFix(true);
            const { latitude, longitude } = location.coords;
            if (lastCoord.current) {
              const d = haversineMeters(
                lastCoord.current.lat,
                lastCoord.current.lon,
                latitude,
                longitude,
              );
              if (d >= 2.5) {
                addGpsDistance(d);
                lastCoord.current = { lat: latitude, lon: longitude };
              }
            } else {
              lastCoord.current = { lat: latitude, lon: longitude };
            }
          },
        );
        hasGps = true;
      } else {
        warnings.push("Location denied — using step & motion distance.");
      }
    } catch {
      warnings.push("Location unavailable — using step & motion distance.");
    }

    if (warnings.length) setSensorError(warnings.join(" "));

    if (hasPed && hasGps) setSensorLabel("Steps + GPS");
    else if (hasAccel && hasGps) setSensorLabel("Motion + GPS");
    else if (hasPed) setSensorLabel("Step sensor");
    else if (hasAccel) setSensorLabel("Motion steps");
    else if (hasGps) setSensorLabel("GPS only");
    else setSensorLabel("No sensors");

    setStatusNote(
      hasPed || hasAccel || hasGps
        ? "Tracking steps & stride distance cleanly on-device — works indoors and outdoors."
        : "Enable Physical Activity or Location permission in Android Settings to track walks.",
    );
  }

  function pauseWalk() {
    accumulatedSec.current = elapsed;
    stopSubscriptions();
    setTracking(false);
    setMoving(false);
  }

  function resetWalk() {
    stopSubscriptions();
    accumulatedSec.current = 0;
    baseStepsRef.current = 0;
    hardwareStepsRef.current = 0;
    accelStepsRef.current = 0;
    usingHardwarePed.current = false;
    lastCoord.current = null;
    setTracking(false);
    setMoving(false);
    setHasFix(false);
    setGpsDistance(0);
    setSteps(0);
    setElapsed(0);
    setSensorError("");
    setSensorLabel("READY");
    setStatusNote(
      "Uses Physical Activity step tracking + motion fusion + filtered GPS.",
    );
  }

  function handleDemoWalk() {
    if (!tracking) {
      segmentStartMs.current = Date.now();
      setTracking(true);
      setSensorLabel("Demo");
    }
    setGpsDistance((prev) => prev + 50);
    setSteps((prev) => prev + 65);
    lastStepAt.current = Date.now();
    lastProgressAt.current = Date.now();
    setMoving(true);
  }

  // Fuse GPS distance with stride-based step distance (works indoors without drifting!)
  const strideDistance = steps * STRIDE_METERS;
  const distance = Math.max(gpsDistance, strideDistance);
  const cadence = elapsed >= 6 ? Math.round((steps / elapsed) * 60) : 0;
  const estKcal = Math.round(steps * 0.04);

  const distancePct = distance / TARGET_METERS;
  const stepsPct = steps / TARGET_STEPS;
  const overallProgress = Math.min(1, Math.max(distancePct, stepsPct));
  const goalReached = distance >= TARGET_METERS || steps >= TARGET_STEPS;
  const partialEligible =
    distance >= PARTIAL_METERS || steps >= PARTIAL_STEPS;
  const hasProgress = elapsed > 0 || steps > 0 || distance > 0;

  const finish = (partial: boolean) => {
    stopSubscriptions();
    setTracking(false);
    const meters = Math.round(distance);
    const summary = partial
      ? `Partial walk logged: ${meters}m · ${steps} steps in ${formatClock(elapsed)}.`
      : `Completed scenic walk: ${meters}m · ${steps} steps in ${formatClock(elapsed)}.`;
    onFinish(summary, {
      type: "walk",
      timestamp: Date.now(),
      distanceMeters: meters,
      steps,
      elapsedSeconds: elapsed,
      partial,
    });
  };

  return (
    <View style={{ gap: 16 }}>
      <View
        style={[
          s.stage,
          {
            backgroundColor: palette.tints.walk,
            borderColor: palette.border,
          },
        ]}
      >
        <View style={s.topRow}>
          <View
            style={[
              s.statusPill,
              {
                backgroundColor: moving
                  ? palette.accent
                  : tracking
                    ? palette.amberSoft
                    : palette.card,
                borderColor: palette.border,
              },
            ]}
          >
            {tracking && moving && <PulseDot color={palette.card} size={7} />}
            <Text
              style={[
                s.statusText,
                {
                  color: moving
                    ? palette.mode === "dark"
                      ? "#14110E"
                      : "#FFFBF0"
                    : tracking
                      ? palette.ink
                      : palette.muted,
                },
              ]}
            >
              {!tracking
                ? hasProgress
                  ? `PAUSED · ${sensorLabel}`
                  : sensorLabel
                : moving
                  ? `Walking · ${sensorLabel}`
                  : "Paused — keep walking"}
            </Text>
          </View>
          <Text style={[s.targetLabel, { color: palette.ink }]}>
            Goal: {TARGET_METERS}m or {TARGET_STEPS} steps
          </Text>
        </View>

        <View style={s.centerGauge}>
          <ProgressRingSvg
            size={168}
            strokeWidth={12}
            progress={overallProgress}
            duration={420}
            color={goalReached ? palette.accent : palette.terracotta}
            trackColor={palette.border}
          >
            <View style={{ alignItems: "center", gap: 2 }}>
              <ActivityArtSvg id={activity.id} size={46} />
              <Text style={[s.bigNum, { color: palette.ink }]}>
                {distance >= 1000
                  ? `${(distance / 1000).toFixed(2)} km`
                  : `${Math.round(distance)} m`}
              </Text>
              <Text style={[s.subLabel, { color: palette.muted }]}>
                {Math.round(overallProgress * 100)}% of target
              </Text>
            </View>
          </ProgressRingSvg>
        </View>

        <View style={s.metricsRow}>
          <View
            style={[
              s.metricTile,
              { backgroundColor: palette.card, borderColor: palette.border },
            ]}
          >
            <Icon name="activity" size={14} color={palette.accent} />
            <Text style={[s.metricVal, { color: palette.ink }]}>{steps}</Text>
            <Text style={[s.metricKey, { color: palette.muted }]}>Steps</Text>
          </View>
          <View
            style={[
              s.metricTile,
              { backgroundColor: palette.card, borderColor: palette.border },
            ]}
          >
            <Icon name="navigation" size={14} color={palette.terracotta} />
            <Text style={[s.metricVal, { color: palette.ink }]}>
              {Math.round(distance)}m
            </Text>
            <Text style={[s.metricKey, { color: palette.muted }]}>Distance</Text>
          </View>
          <View
            style={[
              s.metricTile,
              { backgroundColor: palette.card, borderColor: palette.border },
            ]}
          >
            <Icon name="clock" size={14} color={palette.slate} />
            <Text style={[s.metricVal, { color: palette.ink }]}>
              {formatClock(elapsed)}
            </Text>
            <Text style={[s.metricKey, { color: palette.muted }]}>Elapsed</Text>
          </View>
        </View>

        <View style={s.subMetricsRow}>
          <View
            style={[
              s.subMetricPill,
              { backgroundColor: palette.card, borderColor: palette.border },
            ]}
          >
            <Icon name="trending-up" size={12} color={palette.amber} />
            <Text style={[s.subMetricTxt, { color: palette.ink }]}>
              {cadence} spm cadence
            </Text>
          </View>
          <View
            style={[
              s.subMetricPill,
              { backgroundColor: palette.card, borderColor: palette.border },
            ]}
          >
            <Icon name="zap" size={12} color={palette.terracotta} />
            <Text style={[s.subMetricTxt, { color: palette.ink }]}>
              ~{estKcal} kcal
            </Text>
          </View>
        </View>

        <Text style={[s.note, { color: palette.ink }]}>
          {hasFix ? "GPS locked · " : ""}
          {statusNote}
        </Text>
      </View>

      {!!sensorError && (
        <Text style={{ color: palette.error, fontSize: 13, lineHeight: 19 }}>
          {sensorError}
        </Text>
      )}

      {!tracking && (
        <View style={{ flexDirection: "row", gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Button
              terracotta
              icon="play"
              title={hasProgress ? "Resume Walk" : "Start Walk"}
              onPress={() => void startWalk()}
            />
          </View>
          {hasProgress && (
            <Button
              subtle
              icon="rotate-ccw"
              title="Reset"
              onPress={resetWalk}
            />
          )}
        </View>
      )}

      {tracking && !goalReached && (
        <Button
          subtle
          icon="pause"
          title="Pause tracking"
          onPress={pauseWalk}
        />
      )}

      {Platform.OS === "web" && (
        <Button
          secondary
          icon="plus-circle"
          title="Demo Walk (+50m)"
          onPress={handleDemoWalk}
        />
      )}

      <Button
        icon="check"
        title={
          goalReached
            ? "Finish activity"
            : partialEligible
              ? "Finish partial walk"
              : `Walk ${PARTIAL_METERS}m or ${PARTIAL_STEPS} steps to unlock`
        }
        disabled={!goalReached && !partialEligible}
        onPress={() => finish(!goalReached)}
      />
    </View>
  );
}

const s = StyleSheet.create({
  stage: {
    borderRadius: 26,
    borderWidth: 1,
    padding: 20,
    gap: 16,
    ...cardShadow,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 8,
  },
  statusPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  statusText: { fontSize: 11, fontWeight: "700", letterSpacing: 0.4 },
  targetLabel: { fontSize: 12, fontWeight: "700" },
  centerGauge: { alignItems: "center", paddingVertical: 4 },
  bigNum: {
    fontFamily: serif,
    fontSize: 28,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  subLabel: { fontSize: 11, fontWeight: "600" },
  metricsRow: { flexDirection: "row", gap: 10 },
  metricTile: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 16,
    padding: 12,
    alignItems: "center",
    gap: 3,
  },
  metricVal: {
    fontSize: 18,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  metricKey: { fontSize: 11, fontWeight: "600" },
  subMetricsRow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 10,
    flexWrap: "wrap",
  },
  subMetricPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  subMetricTxt: {
    fontSize: 11,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  note: { fontSize: 12, lineHeight: 18, textAlign: "center", opacity: 0.85 },
});
