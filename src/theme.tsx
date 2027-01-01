import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Animated, Easing, Platform, StyleSheet, useColorScheme } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

export type ThemeMode = "light" | "dark";

export type Palette = {
  mode: ThemeMode;
  ink: string;
  inkStrong: string;
  muted: string;
  accent: string;
  accentDark: string;
  sage: string;
  sageMist: string;
  canvas: string;
  canvasDeep: string;
  card: string;
  surface: string;
  border: string;
  white: string;
  terracotta: string;
  terracottaSoft: string;
  amber: string;
  amberSoft: string;
  slate: string;
  slateSoft: string;
  plum: string;
  plumSoft: string;
  forest: string;
  anchorBg: string;
  anchorText: string;
  anchorMuted: string;
  error: string;
  success: string;
  tints: {
    walk: string;
    breathe: string;
    doodle: string;
    music: string;
    stretch: string;
    hello: string;
    notice: string;
    write: string;
  };
  moodTints: {
    happy: string;
    calm: string;
    low: string;
    tense: string;
    restless: string;
  };
};

export const lightPalette: Palette = {
  mode: "light",
  ink: "#4E3A2D",
  inkStrong: "#35261D",
  muted: "#776657",
  accent: "#7E834B",
  accentDark: "#636738",
  sage: "#C5C598",
  sageMist: "#E6E8CF",
  canvas: "#F6F0D8",
  canvasDeep: "#EBE2C1",
  card: "#FBF8EC",
  surface: "#FFFFFF",
  border: "#DDD5BA",
  white: "#FFFFFF",
  terracotta: "#C8674B",
  terracottaSoft: "#F5DED4",
  amber: "#CE9334",
  amberSoft: "#F8E8BE",
  slate: "#4E6B82",
  slateSoft: "#D9E4EC",
  plum: "#75526B",
  plumSoft: "#EBDCE6",
  forest: "#3B5440",
  anchorBg: "#2E241E",
  anchorText: "#FBF5E4",
  anchorMuted: "#C9BA9F",
  error: "#A34132",
  success: "#4E6B3B",
  tints: {
    walk: "#DCE6D4",
    breathe: "#D9E4EC",
    doodle: "#F6E1D4",
    music: "#EBDCE6",
    stretch: "#F7E9C4",
    hello: "#F5DBD6",
    notice: "#E2E6CC",
    write: "#ECE4D5",
  },
  moodTints: {
    happy: "#F8E6AC",
    calm: "#D6E6DC",
    low: "#D7E1EE",
    tense: "#F5D9CA",
    restless: "#E7DAEB",
  },
};

export const darkPalette: Palette = {
  mode: "dark",
  ink: "#F3EADB",
  inkStrong: "#FFF8EC",
  muted: "#B4A491",
  accent: "#A4AD6C",
  accentDark: "#8B9556",
  sage: "#454B34",
  sageMist: "#2C3123",
  canvas: "#14110E",
  canvasDeep: "#0E0C0A",
  card: "#1E1915",
  surface: "#26201B",
  border: "#3B3128",
  white: "#26201B",
  terracotta: "#E4886A",
  terracottaSoft: "#3B241E",
  amber: "#EAB456",
  amberSoft: "#3A2E1A",
  slate: "#87A6C0",
  slateSoft: "#1E2832",
  plum: "#BC92B0",
  plumSoft: "#2F222B",
  forest: "#8BAE91",
  anchorBg: "#2B221B",
  anchorText: "#FAF3E2",
  anchorMuted: "#B7A68F",
  error: "#EE8A79",
  success: "#9EC282",
  tints: {
    walk: "#222E24",
    breathe: "#1E2A33",
    doodle: "#35241D",
    music: "#2F222C",
    stretch: "#352D1B",
    hello: "#362222",
    notice: "#262D20",
    write: "#2A241E",
  },
  moodTints: {
    happy: "#3D3118",
    calm: "#1E2E26",
    low: "#1E2836",
    tense: "#3A241C",
    restless: "#302336",
  },
};

const THEME_KEY = "moxie.theme.v1";

type ThemeContextValue = {
  mode: ThemeMode;
  palette: Palette;
  isDark: boolean;
  toggleTheme: () => void;
  setTheme: (next: ThemeMode) => void;
};

const ThemeContext = createContext<ThemeContextValue>({
  mode: "light",
  palette: lightPalette,
  isDark: false,
  toggleTheme: () => {},
  setTheme: () => {},
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const system = useColorScheme();
  const [mode, setMode] = useState<ThemeMode>(
    system === "dark" ? "dark" : "light",
  );
  const [hydrated, setHydrated] = useState(false);
  const [veilColor, setVeilColor] = useState<string>(lightPalette.canvas);
  const [veilOpacity] = useState(() => new Animated.Value(0));
  const [veilVisible, setVeilVisible] = useState(false);
  const transitioningRef = useRef(false);

  // Subtle global web color transition so nested elements soften too
  useEffect(() => {
    if (Platform.OS !== "web" || typeof document === "undefined") return;
    const styleId = "moxie-theme-smooth";
    if (!document.getElementById(styleId)) {
      const style = document.createElement("style");
      style.id = styleId;
      style.textContent =
        "html, body, #root { transition: background-color 460ms cubic-bezier(.22,1,.36,1), color 400ms ease; }";
      document.head.appendChild(style);
    }
  }, []);

  useEffect(() => {
    let live = true;
    AsyncStorage.getItem(THEME_KEY)
      .then((saved) => {
        if (live && (saved === "light" || saved === "dark")) setMode(saved);
      })
      .catch(() => {})
      .finally(() => {
        if (live) setHydrated(true);
      });
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    AsyncStorage.setItem(THEME_KEY, mode).catch(() => {});
  }, [mode, hydrated]);

  const animateTo = useCallback(
    (next: ThemeMode) => {
      if (transitioningRef.current) return;
      transitioningRef.current = true;
      setVeilColor(next === "dark" ? "#15110E" : "#F6F0D8");
      setVeilVisible(true);
      veilOpacity.setValue(0);

      Animated.timing(veilOpacity, {
        toValue: 0.96,
        duration: 280,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: true,
      }).start(() => {
        setMode(next);
        Animated.timing(veilOpacity, {
          toValue: 0,
          duration: 420,
          delay: 40,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }).start(() => {
          setVeilVisible(false);
          transitioningRef.current = false;
        });
      });
    },
    [veilOpacity],
  );

  const setTheme = useCallback(
    (next: ThemeMode) => {
      if (next === mode) return;
      animateTo(next);
    },
    [mode, animateTo],
  );

  const toggleTheme = useCallback(() => {
    animateTo(mode === "light" ? "dark" : "light");
  }, [mode, animateTo]);

  const value = useMemo(
    () => ({
      mode,
      palette: mode === "dark" ? darkPalette : lightPalette,
      isDark: mode === "dark",
      toggleTheme,
      setTheme,
    }),
    [mode, toggleTheme, setTheme],
  );

  return (
    <ThemeContext.Provider value={value}>
      {children}
      {veilVisible && (
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            {
              backgroundColor: veilColor,
              opacity: veilOpacity,
              zIndex: 9999,
            },
          ]}
        />
      )}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
