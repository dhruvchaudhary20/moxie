import React, { useEffect, useMemo, useRef, useState } from "react";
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
import Svg, { Circle, Path } from "react-native-svg";
import { useTheme } from "../theme";
import { Button, cardShadow, Icon } from "../ui";
import { clampPoint, pointsToSvgPath, polylineLength, type Point } from "./helpers";
import type { ActivityViewProps } from "./types";

const PRESET_LIGHT = ["#2E241E", "#C8674B", "#7E834B", "#4E6B82", "#CE9334", "#75526B"];
const PRESET_DARK = ["#F6F0D8", "#E4886A", "#A4AD6C", "#87A6C0", "#EAB456", "#BC92B0"];
const BRUSH_SIZES = [2, 4, 8, 14] as const;
const ERASER_SIZES = [10, 20, 34, 48] as const;

type Stroke = {
  points: Point[];
  color: string;
  length: number;
  width: number;
  isEraser?: boolean;
};

function hslToHex(h: number, s: number, l: number): string {
  const sn = s / 100;
  const ln = l / 100;
  const c = (1 - Math.abs(2 * ln - 1)) * sn;
  const hp = ((h % 360) + 360) % 360 / 60;
  const x = c * (1 - Math.abs((hp % 2) - 1));
  let r = 0, g = 0, b = 0;
  if (hp < 1) [r, g, b] = [c, x, 0];
  else if (hp < 2) [r, g, b] = [x, c, 0];
  else if (hp < 3) [r, g, b] = [0, c, x];
  else if (hp < 4) [r, g, b] = [0, x, c];
  else if (hp < 5) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  const m = ln - c / 2;
  const toHex = (v: number) =>
    Math.round((v + m) * 255)
      .toString(16)
      .padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

function getRelativePagePoint(
  evt: GestureResponderEvent,
  origin: Point | null,
  width: number,
  height: number,
): Point {
  const ne = evt.nativeEvent as GestureResponderEvent["nativeEvent"] & {
    offsetX?: number;
    offsetY?: number;
    pageX?: number;
    pageY?: number;
  };
  if (
    origin &&
    typeof ne.pageX === "number" &&
    Number.isFinite(ne.pageX) &&
    typeof ne.pageY === "number" &&
    Number.isFinite(ne.pageY)
  ) {
    return clampPoint(ne.pageX - origin.x, ne.pageY - origin.y, width, height);
  }
  if (typeof ne.offsetX === "number" && typeof ne.offsetY === "number") {
    return clampPoint(ne.offsetX, ne.offsetY, width, height);
  }
  return clampPoint(ne.locationX ?? 0, ne.locationY ?? 0, width, height);
}

function calibrateOriginFromGrant(
  evt: GestureResponderEvent,
  fallback: Point | null,
  width: number,
  height: number,
): Point | null {
  const ne = evt.nativeEvent;
  if (
    typeof ne.pageX === "number" &&
    Number.isFinite(ne.pageX) &&
    typeof ne.pageY === "number" &&
    Number.isFinite(ne.pageY) &&
    typeof ne.locationX === "number" &&
    Number.isFinite(ne.locationX) &&
    typeof ne.locationY === "number" &&
    Number.isFinite(ne.locationY) &&
    ne.locationX >= -2 &&
    ne.locationY >= -2 &&
    (width <= 0 || ne.locationX <= width + 2) &&
    (height <= 0 || ne.locationY <= height + 2)
  ) {
    return { x: ne.pageX - ne.locationX, y: ne.pageY - ne.locationY };
  }
  return fallback;
}

function slicePath(cx: number, cy: number, rOuter: number, rInner: number, startDeg: number, endDeg: number) {
  const rad = (d: number) => ((d - 90) * Math.PI) / 180;
  const x1 = cx + rOuter * Math.cos(rad(startDeg));
  const y1 = cy + rOuter * Math.sin(rad(startDeg));
  const x2 = cx + rOuter * Math.cos(rad(endDeg));
  const y2 = cy + rOuter * Math.sin(rad(endDeg));
  const x3 = cx + rInner * Math.cos(rad(endDeg));
  const y3 = cy + rInner * Math.sin(rad(endDeg));
  const x4 = cx + rInner * Math.cos(rad(startDeg));
  const y4 = cy + rInner * Math.sin(rad(startDeg));
  return `M ${x1.toFixed(1)} ${y1.toFixed(1)} A ${rOuter} ${rOuter} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)} L ${x3.toFixed(1)} ${y3.toFixed(1)} A ${rInner} ${rInner} 0 0 0 ${x4.toFixed(1)} ${y4.toFixed(1)} Z`;
}

const WHEEL_SIZE = 168;
const WHEEL_C = WHEEL_SIZE / 2;

function ColorWheel({
  color,
  onSelect,
}: {
  color: string;
  onSelect: (hex: string) => void;
}) {
  const { palette } = useTheme();
  const [hue, setHue] = useState(14);
  const [lightness, setLightness] = useState(52);
  const [wheelHandlers, setWheelHandlers] = useState<GestureResponderHandlers>({});
  const wheelRef = useRef<React.ElementRef<typeof View>>(null);
  const wheelOriginRef = useRef<Point | null>(null);
  const lightnessRef = useRef(lightness);
  const onSelectRef = useRef(onSelect);
  useEffect(() => {
    lightnessRef.current = lightness;
  }, [lightness]);
  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  const measureWheel = () => {
    wheelRef.current?.measureInWindow?.((x, y) => {
      if (Number.isFinite(x) && Number.isFinite(y)) {
        wheelOriginRef.current = { x, y };
      }
    });
  };

  const segments = useMemo(
    () =>
      Array.from({ length: 36 }, (_, i) => ({
        i,
        d: slicePath(WHEEL_C, WHEEL_C, 78, 44, i * 10 - 0.8, (i + 1) * 10 + 0.8),
        fill: hslToHex(i * 10, 82, lightness),
      })),
    [lightness],
  );

  useEffect(() => {
    const pickHue = (evt: GestureResponderEvent, isGrant: boolean) => {
      let lx = 0;
      let ly = 0;
      if (Platform.OS === "web") {
        const node = wheelRef.current as unknown as HTMLElement | null;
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
          const pt = clampPoint(ne.clientX - rect.left, ne.clientY - rect.top, rect.width, rect.height);
          lx = pt.x;
          ly = pt.y;
        } else {
          if (isGrant) {
            wheelOriginRef.current = calibrateOriginFromGrant(
              evt,
              wheelOriginRef.current,
              WHEEL_SIZE,
              WHEEL_SIZE,
            );
          }
          const pt = getRelativePagePoint(evt, wheelOriginRef.current, WHEEL_SIZE, WHEEL_SIZE);
          lx = pt.x;
          ly = pt.y;
        }
      } else {
        if (isGrant) {
          wheelOriginRef.current = calibrateOriginFromGrant(
            evt,
            wheelOriginRef.current,
            WHEEL_SIZE,
            WHEEL_SIZE,
          );
        }
        const pt = getRelativePagePoint(evt, wheelOriginRef.current, WHEEL_SIZE, WHEEL_SIZE);
        lx = pt.x;
        ly = pt.y;
      }
      const dx = lx - WHEEL_C;
      const dy = ly - WHEEL_C;
      const deg = ((Math.atan2(dy, dx) * 180) / Math.PI + 90 + 360) % 360;
      setHue(deg);
      onSelectRef.current(hslToHex(deg, 82, lightnessRef.current));
    };

    const responder = PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (evt) => pickHue(evt, true),
      onPanResponderMove: (evt) => pickHue(evt, false),
    });
    setWheelHandlers(responder.panHandlers);
  }, []);

  const rad = ((hue - 90) * Math.PI) / 180;
  const knobX = WHEEL_C + 61 * Math.cos(rad);
  const knobY = WHEEL_C + 61 * Math.sin(rad);

  const shades = [22, 36, 52, 68, 82];

  return (
    <View
      style={[
        s.wheelCard,
        { backgroundColor: palette.card, borderColor: palette.border },
      ]}
    >
      <View style={s.wheelRow}>
        <View
          ref={wheelRef}
          collapsable={false}
          onLayout={measureWheel}
          style={[
            { width: WHEEL_SIZE, height: WHEEL_SIZE },
            Platform.OS === "web"
              ? ({ touchAction: "none", userSelect: "none", cursor: "crosshair" } as object)
              : null,
          ]}
          {...wheelHandlers}
        >
          <Svg width={WHEEL_SIZE} height={WHEEL_SIZE} viewBox={`0 0 ${WHEEL_SIZE} ${WHEEL_SIZE}`} pointerEvents="none">
            {segments.map((seg) => (
              <Path key={seg.i} d={seg.d} fill={seg.fill} />
            ))}
            <Circle cx={WHEEL_C} cy={WHEEL_C} r={34} fill={color} stroke={palette.border} strokeWidth={2} />
            <Circle cx={knobX} cy={knobY} r={8} fill="#FFFFFF" stroke="#111522" strokeWidth={2.5} />
          </Svg>
        </View>

        <View style={{ flex: 1, gap: 10 }}>
          <Text style={{ fontSize: 11, fontWeight: "700", letterSpacing: 1, color: palette.muted }}>
            SELECTED COLOR
          </Text>
          <Text style={{ fontSize: 15, fontWeight: "800", color: palette.ink, fontVariant: ["tabular-nums"] }}>
            {color}
          </Text>
          <Text style={{ fontSize: 11, fontWeight: "700", color: palette.muted }}>
            Brightness
          </Text>
          <View style={s.shadeRow}>
            {shades.map((lv) => {
              const hex = hslToHex(hue, 82, lv);
              const active = Math.abs(lightness - lv) < 4;
              return (
                <Pressable
                  key={lv}
                  accessibilityRole="button"
                  accessibilityLabel={`Brightness ${lv}%`}
                  onPress={() => {
                    setLightness(lv);
                    onSelect(hex);
                  }}
                  style={[
                    s.shadeDot,
                    {
                      backgroundColor: hex,
                      borderColor: active ? palette.ink : palette.border,
                      borderWidth: active ? 2.5 : 1,
                    },
                  ]}
                />
              );
            })}
          </View>
        </View>
      </View>
    </View>
  );
}

export function DoodleActivity({ onFinish }: ActivityViewProps) {
  const { palette, isDark } = useTheme();
  const paletteColors = isDark ? PRESET_DARK : PRESET_LIGHT;

  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [activePoints, setActivePoints] = useState<Point[]>([]);
  const [strokeColor, setStrokeColor] = useState(paletteColors[1]);
  const [brushSize, setBrushSize] = useState<number>(4);
  const [eraserSize, setEraserSize] = useState<number>(20);
  const [eraserMode, setEraserMode] = useState(false);
  const [wheelOpen, setWheelOpen] = useState(false);
  const [panHandlers, setPanHandlers] = useState<GestureResponderHandlers>({});
  const [canvasSize, setCanvasSize] = useState({ width: 0, height: 0 });
  const canvasRef = useRef<React.ElementRef<typeof View>>(null);
  const canvasRectRef = useRef<{ x: number; y: number; width: number; height: number }>({
    x: 0,
    y: 0,
    width: 0,
    height: 0,
  });
  const strokeOriginRef = useRef<Point | null>(null);

  const colorRef = useRef(strokeColor);
  const eraserRef = useRef(eraserMode);
  const widthRef = useRef(eraserMode ? eraserSize : brushSize);
  const activePointsRef = useRef<Point[]>([]);

  const measureCanvas = () => {
    canvasRef.current?.measureInWindow?.((x, y, width, height) => {
      if (
        Number.isFinite(x) &&
        Number.isFinite(y) &&
        Number.isFinite(width) &&
        Number.isFinite(height) &&
        width > 0 &&
        height > 0
      ) {
        canvasRectRef.current = { x, y, width, height };
        setCanvasSize((prev) =>
          Math.abs(prev.width - width) < 0.5 &&
          Math.abs(prev.height - height) < 0.5
            ? prev
            : { width, height },
        );
      }
    });
  };

  useEffect(() => {
    colorRef.current = strokeColor;
  }, [strokeColor]);
  useEffect(() => {
    eraserRef.current = eraserMode;
  }, [eraserMode]);
  useEffect(() => {
    widthRef.current = eraserMode ? eraserSize : brushSize;
  }, [eraserMode, eraserSize, brushSize]);

  useEffect(() => {
    const readCanvasPoint = (evt: GestureResponderEvent, isGrant: boolean): Point => {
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
          canvasRectRef.current = {
            x: rect.left,
            y: rect.top,
            width: rect.width,
            height: rect.height,
          };
          return clampPoint(
            ne.clientX - rect.left,
            ne.clientY - rect.top,
            rect.width,
            rect.height,
          );
        }
      }
      const rect = canvasRectRef.current;
      if (isGrant) {
        const fallback =
          rect.width > 0 && rect.height > 0 ? { x: rect.x, y: rect.y } : null;
        strokeOriginRef.current = calibrateOriginFromGrant(
          evt,
          fallback,
          rect.width,
          rect.height,
        );
      }
      const origin =
        strokeOriginRef.current ??
        (rect.width > 0 && rect.height > 0 ? { x: rect.x, y: rect.y } : null);
      return getRelativePagePoint(evt, origin, rect.width, rect.height);
    };

    const commitStroke = () => {
      const pts = activePointsRef.current;
      if (pts.length > 0) {
        const length = Math.max(1, polylineLength(pts));
        setStrokes((prev) => [
          ...prev,
          {
            points: pts,
            color: colorRef.current,
            length,
            width: widthRef.current,
            isEraser: eraserRef.current,
          },
        ]);
      }
      activePointsRef.current = [];
      strokeOriginRef.current = null;
      setActivePoints([]);
    };

    const responder = PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (evt) => {
        // Refresh window measurement lazily alongside exact grant-time origin calibration
        measureCanvas();
        const pt = readCanvasPoint(evt, true);
        activePointsRef.current = [pt];
        setActivePoints([pt]);
      },
      onPanResponderMove: (evt) => {
        const pt = readCanvasPoint(evt, false);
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
  const canvasBg = isDark ? "#1B1612" : "#FFFDF6";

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
            PAINTING &amp; DOODLE CANVAS
          </Text>
          {eraserMode && (
            <Text style={[s.count, { color: palette.muted }]}>Eraser active</Text>
          )}
        </View>

        <View
          ref={canvasRef}
          collapsable={false}
          accessibilityLabel="Drawing canvas"
          onLayout={(e) => {
            const { width, height } = e.nativeEvent.layout;
            if (width > 0 && height > 0) {
              canvasRectRef.current = {
                ...canvasRectRef.current,
                width,
                height,
              };
              setCanvasSize((prev) =>
                Math.abs(prev.width - width) < 0.5 &&
                Math.abs(prev.height - height) < 0.5
                  ? prev
                  : { width, height },
              );
              measureCanvas();
            }
          }}
          style={[
            s.canvas,
            {
              backgroundColor: canvasBg,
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
                Draw freely here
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
                  stroke={st.isEraser ? canvasBg : st.color}
                  strokeWidth={st.width || (st.isEraser ? 20 : 4)}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  fill="none"
                />
              ))}
              {activePoints.length > 0 && (
                <Path
                  d={pointsToSvgPath(activePoints)}
                  stroke={eraserMode ? canvasBg : strokeColor}
                  strokeWidth={eraserMode ? eraserSize : brushSize}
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
              const active = !eraserMode && strokeColor.toUpperCase() === hex.toUpperCase();
              return (
                <Pressable
                  key={hex}
                  accessibilityRole="button"
                  accessibilityLabel={`Stroke color ${hex}`}
                  accessibilityState={{ selected: active }}
                  onPress={() => {
                    setEraserMode(false);
                    setStrokeColor(hex);
                  }}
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
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open color wheel"
              onPress={() => {
                setEraserMode(false);
                setWheelOpen((v) => !v);
              }}
              style={[
                s.wheelToggle,
                {
                  backgroundColor: wheelOpen && !eraserMode ? palette.accent : palette.card,
                  borderColor: wheelOpen && !eraserMode ? palette.accent : palette.border,
                },
              ]}
            >
              <View
                style={{
                  width: 14,
                  height: 14,
                  borderRadius: 7,
                  backgroundColor: strokeColor,
                  borderWidth: 1.5,
                  borderColor: "#FFF",
                }}
              />
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: "700",
                  color: wheelOpen && !eraserMode ? (isDark ? "#14110E" : "#FFFBF0") : palette.ink,
                }}
              >
                Color wheel
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Toggle eraser"
              accessibilityState={{ selected: eraserMode }}
              onPress={() => {
                setEraserMode((v) => !v);
                setWheelOpen(false);
              }}
              style={[
                s.wheelToggle,
                {
                  backgroundColor: eraserMode ? palette.terracotta : palette.card,
                  borderColor: eraserMode ? palette.terracotta : palette.border,
                },
              ]}
            >
              <Icon
                name="minus-square"
                size={14}
                color={eraserMode ? "#FFFBF0" : palette.ink}
              />
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: "700",
                  color: eraserMode ? "#FFFBF0" : palette.ink,
                }}
              >
                Eraser
              </Text>
            </Pressable>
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

        {/* Brush / Eraser Size Selector */}
        <View style={s.sizeBar}>
          <Text style={[s.sizeLabel, { color: palette.muted }]}>
            {eraserMode ? "Eraser size" : "Brush size"}
          </Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            {(eraserMode ? ERASER_SIZES : BRUSH_SIZES).map((sz, idx) => {
              const labels = ["S", "M", "L", "XL"];
              const active = (eraserMode ? eraserSize : brushSize) === sz;
              const dotPx = Math.min(20, Math.max(5, Math.round(eraserMode ? sz * 0.42 : sz * 1.15)));
              return (
                <Pressable
                  key={sz}
                  accessibilityRole="radio"
                  accessibilityLabel={`${eraserMode ? "Eraser" : "Brush"} size ${labels[idx]}`}
                  accessibilityState={{ checked: active }}
                  onPress={() => {
                    if (eraserMode) setEraserSize(sz);
                    else setBrushSize(sz);
                  }}
                  style={[
                    s.sizeBtn,
                    {
                      backgroundColor: active ? palette.card : "transparent",
                      borderColor: active
                        ? eraserMode
                          ? palette.terracotta
                          : palette.accent
                        : palette.border,
                    },
                  ]}
                >
                  <View
                    style={{
                      width: dotPx,
                      height: dotPx,
                      borderRadius: dotPx / 2,
                      backgroundColor: eraserMode
                        ? palette.muted
                        : strokeColor,
                    }}
                  />
                </Pressable>
              );
            })}
          </View>
        </View>

        {wheelOpen && !eraserMode && (
          <ColorWheel
            color={strokeColor}
            onSelect={(hex) => {
              setEraserMode(false);
              setStrokeColor(hex);
            }}
          />
        )}
      </View>

      <Button
        icon="check"
        title="Finish activity"
        onPress={() => {
          const usedColors = [...new Set(strokes.filter((st) => !st.isEraser).map((st) => st.color))];
          const pathSummary = strokes
            .filter((st) => !st.isEraser)
            .slice(0, 12)
            .map((st) => pointsToSvgPath(st.points).slice(0, 60))
            .join(" | ");
          onFinish("Saved your drawing on this device.", {
            type: "doodle",
            timestamp: Date.now(),
            strokeCount: strokes.length,
            pathLength: totalLength,
            colors: usedColors,
            pathSummary,
          });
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
  swatchRow: { flexDirection: "row", gap: 8, alignItems: "center", flexWrap: "wrap" },
  swatch: { width: 28, height: 28, borderRadius: 14 },
  wheelToggle: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  wheelCard: {
    borderWidth: 1,
    borderRadius: 20,
    padding: 14,
  },
  wheelRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    flexWrap: "wrap",
  },
  shadeRow: {
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
  },
  shadeDot: {
    width: 26,
    height: 26,
    borderRadius: 13,
  },
  sizeBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    flexWrap: "wrap",
  },
  sizeLabel: {
    fontSize: 11.5,
    fontWeight: "700",
    letterSpacing: 0.5,
  },
  sizeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
});
