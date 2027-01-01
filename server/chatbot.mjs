/**
 * Moxie Companion — Built-in domain-trained wellness assistant.
 * Handles broad everyday mental-wellness intents with safety-first crisis
 * detection, multi-turn context continuity, concrete recovery practices, and
 * smart suggestions to connect with a verified Guide or Circle inside Moxie.
 * Optional live LLM upgrade activates automatically if GEMINI_API_KEY is set.
 */

const INTENTS = [
  {
    id: "crisis",
    priority: 100,
    patterns: [
      /\b(kill myself|end my life|suicide|suicidal|want to die|self[- ]?harm|cut myself|hurt myself|no reason to live|can'?t go on|ending it all)\b/i,
    ],
  },
  {
    id: "want_guide",
    priority: 40,
    patterns: [
      /\b(therapist|psychologist|psychiatrist|counselor|counsellor|doctor|expert|professional|verified guide|human help|real person|mentor)\b/i,
    ],
  },
  {
    id: "sleep",
    priority: 25,
    patterns: [
      /\b(sleep|insomnia|awake|can'?t sleep|night|bedtime|tired|exhausted|fatigue|nap|nightmare|restless night|3am|2am)\b/i,
    ],
  },
  {
    id: "exam_stress",
    priority: 25,
    patterns: [
      /\b(exam|exams|test|finals|midterm|study|studying|grades|gpa|fail|failing|assignment|syllabus|viva|marks|result|college pressure|backlog)\b/i,
    ],
  },
  {
    id: "overthinking",
    priority: 24,
    patterns: [
      /\b(overthink|overthinking|spiral|racing thoughts|anxious|anxiety|panic|worried|worry|what if|can'?t stop thinking|mind won'?t stop|nervous|dread)\b/i,
    ],
  },
  {
    id: "loneliness",
    priority: 23,
    patterns: [
      /\b(lonely|alone|isolated|no friends|left out|nobody cares|no one to talk|miss home|homesick|disconnected|invisible)\b/i,
    ],
  },
  {
    id: "low_mood",
    priority: 22,
    patterns: [
      /\b(sad|low|depressed|empty|numb|hopeless|crying|cry|down|heartbreak|breakup|grief|worthless|heavy|unmotivated|don'?t feel like)\b/i,
    ],
  },
  {
    id: "anger",
    priority: 22,
    patterns: [
      /\b(angry|anger|mad|furious|frustrated|irritated|annoyed|rage|fight|argument|unfair|hate this|snapping)\b/i,
    ],
  },
  {
    id: "burnout",
    priority: 21,
    patterns: [
      /\b(burnout|burned out|burnt out|overwhelmed|too much|deadline|work stress|boss|exhausting|drained|no energy|can'?t focus|procrastinat)\b/i,
    ],
  },
  {
    id: "social_anxiety",
    priority: 20,
    patterns: [
      /\b(awkward|judged|embarrassed|presentation|public speaking|crowd|social anxiety|shy|fitting in|rejection)\b/i,
    ],
  },
  {
    id: "body_tension",
    priority: 19,
    patterns: [
      /\b(headache|neck|shoulder|tight chest|jaw|back pain|tense|stiff|body hurts|shaking|heart racing|dizzy|breath)\b/i,
    ],
  },
  {
    id: "positive",
    priority: 15,
    patterns: [
      /\b(happy|good|better|great|proud|calm|relieved|grateful|excited|passed|smile|peaceful|thankful|progress|feeling okay)\b/i,
    ],
  },
  {
    id: "thanks",
    priority: 14,
    patterns: [/\b(thanks|thank you|thx|helpful|appreciate|helped me|got it)\b/i],
  },
  {
    id: "greeting",
    priority: 10,
    patterns: [/^\s*(hi|hey|hello|heya|yo|namaste|good morning|good evening|good afternoon)\b/i],
  },
];

const RESPONSE_BANK = {
  crisis: [
    "I'm really glad you reached out, and you don't have to carry this alone right now. Please connect with a real person immediately: **Tele-MANAS (India, 24×7 free & confidential): call 14416 or 1-800-891-4416**, or reach out to a trusted friend, family member, or campus counselor.\n\nIf you'd like, stay with me and tell me whether you are somewhere safe right now.",
  ],
  want_guide: [
    "Talking to a real specialist can make a huge difference when things feel persistent or heavy. Inside Moxie, head to **Community → Circles** to browse **verified Guides** (counselors, psychologists, doctors & wellness trainers), read their reusable Guidance Cards, or start a private E2EE 1-on-1 chat once connected.",
    "Connecting with a human Guide is a strong next step. Tap **Circles** in Community to filter by your mood and join a Circle led by a verified Specialist — you can read their routines, videos, and FAQs right away without pressure.",
  ],
  sleep: [
    "Racing nights are exhausting. Let's try a low-effort wind-down:\n1. Put your phone face-down 10 minutes before sleep.\n2. Drop your shoulders and try **4-2-4 touch-synced breathing** (inhale 4s, hold 2s, exhale 4s) in Moxie's Discover tab.\n3. Pair it with **Brown Noise** from the soundtrack section to hush racing thoughts.\n\nIs it thoughts keeping you awake, or physical restlessness?",
    "When sleep refuses to come, forcing it usually adds pressure. Try naming 3 dull objects in the dark room, unclenching your jaw, and letting your exhale run a little longer than your inhale. If this has lasted more than a couple of weeks, checking in with a **verified Guide** in Circles or a doctor can really help.",
  ],
  exam_stress: [
    "Exam pressure shrinks your view until everything feels urgent at once. Let's shrink the task instead:\n• Pick **one tiny 20-minute chunk** (not the whole syllabus).\n• Stand up for a 3-minute **guided stretch** before restarting.\n• Write the scariest thought down once in the **25-word micro-journal**, then close it.\n\nWhat subject or deadline is weighing on you most right now?",
    "It makes complete sense to feel tense before exams — stress often means you care about how you do. Try turning the alarm down in your body first (3 slow exhales or a short walk), then tackle just the first question on your list. You can also drop into an **Exam Pressure Mood Room** under **Community → Rooms** to study quietly with others.",
  ],
  overthinking: [
    "Overthinking loves looping on 'what ifs' that don't have answers right now. Let's interrupt the loop gently:\n1. Name **1 thing you see**, **1 thing you hear**, and **1 texture you feel** (try **Collect tiny details** in Discover).\n2. Ask: *'Is this a problem I can solve in the next 15 minutes, or a thought I can park for later?'*\n\nWant to unpack the exact thought looping right now? I'm listening.",
    "When your brain won't slow down, arguing with every thought usually feeds it. Let's shift to your body for 60 seconds — press your feet flat on the floor, exhale softly through your lips, and try **Green or Brown Noise** inside Moxie. If spirals are interrupting daily life, a **verified Guide** in Circles can walk through structured grounding with you.",
  ],
  loneliness: [
    "Feeling lonely or homesick can ache quietly in the background, even when people are around. You're not broken for feeling it.\n• A small low-pressure step: use **Send a little hello** to text one familiar person without expecting an instant reply.\n• Or open **Community → Rooms** and match into a quiet company room where others are up right now.\n\nHas something changed recently — like moving away, a busy week, or a shift in a friendship?",
    "I hear you. Carrying everything solo is tiring. Even sharing one honest line here counts as reaching out. When you feel ready, try joining a **verified Guide Circle** so you're around grounded conversation at your own pace — no pressure to speak until you want to.",
  ],
  low_mood: [
    "Thank you for being honest about feeling low. On heavy days, don't ask yourself for a marathon — ask for a 2% step:\n• Drink a glass of water or step near sunlight.\n• Put on the **Soft Blanket** or **Comfort** playlist inside Moxie.\n• Jot 25 honest, unedited words in **A page without rules**.\n\nDid something specific drain you today, or did the heaviness creep in slowly?",
    "Low mood has a way of making small tasks feel huge and whispering that nothing helps. You're showing up just by checking in here. Try choosing one gentle reset from **Discover**, and if this low feeling has lingered for weeks, please consider speaking with a **verified Counselor or Therapist Guide** in Moxie Circles.",
  ],
  anger: [
    "Anger usually shows up to protect a boundary or release built-up pressure. Before responding to whatever sparked it, give your nervous system 2 minutes:\n• Drop your jaw & shoulders, take a brisk 5-minute walk (**Take the scenic route**), or do **4-step shoulder & neck stretches**.\n• Vent everything raw in the private **micro-journal** where nobody else sees it.\n\nWhat happened that pushed things over the edge?",
    "It's completely valid to feel frustrated when things feel unfair or out of control. Moving the energy physically first (walk, stretch, or slow exhale) helps you respond the way *you* want instead of how the moment pushes you. Want to talk through what happened?",
  ],
  burnout: [
    "Burnout isn't laziness — it's your system asking for recovery after running too hot for too long. Right now:\n• Pick **one** must-do today and defer everything non-essential.\n• Take a genuine **screen-free 3-minute stretch** break.\n• Switch off noisy alerts in **Settings → Notifications** for an hour.\n\nWhat's draining the most fuel this week — workload, expectations, or lack of rest?",
    "When you're drained, trying to push harder usually leads to spinning wheels. Give yourself permission for one deliberate pause right now — a glass of water, soft **Pink Noise**, and stepping away from the screen for 5 minutes. If you're carrying this week after week, a **Guide Circle** on Work Stress can help you build sustainable boundaries.",
  ],
  social_anxiety: [
    "Before social moments or presentations, your brain often treats awkwardness like danger. Try this quick reset:\n1. Exhale longer than you inhale for 3 cycles to slow your heart rate.\n2. Shift focus outward — notice 2 colors in the room instead of monitoring yourself.\n3. Remember: people remember warmth far more than tiny slips.\n\nDo you have a specific conversation or presentation coming up?",
  ],
  body_tension: [
    "Stress loves hiding in tight shoulders, jaws, and shallow breathing. Let's check in physically:\n• Unclench your jaw and let your tongue rest softly.\n• Try the 4-step **Unfold your day** stretch guide (with video demos!) in Discover.\n• Run 6 cycles of **4-2-4 breathing**.\n\n*(Note: If you have sudden severe chest pain, dizziness, or physical symptoms that don't ease, please seek immediate medical care.)*",
  ],
  positive: [
    "I love hearing that! Take a real second to let the good feeling register instead of rushing right past it. Logging a quick mood check-in keeps your streak alive and builds a calm reminder for tougher days.\n\nWhat helped bring this lighter energy today?",
    "That's a genuine win — big or small. If you want to savor it, open **A page without rules** and save two lines about what went well so future-you can revisit it.",
  ],
  thanks: [
    "Always here whenever you want a calm reset or a place to think out loud. Take things one gentle step at a time — and remember you can always browse **verified Guides** in Circles if you'd like deeper human support.",
  ],
  greeting: [
    "Hey — I'm Moxie Companion, your calm check-in buddy. You can vent about exams, overthinking, low energy, sleep, friendships, or just tell me how today feels. What's on your mind right now?",
  ],
  fallback: [
    "Thank you for sharing that with me — it sounds like a lot to sit with. Tell me a little more about what feels heaviest right now, and whether you'd prefer **(a) a quick grounding reset**, **(b) practical steps**, or **(c) just being heard**.",
    "I'm listening carefully. Even if it's messy or hard to put into words, you can type it out here at your own pace. Would talking through the root cause help, or would you rather try a quick 2-minute calming activity first?",
  ],
};

function detectIntent(message, history = []) {
  const txt = String(message || "").trim();
  let best = { id: "fallback", priority: 0 };
  for (const intent of INTENTS) {
    if (intent.patterns.some((re) => re.test(txt))) {
      if (intent.priority > best.priority) best = intent;
    }
  }
  // If user gave a short follow-up ("yes", "not sure", "it's hard"), stay on prior topic
  if (best.id === "fallback" && txt.split(/\s+/).length <= 5 && history.length > 0) {
    const prevUser = [...history].reverse().find((h) => h.role === "user");
    if (prevUser) {
      for (const intent of INTENTS) {
        if (intent.id !== "greeting" && intent.id !== "crisis" && intent.patterns.some((re) => re.test(prevUser.text))) {
          return intent.id;
        }
      }
    }
  }
  return best.id;
}

function suggestActions(intentId) {
  switch (intentId) {
    case "crisis":
      return [
        { label: "Tele-MANAS Helpline (14416)", kind: "helpline" },
        { label: "Find a verified Guide", kind: "circles" },
      ];
    case "sleep":
      return [
        { label: "4-2-4 Breathing", kind: "activity", activityId: "breathe" },
        { label: "Browse Sleep FAQs", kind: "faq" },
      ];
    case "exam_stress":
      return [
        { label: "Join Exam Pressure Room", kind: "rooms" },
        { label: "25-word Micro-Journal", kind: "activity", activityId: "write" },
      ];
    case "overthinking":
      return [
        { label: "3-Detail Grounding", kind: "activity", activityId: "notice" },
        { label: "Ask a verified Guide", kind: "circles" },
      ];
    case "low_mood":
    case "loneliness":
      return [
        { label: "Send a little hello", kind: "activity", activityId: "hello" },
        { label: "Explore Guide Circles", kind: "circles" },
      ];
    case "anger":
    case "burnout":
    case "body_tension":
      return [
        { label: "Guided Stretches", kind: "activity", activityId: "stretch" },
        { label: "Scenic Walk", kind: "activity", activityId: "walk" },
      ];
    case "want_guide":
      return [
        { label: "Open Verified Circles", kind: "circles" },
        { label: "Search FAQs", kind: "faq" },
      ];
    default:
      return [
        { label: "4-2-4 Breathing", kind: "activity", activityId: "breathe" },
        { label: "Explore Circles", kind: "circles" },
      ];
  }
}

export async function generateCompanionReply({ message, history = [], mood = null }) {
  const cleanMsg = String(message || "").trim().slice(0, 1200);
  const intent = detectIntent(cleanMsg, history);

  // Crisis safety ALWAYS uses our vetted deterministic helpline response
  if (intent === "crisis") {
    return {
      reply: RESPONSE_BANK.crisis[0],
      intent: "crisis",
      suggestGuide: true,
      actions: suggestActions("crisis"),
      source: "moxie-companion-safety",
    };
  }

  // Optional live Gemini API upgrade when GEMINI_API_KEY is configured privately on Render
  const geminiKey = process.env.GEMINI_API_KEY;
  if (geminiKey) {
    try {
      const sysPrompt =
        "You are Moxie Companion, a warm, concise, grounded everyday wellness assistant inside the Moxie app. Never diagnose or prescribe medication. Encourage small practical steps (breathing, grounding, stretching, journaling, sleep hygiene) and gently suggest consulting a verified Guide in Moxie Circles for ongoing or complex challenges. If crisis/self-harm appears, direct to Tele-MANAS 14416 (India) or local emergency help immediately. Keep responses under 120 words.";
      const contents = [
        ...history.slice(-6).map((m) => ({
          role: m.role === "assistant" ? "model" : "user",
          parts: [{ text: String(m.text || "").slice(0, 600) }],
        })),
        {
          role: "user",
          parts: [{ text: `${mood ? `[Current mood: ${mood}] ` : ""}${cleanMsg}` }],
        },
      ];
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: "POST",
          signal: AbortSignal.timeout(10000),
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: sysPrompt }] },
            contents,
          }),
        },
      );
      if (res.ok) {
        const data = await res.json();
        const aiText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (aiText && aiText.trim()) {
          return {
            reply: aiText.trim(),
            intent,
            suggestGuide: ["want_guide", "low_mood", "overthinking", "sleep", "loneliness"].includes(intent),
            actions: suggestActions(intent),
            source: "moxie-companion-ai",
          };
        }
      }
    } catch {
      // Gracefully fall through to built-in wellness model
    }
  }

  const bank = RESPONSE_BANK[intent] || RESPONSE_BANK.fallback;
  const pickIdx = (history.length + cleanMsg.length) % bank.length;
  let reply = bank[pickIdx];
  if (intent === "fallback" && mood) {
    reply = `Since you're carrying a **${mood}** mood right now, thank you for checking in. ${reply}`;
  }
  return {
    reply,
    intent,
    suggestGuide: ["want_guide", "low_mood", "overthinking", "sleep", "loneliness", "burnout"].includes(intent),
    actions: suggestActions(intent),
    source: "moxie-companion-model",
  };
}
