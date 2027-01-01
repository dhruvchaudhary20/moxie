const STOP_WORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "but", "by", "can", "could",
  "do", "does", "for", "from", "get", "got", "had", "has", "have", "he",
  "her", "how", "i", "im", "in", "is", "it", "its", "just", "like", "me",
  "my", "not", "of", "on", "or", "our", "out", "really", "should", "so",
  "some", "than", "that", "the", "their", "them", "then", "there", "these",
  "they", "this", "to", "too", "up", "us", "very", "was", "we", "were",
  "what", "when", "where", "which", "who", "why", "will", "with", "would",
  "you", "your", "feel", "feeling", "felt", "help", "please", "any", "ways",
  "tips", "need", "want", "make", "much", "more", "about",
]);

// Synonym clusters so rephrased questions match existing FAQs & guidance cards.
const SYNONYM_GROUPS = [
  ["sleep", "insomnia", "awake", "sleepless", "tired", "rest", "bedtime", "night", "nap", "fatigue", "exhausted", "energy"],
  ["anxiety", "anxious", "nervous", "worry", "worried", "panic", "overthink", "overthinking", "racing", "spiral", "scared", "fear", "tense", "stress", "stressed"],
  ["exam", "exams", "test", "tests", "finals", "study", "studying", "academic", "grades", "college", "school", "university", "assignment", "homework", "deadline"],
  ["sad", "low", "down", "depressed", "lonely", "loneliness", "cry", "crying", "empty", "hopeless", "blue", "heartbreak", "grief", "unmotivated"],
  ["breathe", "breathing", "breath", "inhale", "exhale", "calm", "grounding", "ground", "meditate", "meditation", "mindful", "mindfulness", "relax", "unwind"],
  ["focus", "concentrate", "concentration", "distract", "distracted", "procrastinate", "procrastination", "adhd", "productive", "productivity", "work"],
  ["angry", "anger", "frustrated", "irritated", "rage", "mad", "annoyed", "overwhelmed", "burnout", "burned"],
  ["homesick", "home", "family", "miss", "missing", "alone", "friend", "friends", "social", "awkward", "isolate", "isolated"],
  ["walk", "walking", "exercise", "stretch", "stretching", "posture", "neck", "shoulder", "back", "body", "move", "movement", "fitness"],
  ["journal", "journaling", "write", "writing", "thoughts", "diary", "vent", "express"],
  ["music", "song", "songs", "audio", "noise", "sound", "sounds", "brown", "white", "pink", "green"],
  ["guide", "therapist", "counselor", "psychologist", "psychiatrist", "doctor", "professional", "crisis", "helpline"],
];

const TOKEN_TO_CONCEPT = new Map();
SYNONYM_GROUPS.forEach((group, idx) => {
  const key = `__concept_${idx}`;
  for (const word of group) TOKEN_TO_CONCEPT.set(word, key);
});

export function stem(word) {
  let w = word.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (w.length <= 3) return w;
  if (w.endsWith("ing") && w.length > 5) w = w.slice(0, -3);
  else if (w.endsWith("ies") && w.length > 4) w = `${w.slice(0, -3)}y`;
  else if (w.endsWith("ed") && w.length > 4) w = w.slice(0, -2);
  else if (w.endsWith("es") && w.length > 4) w = w.slice(0, -2);
  else if (w.endsWith("s") && w.length > 4 && !w.endsWith("ss")) w = w.slice(0, -1);
  return w;
}

export function tokenize(raw) {
  if (typeof raw !== "string") return [];
  const words = raw
    .toLowerCase()
    .replace(/['’]/g, "")
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
  const out = new Set();
  for (const w of words) {
    out.add(w);
    const s = stem(w);
    if (s.length >= 2) out.add(s);
    const c = TOKEN_TO_CONCEPT.get(w) || TOKEN_TO_CONCEPT.get(s);
    if (c) out.add(c);
  }
  return [...out];
}

export function extractKeywords(title = "", body = "", extra = "") {
  const raw = `${title} ${body} ${extra}`;
  return tokenize(raw)
    .filter((t) => !t.startsWith("__concept_"))
    .slice(0, 40)
    .join(" ");
}

export function inferCategory(text = "", moodTag = "calm") {
  const tokens = new Set(tokenize(text));
  if (tokens.has("__concept_2")) return "Exams & Study";
  if (tokens.has("__concept_0")) return "Sleep & Energy";
  if (tokens.has("__concept_1")) return "Anxiety & Overthinking";
  if (tokens.has("__concept_3")) return "Low Mood & Loneliness";
  if (tokens.has("__concept_8")) return "Movement & Stretches";
  if (tokens.has("__concept_4")) return "Breathing & Grounding";
  if (tokens.has("__concept_5")) return "Focus & Work";
  if (tokens.has("__concept_7")) return "Social & Homesick";
  if (tokens.has("__concept_6")) return "Stress & Burnout";
  return moodTag.charAt(0).toUpperCase() + moodTag.slice(1);
}

export function scoreFaqMatch(query, item) {
  const q = String(query || "").trim().toLowerCase();
  if (!q) return 1;
  const qTokens = tokenize(q);
  if (qTokens.length === 0) return 0;

  const titleLow = String(item.title || "").toLowerCase();
  const bodyLow = String(item.body || "").toLowerCase();
  const kwLow = String(item.keywords || "").toLowerCase();
  const catLow = String(item.category || "").toLowerCase();

  let score = 0;
  if (titleLow.includes(q)) score += 12;
  else if (bodyLow.includes(q)) score += 6;
  if (catLow.includes(q)) score += 4;

  const titleTokens = new Set(tokenize(titleLow));
  const bodyTokens = new Set(tokenize(`${bodyLow} ${kwLow} ${catLow}`));

  for (const t of qTokens) {
    const isConcept = t.startsWith("__concept_");
    if (titleTokens.has(t)) score += isConcept ? 3.5 : 5;
    else if (bodyTokens.has(t)) score += isConcept ? 2 : 3;
    else if (!isConcept && t.length >= 4) {
      // Lightweight prefix/substring match for partial words or typos
      if (titleLow.includes(t.slice(0, 4))) score += 1.2;
      else if (bodyLow.includes(t.slice(0, 4))) score += 0.6;
    }
  }
  return score;
}
