import test from "node:test";
import assert from "node:assert/strict";
import {
  computeStreak,
  inferInitialMood,
  interpretExpression,
  lastSevenDays,
  localDateKey,
  moods,
  recommendations,
  refineExpressionScores,
} from "../src/domain";
import {
  clampPoint,
  countWords,
  formatClock,
  haversineMeters,
  pointsToSvgPath,
  polylineLength,
} from "../src/activities/helpers";

const scores = {
  happy: 0.8,
  sad: 0.05,
  neutral: 0.05,
  angry: 0.025,
  fearful: 0.025,
  disgusted: 0.025,
  surprised: 0.025,
};

test("a clear smile suggests a mood for user confirmation", () =>
  assert.deepEqual(interpretExpression(scores), {
    label: "happy",
    suggestedMood: "happy",
  }));

test("ambiguous expressions do not label a mood", () =>
  assert.equal(
    interpretExpression({ ...scores, happy: 0.42, neutral: 0.4 }).suggestedMood,
    null,
  ));

test("neutral never implies calm", () => {
  const input = { ...scores, happy: 0.05, neutral: 0.8 };
  assert.deepEqual(interpretExpression(input), {
    label: "neutral",
    suggestedMood: null,
  });
});

test("clear sad and angry expressions keep distinct activity matches", () => {
  const sad = interpretExpression({ ...scores, happy: 0.05, sad: 0.8 });
  const angry = interpretExpression({ ...scores, happy: 0.025, angry: 0.8 });
  assert.equal(sad.label, "sad");
  assert.equal(sad.suggestedMood, "low");
  assert.equal(angry.label, "angry");
  assert.equal(angry.suggestedMood, "tense");
  assert.notDeepEqual(
    recommendations(sad.suggestedMood!).map((a) => a.id),
    recommendations(angry.suggestedMood!).map((a) => a.id),
  );
});

test("conflicting face crops cannot assign a mood", () => {
  assert.deepEqual(interpretExpression(scores, false), {
    label: null,
    suggestedMood: null,
  });
});

test("close scores do not overstate certainty", () =>
  assert.equal(
    interpretExpression({ ...scores, happy: 0.56, neutral: 0.45 }).label,
    null,
  ));

test("malformed model output remains unclassified", () => {
  for (const input of [
    {},
    { ...scores, happy: NaN },
    { ...scores, sad: -1 },
    { ...scores, neutral: Infinity },
  ])
    assert.equal(interpretExpression(input).label, null);
});

test("every mood provides three distinct activities with actionable instructions", () => {
  for (const mood of moods) {
    const matches = recommendations(mood.id);
    assert.equal(matches.length, 3);
    assert.equal(new Set(matches.map((a) => a.id)).size, 3);
    for (const activity of matches) {
      assert.ok(activity.moods.includes(mood.id));
      assert.ok(activity.steps.length >= 3);
      assert.ok(activity.minutes > 0);
    }
  }
});

test("localDateKey formats YYYY-MM-DD in local time", () => {
  assert.equal(localDateKey(new Date(2026, 0, 5)), "2026-01-05");
  assert.equal(localDateKey(new Date(2026, 11, 30)), "2026-12-30");
});

test("lastSevenDays returns 7 chronological entries with moods and journal flags", () => {
  const today = new Date(2026, 11, 30);
  const days = lastSevenDays(
    [
      { date: "2026-12-28", mood: "low", journal: "Feeling stretched" },
      { date: "2026-12-30", mood: "calm", activityId: "breathe" },
    ],
    today,
  );
  assert.equal(days.length, 7);
  assert.equal(days[0].date, "2026-12-24");
  assert.equal(days[6].date, "2026-12-30");
  assert.equal(days[4].mood, "low");
  assert.equal(days[4].hasJournal, true);
  assert.equal(days[6].mood, "calm");
  assert.equal(days[6].activityId, "breathe");
  assert.equal(days[6].hasJournal, false);
});

test("computeStreak counts consecutive mood check-in days ending today or yesterday", () => {
  const today = new Date(2026, 11, 30);
  assert.equal(computeStreak([], today), 0);
  assert.equal(
    computeStreak(
      [
        { date: "2026-12-28", mood: "low" },
        { date: "2026-12-29", mood: "calm" },
        { date: "2026-12-30", mood: "happy" },
      ],
      today,
    ),
    3,
  );
  assert.equal(
    computeStreak(
      [
        { date: "2026-12-28", mood: "low" },
        { date: "2026-12-29", mood: "calm" },
      ],
      today,
    ),
    2,
  );
  assert.equal(
    computeStreak(
      [
        { date: "2026-12-27", mood: "low" },
        { date: "2026-12-30", journal: "note counts toward streak" },
      ],
      today,
    ),
    1,
  );
});

test("haversineMeters measures accurate walk distance and ignores identical coords", () => {
  assert.equal(haversineMeters(28.6139, 77.209, 28.6139, 77.209), 0);
  const d = haversineMeters(28.6139, 77.209, 28.6157, 77.209);
  assert.ok(d > 195 && d < 205, `expected ~200m, got ${d}`);
});

test("countWords counts trimmed whitespace-separated words accurately", () => {
  assert.equal(countWords(""), 0);
  assert.equal(countWords("   \n\t "), 0);
  assert.equal(countWords("one two   three\nfour"), 4);
});

test("polylineLength and pointsToSvgPath handle strokes cleanly", () => {
  assert.equal(polylineLength([]), 0);
  assert.equal(
    polylineLength([
      { x: 0, y: 0 },
      { x: 3, y: 4 },
      { x: 6, y: 8 },
    ]),
    10,
  );
  assert.equal(
    pointsToSvgPath([
      { x: 1, y: 2 },
      { x: 3, y: 4 },
    ]),
    "M 1.0 2.0 L 3.0 4.0",
  );
  assert.equal(formatClock(65), "01:05");
});

test("every mood ships two distinct playlists and colored noise catalog covers core profiles", async () => {
  const { noiseCatalog, playlistsByMood } = await import("../shared/music.mjs");
  for (const mood of moods) {
    const pair = playlistsByMood[mood.id];
    assert.equal(pair.length, 2);
    assert.notEqual(pair[0].id, pair[1].id);
    assert.ok(pair[0].tracks.length >= 4);
    assert.ok(pair[1].tracks.length >= 4);
  }
  const noiseIds: string[] = noiseCatalog.map((n) => n.id);
  for (const required of ["white", "black", "green", "brown", "pink", "blue"]) {
    assert.ok(noiseIds.includes(required), `missing ${required} noise`);
  }
});

test("inferInitialMood auto-selects a mood immediately for every scan outcome", () => {
  assert.equal(
    inferInitialMood({
      label: "happy",
      suggestedMood: "happy",
      scores: { ...scores, happy: 0.8 },
    }),
    "happy",
  );
  assert.equal(
    inferInitialMood({
      label: "neutral",
      suggestedMood: null,
      scores: { ...scores, happy: 0.05, neutral: 0.9 },
    }),
    "calm",
  );
  assert.equal(
    inferInitialMood({
      label: null,
      suggestedMood: null,
      scores: {
        happy: 0.05,
        neutral: 0.45,
        sad: 0.35,
        angry: 0.05,
        fearful: 0.04,
        disgusted: 0.03,
        surprised: 0.03,
      },
    }),
    "low",
  );
});

test("refineExpressionScores boosts user-selected mood by 10-30 points and scales others down", () => {
  const sample = {
    happy: 0.5,
    neutral: 0.4,
    sad: 0.1,
    angry: 0,
    fearful: 0,
    disgusted: 0,
    surprised: 0,
  };
  const refined = refineExpressionScores(sample, "happy");
  const total = Object.values(refined).reduce((sum, v) => sum + v, 0);
  assert.ok(Math.abs(total - 1) < 1e-6);
  const happyGain = refined.happy - sample.happy;
  assert.ok(happyGain >= 0.1 && happyGain <= 0.3, `happyGain=${happyGain}`);
  assert.ok(refined.neutral < sample.neutral);
  assert.ok(refined.sad < sample.sad);
  // Relative ratio of non-target expressions stays preserved (4:1).
  assert.ok(Math.abs(refined.neutral / refined.sad - 4) < 1e-6);

  const tenseRefined = refineExpressionScores(sample, "tense");
  const tenseMass =
    tenseRefined.angry + tenseRefined.fearful + tenseRefined.disgusted;
  assert.ok(tenseMass >= 0.1 && tenseMass <= 0.31);
  assert.ok(tenseRefined.happy < sample.happy);
});

test("computeStreak counts activity-only and journal-only days", () => {
  const today = new Date(2027, 0, 1);
  assert.equal(
    computeStreak([{ date: "2027-01-01", activityId: "breathe" }], today),
    1,
  );
  assert.equal(
    computeStreak(
      [
        { date: "2026-12-31", journal: "Feeling calmer tonight." },
        { date: "2027-01-01", activityId: "walk" },
      ],
      today,
    ),
    2,
  );
});

test("clampPoint locks out-of-bounds drags cleanly to canvas edges instead of snapping to (0,0)", () => {
  // Drag past bottom edge onto color palette
  assert.deepEqual(clampPoint(180, 345, 320, 300), { x: 180, y: 300 });
  // Drag past top edge
  assert.deepEqual(clampPoint(90, -40, 320, 300), { x: 90, y: 0 });
  // Drag past left edge
  assert.deepEqual(clampPoint(-25, 140, 320, 300), { x: 0, y: 140 });
  // Drag past right edge
  assert.deepEqual(clampPoint(410, 140, 320, 300), { x: 320, y: 140 });
  // Non-finite values stay safe
  assert.deepEqual(clampPoint(Number.NaN, 50, 320, 300), { x: 0, y: 50 });
  // Valid interior point unchanged
  assert.deepEqual(clampPoint(120, 150, 320, 300), { x: 120, y: 150 });
});
