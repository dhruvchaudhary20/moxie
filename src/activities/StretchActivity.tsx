import React, { useEffect, useRef, useState } from "react";
import { Animated, Easing, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { Accelerometer } from "expo-sensors";
import { ProgressRingSvg } from "../artwork";
import { AmbientNoisePlayer } from "../components/AmbientNoisePlayer";
import { useTheme } from "../theme";
import { Button, cardShadow, Icon, serif } from "../ui";
import { stretchMedia } from "./stretchMedia";
import { StretchMediaView } from "./StretchMediaView";
import type { ActivityViewProps } from "./types";

const STEP_SECONDS = 30;

export function StretchActivity({ onFinish }: ActivityViewProps) {
  const { palette } = useTheme();
  const [stepIdx, setStepIdx] = useState(0);
  const [completedSteps, setCompletedSteps] = useState<number[]>([]);
  const [remaining, setRemaining] = useState(STEP_SECONDS);
  const [running, setRunning] = useState(false);
  const [motionEvents, setMotionEvents] = useState(0);
  const [motionActive, setMotionActive] = useState(false);
  const [holdAnim] = useState(() => new Animated.Value(0));
  const [holdActive, setHoldActive] = useState(false);

  const lastMag = useRef<number | null>(null);
  const holdAnimRef = useRef<Animated.CompositeAnimation | null>(null);

  useEffect(() => {
    if (Platform.OS === "web") return;
    let sub: { remove: () => void } | null = null;
    let active = true;
    Accelerometer.isAvailableAsync()
      .then((ok) => {
        if (!ok || !active) return;
        Accelerometer.setUpdateInterval(350);
        sub = Accelerometer.addListener(({ x, y, z }) => {
          const mag = Math.hypot(x, y, z);
          if (
            lastMag.current !== null &&
            Math.abs(mag - lastMag.current) > 0.14
          ) {
            setMotionEvents((prev) => prev + 1);
            setMotionActive(true);
            setTimeout(() => {
              if (active) setMotionActive(false);
            }, 1500);
          }
          lastMag.current = mag;
        });
      })
      .catch(() => {});
    return () => {
      active = false;
      sub?.remove();
    };
  }, []);

  useEffect(() => {
    if (!running || remaining <= 0) return;
    const timer = setInterval(() => {
      setRemaining((prev) => {
        if (prev <= 1) {
          setRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [running, remaining]);

  const stopHold = () => {
    holdAnimRef.current?.stop();
    holdAnimRef.current = null;
    setHoldActive(false);
    Animated.timing(holdAnim, {
      toValue: 0,
      duration: 180,
      easing: Easing.out(Easing.quad),
      useNativeDriver: false,
    }).start();
  };

  useEffect(() => () => {
    holdAnimRef.current?.stop();
  }, []);

  const markStepDone = () => {
    stopHold();
    const updated = completedSteps.includes(stepIdx)
      ? completedSteps
      : [...completedSteps, stepIdx];
    setCompletedSteps(updated);
    const nextIncomplete = stretchMedia.findIndex(
      (_, idx) => !updated.includes(idx),
    );
    if (nextIncomplete !== -1) {
      setStepIdx(nextIncomplete);
      setRemaining(STEP_SECONDS);
      setRunning(false);
    }
  };

  const selectStep = (idx: number) => {
    if (idx === stepIdx) return;
    stopHold();
    setStepIdx(idx);
    setRemaining(completedSteps.includes(idx) ? 0 : STEP_SECONDS);
    setRunning(false);
  };

  const startHoldComplete = () => {
    if (remaining > 0 || completedSteps.includes(stepIdx)) return;
    holdAnimRef.current?.stop();
    holdAnim.setValue(0);
    setHoldActive(true);
    const anim = Animated.timing(holdAnim, {
      toValue: 1,
      duration: 700,
      easing: Easing.linear,
      useNativeDriver: false,
    });
    holdAnimRef.current = anim;
    anim.start(({ finished }) => {
      if (finished) markStepDone();
    });
  };

  const current = stretchMedia[stepIdx];
  const allDone = completedSteps.length >= stretchMedia.length;

  return (
    <View style={{ gap: 14 }}>
      <View
        style={[
          s.card,
          {
            backgroundColor: palette.tints.stretch,
            borderColor: palette.border,
          },
        ]}
      >
        <View style={s.topRow}>
          <Text style={[s.eyebrow, { color: palette.amber }]}>
            STEP {stepIdx + 1} OF {stretchMedia.length}
          </Text>
          <View
            style={[
              s.motionPill,
              {
                backgroundColor: motionActive ? palette.accent : palette.card,
                borderColor: palette.border,
              },
            ]}
          >
            <Icon
              name={Platform.OS === "web" ? "video" : "activity"}
              size={12}
              color={motionActive ? "#FFFBF0" : palette.muted}
            />
            <Text
              style={{
                fontSize: 11,
                fontWeight: "700",
                color: motionActive ? "#FFFBF0" : palette.muted,
              }}
            >
              {Platform.OS === "web"
                ? "Guided video · Hold to confirm"
                : motionActive
                  ? "Motion detected"
                  : `${motionEvents} motions`}
            </Text>
          </View>
        </View>

        {/* Large Animated Video / 4-Step Guide Viewer */}
        <StretchMediaView item={current} playing={running} />

        {/* Step Title & Timer Row */}
        <View style={s.stepHeaderRow}>
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={[s.stepTitle, { color: palette.ink }]}>
              {current.title}
            </Text>
            <Text style={[s.cue, { color: palette.muted }]}>{current.cue}</Text>
          </View>
          <ProgressRingSvg
            size={68}
            strokeWidth={7}
            progress={(STEP_SECONDS - remaining) / STEP_SECONDS}
            duration={running ? 960 : 320}
            linear={running}
            color={remaining === 0 ? palette.accent : palette.amber}
            trackColor={palette.border}
          >
            <Text style={[s.timerNum, { color: palette.ink }]}>
              {remaining}s
            </Text>
          </ProgressRingSvg>
        </View>

        {/* Clean Step Selector Pills (no tiny duplicate image clutter) */}
        <View style={s.pillRow}>
          {stretchMedia.map((st, idx) => {
            const done = completedSteps.includes(idx);
            const active = idx === stepIdx;
            return (
              <Pressable
                key={st.key}
                accessibilityRole="button"
                accessibilityLabel={`Switch to ${st.title}`}
                accessibilityState={{ selected: active }}
                onPress={() => selectStep(idx)}
                style={[
                  s.stepPill,
                  {
                    backgroundColor: active
                      ? palette.terracotta
                      : done
                        ? palette.accent
                        : palette.card,
                    borderColor: active
                      ? palette.terracotta
                      : done
                        ? palette.accent
                        : palette.border,
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: "700",
                    color: active || done ? "#FFFBF0" : palette.ink,
                  }}
                >
                  {idx + 1}. {st.title}
                </Text>
                {done && (
                  <Icon name="check" size={12} color="#FFFBF0" />
                )}
              </Pressable>
            );
          })}
        </View>

        {!allDone && (
          <View style={{ gap: 10 }}>
            {remaining > 0 && (
              <Button
                icon={running ? "pause" : "play"}
                title={
                  running
                    ? "Pause 30s stretch"
                    : remaining < STEP_SECONDS
                      ? "Resume stretch"
                      : `Start ${current.title} (30s)`
                }
                onPress={() => setRunning((r) => !r)}
              />
            )}

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Hold to complete stretch step"
              disabled={remaining > 0 || completedSteps.includes(stepIdx)}
              onPressIn={startHoldComplete}
              onPressOut={stopHold}
              style={[
                s.holdBtn,
                {
                  backgroundColor:
                    remaining > 0 ? palette.surface : palette.card,
                  borderColor:
                    remaining === 0 ? palette.accent : palette.border,
                },
              ]}
            >
              <Animated.View
                style={[
                  StyleSheet.absoluteFill,
                  {
                    width: holdAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: ["0%", "100%"],
                    }),
                    backgroundColor: palette.accent,
                    borderRadius: 999,
                  },
                ]}
              />
              <Text
                style={{
                  fontSize: 13,
                  fontWeight: "700",
                  color: holdActive
                    ? "#FFFBF0"
                    : remaining > 0
                      ? palette.muted
                      : palette.ink,
                }}
              >
                {remaining > 0
                  ? `Finish ${remaining}s to unlock Hold & Complete`
                  : "Hold & Complete Step"}
              </Text>
            </Pressable>
          </View>
        )}
      </View>

      <AmbientNoisePlayer defaultNoise="brown" compact />

      <Button
        icon="check"
        title={
          allDone
            ? "Finish activity"
            : `Complete all 4 stretches (${completedSteps.length}/4)`
        }
        disabled={!allDone}
        onPress={() =>
          onFinish(
            `Completed all 4 guided stretches (${motionEvents} motion signals detected).`,
            {
              type: "stretch",
              timestamp: Date.now(),
              stepsCompleted: completedSteps.length,
              motionEvents,
            },
          )
        }
      />
    </View>
  );
}

const s = StyleSheet.create({
  card: {
    borderRadius: 26,
    borderWidth: 1,
    padding: 18,
    gap: 14,
    ...cardShadow,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    flexWrap: "wrap",
  },
  eyebrow: { fontSize: 10, fontWeight: "700", letterSpacing: 1.6 },
  motionPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  stepHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  stepTitle: { fontFamily: serif, fontSize: 22, fontWeight: "700" },
  cue: { fontSize: 13, lineHeight: 19 },
  timerNum: {
    fontFamily: serif,
    fontSize: 18,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  pillRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  stepPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  holdBtn: {
    minHeight: 48,
    borderRadius: 999,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    paddingHorizontal: 18,
  },
});
