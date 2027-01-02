import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
  BackHandler,
  Easing,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import {
  SafeAreaProvider,
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { router, useLocalSearchParams } from "expo-router";
import Svg, { Defs, LinearGradient, Path, Stop } from "react-native-svg";
import {
  activities,
  computeStreak,
  inferInitialMood,
  moods,
  recommendations,
  type Activity,
  type Category,
  type ExpressionResult,
  type Mood,
} from "./src/domain";
import { supportResources } from "./shared/community.mjs";
import {
  ActivityArtSvg,
  DotGridTexture,
  HeroLandscapeSvg,
  MoodIconSvg,
} from "./src/artwork";
import { CameraScreen } from "./src/CameraScreen";
import { AccountScreen } from "./src/AccountScreen";
import { SettingsScreen } from "./src/SettingsScreen";
import { AppLockGate } from "./src/components/AppLockGate";
import { I18nProvider, useI18n } from "./src/i18n";
import { triggerHaptic } from "./src/services/haptics";
import { AudioBridgeHost } from "./src/audio/AudioBridgeHost";
import { ExpressionSummary } from "./src/ExpressionSummary";
import { ActivityScreen } from "./src/ActivityScreen";
import { ErrorBoundary } from "./src/ErrorBoundary";
import { MusicSuggestions } from "./src/MusicSuggestions";
import { CommunityScreen } from "./src/CommunityScreen";
import {
  CompactStreakStrip,
  GlowingFireball,
  StreakCalendarModal,
} from "./src/components/StreakCalendar";
import { AvatarView } from "./src/components/AvatarView";
import { WebLandingPage } from "./src/components/WebLandingPage";
import { api, apiBase, ApiError, type InboxNotification, type UserProfile } from "./src/services/api";
import { clearSession, getSession } from "./src/services/session";
import {
  requestNotificationPermission,
  showLocalCommunityNotification,
} from "./src/services/push";
import { ThemeProvider, useTheme } from "./src/theme";
import { usePreferences, type ActivityLog } from "./src/usePreferences";
import {
  AmbientOrbs,
  Button,
  cardShadow,
  FadeSlideIn,
  GentleFloat,
  HoverCard,
  Icon,
  IconButton,
  MoxieMark,
  PulseDot,
  serif,
  StatPop,
  ThemeToggle,
  useLayout,
} from "./src/ui";

type Tab = "Today" | "Discover" | "Saved" | "Community" | "You";
type Screen = "main" | "camera" | "confirm" | "activity" | "account" | "settings";

const tabs = [
  { title: "Today", icon: "sun" },
  { title: "Discover", icon: "compass" },
  { title: "Saved", icon: "bookmark" },
  { title: "Community", icon: "users" },
  { title: "You", icon: "user" },
] as const;

function TabSlideTransition({
  tabKey,
  direction,
  children,
}: {
  tabKey: string;
  direction: 1 | -1;
  children: React.ReactNode;
}) {
  const [translateX] = useState(() => new Animated.Value(0));
  const [opacity] = useState(() => new Animated.Value(1));

  useEffect(() => {
    translateX.setValue(direction * 30);
    opacity.setValue(0.32);
    Animated.parallel([
      Animated.spring(translateX, {
        toValue: 0,
        damping: 26,
        stiffness: 270,
        mass: 0.85,
        useNativeDriver: true,
      }),
      Animated.timing(opacity, {
        toValue: 1,
        duration: 210,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [tabKey, direction, translateX, opacity]);

  return (
    <Animated.View style={{ opacity, transform: [{ translateX }] }}>
      {children}
    </Animated.View>
  );
}

const DOCK_BAR_H = 70;
const DOCK_LIP = 5;
const NOTCH_HALF = 40;
const NOTCH_DEPTH = 28;
const PEBBLE_W = 58;
const PEBBLE_H = 44;

function buildNotchPaths(totalWidth: number, extraBottom: number) {
  const mid = totalWidth / 2;
  const L = mid - NOTCH_HALF;
  const R = mid + NOTCH_HALF;
  const topY = 1;
  const valleyY = topY + NOTCH_DEPTH;
  const stroke = [
    `M 0 ${topY}`,
    `L ${L} ${topY}`,
    `C ${L + 16} ${topY}, ${mid - 24} ${valleyY}, ${mid} ${valleyY}`,
    `C ${mid + 24} ${valleyY}, ${R - 16} ${topY}, ${R} ${topY}`,
    `L ${totalWidth} ${topY}`,
  ].join(" ");
  const fill = `${stroke} L ${totalWidth} ${DOCK_BAR_H + extraBottom + 24} L 0 ${DOCK_BAR_H + extraBottom + 24} Z`;
  return { fill, stroke };
}

function MobileNavDock({
  tab,
  isCompactPhone,
  onSelect,
}: {
  tab: Tab;
  isCompactPhone: boolean;
  onSelect: (next: Tab) => void;
}) {
  const { palette, isDark } = useTheme();
  const { t } = useI18n();
  const labelFor = (id: Tab) =>
    id === "Today"
      ? t.today
      : id === "Discover"
        ? t.discover
        : id === "Saved"
          ? t.saved
          : id === "Community"
            ? t.community
            : t.you;
  const insets = useSafeAreaInsets();
  const bottomInset = Math.max(insets.bottom, 6);
  const [dockWidth, setDockWidth] = useState(0);
  const [centers, setCenters] = useState<Partial<Record<Tab, number>>>({});
  const [notchX] = useState(() => new Animated.Value(0));
  const [pebbleScale] = useState(() => new Animated.Value(1));
  const [pebbleDip] = useState(() => new Animated.Value(0));
  const [readyOpacity] = useState(() => new Animated.Value(0));
  const initializedRef = useRef(false);

  const activeCenter = centers[tab];
  const activeItem = tabs.find((item) => item.title === tab) ?? tabs[0];

  useEffect(() => {
    if (activeCenter === undefined || dockWidth <= 0) return;
    if (!initializedRef.current) {
      initializedRef.current = true;
      notchX.setValue(activeCenter);
      readyOpacity.setValue(1);
      return;
    }
    Animated.parallel([
      Animated.spring(notchX, {
        toValue: activeCenter,
        damping: 20,
        stiffness: 215,
        mass: 0.85,
        useNativeDriver: true,
      }),
      Animated.sequence([
        Animated.parallel([
          Animated.timing(pebbleDip, {
            toValue: 5,
            duration: 95,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.timing(pebbleScale, {
            toValue: 0.9,
            duration: 95,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
        ]),
        Animated.parallel([
          Animated.spring(pebbleDip, {
            toValue: 0,
            damping: 12,
            stiffness: 260,
            useNativeDriver: true,
          }),
          Animated.spring(pebbleScale, {
            toValue: 1,
            damping: 13,
            stiffness: 250,
            useNativeDriver: true,
          }),
        ]),
      ]),
    ]).start();
  }, [activeCenter, dockWidth, notchX, pebbleDip, pebbleScale, readyOpacity]);

  const wideW = Math.max(dockWidth * 3, 1);
  const { fill: notchFillPath, stroke: notchStrokePath } = React.useMemo(
    () => buildNotchPaths(wideW, bottomInset),
    [wideW, bottomInset],
  );

  // Exact sculpted palette & 3D back ridge from reference, attached flush to bottom + left + right
  const barFront = isDark ? "#221D17" : "#FAF6E9";
  const barBackLip = isDark ? "#302A21" : "#E8E4CA";
  const barStroke = isDark ? "#474D36" : "#C1C39E";
  const pebbleTop = isDark ? "#BAC47C" : "#9AA166";
  const pebbleBottom = isDark ? "#86904E" : "#7B8249";
  const pebbleRim = isDark ? "#D2DA9E" : "#B5BC86";
  const pebbleIconColor = isDark ? "#15120E" : "#FBF8EC";
  const inactiveColor = isDark ? "#A19280" : "#7B6B5B";

  const svgTranslateX = Animated.subtract(notchX, wideW / 2);
  const pebbleTranslateX = Animated.subtract(notchX, PEBBLE_W / 2);

  return (
    <View
      style={[
        s.dockWrap,
        {
          height: DOCK_BAR_H + bottomInset,
          backgroundColor: palette.canvas,
        },
      ]}
      onLayout={(e) => {
        const w = e.nativeEvent.layout.width;
        if (Math.abs(w - dockWidth) > 0.5) setDockWidth(w);
      }}
    >
      {/* Solid opaque sculpted 2-layer notch attached edge-to-edge on bottom, left, right */}
      <View pointerEvents="none" style={s.dockBgClip}>
        {dockWidth > 0 && (
          <>
            {/* Raised back 3D ridge lip */}
            <Animated.View
              style={[
                s.notchSvgLayer,
                {
                  top: 0,
                  width: wideW,
                  height: DOCK_BAR_H + bottomInset + 24,
                  opacity: readyOpacity,
                  transform: [{ translateX: svgTranslateX }],
                },
              ]}
            >
              <Svg width={wideW} height={DOCK_BAR_H + bottomInset + 24}>
                <Path d={notchFillPath} fill={barBackLip} />
                <Path
                  d={notchStrokePath}
                  fill="none"
                  stroke={barStroke}
                  strokeWidth={1.1}
                  opacity={0.65}
                />
              </Svg>
            </Animated.View>

            {/* Front curved sculpted surface */}
            <Animated.View
              style={[
                s.notchSvgLayer,
                {
                  top: DOCK_LIP,
                  width: wideW,
                  height: DOCK_BAR_H + bottomInset + 24,
                  opacity: readyOpacity,
                  transform: [{ translateX: svgTranslateX }],
                },
              ]}
            >
              <Svg width={wideW} height={DOCK_BAR_H + bottomInset + 24}>
                <Path d={notchFillPath} fill={barFront} />
                <Path
                  d={notchStrokePath}
                  fill="none"
                  stroke={barStroke}
                  strokeWidth={1.4}
                />
              </Svg>
            </Animated.View>
          </>
        )}
      </View>

      {/* Floating Organic Pebble Pod */}
      {dockWidth > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[
            s.pebblePod,
            {
              opacity: readyOpacity,
              transform: [
                { translateX: pebbleTranslateX },
                { translateY: pebbleDip },
                { scale: pebbleScale },
              ],
            },
          ]}
        >
          <Svg width={PEBBLE_W} height={PEBBLE_H + 4} viewBox="0 0 64 52">
            <Defs>
              <LinearGradient id="moxiePebbleGrad" x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0%" stopColor={pebbleTop} />
                <Stop offset="100%" stopColor={pebbleBottom} />
              </LinearGradient>
            </Defs>
            <Path
              d="M 10 29 C 7 16, 22 8, 38 10 C 53 12, 59 24, 54 35 C 49 45, 31 48, 19 43 C 12 40, 11 35, 10 29 Z"
              fill={isDark ? "#000000" : "#3B3124"}
              opacity={isDark ? 0.35 : 0.16}
            />
            <Path
              d="M 10 25 C 7 12, 22 4, 38 6 C 53 8, 59 20, 54 31 C 49 41, 31 44, 19 39 C 12 36, 11 31, 10 25 Z"
              fill="url(#moxiePebbleGrad)"
              stroke={pebbleRim}
              strokeWidth={1}
            />
          </Svg>
          <View style={s.pebbleIconCenter}>
            <Icon name={activeItem.icon} size={21} color={pebbleIconColor} />
          </View>
        </Animated.View>
      )}

      {/* Interactive Tab Row */}
      <View
        style={[
          s.dock,
          {
            paddingBottom: bottomInset + 6,
            paddingHorizontal: isCompactPhone ? 6 : 12,
          },
        ]}
      >
        {tabs.map((item) => {
          const active = tab === item.title;
          return (
            <Pressable
              key={item.title}
              accessibilityRole="tab"
              accessibilityLabel={labelFor(item.title)}
              accessibilityState={{ selected: active }}
              onLayout={(e) => {
                const { x, width } = e.nativeEvent.layout;
                const cx = x + width / 2;
                setCenters((prev) => {
                  const existing = prev[item.title];
                  if (existing !== undefined && Math.abs(existing - cx) < 0.5) {
                    return prev;
                  }
                  return { ...prev, [item.title]: cx };
                });
              }}
              onPress={() => onSelect(item.title)}
              style={({ pressed }) => [
                s.navItem,
                {
                  flex: item.title === "Community" ? 1.2 : 0.95,
                  opacity: pressed && !active ? 0.65 : 1,
                },
              ]}
            >
              <View style={{ opacity: active ? 0 : 1 }}>
                <Icon name={item.icon} size={19} color={inactiveColor} />
              </View>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.72}
                style={[
                  s.navLabel,
                  isCompactPhone && { fontSize: 9.5, letterSpacing: 0 },
                  {
                    color: active ? palette.ink : inactiveColor,
                    fontWeight: active ? "700" : "500",
                  },
                ]}
              >
                {labelFor(item.title)}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <I18nProvider>
        <ThemeProvider>
          <AppLockGate>
            <ErrorBoundary scope="Moxie">
              <Moxie />
            </ErrorBoundary>
          </AppLockGate>
        </ThemeProvider>
      </I18nProvider>
    </SafeAreaProvider>
  );
}

function SidebarItem({
  title,
  label,
  icon,
  active,
  onPress,
}: {
  title: Tab;
  label: string;
  icon: React.ComponentProps<typeof Icon>["name"];
  active: boolean;
  onPress: () => void;
}) {
  const { palette, isDark } = useTheme();
  const [hovered, setHovered] = useState(false);
  const activeFg = isDark ? "#14110E" : "#FBF8EC";
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={label || title}
      accessibilityState={{ selected: active }}
      onPress={onPress}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={({ pressed }) => [
        s.sideItem,
        active && { backgroundColor: palette.accent },
        hovered && !active && { backgroundColor: palette.canvas },
        pressed && { opacity: 0.85 },
      ]}
    >
      <Icon
        name={icon}
        size={18}
        color={active ? activeFg : palette.ink}
      />
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.78}
        style={[
          s.sideItemText,
          { color: active ? activeFg : palette.ink, flex: 1 },
        ]}
      >
        {label || title}
      </Text>
    </Pressable>
  );
}

function formatLogLine(log: ActivityLog): { title: string; detail: string; icon: React.ComponentProps<typeof Icon>["name"] } {
  switch (log.type) {
    case "walk":
      return {
        title: log.partial ? "Partial scenic walk" : "Scenic walk completed",
        detail: `${log.distanceMeters}m · ${log.steps} steps`,
        icon: "navigation",
      };
    case "breathe":
      return {
        title: "Touch-synced breathing",
        detail: `${log.cycles} breath cycles`,
        icon: "wind",
      };
    case "doodle":
      return {
        title: "Drawing saved",
        detail: "Private on-device sketch",
        icon: "edit-3",
      };
    case "music":
      return {
        title: `Listened · ${log.trackTitle}`,
        detail: log.tags.join(", ") || log.note || "60s active check-in",
        icon: "headphones",
      };
    case "stretch":
      return {
        title: "Guided stretch sequence",
        detail: `${log.stepsCompleted}/4 steps completed`,
        icon: "activity",
      };
    case "hello":
      return {
        title: "Sent a hello",
        detail: log.message.slice(0, 64),
        icon: "send",
      };
    case "notice":
      return {
        title: "3-2-1 grounding log",
        detail: `See: ${log.see} · Hear: ${log.hear} · Touch: ${log.feel}`,
        icon: "eye",
      };
    case "write":
      return {
        title: `Micro-journal (${log.wordCount} words)`,
        detail: log.excerpt,
        icon: "book-open",
      };
  }
}

function Moxie() {
  const { palette, isDark } = useTheme();
  const { t } = useI18n();
  const { isWide, isDesktop, width } = useLayout();
  const isCompactPhone = width < 360;
  const tabLabel = (id: Tab) =>
    id === "Today"
      ? t.today
      : id === "Discover"
        ? t.discover
        : id === "Saved"
          ? t.saved
          : id === "Community"
            ? t.community
            : t.you;
  const moodLabel = (id: Mood) =>
    id === "happy"
      ? t.moodHappy
      : id === "calm"
        ? t.moodCalm
        : id === "low"
          ? t.moodLow
          : id === "tense"
            ? t.moodTense
            : t.moodRestless;
  const catLabel = (c: Category | "All") =>
    c === "All"
      ? t.catAll
      : c === "Move"
        ? t.catMove
        : c === "Unwind"
          ? t.catUnwind
          : c === "Create"
            ? t.catCreate
            : t.catConnect;
  const params = useLocalSearchParams<{
    tab?: string;
    view?: string;
    invite?: string;
    room?: string;
  }>();
  const tab: Tab = tabs.some((item) => item.title === params.tab)
    ? (params.tab as Tab)
    : "Today";
  const screen: Screen = [
    "camera",
    "confirm",
    "activity",
    "account",
    "settings",
  ].includes(params.view || "")
    ? (params.view as Screen)
    : "main";
  const [slideDir, setSlideDir] = useState<1 | -1>(1);
  const setTab = React.useCallback(
    (next: Tab) => {
      void triggerHaptic("selection");
      const currentIdx = tabs.findIndex((item) => item.title === tab);
      const nextIdx = tabs.findIndex((item) => item.title === next);
      if (nextIdx !== currentIdx) setSlideDir(nextIdx >= currentIdx ? 1 : -1);
      router.setParams({ tab: next, view: "main" });
    },
    [tab],
  );
  const setScreen = React.useCallback(
    (next: Screen) => router.setParams({ view: next }),
    [],
  );

  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [mood, setMood] = useState<Mood | null>(null);
  const [selection, setSelection] = useState<Mood | null>(null);
  const [result, setResult] = useState<ExpressionResult | null>(null);
  const [refinedByUser, setRefinedByUser] = useState(false);
  const [category, setCategory] = useState<Category | "All">("All");
  const [activity, setActivity] = useState<Activity>(activities[0]);
  const [supportError, setSupportError] = useState("");
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [showLanding, setShowLanding] = useState(() => {
    if (Platform.OS !== "web" || typeof window === "undefined") return false;
    if (params.tab || params.view || params.invite || params.room) return false;
    try {
      return window.localStorage.getItem("moxie.landing.seen.v1") !== "1";
    } catch {
      return false;
    }
  });
  const preferences = usePreferences(currentUser?.id ?? null);
  const scroll = useRef<React.ElementRef<typeof ScrollView>>(null);
  const globalSeenNotifsRef = useRef<Set<string>>(new Set());
  const globalFirstNotifRef = useRef(true);

  useEffect(() => {
    globalSeenNotifsRef.current.clear();
    globalFirstNotifRef.current = true;
    if (!currentUser || !apiBase) return;
    if (!currentUser.notificationsSilent) {
      void requestNotificationPermission();
    }
    let alive = true;
    const poll = async () => {
      if (!alive || tab === "Community") return;
      const saved = await getSession().catch(() => null);
      if (!saved || !alive) return;
      try {
        const res = await api<{
          unreadCount: number;
          silent: boolean;
          notifications: InboxNotification[];
        }>("/api/notifications", { token: saved });
        if (!alive) return;
        if (globalFirstNotifRef.current) {
          res.notifications.forEach((n) => globalSeenNotifsRef.current.add(n.id));
          globalFirstNotifRef.current = false;
        } else {
          for (const n of res.notifications) {
            if (!n.isRead && !globalSeenNotifsRef.current.has(n.id)) {
              globalSeenNotifsRef.current.add(n.id);
              void showLocalCommunityNotification(n.title, n.body, res.silent);
            }
          }
        }
      } catch {
        // Non-fatal background notification polling
      }
    };
    void poll();
    const timer = setInterval(() => void poll(), 20000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [currentUser?.id, currentUser?.notificationsSilent, tab]);

  useEffect(() => {
    let live = true;
    if (!apiBase) return;
    getSession()
      .then(async (saved) => {
        if (!live || !saved) return;
        try {
          const me = await api<UserProfile>("/api/me", { token: saved });
          if (live) setCurrentUser(me);
        } catch (err) {
          if (live && err instanceof ApiError && err.status === 401) {
            await clearSession().catch(() => {});
            setCurrentUser(null);
          }
        }
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [tab, screen]);

  useEffect(() => {
    const listener = BackHandler.addEventListener("hardwareBackPress", () => {
      if (screen !== "main") {
        setScreen("main");
        return true;
      }
      if (tab !== "Today") {
        setTab("Today");
        return true;
      }
      return false;
    });
    return () => listener.remove();
  }, [screen, tab, setScreen, setTab]);

  function choose(next: Mood | null = mood) {
    setResult(null);
    setRefinedByUser(false);
    setSelection(next);
    setScreen("confirm");
  }

  function applyMood(next: Mood) {
    void triggerHaptic("selection");
    setSelection(next);
    setMood(next);
    if (result) setRefinedByUser(true);
    preferences.recordCheckIn(next);
  }

  function openActivity(item: Activity) {
    setActivity(item);
    setScreen("activity");
  }

  async function openSupportLink(url: string) {
    try {
      await Linking.openURL(url);
      setSupportError("");
    } catch {
      setSupportError(
        "Could not open link on this device. You can dial 14416 directly.",
      );
    }
  }

  const selectedMood = moods.find((item) => item.id === mood);
  const shortlist = mood
    ? recommendations(mood)
    : [activities[0], activities[1], activities[2]];
  const streak = computeStreak(preferences.checkIns);
  const journalEntries = [...preferences.checkIns]
    .filter((entry) => entry.journal && entry.journal.trim())
    .reverse()
    .slice(0, 5);
  const recentLogs = [...preferences.activityLogs].reverse().slice(0, 8);

  const tintFor = (id: string) =>
    palette.tints[id as keyof typeof palette.tints] ?? palette.sageMist;
  const moodTintFor = (id: Mood) => palette.moodTints[id];

  function ActivityTile({
    item,
    grid = false,
  }: {
    item: Activity;
    grid?: boolean;
  }) {
    const saved = preferences.saved.includes(item.id);
    const tileBg = tintFor(item.id);
    if (grid && isWide) {
      return (
        <View
          style={[s.gridItem, { flexBasis: isDesktop ? "31.5%" : "47.5%" }]}
        >
          <HoverCard
            style={[
              s.activityTile,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Open ${item.title}, ${item.minutes} minutes`}
              onPress={() => openActivity(item)}
              style={{ gap: 12, flex: 1 }}
            >
              <View
                style={[
                  s.tileBanner,
                  { backgroundColor: tileBg, borderColor: palette.border },
                ]}
              >
                <DotGridTexture width={260} height={120} opacity={0.14} />
                <ActivityArtSvg id={item.id} size={74} />
                <View
                  style={[
                    s.tileBadge,
                    { backgroundColor: palette.card, borderColor: palette.border },
                  ]}
                >
                  <Text style={[s.tileBadgeText, { color: palette.ink }]}>
                    {item.id === "stretch"
                      ? `Video · ${item.minutes}m`
                      : `${item.category} · ${item.minutes}m`}
                  </Text>
                </View>
              </View>
              <View style={{ paddingHorizontal: 4, gap: 4, flex: 1 }}>
                <Text style={[s.tileTitle, { color: palette.ink }]}>
                  {item.title}
                </Text>
                <Text
                  style={[s.meta, { color: palette.muted }]}
                  numberOfLines={2}
                >
                  {item.subtitle}
                </Text>
              </View>
            </Pressable>
            <View style={s.tileFooter}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Start ${item.title}`}
                onPress={() => openActivity(item)}
              >
                <Text style={[s.tileStartLink, { color: palette.terracotta }]}>
                  {t.openInteractive} ↗
                </Text>
              </Pressable>
              <Pressable
                disabled={!preferences.loaded}
                accessibilityRole="button"
                accessibilityLabel={`${saved ? "Unsave" : "Save"} ${item.title}`}
                accessibilityState={{ selected: saved }}
                onPress={() => preferences.toggleSaved(item.id)}
                style={[
                  s.savePill,
                  {
                    backgroundColor: saved ? palette.accent : palette.canvas,
                  },
                ]}
              >
                <Icon
                  name={saved ? "check" : "bookmark"}
                  size={15}
                  color={saved ? (isDark ? "#14110E" : "#FFFBF0") : palette.muted}
                />
              </Pressable>
            </View>
          </HoverCard>
        </View>
      );
    }

    return (
      <HoverCard
        style={[
          s.activityCard,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Open ${item.title}, ${item.minutes} minutes`}
          onPress={() => openActivity(item)}
          style={s.activityMain}
        >
          <View
            style={[
              s.activityIcon,
              {
                backgroundColor: tileBg,
                borderColor: palette.border,
                overflow: "hidden",
              },
            ]}
          >
            <ActivityArtSvg id={item.id} size={42} />
          </View>
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={[s.activityTitle, { color: palette.ink }]}>
              {item.title}
            </Text>
            <Text style={[s.meta, { color: palette.muted }]}>
              {item.minutes} min · {item.category}
            </Text>
          </View>
        </Pressable>
        <Pressable
          disabled={!preferences.loaded}
          accessibilityRole="button"
          accessibilityLabel={`${saved ? "Unsave" : "Save"} ${item.title}`}
          accessibilityState={{ selected: saved }}
          onPress={() => preferences.toggleSaved(item.id)}
          style={[
            s.saveButton,
            { backgroundColor: saved ? palette.accent : palette.canvas },
          ]}
        >
          <Icon
            name={saved ? "check" : "bookmark"}
            size={16}
            color={saved ? (isDark ? "#14110E" : "#FFFBF0") : palette.muted}
          />
        </Pressable>
      </HoverCard>
    );
  }

  if (showLanding) {
    return (
      <WebLandingPage
        onEnter={() => {
          try {
            window.localStorage.setItem("moxie.landing.seen.v1", "1");
          } catch {
            // ignore
          }
          setShowLanding(false);
        }}
      />
    );
  }

  return (
    <View style={[s.outer, { backgroundColor: palette.canvasDeep }]}>
      <SafeAreaView
        style={[
          s.shell,
          { backgroundColor: palette.canvas },
          isWide && s.shellWide,
        ]}
        edges={["top"]}
      >
        <StatusBar style={isDark ? "light" : "dark"} />

        {/* Desktop / Tablet Persistent Left Sidebar */}
        {isWide && (
          <View
            style={[
              s.sidebar,
              isDesktop && s.sidebarDesktop,
              {
                backgroundColor: palette.card,
                borderRightColor: palette.border,
              },
            ]}
          >
            <View style={{ gap: 6 }}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Go to Today"
                onPress={() => setTab("Today")}
                style={{ flexDirection: "row", alignItems: "center", gap: 10 }}
              >
                <MoxieMark size={40} />
                <View>
                  <Text style={[s.brand, { color: palette.ink }]}>
                    moxie<Text style={{ color: palette.terracotta }}>.</Text>
                  </Text>
                  <Text style={[s.sideTagline, { color: palette.muted }]}>
                    {t.dailyWellness}
                  </Text>
                </View>
              </Pressable>
            </View>

            <View style={{ gap: 6, marginTop: 14 }}>
              {tabs.map((item) => (
                <SidebarItem
                  key={item.title}
                  title={item.title}
                  label={tabLabel(item.title)}
                  icon={item.icon}
                  active={tab === item.title && screen === "main"}
                  onPress={() => setTab(item.title)}
                />
              ))}
            </View>

            <View style={{ flex: 1 }} />

            <ThemeToggle />

            {Platform.OS === "web" && (
              <Pressable
                accessibilityRole="link"
                onPress={() =>
                  void Linking.openURL(
                    "https://github.com/dhruvchaudhary20/moxie/releases/latest",
                  )
                }
                style={[
                  s.sideWidget,
                  {
                    backgroundColor: palette.sageMist,
                    borderColor: palette.accent,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 8,
                    paddingVertical: 10,
                  },
                ]}
              >
                <Icon name="download" size={14} color={palette.accent} />
                <Text style={{ fontSize: 12, fontWeight: "700", color: palette.ink }}>
                  Android App (APK) ↗
                </Text>
              </Pressable>
            )}

            <View
              style={[
                s.sideWidget,
                {
                  backgroundColor: palette.canvas,
                  borderColor: palette.border,
                },
              ]}
            >
              <View style={s.rowBetween}>
                <Text style={[s.sideWidgetEyebrow, { color: palette.terracotta }]}>
                  {t.yourRhythm}
                </Text>
                <Icon
                  name={isDark ? "moon" : "sun"}
                  size={14}
                  color={palette.amber}
                />
              </View>
              <Text style={[s.sideWidgetNum, { color: palette.ink }]}>
                {streak > 0 ? `${streak}${t.dayStreakShort}` : t.startToday}
              </Text>
              <Text style={[s.meta, { color: palette.muted }]}>
                {preferences.completed} {t.momentsDone}
              </Text>
            </View>

            <View style={s.sidePrivacy}>
              <PulseDot color={palette.accent} size={7} />
              <Text style={[s.sidePrivacyText, { color: palette.muted }]}>
                {t.onDevicePrivate}
              </Text>
            </View>
          </View>
        )}

        {/* Main Content Column */}
        <View style={[s.mainColumn, { backgroundColor: palette.canvas }]}>
          <AudioBridgeHost />
          <View
            style={[
              s.header,
              isWide && s.headerWide,
              {
                backgroundColor: palette.canvas,
                borderBottomColor: palette.border,
              },
            ]}
          >
            {screen === "main" ? (
              isWide ? (
                <Text style={[s.headerLabel, { color: palette.muted }]}>
                  {tabLabel(tab).toUpperCase()}
                </Text>
              ) : (
                <View
                  style={{ flexDirection: "row", alignItems: "center", gap: 9 }}
                >
                  <MoxieMark small />
                  <Text style={[s.brand, { color: palette.ink }]}>
                    moxie<Text style={{ color: palette.terracotta }}>.</Text>
                  </Text>
                </View>
              )
            ) : (
              <IconButton
                name="arrow-left"
                label="Go back"
                onPress={() =>
                  setScreen(screen === "account" ? "settings" : "main")
                }
              />
            )}
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              {screen !== "main" && (
                <Text style={[s.headerLabel, { color: palette.muted }]}>
                  {screen === "camera"
                    ? t.expressionCheck
                    : screen === "confirm"
                      ? t.yourCheckIn
                      : screen === "settings"
                        ? "PREFERENCES"
                        : screen === "account"
                          ? t.accountData
                          : t.activeSession}
                </Text>
              )}
              <ThemeToggle compact />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  currentUser
                    ? `Open settings for ${currentUser.name}`
                    : "Open settings"
                }
                style={[
                  isWide && currentUser ? s.avatarWide : s.avatar,
                  {
                    backgroundColor: currentUser
                      ? isWide
                        ? palette.surface
                        : "transparent"
                      : palette.card,
                    borderColor: currentUser
                      ? isWide
                        ? palette.border
                        : "transparent"
                      : palette.border,
                  },
                ]}
                onPress={() => {
                  void triggerHaptic("selection");
                  setScreen("settings");
                }}
              >
                {currentUser ? (
                  isWide ? (
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                      <AvatarView
                        name={currentUser.name}
                        avatarUrl={currentUser.avatarUrl}
                        size={26}
                      />
                      <Text
                        numberOfLines={1}
                        style={{
                          fontSize: 13,
                          fontWeight: "700",
                          color: palette.ink,
                        }}
                      >
                        {currentUser.name.split(" ")[0]}
                      </Text>
                    </View>
                  ) : (
                    <AvatarView
                      name={currentUser.name}
                      avatarUrl={currentUser.avatarUrl}
                      size={36}
                    />
                  )
                ) : (
                  <Icon name="user" size={18} color={palette.ink} />
                )}
              </Pressable>
            </View>
          </View>

          <ScrollView
            ref={scroll}
            style={{ flex: 1 }}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={[
              s.content,
              isWide && s.contentWide,
              isDesktop && s.contentDesktop,
              !isWide && screen === "main" && { paddingBottom: 48 },
            ]}
            showsVerticalScrollIndicator={false}
          >
            {/* ==================== CAMERA ==================== */}
            {screen === "camera" && (
              <FadeSlideIn>
                <CameraScreen
                  onManual={() => choose()}
                  onResult={(value) => {
                    const autoMood = inferInitialMood(value);
                    setResult(value);
                    setRefinedByUser(false);
                    setSelection(autoMood);
                    setMood(autoMood);
                    preferences.recordCheckIn(autoMood);
                    setScreen("confirm");
                  }}
                />
              </FadeSlideIn>
            )}

            {/* ==================== CONFIRM ==================== */}
            {screen === "confirm" && (
              <FadeSlideIn>
                <View style={[{ gap: 18 }, isWide && s.twoCol]}>
                  <View style={[{ gap: 18 }, isWide && { flex: 1 }]}>
                    {result ? (
                      <ExpressionSummary
                        result={result}
                        adjustedMood={refinedByUser ? selection : null}
                        onResetAdjustment={() => {
                          const autoMood = inferInitialMood(result);
                          setRefinedByUser(false);
                          setSelection(autoMood);
                          setMood(autoMood);
                          preferences.recordCheckIn(autoMood);
                        }}
                      />
                    ) : (
                      <View style={{ gap: 8 }}>
                        <Text style={[s.eyebrow, { color: palette.terracotta }]}>
                          CHECK IN WITH YOURSELF
                        </Text>
                        <Text
                          style={[
                            s.displayTitle,
                            { color: palette.ink },
                            isWide && { fontSize: 34, lineHeight: 40 },
                          ]}
                        >
                          How are you feeling?
                        </Text>
                        <Text style={[s.body, { color: palette.muted }]}>
                          Tap the feeling closest to yours. Activities and music
                          update right away.
                        </Text>
                      </View>
                    )}
                    {result && (
                      <Text
                        style={[
                          s.meta,
                          { color: palette.muted, fontWeight: "700" },
                        ]}
                      >
                        Need a correction? Tap how you actually feel to adjust
                        the scores and picks:
                      </Text>
                    )}
                    <View
                      style={{ gap: 10, flexDirection: "row", flexWrap: "wrap" }}
                    >
                      {moods.map((item) => {
                        const checked = selection === item.id;
                        return (
                          <Pressable
                            key={item.id}
                            accessibilityRole="radio"
                            accessibilityState={{ checked }}
                            onPress={() => applyMood(item.id)}
                            style={({ pressed }) => [
                              s.moodOption,
                              {
                                backgroundColor: checked
                                  ? palette.surface
                                  : palette.card,
                                borderColor: checked
                                  ? palette.terracotta
                                  : palette.border,
                              },
                              pressed && { opacity: 0.85 },
                            ]}
                          >
                            <View
                              style={[
                                s.moodBadge,
                                {
                                  backgroundColor: moodTintFor(item.id),
                                  borderColor: palette.border,
                                },
                              ]}
                            >
                              <MoodIconSvg mood={item.id} size={20} />
                            </View>
                            <View style={{ flex: 1, gap: 2 }}>
                              <Text
                                style={[s.activityTitle, { color: palette.ink }]}
                              >
                                {item.label}
                              </Text>
                              {(item.id === "low" || item.id === "tense") && (
                                <Text
                                  style={[s.meta, { color: palette.muted }]}
                                >
                                  {item.id === "low"
                                    ? "Sad or low"
                                    : "Angry or tense"}
                                </Text>
                              )}
                            </View>
                            {checked && (
                              <Icon
                                name="check-circle"
                                color={palette.terracotta}
                                size={18}
                              />
                            )}
                          </Pressable>
                        );
                      })}
                    </View>
                    {selection && !isWide && (
                      <Text style={[s.meta, { color: palette.muted }]}>
                        Tap any suggested activity below to begin.
                      </Text>
                    )}
                  </View>

                  <View style={[{ gap: 16 }, isWide && { flex: 1.08 }]}>
                    {selection ? (
                      <View testID="checkin-suggestions" style={{ gap: 14 }}>
                        <Text style={[s.sectionTitle, { color: palette.ink }]}>
                          Activities for how you feel
                        </Text>
                        <Text style={[s.meta, { color: palette.muted }]}>
                          {result && !refinedByUser
                            ? `Auto-picked ${moods
                                .find((item) => item.id === selection)!
                                .label.toLowerCase()} from your scan. Tap any mood on the left to adjust.`
                            : result && refinedByUser
                              ? `Updated with your ${moods
                                  .find((item) => item.id === selection)!
                                  .label.toLowerCase()} input. Tap an activity to begin.`
                              : `For the ${moods
                                  .find((item) => item.id === selection)!
                                  .label.toLowerCase()} mood you chose. Tap an activity to begin.`}
                        </Text>
                        {recommendations(selection).map((item) => (
                          <ActivityTile key={item.id} item={item} />
                        ))}
                        <MusicSuggestions mood={selection} />
                        <Button
                          secondary
                          title={t.exploreCommunity}
                          icon="users"
                          onPress={() => setTab("Community")}
                        />
                      </View>
                    ) : (
                      isWide && (
                        <View
                          style={[
                            s.emptyPrompt,
                            {
                              backgroundColor: palette.card,
                              borderColor: palette.border,
                            },
                          ]}
                        >
                          <DotGridTexture opacity={0.14} />
                          <HeroLandscapeSvg size={180} />
                          <Text
                            style={[
                              s.sectionTitle,
                              { color: palette.ink, textAlign: "center" },
                            ]}
                          >
                            Your picks appear here
                          </Text>
                          <Text
                            style={[
                              s.body,
                              {
                                color: palette.muted,
                                textAlign: "center",
                                maxWidth: 280,
                              },
                            ]}
                          >
                            Select a mood on the left to unlock interactive
                            activities and Spotify soundtracks.
                          </Text>
                        </View>
                      )
                    )}
                  </View>
                </View>
              </FadeSlideIn>
            )}

            {/* ==================== ACTIVITY ==================== */}
            {screen === "activity" && (
              <FadeSlideIn>
                <ErrorBoundary
                  scope={activity.title}
                  onReset={() => setScreen("main")}
                >
                  <ActivityScreen
                    key={activity.id}
                    activity={activity}
                    mood={mood}
                    initialJournal={preferences.todayJournal}
                    onSaveJournal={preferences.saveJournal}
                    onOpenCommunity={() => setTab("Community")}
                    onComplete={preferences.complete}
                    onBack={() => setScreen("main")}
                  />
                </ErrorBoundary>
              </FadeSlideIn>
            )}

            {/* ==================== SETTINGS ==================== */}
            {screen === "settings" && (
              <FadeSlideIn>
                <SettingsScreen
                  user={currentUser}
                  onAuthChange={setCurrentUser}
                  onOpenAccount={() => setScreen("account")}
                  localDataLoaded={preferences.loaded}
                  completedCount={preferences.completed}
                  savedCount={preferences.saved.length}
                  onResetLocalData={() => {
                    preferences.clear();
                    setMood(null);
                    setSelection(null);
                    setResult(null);
                    setRefinedByUser(false);
                  }}
                />
              </FadeSlideIn>
            )}

            {/* ==================== ACCOUNT ==================== */}
            {screen === "account" && (
              <FadeSlideIn>
                <AccountScreen
                  user={currentUser}
                  onAuthChange={setCurrentUser}
                  localDataLoaded={preferences.loaded}
                  completedCount={preferences.completed}
                  savedCount={preferences.saved.length}
                  onResetLocalData={() => {
                    preferences.clear();
                    setMood(null);
                    setSelection(null);
                    setResult(null);
                    setRefinedByUser(false);
                  }}
                  onOpenCommunity={() => setTab("Community")}
                  onOpenSettings={() => setScreen("settings")}
                />
              </FadeSlideIn>
            )}

            {/* ==================== TODAY ==================== */}
            {screen === "main" && (
              <TabSlideTransition tabKey={tab} direction={slideDir}>
            {tab === "Today" && (
              <FadeSlideIn gap={24}>
                <View style={[s.greetingRow, isWide && s.greetingRowWide]}>
                  <View style={{ gap: 6, flex: 1 }}>
                    <Text style={[s.eyebrow, { color: palette.terracotta }]}>
                      {isDark ? t.eveningUnwind : t.dailySanctuary}
                    </Text>
                    <Text
                      style={[
                        s.greeting,
                        { color: palette.ink },
                        isDesktop && { fontSize: 44, lineHeight: 50 },
                      ]}
                    >
                      {t.steadySteps}{" "}
                      {isWide ? `${t.aLittleMore} ` : `\n${t.aLittleMore} `}
                      <Text
                        style={{
                          color: palette.terracotta,
                          fontStyle: "italic",
                        }}
                      >
                        moxie.
                      </Text>
                    </Text>
                    <Text style={[s.body, { color: palette.muted }]}>
                      {t.meetYourself}
                    </Text>
                  </View>
                  {isWide && (
                    <Button
                      compact
                      subtle
                      icon="compass"
                      title={t.browseAll8}
                      onPress={() => setTab("Discover")}
                    />
                  )}
                </View>

                {/* Hero Bento Row */}
                <View style={[{ gap: 18 }, isWide && s.heroBento]}>
                  <View
                    style={[
                      s.hero,
                      {
                        backgroundColor: palette.card,
                        borderColor: palette.border,
                      },
                      isWide && {
                        flex: 1.38,
                        padding: 30,
                        justifyContent: "space-between",
                      },
                    ]}
                  >
                    <DotGridTexture width={580} height={360} opacity={0.14} />
                    <AmbientOrbs compact={!isWide} />
                    <View style={s.heroTop}>
                      <View
                        style={[
                          s.pill,
                          {
                            backgroundColor: palette.surface,
                            borderColor: palette.border,
                          },
                        ]}
                      >
                        <PulseDot
                          color={isDark ? palette.amber : palette.terracotta}
                          size={7}
                        />
                        <Text style={[s.pillText, { color: palette.ink }]}>
                          {isDark ? t.candlelitCheckIn : t.dailyCheckIn}
                        </Text>
                      </View>
                      {streak > 0 && (
                        <Text
                          style={[
                            s.streakBadge,
                            {
                              backgroundColor: palette.terracotta,
                              color: "#FFFBF0",
                            },
                          ]}
                        >
                          {streak}d streak
                        </Text>
                      )}
                    </View>

                    <View style={[s.heroCenter, isWide && s.heroCenterWide]}>
                      <GentleFloat amplitude={5} duration={3600}>
                        <HeroLandscapeSvg
                          size={isDesktop ? 236 : isWide ? 200 : 196}
                        />
                      </GentleFloat>
                      <View
                        style={[
                          { gap: 10 },
                          isWide && { flex: 1, alignItems: "flex-start" },
                        ]}
                      >
                        <Text
                          style={[
                            s.heroTitle,
                            { color: palette.ink },
                            isWide && {
                              textAlign: "left",
                              fontSize: 28,
                              lineHeight: 34,
                            },
                          ]}
                        >
                          {mood ? t.thanksCheckIn : t.innerWeather}
                        </Text>
                        <Text
                          style={[
                            s.heroBody,
                            { color: palette.muted },
                            isWide && {
                              textAlign: "left",
                              fontSize: 14,
                              maxWidth: 340,
                            },
                          ]}
                        >
                          {selectedMood
                            ? `${moodLabel(selectedMood.id)} — ${selectedMood.description}`
                            : t.startPrivateScan}
                        </Text>
                        <View
                          style={[
                            s.heroActions,
                            isWide && {
                              flexDirection: "row",
                              flexWrap: "wrap",
                              alignItems: "center",
                            },
                          ]}
                        >
                          <Button
                            terracotta
                            title={
                              mood
                                ? "Check in again"
                                : t.checkInSelfie
                            }
                            icon="camera"
                            onPress={() => setScreen("camera")}
                          />
                          <Pressable
                            accessibilityRole="button"
                            onPress={() => choose()}
                            style={s.heroLink}
                          >
                            <Text
                              style={[s.heroLinkText, { color: palette.ink }]}
                            >
                              {t.chooseMood} ↗
                            </Text>
                          </Pressable>
                        </View>
                      </View>
                    </View>

                    <View style={s.privateNote}>
                      <Icon name="shield" size={12} color={palette.muted} />
                      <Text style={[s.privateText, { color: palette.muted }]}>
                        {t.zeroUploads}
                      </Text>
                    </View>
                  </View>

                  <View style={[s.heroSide, isWide && { flex: 0.9 }]}>
                    <View
                      style={[
                        s.pulseCard,
                        {
                          backgroundColor: palette.surface,
                          borderColor: palette.border,
                        },
                      ]}
                    >
                      <Text style={[s.eyebrow, { color: palette.slate }]}>
                        {t.quickMoodPulse}
                      </Text>
                      <Text style={[s.cardHeading, { color: palette.ink }]}>
                        {t.tapWhereYouAre}
                      </Text>
                      <View style={s.pulseWrap}>
                        {moods.map((item) => {
                          const active = mood === item.id;
                          return (
                            <Pressable
                              key={item.id}
                              accessibilityRole="button"
                              accessibilityLabel={`Set mood to ${item.label}`}
                              accessibilityState={{ selected: active }}
                              onPress={() => applyMood(item.id)}
                              style={({ pressed }) => [
                                s.pulseChip,
                                {
                                  backgroundColor: active
                                    ? moodTintFor(item.id)
                                    : palette.card,
                                  borderColor: active
                                    ? palette.terracotta
                                    : palette.border,
                                },
                                pressed && { opacity: 0.8 },
                              ]}
                            >
                              <MoodIconSvg mood={item.id} size={17} />
                              <Text
                                style={[s.pulseLabel, { color: palette.ink }]}
                              >
                                {moodLabel(item.id)}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>

                    <View
                      style={[
                        s.darkCard,
                        {
                          backgroundColor: palette.anchorBg,
                          borderColor: isDark ? "#3F3329" : palette.anchorBg,
                        },
                      ]}
                    >
                      <Text
                        style={[s.darkEyebrow, { color: palette.amber }]}
                      >
                        {t.weeklyRhythm}
                      </Text>
                      <CompactStreakStrip
                        checkIns={preferences.checkIns}
                        streak={streak}
                        darkCard
                        onExpand={() => setCalendarOpen(true)}
                      />
                    </View>
                  </View>
                </View>

                {/* Recommended Activities Section */}
                <FadeSlideIn delay={60} gap={14}>
                  <View style={s.rowBetween}>
                    <View style={{ gap: 2, flex: 1 }}>
                      <Text style={[s.eyebrow, { color: palette.accent }]}>
                        {t.activeResets}
                      </Text>
                      <Text style={[s.sectionTitle, { color: palette.ink }]}>
                        {selectedMood
                          ? `${moodLabel(selectedMood.id)}`
                          : t.smallThings}
                      </Text>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => setTab("Discover")}
                      style={s.textLink}
                    >
                      <Text style={[s.seeAll, { color: palette.terracotta }]}>
                        {t.seeAll} ↗
                      </Text>
                    </Pressable>
                  </View>
                  <View style={[isWide ? s.gridWrap : { gap: 10 }]}>
                    {shortlist.map((item) => (
                      <ActivityTile key={item.id} item={item} grid={isWide} />
                    ))}
                  </View>
                </FadeSlideIn>

                {/* Bottom Split: Soundtrack + Community Spotlight */}
                <FadeSlideIn delay={120} gap={18}>
                  <View style={[s.bottomSplit, { gap: 18 }, isWide && s.twoCol]}>
                    <View style={isWide ? { flex: 1.25 } : undefined}>
                      {mood ? (
                        <MusicSuggestions mood={mood} columns={false} />
                      ) : (
                        <View
                          style={[
                            s.infoCard,
                            {
                              backgroundColor: palette.plumSoft,
                              borderColor: palette.border,
                            },
                          ]}
                        >
                          <View
                            style={[
                              s.iconBadge,
                              { backgroundColor: palette.plum },
                            ]}
                          >
                            <Icon name="headphones" color="#FFFBF0" />
                          </View>
                          <Text
                            style={[s.sectionTitle, { color: palette.ink }]}
                          >
                            {t.findSoundtrack}
                          </Text>
                          <Text style={[s.body, { color: palette.muted }]}>
                            {t.chooseMoodMusicDesc}
                          </Text>
                          <View style={{ alignSelf: "flex-start" }}>
                            <Button
                              secondary
                              title={t.chooseMoodMusicBtn}
                              onPress={() => choose()}
                            />
                          </View>
                        </View>
                      )}
                    </View>

                    <View
                      style={[
                        s.communitySpotlight,
                        {
                          backgroundColor: isDark ? "#28362B" : palette.forest,
                        },
                        isWide && {
                          flex: 0.9,
                          justifyContent: "space-between",
                        },
                      ]}
                    >
                      <AmbientOrbs compact />
                      <View style={{ gap: 12 }}>
                        <View style={s.spotPill}>
                          <Text style={s.spotPillText}>{t.moxieCommunity}</Text>
                        </View>
                        <Text style={s.spotTitle}>
                          {t.communitySpotTitle}
                        </Text>
                        <Text style={s.spotBody}>
                          {t.communitySpotBody}
                        </Text>
                        <View style={s.spotTags}>
                          {[
                            "Expert Circles",
                            "Mood Rooms",
                            "6-Char Codes",
                          ].map((label) => (
                            <View key={label} style={s.spotTag}>
                              <Text style={s.spotTagText}>{label}</Text>
                            </View>
                          ))}
                        </View>
                      </View>
                      <View style={{ alignSelf: "flex-start" }}>
                        <Button
                          cream
                          icon="users"
                          title={t.exploreCommunity}
                          onPress={() => setTab("Community")}
                        />
                      </View>
                    </View>
                  </View>
                </FadeSlideIn>
              </FadeSlideIn>
            )}

            {/* ==================== DISCOVER ==================== */}
            {tab === "Discover" && (
              <FadeSlideIn gap={20}>
                <View
                  style={[
                    s.pageBanner,
                    {
                      backgroundColor: palette.card,
                      borderColor: palette.border,
                    },
                  ]}
                >
                  <DotGridTexture opacity={0.14} />
                  <AmbientOrbs compact />
                  <View style={{ gap: 6, flex: 1 }}>
                    <Text style={[s.eyebrow, { color: palette.terracotta }]}>
                      {t.eightExperiences}
                    </Text>
                    <Text
                      style={[
                        s.greeting,
                        { color: palette.ink },
                        isDesktop && { fontSize: 40, lineHeight: 46 },
                      ]}
                    >
                      {t.findNextReset}{" "}
                      <Text
                        style={{
                          color: palette.terracotta,
                          fontStyle: "italic",
                        }}
                      >
                        reset.
                      </Text>
                    </Text>
                    <Text style={[s.body, { color: palette.muted }]}>
                      {t.discoverDesc}
                    </Text>
                  </View>
                </View>

                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 8 }}
                >
                  {(
                    ["All", "Move", "Unwind", "Create", "Connect"] as const
                  ).map((item) => {
                    const active = category === item;
                    return (
                      <Pressable
                        key={item}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        onPress={() => setCategory(item)}
                        style={[
                          s.chip,
                          {
                            backgroundColor: active
                              ? palette.terracotta
                              : palette.card,
                            borderColor: active
                              ? palette.terracotta
                              : palette.border,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            color: active ? "#FFFBF0" : palette.ink,
                            fontWeight: "700",
                            fontSize: 13,
                          }}
                        >
                          {catLabel(item)}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>

                <View style={[isWide ? s.gridWrap : { gap: 10 }]}>
                  {activities
                    .filter(
                      (item) =>
                        category === "All" || item.category === category,
                    )
                    .map((item) => (
                      <ActivityTile key={item.id} item={item} grid={isWide} />
                    ))}
                </View>
              </FadeSlideIn>
            )}

            {/* ==================== SAVED ==================== */}
            {tab === "Saved" && (
              <FadeSlideIn gap={20}>
                <View style={{ gap: 6 }}>
                  <Text style={[s.eyebrow, { color: palette.plum }]}>
                    {t.keepGoodClose}
                  </Text>
                  <Text
                    style={[
                      s.greeting,
                      { color: palette.ink },
                      isDesktop && { fontSize: 40, lineHeight: 46 },
                    ]}
                  >
                    {t.yourCollection}
                  </Text>
                  <Text style={[s.body, { color: palette.muted }]}>
                    {t.savedSub}
                  </Text>
                </View>
                {preferences.saved.length ? (
                  <View style={[isWide ? s.gridWrap : { gap: 10 }]}>
                    {activities
                      .filter((item) => preferences.saved.includes(item.id))
                      .map((item) => (
                        <ActivityTile
                          key={item.id}
                          item={item}
                          grid={isWide}
                        />
                      ))}
                  </View>
                ) : (
                  <View
                    style={[
                      s.empty,
                      {
                        backgroundColor: palette.card,
                        borderColor: palette.border,
                      },
                    ]}
                  >
                    <DotGridTexture opacity={0.12} />
                    <AmbientOrbs compact />
                    <HeroLandscapeSvg size={154} />
                    <Text
                      style={[
                        s.sectionTitle,
                        { color: palette.ink, textAlign: "center" },
                      ]}
                    >
                      {t.nothingSaved}
                    </Text>
                    <Text
                      style={[
                        s.body,
                        {
                          color: palette.muted,
                          textAlign: "center",
                          maxWidth: 320,
                        },
                      ]}
                    >
                      {t.nothingSavedDesc}
                    </Text>
                    <Button
                      secondary
                      title={t.exploreActivities}
                      onPress={() => setTab("Discover")}
                    />
                  </View>
                )}
              </FadeSlideIn>
            )}

            {/* ==================== COMMUNITY ==================== */}
            {tab === "Community" && (
              <FadeSlideIn>
                <CommunityScreen
                  key={`${params.invite || ""}-${params.room || ""}`}
                  mood={mood}
                  invite={params.invite}
                  roomCode={params.room}
                  onAuthChange={setCurrentUser}
                  onOpenAccount={() => setScreen("account")}
                  onOpenSettings={() => setScreen("settings")}
                  onOpenActivity={(id) => {
                    const target = activities.find((a) => a.id === id);
                    if (target) openActivity(target);
                  }}
                />
              </FadeSlideIn>
            )}

            {/* ==================== YOU ==================== */}
            {tab === "You" && (
              <FadeSlideIn gap={20}>
                <View style={s.youHeaderRow}>
                  <View style={{ gap: 6, flexShrink: 1 }}>
                    <Text style={[s.eyebrow, { color: palette.amber }]}>
                      {t.yourSpace}
                    </Text>
                    <Text
                      style={[
                        s.greeting,
                        { color: palette.ink },
                        isDesktop && { fontSize: 40, lineHeight: 46 },
                      ]}
                    >
                      {t.smallSteps}
                    </Text>
                  </View>
                  {isWide && <ThemeToggle />}
                </View>

                <View style={[{ gap: 18 }, isWide && s.twoCol]}>
                  <View style={[{ gap: 18 }, isWide && { flex: 1.15 }]}>
                    <View style={s.statsRow}>
                      <View
                        style={[
                          s.statTile,
                          {
                            backgroundColor: palette.surface,
                            borderColor: palette.border,
                          },
                        ]}
                      >
                        <StatPop
                          value={preferences.completed}
                          color={palette.ink}
                          style={s.statNumber}
                        />
                        <Text style={[s.meta, { color: palette.muted, textAlign: "center" }]}>
                          {t.momentsDone}
                        </Text>
                      </View>
                      <View
                        style={[
                          s.statTile,
                          {
                            backgroundColor: palette.anchorBg,
                            borderColor: palette.anchorBg,
                          },
                        ]}
                      >
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                          <GlowingFireball active={streak > 0} size={28} variant={0} />
                          <StatPop
                            value={streak}
                            color={palette.amber}
                            style={s.statNumber}
                          />
                        </View>
                        <Text
                          style={[s.meta, { color: palette.anchorMuted, textAlign: "center" }]}
                        >
                          {t.dayStreak}
                        </Text>
                      </View>
                    </View>

                    <View
                      style={[
                        s.infoCard,
                        {
                          backgroundColor: palette.surface,
                          borderColor: palette.border,
                        },
                      ]}
                    >
                      <CompactStreakStrip
                        checkIns={preferences.checkIns}
                        streak={streak}
                        onExpand={() => setCalendarOpen(true)}
                      />
                    </View>

                    {/* Local Journal & Activity History */}
                    <View
                      style={[
                        s.infoCard,
                        {
                          backgroundColor: palette.surface,
                          borderColor: palette.border,
                        },
                      ]}
                    >
                      <View style={[s.rowBetween, { gap: 12 }]}>
                        <Text
                          style={[
                            s.sectionTitle,
                            { color: palette.ink, flex: 1 },
                          ]}
                        >
                          {t.localLogs}
                        </Text>
                        <View style={s.youSectionIconWrap}>
                          <Icon
                            name="book-open"
                            size={21}
                            color={palette.accent}
                          />
                        </View>
                      </View>
                      {journalEntries.length === 0 && recentLogs.length === 0 ? (
                        <Text style={[s.body, { color: palette.muted }]}>
                          {t.localLogsEmpty}
                        </Text>
                      ) : (
                        <View style={{ gap: 10 }}>
                          {journalEntries.map((entry) => (
                            <View
                              key={`j-${entry.date}`}
                              style={[
                                s.historyItem,
                                {
                                  backgroundColor: palette.tints.write,
                                  borderColor: palette.border,
                                },
                              ]}
                            >
                              <View style={s.rowBetween}>
                                <Text
                                  style={[
                                    s.historyTitle,
                                    { color: palette.ink },
                                  ]}
                                >
                                  Journal · {entry.date}
                                </Text>
                                <Icon
                                  name="book-open"
                                  size={13}
                                  color={palette.terracotta}
                                />
                              </View>
                              <Text
                                style={[s.meta, { color: palette.ink }]}
                                numberOfLines={3}
                              >
                                {entry.journal}
                              </Text>
                            </View>
                          ))}
                          {recentLogs.map((log, idx) => {
                            const info = formatLogLine(log);
                            return (
                              <View
                                key={`${log.type}-${log.timestamp}-${idx}`}
                                style={[
                                  s.historyItem,
                                  {
                                    backgroundColor: palette.card,
                                    borderColor: palette.border,
                                  },
                                ]}
                              >
                                <View
                                  style={{
                                    flexDirection: "row",
                                    alignItems: "center",
                                    gap: 8,
                                  }}
                                >
                                  <Icon
                                    name={info.icon}
                                    size={14}
                                    color={palette.accent}
                                  />
                                  <Text
                                    style={[
                                      s.historyTitle,
                                      { color: palette.ink },
                                    ]}
                                  >
                                    {info.title}
                                  </Text>
                                </View>
                                <Text
                                  style={[s.meta, { color: palette.muted }]}
                                  numberOfLines={2}
                                >
                                  {info.detail}
                                </Text>
                              </View>
                            );
                          })}
                        </View>
                      )}
                    </View>
                  </View>

                  <View style={[{ gap: 18 }, isWide && { flex: 0.9 }]}>
                    <View
                      style={[
                        s.infoCard,
                        {
                          backgroundColor: palette.surface,
                          borderColor: palette.border,
                        },
                      ]}
                    >
                      <View style={[s.rowBetween, { gap: 12 }]}>
                        <Text
                          style={[
                            s.sectionTitle,
                            { color: palette.ink, flex: 1 },
                          ]}
                        >
                          {t.needSomeone}
                        </Text>
                        <View style={[s.youSectionIconWrap, { marginTop: -2 }]}>
                          <Icon
                            name="heart"
                            size={21}
                            color={palette.terracotta}
                          />
                        </View>
                      </View>
                      <Text style={[s.body, { color: palette.muted }]}>
                        {t.needSomeoneBody}
                      </Text>
                      {supportResources.map((res) => (
                        <View
                          key={res.id}
                          style={[
                            s.supportItem,
                            { borderTopColor: palette.border },
                          ]}
                        >
                          <Text
                            style={[s.activityTitle, { color: palette.ink }]}
                          >
                            {res.id === "telemanas"
                              ? t.helplineTitle
                              : res.id === "campus"
                                ? t.campusTitle
                                : res.title}
                          </Text>
                          <Text style={[s.meta, { color: palette.muted }]}>
                            {res.id === "telemanas"
                              ? t.helplineDetail
                              : res.id === "campus"
                                ? t.campusDetail
                                : res.detail}
                          </Text>
                          {res.url && (
                            <View style={{ flexDirection: "row", gap: 14 }}>
                              <Pressable
                                accessibilityRole="link"
                                onPress={() => void openSupportLink(res.url!)}
                              >
                                <Text
                                  style={[
                                    s.supportLink,
                                    { color: palette.terracotta },
                                  ]}
                                >
                                  {t.callHelpline} ↗
                                </Text>
                              </Pressable>
                              {res.webUrl && (
                                <Pressable
                                  accessibilityRole="link"
                                  onPress={() =>
                                    void openSupportLink(res.webUrl!)
                                  }
                                >
                                  <Text
                                    style={[
                                      s.supportLink,
                                      { color: palette.slate },
                                    ]}
                                  >
                                    {t.teleManasWeb} ↗
                                  </Text>
                                </Pressable>
                              )}
                            </View>
                          )}
                        </View>
                      ))}
                      {!!supportError && (
                        <Text style={{ color: palette.error, fontSize: 12 }}>
                          {supportError}
                        </Text>
                      )}
                    </View>

                    <View
                      style={[
                        s.infoCard,
                        {
                          backgroundColor: palette.surface,
                          borderColor: palette.border,
                        },
                      ]}
                    >
                      <Text style={[s.sectionTitle, { color: palette.ink }]}>
                        {t.settings} &amp; {t.account}
                      </Text>
                      <Button
                        secondary
                        icon="settings"
                        title={t.openSettingsPrivacy}
                        onPress={() => setScreen("settings")}
                      />
                    </View>
                  </View>
                </View>
              </FadeSlideIn>
            )}
              </TabSlideTransition>
            )}

            {!!preferences.storageError && (
              <Text
                accessibilityRole="alert"
                style={{ color: palette.error, lineHeight: 20 }}
              >
                {preferences.storageError}
              </Text>
            )}
          </ScrollView>

          {/* Mobile Bottom Navigation Dock (flush to bottom & sides) */}
          {!isWide && screen === "main" && (
            <MobileNavDock
              tab={tab}
              isCompactPhone={isCompactPhone}
              onSelect={setTab}
            />
          )}
        </View>
      </SafeAreaView>

      <StreakCalendarModal
        visible={calendarOpen}
        onClose={() => setCalendarOpen(false)}
        checkIns={preferences.checkIns}
        streak={streak}
      />
    </View>
  );
}

const s = StyleSheet.create({
  outer: { flex: 1 },
  shell: { flex: 1, width: "100%" },
  shellWide: { flexDirection: "row" },
  sidebar: {
    width: 214,
    borderRightWidth: 1,
    paddingHorizontal: 18,
    paddingVertical: 24,
    gap: 10,
  },
  sidebarDesktop: { width: 254, paddingHorizontal: 22 },
  sideTagline: { fontSize: 11, marginTop: -2 },
  sideItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 14,
  },
  sideItemText: { fontSize: 14, fontWeight: "700" },
  sideWidget: {
    borderWidth: 1,
    borderRadius: 18,
    padding: 14,
    gap: 4,
  },
  sideWidgetEyebrow: { fontSize: 9, fontWeight: "700", letterSpacing: 1.4 },
  sideWidgetNum: { fontFamily: serif, fontSize: 22, fontWeight: "700" },
  sidePrivacy: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 8,
    paddingTop: 6,
  },
  sidePrivacyText: { fontSize: 11, fontWeight: "600" },
  mainColumn: { flex: 1 },
  header: {
    height: 64,
    paddingHorizontal: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: 1,
  },
  headerWide: { paddingHorizontal: 32, height: 68 },
  brand: { fontSize: 22, letterSpacing: -0.7, fontWeight: "700" },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
  },
  headerLabel: { fontSize: 10, letterSpacing: 1.5, fontWeight: "700" },
  content: {
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 36,
    gap: 20,
    width: "100%",
  },
  contentWide: {
    paddingHorizontal: 30,
    paddingTop: 28,
    paddingBottom: 48,
    maxWidth: 1160,
    alignSelf: "center",
  },
  contentDesktop: { paddingHorizontal: 40, paddingTop: 34 },
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  eyebrow: { fontSize: 10, letterSpacing: 1.9, fontWeight: "700" },
  displayTitle: {
    fontSize: 28,
    lineHeight: 34,
    fontFamily: serif,
    fontWeight: "700",
    letterSpacing: -0.5,
  },
  body: { fontSize: 14, lineHeight: 22 },
  greetingRow: { gap: 10 },
  greetingRowWide: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
  },
  greeting: {
    fontFamily: serif,
    fontSize: 33,
    lineHeight: 39,
    letterSpacing: -0.8,
  },
  heroBento: { flexDirection: "row", gap: 20, alignItems: "stretch" },
  hero: {
    borderRadius: 28,
    padding: 22,
    borderWidth: 1,
    overflow: "hidden",
    gap: 16,
    ...cardShadow,
  },
  heroTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: 999,
    paddingVertical: 5,
    paddingHorizontal: 12,
  },
  pillText: { fontSize: 9, fontWeight: "700", letterSpacing: 1.3 },
  streakBadge: {
    fontSize: 11,
    fontWeight: "700",
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
    overflow: "hidden",
  },
  heroCenter: { alignItems: "center", gap: 12 },
  heroCenterWide: {
    flexDirection: "row-reverse",
    alignItems: "center",
    gap: 24,
  },
  heroTitle: {
    fontSize: 22,
    fontFamily: serif,
    textAlign: "center",
    letterSpacing: -0.4,
  },
  heroBody: { fontSize: 13, lineHeight: 21, textAlign: "center" },
  heroActions: { width: "100%", gap: 10, marginTop: 4 },
  heroLink: { paddingVertical: 8, paddingHorizontal: 6, alignItems: "center" },
  heroLinkText: { fontSize: 13, fontWeight: "700" },
  privateNote: { flexDirection: "row", gap: 6, alignItems: "center" },
  privateText: { fontSize: 11, fontWeight: "600" },
  heroSide: { gap: 16 },
  pulseCard: {
    borderWidth: 1,
    borderRadius: 24,
    padding: 20,
    gap: 10,
    ...cardShadow,
  },
  cardHeading: { fontFamily: serif, fontSize: 20, fontWeight: "700" },
  pulseWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  pulseChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  pulseLabel: { fontSize: 12, fontWeight: "700" },
  darkCard: {
    borderRadius: 24,
    padding: 20,
    gap: 14,
    borderWidth: 1,
    ...cardShadow,
  },
  darkEyebrow: { fontSize: 10, letterSpacing: 1.6, fontWeight: "700" },
  darkArrow: { fontSize: 11, fontWeight: "700" },
  darkBody: { fontSize: 12, lineHeight: 18 },
  miniWeek: { flexDirection: "row", justifyContent: "space-between" },
  miniDayCol: { alignItems: "center", gap: 5 },
  miniDayDot: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  miniDayLabel: { fontSize: 10, fontWeight: "700" },
  sectionTitle: {
    fontSize: 21,
    fontFamily: serif,
    fontWeight: "700",
    letterSpacing: -0.3,
    flexShrink: 1,
  },
  meta: { fontSize: 12, lineHeight: 18 },
  textLink: { paddingVertical: 6, paddingLeft: 10 },
  seeAll: { fontSize: 13, fontWeight: "700" },
  twoCol: { flexDirection: "row", gap: 22, alignItems: "flex-start" },
  bottomSplit: { gap: 18 },
  gridWrap: { flexDirection: "row", flexWrap: "wrap", gap: 14 },
  gridItem: { flexGrow: 1, minWidth: 210 },
  activityTile: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 12,
    gap: 10,
    flex: 1,
    ...cardShadow,
  },
  tileBanner: {
    height: 114,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    overflow: "hidden",
  },
  tileBadge: {
    position: "absolute",
    top: 9,
    left: 9,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  tileBadgeText: { fontSize: 10, fontWeight: "700" },
  tileTitle: { fontSize: 15, fontWeight: "700" },
  tileFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 4,
    paddingTop: 2,
  },
  tileStartLink: { fontSize: 12, fontWeight: "700" },
  savePill: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  activityCard: {
    borderRadius: 18,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    padding: 11,
    ...cardShadow,
  },
  activityMain: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
  },
  activityIcon: {
    width: 54,
    height: 54,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
  },
  activityTitle: { fontSize: 14, fontWeight: "700", lineHeight: 19 },
  saveButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  infoCard: {
    gap: 12,
    padding: 22,
    borderWidth: 1,
    borderRadius: 24,
    ...cardShadow,
  },
  iconBadge: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  communitySpotlight: {
    borderRadius: 26,
    padding: 26,
    gap: 18,
    overflow: "hidden",
    ...cardShadow,
  },
  spotPill: {
    alignSelf: "flex-start",
    backgroundColor: "#FAF6E62E",
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
  },
  spotPillText: {
    color: "#FBF5E4",
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1.4,
  },
  spotTitle: {
    fontFamily: serif,
    fontSize: 26,
    lineHeight: 32,
    color: "#FBF5E4",
    fontWeight: "700",
  },
  spotBody: { fontSize: 13, lineHeight: 20, color: "#EFE8D2" },
  spotTags: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  spotTag: {
    backgroundColor: "#00000030",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  spotTagText: { fontSize: 11, fontWeight: "700", color: "#FBF5E4" },
  pageBanner: {
    borderWidth: 1,
    borderRadius: 26,
    padding: 24,
    overflow: "hidden",
    ...cardShadow,
  },
  chip: {
    borderRadius: 999,
    paddingHorizontal: 17,
    paddingVertical: 10,
    borderWidth: 1,
  },
  empty: {
    padding: 36,
    alignItems: "center",
    gap: 14,
    borderRadius: 26,
    borderWidth: 1,
    overflow: "hidden",
    ...cardShadow,
  },
  emptyPrompt: {
    borderWidth: 1,
    borderRadius: 26,
    padding: 36,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    minHeight: 340,
    overflow: "hidden",
  },
  statsRow: { flexDirection: "row", gap: 12 },
  statTile: {
    flex: 1,
    padding: 22,
    borderWidth: 1,
    borderRadius: 22,
    alignItems: "center",
    gap: 4,
    ...cardShadow,
  },
  statNumber: {
    fontSize: 42,
    fontWeight: "300",
    fontVariant: ["tabular-nums"],
  },
  weekRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 6,
  },
  dayCol: { alignItems: "center", gap: 5, flex: 1 },
  dayDot: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  dayLabel: { fontSize: 10, fontWeight: "700" },
  journalPip: { width: 6, height: 6, borderRadius: 3 },
  historyItem: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    gap: 4,
  },
  historyTitle: { fontSize: 13, fontWeight: "700" },
  supportItem: { paddingTop: 12, borderTopWidth: 1, gap: 4 },
  supportLink: { fontSize: 12, fontWeight: "700" },
  moodOption: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 12,
    borderWidth: 1,
    borderRadius: 16,
    flexGrow: 1,
    minWidth: "45%",
  },
  moodBadge: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
  },
  avatarWide: {
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    paddingLeft: 6,
    paddingRight: 14,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  youHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 12,
  },
  youSectionIconWrap: {
    width: 28,
    height: 28,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  dockWrap: {
    width: "100%",
    position: "relative",
    overflow: "visible",
    borderTopWidth: 0,
  },
  dockBgClip: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    overflow: "hidden",
  },
  notchSvgLayer: {
    position: "absolute",
    left: 0,
  },
  pebblePod: {
    position: "absolute",
    top: -15,
    left: 0,
    width: PEBBLE_W,
    height: PEBBLE_H + 4,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 5,
  },
  pebbleIconCenter: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  dock: {
    width: "100%",
    flex: 1,
    flexDirection: "row",
    alignItems: "flex-end",
    paddingTop: 10,
    position: "relative",
    zIndex: 6,
  },
  navItem: {
    flex: 1,
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 5,
    paddingHorizontal: 2,
    height: "100%",
  },
  navLabel: {
    fontSize: 10.5,
    letterSpacing: 0.1,
  },
});
