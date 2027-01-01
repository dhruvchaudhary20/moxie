import React, { useEffect, useRef, useState } from "react";
import { Animated, Easing, Pressable, StyleSheet, Text, View } from "react-native";
import { ProgressRingSvg } from "../artwork";
import { AmbientNoisePlayer } from "../components/AmbientNoisePlayer";
import { useTheme } from "../theme";
import { Button, cardShadow, serif } from "../ui";
import type { ActivityViewProps } from "./types";

const TARGET_CYCLES = 6;
const INHALE_MS = 4000;
const HOLD_MS = 2000;
const EXHALE_MS = 4000;

type Phase = "ready" | "inhale" | "hold" | "exhale" | "done";

export function BreatheActivity({ onFinish }: ActivityViewProps) {
  const { palette } = useTheme();
  const [phase, setPhase] = useState<Phase>("ready");
  const [cycles, setCycles] = useState(0);
  const [countdown, setCountdown] = useState(4);
  const [holding, setHolding] = useState(false);
  const [prompt, setPrompt] = useState(
    "Press & hold the circle to inhale for 4s, keep holding 2s, then release to exhale 4s.",
  );

  const [scale] = useState(() => new Animated.Value(0.6));
  const [halo] = useState(() => new Animated.Value(0.7));
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const phaseStart = useRef(0);
  const activePhase = useRef<Phase>("ready");

  const clearLoop = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => () => clearLoop(), []);

  const animateCircle = (toScale: number, toHalo: number, duration: number) => {
    scale.stopAnimation();
    halo.stopAnimation();
    Animated.parallel([
      Animated.timing(scale, {
        toValue: toScale,
        duration,
        easing: Easing.inOut(Easing.sin),
        useNativeDriver: true,
      }),
      Animated.timing(halo, {
        toValue: toHalo,
        duration,
        easing: Easing.inOut(Easing.sin),
        useNativeDriver: true,
      }),
    ]).start();
  };

  const beginInhale = () => {
    if (cycles >= TARGET_CYCLES) return;
    clearLoop();
    setHolding(true);
    activePhase.current = "inhale";
    setPhase("inhale");
    phaseStart.current = Date.now();
    setCountdown(4);
    setPrompt("Breathe in slowly… keep holding the circle.");
    animateCircle(1.0, 1.16, INHALE_MS);

    timerRef.current = setInterval(() => {
      const elapsed = Date.now() - phaseStart.current;
      if (activePhase.current === "inhale") {
        setCountdown(Math.max(1, Math.ceil((INHALE_MS - elapsed) / 1000)));
        if (elapsed >= INHALE_MS) {
          activePhase.current = "hold";
          setPhase("hold");
          phaseStart.current = Date.now();
          setCountdown(2);
          setPrompt("Hold gently… stay touching for 2 more seconds.");
        }
      } else if (activePhase.current === "hold") {
        setCountdown(Math.max(1, Math.ceil((HOLD_MS - elapsed) / 1000)));
        if (elapsed >= HOLD_MS) {
          clearLoop();
          setCountdown(0);
          setPrompt("Release now to exhale for 4 seconds.");
        }
      }
    }, 100);
  };

  const handleRelease = () => {
    setHolding(false);
    if (activePhase.current === "inhale" || activePhase.current === "hold") {
      const elapsed = Date.now() - phaseStart.current;
      const readyToExhale =
        activePhase.current === "hold" && elapsed >= HOLD_MS - 350;
      clearLoop();

      if (!readyToExhale) {
        activePhase.current = "ready";
        setPhase("ready");
        setCountdown(4);
        animateCircle(0.6, 0.7, 350);
        setPrompt(
          "Released a little early — cycle paused. Press & hold again when you’re ready.",
        );
        return;
      }

      // Start Exhale 4s
      activePhase.current = "exhale";
      setPhase("exhale");
      phaseStart.current = Date.now();
      setCountdown(4);
      setPrompt("Release and exhale softly for 4 seconds…");
      animateCircle(0.6, 0.7, EXHALE_MS);

      timerRef.current = setInterval(() => {
        const exElapsed = Date.now() - phaseStart.current;
        setCountdown(Math.max(1, Math.ceil((EXHALE_MS - exElapsed) / 1000)));
        if (exElapsed >= EXHALE_MS) {
          clearLoop();
          setCycles((prev) => {
            const next = prev + 1;
            if (next >= TARGET_CYCLES) {
              activePhase.current = "done";
              setPhase("done");
              setPrompt(
                "All 6 breath cycles complete. Notice how your body feels.",
              );
            } else {
              activePhase.current = "ready";
              setPhase("ready");
              setCountdown(4);
              setPrompt(
                `Cycle ${next}/${TARGET_CYCLES} complete. Press & hold to start the next breath.`,
              );
            }
            return next;
          });
        }
      }, 100);
    }
  };

  const circleColor =
    phase === "hold"
      ? palette.amber
      : phase === "exhale"
        ? palette.slate
        : phase === "done"
          ? palette.accent
          : palette.slate;

  return (
    <View style={{ gap: 16 }}>
      <View
        style={[
          s.stage,
          {
            backgroundColor: palette.tints.breathe,
            borderColor: palette.border,
          },
        ]}
      >
        <View style={s.headerRow}>
          <Text style={[s.eyebrow, { color: palette.slate }]}>
            TOUCH-SYNCED BREATHING
          </Text>
          <Text style={[s.cycleBadge, { color: palette.ink }]}>
            {cycles} / {TARGET_CYCLES} cycles
          </Text>
        </View>

        <View style={s.dotsRow}>
          {Array.from({ length: TARGET_CYCLES }).map((_, idx) => (
            <View
              key={idx}
              style={[
                s.dot,
                {
                  backgroundColor:
                    idx < cycles ? palette.accent : palette.border,
                },
              ]}
            />
          ))}
        </View>

        <View style={s.orbArea}>
          <ProgressRingSvg
            size={238}
            strokeWidth={6}
            progress={cycles / TARGET_CYCLES}
            duration={550}
            color={palette.slate}
            trackColor={palette.border}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Press and hold to inhale, release to exhale"
              disabled={phase === "done" || phase === "exhale"}
              onPressIn={() => {
                if (phase === "ready") beginInhale();
              }}
              onPressOut={handleRelease}
              style={s.touchTarget}
            >
              <Animated.View
                style={[
                  s.orbHalo,
                  { backgroundColor: circleColor, transform: [{ scale: halo }] },
                ]}
              />
              <Animated.View
                style={[
                  s.orbCore,
                  {
                    backgroundColor: circleColor,
                    transform: [{ scale }],
                  },
                ]}
              />
              <View style={s.orbText}>
                <Text style={s.phaseWord}>
                  {phase === "ready"
                    ? "Hold to\nInhale"
                    : phase === "inhale"
                      ? "Inhale"
                      : phase === "hold"
                        ? countdown === 0
                          ? "Release"
                          : "Hold"
                        : phase === "exhale"
                          ? "Exhale"
                          : "Done"}
                </Text>
                {(phase === "inhale" ||
                  phase === "hold" ||
                  phase === "exhale") && (
                  <Text style={s.phaseSec}>
                    {countdown === 0 ? "now" : `${countdown}s`}
                  </Text>
                )}
              </View>
            </Pressable>
          </ProgressRingSvg>
        </View>

        <View style={s.legendRow}>
          {[
            { label: "Inhale 4s (Hold)", active: phase === "inhale" },
            { label: "Hold 2s", active: phase === "hold" },
            { label: "Exhale 4s (Release)", active: phase === "exhale" },
          ].map((step) => (
            <View
              key={step.label}
              style={[
                s.legendPill,
                {
                  backgroundColor: step.active ? palette.slate : palette.card,
                  borderColor: palette.border,
                },
              ]}
            >
              <Text
                style={{
                  fontSize: 11,
                  fontWeight: "700",
                  color: step.active ? "#FFFBF0" : palette.ink,
                }}
              >
                {step.label}
              </Text>
            </View>
          ))}
        </View>

        <Text style={[s.prompt, { color: palette.ink }]}>
          {holding && phase === "hold" && countdown === 0
            ? "Release gently now to begin your exhale."
            : prompt}
        </Text>
      </View>

      <AmbientNoisePlayer defaultNoise="green" compact />

      <Button
        icon="check"
        title={
          cycles >= TARGET_CYCLES
            ? "Finish activity"
            : `Complete ${TARGET_CYCLES - cycles} more breath ${TARGET_CYCLES - cycles === 1 ? "cycle" : "cycles"}`
        }
        disabled={cycles < TARGET_CYCLES}
        onPress={() =>
          onFinish(`Completed ${cycles} touch-synced breath cycles.`, {
            type: "breathe",
            timestamp: Date.now(),
            cycles,
          })
        }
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
    alignItems: "center",
    ...cardShadow,
  },
  headerRow: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  eyebrow: { fontSize: 10, fontWeight: "700", letterSpacing: 1.6 },
  cycleBadge: { fontSize: 13, fontWeight: "700", fontVariant: ["tabular-nums"] },
  dotsRow: { flexDirection: "row", gap: 8 },
  dot: { width: 22, height: 6, borderRadius: 3 },
  orbArea: { paddingVertical: 8, alignItems: "center", justifyContent: "center" },
  touchTarget: {
    width: 214,
    height: 214,
    borderRadius: 107,
    alignItems: "center",
    justifyContent: "center",
  },
  orbHalo: {
    position: "absolute",
    width: 170,
    height: 170,
    borderRadius: 85,
    opacity: 0.24,
  },
  orbCore: {
    position: "absolute",
    width: 164,
    height: 164,
    borderRadius: 82,
    opacity: 0.9,
  },
  orbText: { alignItems: "center", gap: 2 },
  phaseWord: {
    color: "#FFFBF0",
    fontFamily: serif,
    fontSize: 22,
    fontWeight: "700",
    textAlign: "center",
    lineHeight: 26,
  },
  phaseSec: {
    color: "#FFFBF0",
    fontSize: 15,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  legendRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    justifyContent: "center",
  },
  legendPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  prompt: { fontSize: 13, lineHeight: 20, textAlign: "center" },
});
