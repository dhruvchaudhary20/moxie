import React, { useEffect, useRef, useState } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";
import * as Location from "expo-location";
import { Pedometer } from "expo-sensors";
import { ActivityArtSvg, ProgressRingSvg } from "../artwork";
import { useTheme } from "../theme";
import { Button, cardShadow, Icon, PulseDot, serif } from "../ui";
import { formatClock, haversineMeters } from "./helpers";
import type { ActivityViewProps } from "./types";

const TARGET_METERS = 200;
const TARGET_STEPS = 250;
const PARTIAL_METERS = 50;
const PARTIAL_STEPS = 60;
const IDLE_TIMEOUT_MS = 15000;

export function WalkActivity({ activity, onFinish }: ActivityViewProps) {
  const { palette } = useTheme();
  const [tracking, setTracking] = useState(false);
  const [distance, setDistance] = useState(0);
  const [steps, setSteps] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [statusNote, setStatusNote] = useState(
    "Tap Start Walk to begin live distance and step tracking on this device.",
  );
  const [moving, setMoving] = useState(false);
  const [sensorError, setSensorError] = useState("");
  const [hasFix, setHasFix] = useState(false);

  const lastCoord = useRef<{ lat: number; lon: number } | null>(null);
  const lastProgressAt = useRef<number>(0);
  const startedAt = useRef<number>(0);
  const locSub = useRef<{ remove: () => void } | null>(null);
  const pedSub = useRef<{ remove: () => void } | null>(null);
  const webWatchId = useRef<number | null>(null);

  const addDistance = (meters: number) => {
    if (!Number.isFinite(meters) || meters < 1.5 || meters > 120) return;
    setDistance((prev) => prev + meters);
    lastProgressAt.current = Date.now();
    setMoving(true);
  };

  const stopSubscriptions = () => {
    locSub.current?.remove();
    locSub.current = null;
    pedSub.current?.remove();
    pedSub.current = null;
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
      setElapsed(Math.floor((Date.now() - startedAt.current) / 1000));
      if (Date.now() - lastProgressAt.current > IDLE_TIMEOUT_MS) {
        setMoving(false);
      }
    }, 500);
    return () => clearInterval(interval);
  }, [tracking]);

  async function startWalk() {
    setSensorError("");
    startedAt.current = Date.now();
    lastProgressAt.current = Date.now();
    lastCoord.current = null;
    setTracking(true);
    setMoving(true);

    if (Platform.OS === "web") {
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
            setHasFix(true);
            const { latitude, longitude } = pos.coords;
            if (lastCoord.current) {
              const d = haversineMeters(
                lastCoord.current.lat,
                lastCoord.current.lon,
                latitude,
                longitude,
              );
              if (d >= 2) {
                addDistance(d);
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

    // Native iOS / Android: expo-location + expo-sensors Pedometer
    let startedAny = false;
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status === "granted") {
        locSub.current = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.High,
            distanceInterval: 3,
            timeInterval: 2000,
          },
          (location) => {
            setHasFix(true);
            const { latitude, longitude } = location.coords;
            if (lastCoord.current) {
              const d = haversineMeters(
                lastCoord.current.lat,
                lastCoord.current.lon,
                latitude,
                longitude,
              );
              if (d >= 1.5) {
                addDistance(d);
                lastCoord.current = { lat: latitude, lon: longitude };
              }
            } else {
              lastCoord.current = { lat: latitude, lon: longitude };
            }
          },
        );
        startedAny = true;
      } else {
        setSensorError(
          "Location permission denied — tracking steps only if available.",
        );
      }
    } catch {
      setSensorError("Location tracking could not start on this device.");
    }

    try {
      const available = await Pedometer.isAvailableAsync();
      if (available) {
        pedSub.current = Pedometer.watchStepCount((result) => {
          setSteps((prev) => {
            if (result.steps > prev) {
              lastProgressAt.current = Date.now();
              setMoving(true);
            }
            return result.steps;
          });
        });
        startedAny = true;
      }
    } catch {
      // Pedometer optional when unavailable
    }

    setStatusNote(
      startedAny
        ? "Walk at your own pace — distance and steps stay strictly on this device."
        : "Neither GPS nor step counter is available right now. Check permissions and try again.",
    );
  }

  function handleDemoWalk() {
    if (!tracking) {
      startedAt.current = Date.now();
      setTracking(true);
    }
    setDistance((prev) => prev + 50);
    setSteps((prev) => prev + 65);
    lastProgressAt.current = Date.now();
    setMoving(true);
  }

  const distancePct = distance / TARGET_METERS;
  const stepsPct = steps / TARGET_STEPS;
  const overallProgress = Math.min(1, Math.max(distancePct, stepsPct));
  const goalReached = distance >= TARGET_METERS || steps >= TARGET_STEPS;
  const partialEligible =
    distance >= PARTIAL_METERS || steps >= PARTIAL_STEPS;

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
            {tracking && moving && (
              <PulseDot color={palette.card} size={7} />
            )}
            <Text
              style={[
                s.statusText,
                {
                  color: moving
                    ? "#FFFBF0"
                    : tracking
                      ? palette.ink
                      : palette.muted,
                },
              ]}
            >
              {!tracking
                ? "READY"
                : moving
                  ? "Moving"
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
            <Icon name="clock" size={14} color={palette.slate} />
            <Text style={[s.metricVal, { color: palette.ink }]}>
              {formatClock(elapsed)}
            </Text>
            <Text style={[s.metricKey, { color: palette.muted }]}>Elapsed</Text>
          </View>
        </View>

        <Text style={[s.note, { color: palette.ink }]}>
          {hasFix ? "GPS signal locked · " : ""}
          {statusNote}
        </Text>
      </View>

      {!!sensorError && (
        <Text style={{ color: palette.error, fontSize: 13, lineHeight: 19 }}>
          {sensorError}
        </Text>
      )}

      {!tracking && (
        <Button
          terracotta
          icon="play"
          title="Start Walk"
          onPress={() => void startWalk()}
        />
      )}

      {tracking && !goalReached && (
        <Button
          subtle
          icon="pause"
          title="Pause tracking"
          onPress={() => {
            stopSubscriptions();
            setTracking(false);
            setMoving(false);
          }}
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
    gap: 18,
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
  centerGauge: { alignItems: "center", paddingVertical: 6 },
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
  note: { fontSize: 12, lineHeight: 18, textAlign: "center", opacity: 0.85 },
});
