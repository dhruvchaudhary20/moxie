import { useCallback, useEffect, useRef, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  activities,
  localDateKey,
  moods,
  type CheckInEntry,
  type Mood,
} from "./domain";

export type ActivityLog =
  | {
      type: "walk";
      timestamp: number;
      distanceMeters: number;
      steps: number;
      elapsedSeconds: number;
      partial: boolean;
    }
  | {
      type: "breathe";
      timestamp: number;
      cycles: number;
    }
  | {
      type: "doodle";
      timestamp: number;
      strokeCount: number;
      pathLength: number;
      colors: string[];
      pathSummary: string;
    }
  | {
      type: "music";
      timestamp: number;
      trackTitle: string;
      tags: string[];
      note: string;
      listenedSeconds: number;
    }
  | {
      type: "stretch";
      timestamp: number;
      stepsCompleted: number;
      motionEvents: number;
    }
  | {
      type: "hello";
      timestamp: number;
      message: string;
      channel: string;
    }
  | {
      type: "notice";
      timestamp: number;
      see: string;
      hear: string;
      feel: string;
    }
  | {
      type: "write";
      timestamp: number;
      wordCount: number;
      excerpt: string;
    };

export type GroundingEntry = { see: string; hear: string; feel: string };

const BASE_KEY = "moxie.preferences.v1";
const keyForAccount = (accountId: string | null) =>
  accountId ? `${BASE_KEY}.${accountId}` : BASE_KEY;
const MAX_CHECK_INS = 90;
const MAX_LOGS = 40;

type Preferences = {
  saved: string[];
  completed: number;
  checkIns: CheckInEntry[];
  activityLogs: ActivityLog[];
};

const empty: Preferences = {
  saved: [],
  completed: 0,
  checkIns: [],
  activityLogs: [],
};

const isMood = (value: unknown): value is Mood =>
  typeof value === "string" && moods.some((m) => m.id === value);

function normalizeCheckIns(raw: unknown): CheckInEntry[] {
  if (!Array.isArray(raw)) return [];
  const byDate = new Map<string, CheckInEntry>();
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    if (typeof rec.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(rec.date))
      continue;
    const entry: CheckInEntry = { date: rec.date };
    if (isMood(rec.mood)) entry.mood = rec.mood;
    if (
      typeof rec.activityId === "string" &&
      activities.some((a) => a.id === rec.activityId)
    )
      entry.activityId = rec.activityId;
    if (typeof rec.journal === "string" && rec.journal.trim())
      entry.journal = rec.journal.slice(0, 2000);
    if (entry.mood || entry.activityId || entry.journal)
      byDate.set(entry.date, entry);
  }
  return [...byDate.values()]
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-MAX_CHECK_INS);
}

function normalizeLogs(raw: unknown): ActivityLog[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (item): item is ActivityLog =>
        Boolean(item) &&
        typeof item === "object" &&
        typeof (item as ActivityLog).type === "string" &&
        Number.isFinite((item as ActivityLog).timestamp),
    )
    .slice(-MAX_LOGS);
}

function upsertToday(
  checkIns: CheckInEntry[],
  patch: Partial<Omit<CheckInEntry, "date">>,
): CheckInEntry[] {
  const today = localDateKey();
  const next = checkIns.filter((item) => item.date !== today);
  const existing = checkIns.find((item) => item.date === today) ?? {
    date: today,
  };
  const updated: CheckInEntry = { ...existing, ...patch, date: today };
  if (patch.journal === "") delete updated.journal;
  if (updated.mood || updated.activityId || updated.journal) next.push(updated);
  return next
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-MAX_CHECK_INS);
}

export function usePreferences(accountId: string | null = null) {
  const storageKey = keyForAccount(accountId);
  const [preferences, setPreferences] = useState<Preferences>(empty);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [storageError, setStorageError] = useState("");
  const queue = useRef(Promise.resolve());
  const loaded = loadedKey === storageKey;

  useEffect(() => {
    let live = true;
    AsyncStorage.getItem(storageKey)
      .then((raw) => {
        if (!live) return;
        if (!raw) {
          setPreferences(empty);
          setStorageError("");
          return;
        }
        const parsed = JSON.parse(raw);
        setPreferences({
          saved: Array.isArray(parsed.saved)
            ? [
                ...new Set<string>(
                  parsed.saved.filter((id: unknown) =>
                    activities.some((a) => a.id === id),
                  ),
                ),
              ]
            : [],
          completed:
            Number.isSafeInteger(parsed.completed) && parsed.completed >= 0
              ? parsed.completed
              : 0,
          checkIns: normalizeCheckIns(parsed.checkIns),
          activityLogs: normalizeLogs(parsed.activityLogs),
        });
        setStorageError("");
      })
      .catch(() => {
        if (live) {
          setPreferences(empty);
          setStorageError(
            "Saved data could not be loaded. Changes in this session may replace it.",
          );
        }
      })
      .finally(() => {
        if (live) setLoadedKey(storageKey);
      });
    return () => {
      live = false;
    };
  }, [storageKey]);

  useEffect(() => {
    if (!loaded) return;
    queue.current = queue.current
      .then(() => AsyncStorage.setItem(storageKey, JSON.stringify(preferences)))
      .catch(() =>
        setStorageError("Your changes could not be saved on this device."),
      );
  }, [preferences, loaded, storageKey]);

  const recordCheckIn = useCallback(
    (mood: Mood) => {
      if (loaded)
        setPreferences((p) => ({
          ...p,
          checkIns: upsertToday(p.checkIns, { mood }),
        }));
    },
    [loaded],
  );

  const saveJournal = useCallback(
    (journal: string) => {
      if (loaded)
        setPreferences((p) => ({
          ...p,
          checkIns: upsertToday(p.checkIns, {
            journal: journal.trim().slice(0, 2000),
          }),
        }));
    },
    [loaded],
  );

  const complete = useCallback(
    (activityId?: string, log?: ActivityLog) => {
      if (loaded)
        setPreferences((p) => ({
          ...p,
          completed: p.completed + 1,
          checkIns: activityId
            ? upsertToday(p.checkIns, { activityId })
            : p.checkIns,
          activityLogs: log
            ? [...p.activityLogs, log].slice(-MAX_LOGS)
            : p.activityLogs,
        }));
    },
    [loaded],
  );

  const todayJournal =
    preferences.checkIns.find((entry) => entry.date === localDateKey())
      ?.journal ?? "";

  return {
    ...preferences,
    todayJournal,
    loaded,
    storageError,
    toggleSaved: (id: string) => {
      if (loaded)
        setPreferences((p) => ({
          ...p,
          saved: p.saved.includes(id)
            ? p.saved.filter((value) => value !== id)
            : [...p.saved, id],
        }));
    },
    complete,
    recordCheckIn,
    saveJournal,
    clear: () => {
      if (loaded) {
        setPreferences(empty);
        setStorageError("");
      }
    },
  };
}
