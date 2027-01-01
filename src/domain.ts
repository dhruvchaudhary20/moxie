export const moods = [
  {
    id: "happy",
    label: "Happy",
    face: "☀",
    color: "#F3E2A9",
    description: "Make room for the good stuff.",
  },
  {
    id: "calm",
    label: "Calm",
    face: "◡",
    color: "#DCE3C3",
    description: "Enjoy a little space to yourself.",
  },
  {
    id: "low",
    label: "Low",
    face: "☁",
    color: "#E3DFC8",
    description: "Small steps count, too.",
  },
  {
    id: "tense",
    label: "Tense",
    face: "≈",
    color: "#ECDBCA",
    description: "Give yourself a little breathing room.",
  },
  {
    id: "restless",
    label: "Restless",
    face: "✧",
    color: "#E2E0BE",
    description: "Put a little energy into something new.",
  },
] as const;

export type Mood = (typeof moods)[number]["id"];
export type Category = "Move" | "Unwind" | "Create" | "Connect";

export type Activity = {
  id: string;
  title: string;
  subtitle: string;
  minutes: number;
  category: Category;
  icon: string;
  color: string;
  moods: Mood[];
  steps: string[];
};

export type CheckInEntry = {
  date: string; // YYYY-MM-DD (local)
  mood?: Mood;
  activityId?: string;
  journal?: string;
};

export const activities: Activity[] = [
  {
    id: "walk",
    title: "Take the scenic route",
    subtitle: "A little fresh air. A new perspective.",
    minutes: 10,
    category: "Move",
    icon: "↗",
    color: "#DDE2C2",
    moods: ["happy", "low", "restless"],
    steps: [
      "Pick a familiar, comfortable route outdoors or indoors.",
      "Walk at your own pace and notice three things around you.",
      "When you return, take a moment to notice how you feel.",
    ],
  },
  {
    id: "breathe",
    title: "Find a softer pace",
    subtitle: "Touch-synced 4-2-4 breathing pause, just for you.",
    minutes: 2,
    category: "Unwind",
    icon: "≈",
    color: "#E6E4C5",
    moods: ["tense", "calm", "low"],
    steps: [
      "Sit somewhere comfortable and relax your shoulders.",
      "Press & hold the circle to inhale 4s, keep holding 2s, then release to exhale 4s.",
      "Complete 6 gentle cycles. If holding feels uncomfortable, breathe normally or choose another activity.",
    ],
  },
  {
    id: "doodle",
    title: "Let your pen wander",
    subtitle: "Make something wonderfully imperfect.",
    minutes: 5,
    category: "Create",
    icon: "✎",
    color: "#EFE0C3",
    moods: ["restless", "happy", "tense"],
    steps: [
      "Pick a preset ink color or tap Color wheel for any shade.",
      "Draw freely on the canvas — shapes, swirls, or a tiny scene.",
      "There are no stroke limits; finish whenever you feel ready.",
    ],
  },
  {
    id: "music",
    title: "One song, all yours",
    subtitle: "Press play on a small reset.",
    minutes: 4,
    category: "Unwind",
    icon: "♫",
    color: "#EAE0CA",
    moods: ["low", "happy", "calm"],
    steps: [
      "Open your favorite music app and choose one song.",
      "Find a comfortable spot and listen at a comfortable volume.",
      "Focus on an instrument or a lyric that catches your attention.",
    ],
  },
  {
    id: "stretch",
    title: "Unfold your day",
    subtitle: "Easy movement for a screen break.",
    minutes: 3,
    category: "Move",
    icon: "↟",
    color: "#DCE2C1",
    moods: ["tense", "restless", "calm"],
    steps: [
      "Stand or sit comfortably with enough space around you.",
      "Gently roll your shoulders and move within a comfortable range.",
      "Stop any movement that hurts. Finish with a relaxed posture.",
    ],
  },
  {
    id: "hello",
    title: "Send a little hello",
    subtitle: "A small connection can go a long way.",
    minutes: 5,
    category: "Connect",
    icon: "♡",
    color: "#EEDCCE",
    moods: ["happy", "low"],
    steps: [
      "Think of someone you feel comfortable contacting.",
      "Send a simple hello, a kind thought, or a favorite memory.",
      "There is no pressure to get an immediate reply.",
    ],
  },
  {
    id: "notice",
    title: "Collect tiny details",
    subtitle: "There is a little wonder nearby.",
    minutes: 3,
    category: "Unwind",
    icon: "✧",
    color: "#E4E2C1",
    moods: ["tense", "calm", "restless"],
    steps: [
      "Look around and write down 3 things you can see.",
      "Pause and notice 2 sounds you can hear right now.",
      "Finish by noting 1 texture or sensation you can touch.",
    ],
  },
  {
    id: "write",
    title: "A page without rules",
    subtitle: "Let a few thoughts land privately on this device.",
    minutes: 5,
    category: "Create",
    icon: "≡",
    color: "#EFE0C3",
    moods: ["low", "calm", "tense"],
    steps: [
      "Use the micro-journal below or a notebook beside you.",
      "Write as little or as much as you like — no word limits.",
      "Keep it, edit it, or clear it. Your note stays on this device.",
    ],
  },
];

export function recommendations(mood: Mood, limit = 3): Activity[] {
  return activities
    .filter((activity) => activity.moods.includes(mood))
    .slice(0, limit);
}

export const expressionLabels = {
  happy: "a smile-like expression",
  neutral: "a neutral expression",
  sad: "a downturned expression",
  angry: "a tense expression",
  fearful: "a wide-eyed expression",
  disgusted: "a scrunched expression",
  surprised: "a surprised expression",
} as const;

export type Expression = keyof typeof expressionLabels;
export type ExpressionResult = {
  label: Expression | null;
  suggestedMood: Mood | null;
  scores?: Record<string, number>;
  consistent?: boolean;
  model?: string;
};

const expressionMood: Record<Expression, Mood | null> = {
  happy: "happy",
  neutral: null,
  sad: "low",
  angry: "tense",
  fearful: "tense",
  disgusted: "tense",
  surprised: "restless",
};

export function interpretExpression(
  scores: Record<string, number>,
  consistent = true,
): ExpressionResult {
  const ranked = Object.keys(expressionLabels)
    .map((key) => [key as Expression, scores[key]] as const)
    .filter(([, score]) => Number.isFinite(score) && score >= 0 && score <= 1)
    .sort((a, b) => b[1] - a[1]);
  if (
    !consistent ||
    ranked.length !== 7 ||
    ranked[0][1] < 0.55 ||
    ranked[0][1] - ranked[1][1] < 0.15
  )
    return { label: null, suggestedMood: null };
  return { label: ranked[0][0], suggestedMood: expressionMood[ranked[0][0]] };
}

const expressionKeys = Object.keys(expressionLabels) as Expression[];

export const moodToExpressions: Record<Mood, Expression[]> = {
  happy: ["happy"],
  calm: ["neutral"],
  low: ["sad"],
  tense: ["angry", "fearful", "disgusted"],
  restless: ["surprised"],
};

export function normalizeScores(
  raw: Record<string, number>,
): Record<Expression, number> {
  const clean = {} as Record<Expression, number>;
  let total = 0;
  for (const key of expressionKeys) {
    const val = raw[key];
    const safe = Number.isFinite(val) && val > 0 ? val : 0;
    clean[key] = safe;
    total += safe;
  }
  if (total <= 0) {
    const uniform = 1 / expressionKeys.length;
    for (const key of expressionKeys) clean[key] = uniform;
    return clean;
  }
  for (const key of expressionKeys) clean[key] = clean[key] / total;
  return clean;
}

/**
 * Picks an immediate starting mood after an on-device expression scan so the
 * user sees full activities, music, and score bars right away without being
 * blocked behind a manual selection. Neutral remains clearly labeled as an
 * adjustable starting point.
 */
export function inferInitialMood(result: ExpressionResult): Mood {
  if (result.suggestedMood) return result.suggestedMood;
  if (result.scores) {
    const normalized = normalizeScores(result.scores);
    const ranked = expressionKeys
      .map((key) => [key, normalized[key]] as const)
      .sort((a, b) => b[1] - a[1]);
    const top = ranked[0];
    if (top[0] === "neutral") {
      const secondary = ranked[1];
      const secondaryMood = secondary ? expressionMood[secondary[0]] : null;
      if (secondary && secondary[1] >= 0.25 && secondaryMood) {
        return secondaryMood;
      }
      return "calm";
    }
    return expressionMood[top[0]] ?? "calm";
  }
  return "calm";
}

/**
 * Blends a user's self-reported mood correction into the raw normalized
 * expression scores. Always call this against the original scan scores so
 * repeated corrections don't compound. Shifts 10–30 percentage points (capped
 * gracefully when the chosen mood is already dominant) and scales every other
 * expression down proportionally so relative ranking is preserved.
 */
export function refineExpressionScores(
  rawScores: Record<string, number>,
  userMood: Mood,
): Record<Expression, number> {
  const base = normalizeScores(rawScores);
  const targets = moodToExpressions[userMood];
  const targetSet = new Set<Expression>(targets);
  const targetMass = targets.reduce((sum, key) => sum + base[key], 0);
  const otherMass = Math.max(0, 1 - targetMass);
  if (otherMass < 0.005) return base;

  const desiredShift = Math.min(0.3, Math.max(0.1, 0.15 + 0.15 * otherMass));
  const shift = Math.min(desiredShift, otherMass * 0.78);
  const otherScale = (otherMass - shift) / otherMass;

  const adjusted = {} as Record<Expression, number>;
  for (const key of expressionKeys) {
    if (targetSet.has(key)) {
      const share =
        targetMass > 0.001
          ? base[key] / targetMass
          : key === targets[0]
            ? 1
            : 0;
      adjusted[key] = base[key] + shift * share;
    } else {
      adjusted[key] = base[key] * otherScale;
    }
  }
  return normalizeScores(adjusted);
}

export function localDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];

export function lastSevenDays(
  checkIns: CheckInEntry[],
  today = new Date(),
): {
  date: string;
  weekday: string;
  mood: Mood | null;
  hasJournal: boolean;
  activityId: string | null;
}[] {
  const byDate = new Map(checkIns.map((entry) => [entry.date, entry]));
  const result = [];
  for (let offset = 6; offset >= 0; offset--) {
    const day = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate() - offset,
    );
    const key = localDateKey(day);
    const entry = byDate.get(key);
    result.push({
      date: key,
      weekday: WEEKDAYS[day.getDay()],
      mood: entry?.mood ?? null,
      hasJournal: Boolean(entry?.journal && entry.journal.trim().length > 0),
      activityId: entry?.activityId ?? null,
    });
  }
  return result;
}

export function computeStreak(
  checkIns: CheckInEntry[],
  today = new Date(),
): number {
  const activeDays = new Set(
    checkIns
      .filter((entry) => Boolean(entry.mood || entry.activityId || entry.journal?.trim()))
      .map((entry) => entry.date),
  );
  if (activeDays.size === 0) return 0;
  let offset = 0;
  const todayKey = localDateKey(today);
  if (!activeDays.has(todayKey)) offset = 1;
  let streak = 0;
  for (; offset < 366; offset++) {
    const day = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate() - offset,
    );
    if (activeDays.has(localDateKey(day))) streak++;
    else break;
  }
  return streak;
}
