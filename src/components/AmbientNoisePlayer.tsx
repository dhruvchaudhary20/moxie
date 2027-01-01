import React, { useEffect, useState } from "react";
import { Animated, Easing, Pressable, StyleSheet, Text, View } from "react-native";
import { noiseCatalog, type NoiseId } from "../../shared/music.mjs";
import { soundEngine } from "../audio/soundEngine";
import { useTheme } from "../theme";
import { cardShadow, Icon, serif } from "../ui";

function NoiseBars({ active, color }: { active: boolean; color: string }) {
  const [pulse] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!active) {
      pulse.stopAnimation();
      pulse.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 650,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 650,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [active, pulse]);

  const bars = [
    pulse.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] }),
    pulse.interpolate({ inputRange: [0, 1], outputRange: [0.95, 0.4] }),
    pulse.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0.9] }),
    pulse.interpolate({ inputRange: [0, 1], outputRange: [0.85, 0.3] }),
  ];

  return (
    <View style={s.bars}>
      {bars.map((scaleY, idx) => (
        <Animated.View
          key={idx}
          style={[
            s.bar,
            {
              backgroundColor: color,
              transform: [{ scaleY }],
            },
          ]}
        />
      ))}
    </View>
  );
}

export function AmbientNoisePlayer({
  defaultNoise = "green",
  compact = false,
}: {
  defaultNoise?: NoiseId;
  compact?: boolean;
}) {
  const { palette } = useTheme();
  const [selected, setSelected] = useState<NoiseId>(defaultNoise);
  const [playing, setPlaying] = useState(false);
  const [loopMode, setLoopMode] = useState(true);
  const [volume, setVolume] = useState(0.35);
  const [notice, setNotice] = useState("");
  const [remainingSec, setRemainingSec] = useState<number | null>(null);

  useEffect(() => {
    return () => {
      if (soundEngine.activeNoise()) soundEngine.stopNoise();
    };
  }, []);

  useEffect(() => {
    if (!playing || loopMode || remainingSec === null) return;
    const timer = setInterval(() => {
      setRemainingSec((prev) => {
        if (prev === null || prev <= 1) {
          soundEngine.stopNoise();
          setPlaying(false);
          return null;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [playing, loopMode, remainingSec]);

  const current =
    noiseCatalog.find((n) => n.id === selected) ?? noiseCatalog[0];

  const startOrSelect = (id: NoiseId) => {
    if (playing && selected === id) {
      soundEngine.stopNoise();
      setPlaying(false);
      setRemainingSec(null);
      return;
    }
    setSelected(id);
    if (!soundEngine.supported) {
      setPlaying(false);
      setNotice(
        "Live noise playback runs in the web browser; on mobile use headphones or a quiet space.",
      );
      return;
    }
    soundEngine.stopTrack();
    const ok = soundEngine.startNoise(id, volume);
    setPlaying(ok);
    setRemainingSec(loopMode ? null : 300);
    setNotice(ok ? "" : "Audio could not start in this browser.");
  };

  const togglePlay = () => {
    if (playing) {
      soundEngine.stopNoise();
      setPlaying(false);
      setRemainingSec(null);
    } else {
      startOrSelect(selected);
    }
  };

  const adjustVolume = (delta: number) => {
    const next = Math.max(0.05, Math.min(1, Number((volume + delta).toFixed(2))));
    setVolume(next);
    soundEngine.setNoiseVolume(next);
  };

  return (
    <View
      style={[
        s.card,
        compact && s.cardCompact,
        { backgroundColor: palette.card, borderColor: palette.border },
      ]}
    >
      <View style={s.topRow}>
        <View style={{ gap: 2, flex: 1 }}>
          <Text style={[s.eyebrow, { color: palette.slate }]}>
            {compact ? "OPTIONAL AMBIENT NOISE" : "MEDITATION & FOCUS NOISES"}
          </Text>
          {!compact && (
            <Text style={[s.title, { color: palette.ink }]}>
              Choose a sound color.
            </Text>
          )}
        </View>
        <NoiseBars active={playing} color={current.hex} />
      </View>

      {/* Direct Noise Selector Grid (no next/prev by design) */}
      <View style={s.grid}>
        {noiseCatalog.map((item) => {
          const active = selected === item.id;
          return (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              accessibilityLabel={`Select ${item.label}`}
              accessibilityState={{ selected: active }}
              onPress={() => startOrSelect(item.id)}
              style={[
                s.noiseChip,
                compact && s.noiseChipCompact,
                {
                  backgroundColor: active ? item.hex : palette.surface,
                  borderColor: active ? item.hex : palette.border,
                },
              ]}
            >
              <View
                style={[
                  s.swatch,
                  {
                    backgroundColor: active ? "#FFFBF0" : item.hex,
                  },
                ]}
              />
              <View style={{ flex: 1, gap: 1 }}>
                <Text
                  style={[
                    s.chipTitle,
                    { color: active ? "#FFFBF0" : palette.ink },
                  ]}
                >
                  {item.label.replace(" Noise", "")}
                </Text>
                {!compact && (
                  <Text
                    style={{
                      fontSize: 10,
                      color: active ? "#F3EDE0" : palette.muted,
                    }}
                    numberOfLines={1}
                  >
                    {item.shortUse}
                  </Text>
                )}
              </View>
            </Pressable>
          );
        })}
      </View>

      {!compact && (
        <Text style={[s.desc, { color: palette.muted }]}>
          <Text style={{ fontWeight: "700", color: palette.ink }}>
            {current.label}:
          </Text>{" "}
          {current.description}
        </Text>
      )}

      {/* Playback Controls: Play/Pause, Loop (infinite vs 5m), Volume (NO prev/next, NO speed) */}
      <View style={s.controls}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={playing ? "Pause noise" : "Play noise"}
          onPress={togglePlay}
          style={[s.playBtn, { backgroundColor: current.hex }]}
        >
          <Icon
            name={playing ? "pause" : "play"}
            size={16}
            color="#FFFBF0"
          />
          <Text style={s.playText}>
            {playing ? `Pause ${current.label.replace(" Noise", "")}` : `Play ${current.label.replace(" Noise", "")}`}
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={loopMode ? "Continuous loop enabled" : "5-minute timer enabled"}
          accessibilityState={{ selected: loopMode }}
          onPress={() => {
            const nextLoop = !loopMode;
            setLoopMode(nextLoop);
            setRemainingSec(nextLoop || !playing ? null : 300);
          }}
          style={[
            s.ctrlPill,
            {
              backgroundColor: loopMode ? palette.sageMist : palette.surface,
              borderColor: loopMode ? palette.accent : palette.border,
            },
          ]}
        >
          <Icon
            name={loopMode ? "repeat" : "clock"}
            size={14}
            color={palette.ink}
          />
          <Text style={{ fontSize: 11, fontWeight: "700", color: palette.ink }}>
            {loopMode
              ? "Loop"
              : remainingSec !== null
                ? `${Math.ceil(remainingSec / 60)}m`
                : "5m timer"}
          </Text>
        </Pressable>

        <View style={s.volRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Decrease noise volume"
            onPress={() => adjustVolume(-0.15)}
            style={[
              s.volBtn,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <Icon name="minus" size={13} color={palette.ink} />
          </Pressable>
          <View style={[s.volTrack, { backgroundColor: palette.border }]}>
            <View
              style={[
                s.volFill,
                { width: `${volume * 100}%`, backgroundColor: current.hex },
              ]}
            />
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Increase noise volume"
            onPress={() => adjustVolume(0.15)}
            style={[
              s.volBtn,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <Icon name="plus" size={13} color={palette.ink} />
          </Pressable>
        </View>
      </View>

      {!!notice && (
        <Text style={{ fontSize: 11, color: palette.muted }}>{notice}</Text>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: 22,
    padding: 18,
    gap: 13,
    ...cardShadow,
  },
  cardCompact: {
    borderRadius: 18,
    padding: 14,
    gap: 10,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  eyebrow: { fontSize: 10, fontWeight: "700", letterSpacing: 1.5 },
  title: { fontFamily: serif, fontSize: 20, fontWeight: "700" },
  bars: { flexDirection: "row", alignItems: "flex-end", gap: 3, height: 18 },
  bar: { width: 3.5, height: 16, borderRadius: 2 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  noiseChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 11,
    paddingVertical: 9,
    borderRadius: 14,
    borderWidth: 1,
    flexBasis: "31%",
    flexGrow: 1,
    minWidth: 100,
  },
  noiseChipCompact: {
    flexBasis: "30%",
    minWidth: 82,
    paddingHorizontal: 9,
    paddingVertical: 7,
    borderRadius: 999,
  },
  swatch: { width: 10, height: 10, borderRadius: 5 },
  chipTitle: { fontSize: 12, fontWeight: "700" },
  desc: { fontSize: 12, lineHeight: 18 },
  controls: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
  },
  playBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingHorizontal: 15,
    paddingVertical: 9,
    borderRadius: 999,
  },
  playText: { color: "#FFFBF0", fontSize: 12, fontWeight: "700" },
  ctrlPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  volRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginLeft: "auto",
  },
  volBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  volTrack: { width: 52, height: 5, borderRadius: 3, overflow: "hidden" },
  volFill: { height: 5, borderRadius: 3 },
});
