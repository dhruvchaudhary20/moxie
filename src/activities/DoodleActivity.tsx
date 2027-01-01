import React, { useEffect, useRef, useState } from "react";
import {
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
  type GestureResponderHandlers,
} from "react-native";
import Svg, { Path } from "react-native-svg";
import { useTheme } from "../theme";
import { Button, cardShadow, Icon } from "../ui";
import { pointsToSvgPath, polylineLength, type Point } from "./helpers";
import type { ActivityViewProps } from "./types";

const MIN_STROKES = 8;
const STROKE_COLORS = ["#4E3A2D", "#C8674B", "#7E834B", "#4E6B82"];

type Stroke = {
  points: Point[];
  color: string;
  length: number;
};

function getPoint(evt: GestureResponderEvent): Point {
  const ne = evt.nativeEvent as GestureResponderEvent["nativeEvent"] & {
    offsetX?: number;
    offsetY?: number;
  };
  if (typeof ne.offsetX === "number" && typeof ne.offsetY === "number") {
    return { x: ne.offsetX, y: ne.offsetY };
  }
  return { x: ne.locationX, y: ne.locationY };
}

export function DoodleActivity({ onFinish }: ActivityViewProps) {
  const { palette, isDark } = useTheme();
  const paletteColors = isDark
    ? ["#F3EADB", "#E4886A", "#A4AD6C", "#87A6C0"]
    : STROKE_COLORS;

  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [activePoints, setActivePoints] = useState<Point[]>([]);
  const [strokeColor, setStrokeColor] = useState(paletteColors[1]);
  const [panHandlers, setPanHandlers] = useState<GestureResponderHandlers>({});
  const [canvasSize, setCanvasSize] = useState({ width: 0, height: 0 });
  const canvasRef = useRef<React.ElementRef<typeof View>>(null);

  const colorRef = useRef(strokeColor);
  const activePointsRef = useRef<Point[]>([]);

  useEffect(() => {
    colorRef.current = strokeColor;
  }, [strokeColor]);

  useEffect(() => {
    const readCanvasPoint = (evt: GestureResponderEvent): Point => {
      if (Platform.OS === "web") {
        const node = canvasRef.current as unknown as HTMLElement | null;
        const ne = evt.nativeEvent as GestureResponderEvent["nativeEvent"] & {
          clientX?: number;
          clientY?: number;
        };
        if (
          node &&
          typeof node.getBoundingClientRect === "function" &&
          typeof ne.clientX === "number" &&
          typeof ne.clientY === "number"
        ) {
          const rect = node.getBoundingClientRect();
          return {
            x: Math.max(0, Math.min(rect.width, ne.clientX - rect.left)),
            y: Math.max(0, Math.min(rect.height, ne.clientY - rect.top)),
          };
        }
      }
      return getPoint(evt);
    };

    const commitStroke = () => {
      const pts = activePointsRef.current;
      if (pts.length > 0) {
        const length = Math.max(1, polylineLength(pts));
        setStrokes((prev) => [
          ...prev,
          { points: pts, color: colorRef.current, length },
        ]);
      }
      activePointsRef.current = [];
      setActivePoints([]);
    };

    const responder = PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (evt) => {
        const pt = readCanvasPoint(evt);
        activePointsRef.current = [pt];
        setActivePoints([pt]);
      },
      onPanResponderMove: (evt) => {
        const pt = readCanvasPoint(evt);
        const next = [...activePointsRef.current, pt];
        activePointsRef.current = next;
        setActivePoints(next);
      },
      onPanResponderRelease: commitStroke,
      onPanResponderTerminate: commitStroke,
    });
    setPanHandlers(responder.panHandlers);
  }, []);

  const totalLength = Math.round(
    strokes.reduce((sum, item) => sum + item.length, 0),
  );
  const progress = Math.min(1, strokes.length / MIN_STROKES);
  const unlocked = strokes.length >= MIN_STROKES;

  return (
    <View style={{ gap: 14 }}>
      <View
        style={[
          s.card,
          {
            backgroundColor: palette.tints.doodle,
            borderColor: palette.border,
          },
        ]}
      >
        <View style={s.topRow}>
          <Text style={[s.eyebrow, { color: palette.terracotta }]}>
            DRAWING CANVAS
          </Text>
          <Text style={[s.count, { color: palette.ink }]}>
            {strokes.length} / {MIN_STROKES} strokes · {totalLength}px
          </Text>
        </View>

        <View style={[s.progressTrack, { backgroundColor: palette.border }]}>
          <View
            style={[
              s.progressFill,
              {
                width: `${progress * 100}%`,
                backgroundColor: unlocked
                  ? palette.accent
                  : palette.terracotta,
              },
            ]}
          />
        </View>

        <View
          ref={canvasRef}
          accessibilityLabel="Drawing canvas"
          onLayout={(e) => {
            const { width, height } = e.nativeEvent.layout;
            if (width > 0 && height > 0) {
              setCanvasSize((prev) =>
                Math.abs(prev.width - width) < 0.5 &&
                Math.abs(prev.height - height) < 0.5
                  ? prev
                  : { width, height },
              );
            }
          }}
          style={[
            s.canvas,
            {
              backgroundColor: isDark ? "#1B1612" : "#FFFDF6",
              borderColor: palette.border,
            },
            Platform.OS === "web"
              ? ({ touchAction: "none", userSelect: "none" } as object)
              : null,
          ]}
          {...panHandlers}
        >
          {strokes.length === 0 && activePoints.length === 0 && (
            <View pointerEvents="none" style={s.emptyHint}>
              <Icon name="edit-3" size={24} color={palette.muted} />
              <Text style={{ color: palette.muted, fontSize: 13 }}>
                Draw freely here — {MIN_STROKES} strokes unlock finish
              </Text>
            </View>
          )}
          {canvasSize.width > 0 && canvasSize.height > 0 && (
            <Svg
              width={canvasSize.width}
              height={canvasSize.height}
              viewBox={`0 0 ${canvasSize.width} ${canvasSize.height}`}
              style={{ position: "absolute", top: 0, left: 0 }}
              pointerEvents="none"
            >
              {strokes.map((st, idx) => (
                <Path
                  key={idx}
                  d={pointsToSvgPath(st.points)}
                  stroke={st.color}
                  strokeWidth={4}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  fill="none"
                />
              ))}
              {activePoints.length > 0 && (
                <Path
                  d={pointsToSvgPath(activePoints)}
                  stroke={strokeColor}
                  strokeWidth={4}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  fill="none"
                />
              )}
            </Svg>
          )}
        </View>

        <View style={s.toolbar}>
          <View style={s.swatchRow}>
            {paletteColors.map((hex) => {
              const active = strokeColor === hex;
              return (
                <Pressable
                  key={hex}
                  accessibilityRole="button"
                  accessibilityLabel={`Stroke color ${hex}`}
                  accessibilityState={{ selected: active }}
                  onPress={() => setStrokeColor(hex)}
                  style={[
                    s.swatch,
                    {
                      backgroundColor: hex,
                      borderColor: active ? palette.amber : palette.border,
                      borderWidth: active ? 3 : 1.5,
                    },
                  ]}
                />
              );
            })}
          </View>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Button
              compact
              subtle
              icon="rotate-ccw"
              title="Undo"
              disabled={!strokes.length}
              onPress={() => setStrokes((prev) => prev.slice(0, -1))}
            />
            <Button
              compact
              danger
              icon="trash-2"
              title="Clear"
              disabled={!strokes.length}
              onPress={() => setStrokes([])}
            />
          </View>
        </View>
      </View>

      <Button
        icon="check"
        title={
          unlocked
            ? "Finish activity"
            : `Draw ${MIN_STROKES - strokes.length} more ${MIN_STROKES - strokes.length === 1 ? "stroke" : "strokes"} to unlock`
        }
        disabled={!unlocked}
        onPress={() => {
          const usedColors = [...new Set(strokes.map((st) => st.color))];
          const pathSummary = strokes
            .slice(0, 12)
            .map((st) => pointsToSvgPath(st.points).slice(0, 60))
            .join(" | ");
          onFinish(
            `Saved doodle summary: ${strokes.length} strokes (${totalLength}px drawn).`,
            {
              type: "doodle",
              timestamp: Date.now(),
              strokeCount: strokes.length,
              pathLength: totalLength,
              colors: usedColors,
              pathSummary,
            },
          );
        }}
      />
    </View>
  );
}

const s = StyleSheet.create({
  card: {
    borderRadius: 26,
    borderWidth: 1,
    padding: 18,
    gap: 12,
    ...cardShadow,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 6,
  },
  eyebrow: { fontSize: 10, fontWeight: "700", letterSpacing: 1.6 },
  count: { fontSize: 12, fontWeight: "700", fontVariant: ["tabular-nums"] },
  progressTrack: { height: 6, borderRadius: 3, overflow: "hidden" },
  progressFill: { height: 6, borderRadius: 3 },
  canvas: {
    height: 300,
    borderRadius: 18,
    borderWidth: 1,
    overflow: "hidden",
    position: "relative",
  },
  emptyHint: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    opacity: 0.65,
  },
  toolbar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 10,
  },
  swatchRow: { flexDirection: "row", gap: 9, alignItems: "center" },
  swatch: { width: 30, height: 30, borderRadius: 15 },
});
