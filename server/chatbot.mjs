/**
 * Moxie Companion — Context-aware wellness & app guidance assistant.
 * Understands personal profile context (name, role, mood), app navigation &
 * features, follow-up choices ("a", "b", "c", "yes", "more"), casual chat,
 * factual vs emotional questions, and 25+ mental-wellness intents with
 * deterministic Tele-MANAS 14416 crisis safety routing.
 * Automatically upgrades to live Gemini 2.0 Flash when GEMINI_API_KEY is set.
 */

const MOXIE_FEATURE_GUIDE = [
  {
    id: "app_circles",
    patterns: [/\b(circles?|guidance cards?|specialists?|mentors?|counselor circles?)\b/i],
    reply: () =>
      "To explore **Expert-Led Circles**:\n1. Stay in **Community** and tap **Circles**.\n2. Filter by mood (Calm, Low, Tense, Happy, Restless) or open **FAQ & Search**.\n3. Join any Circle to read pinned routines, videos, pictures, and join the discussion.\n\nIf you're a verified Guide, you can also publish your own Circle there.",
    actions: [{ label: "Open Circles", kind: "circles" }, { label: "Search FAQs", kind: "faq" }],
  },
  {
    id: "app_become_guide",
    patterns: [/\b(become a guide|apply.*guide|guide approval|verify.*guide|license|certificate|rci|crr)\b/i],
    reply: () =>
      "To apply as a **verified Guide**:\n1. Open **Settings** (top-right profile icon) → **Account**.\n2. Tap **Apply to become a Guide** (or select *Specialist* during signup).\n3. Enter your full name, specialty, registration/license number, and upload your PDF/photo certificate.\n4. An admin reviews it manually — once approved, you unlock creating Circles and posting Guidance, videos, and pictures.",
    actions: [{ label: "Explore Circles", kind: "circles" }],
  },
  {
    id: "app_rooms",
    patterns: [/\b(mood rooms?|room codes?|join (a )?rooms?|create (a )?rooms?|6[- ]char)\b/i],
    reply: () =>
      "**Mood Rooms** let up to 8 people connect around a shared mood:\n• Go to **Community → Rooms**.\n• Pick your mood + optional tags (like *Exam Pressure* or *Overthinking*) and tap **Match me**.\n• Or create a public/private room to share a **6-character room code** with friends. You can leave anytime.",
    actions: [{ label: "Open Mood Rooms", kind: "rooms" }],
  },
  {
    id: "app_e2ee",
    patterns: [/\b(e2ee|end[- ]to[- ]end|encrypted|private chats?|peer chats?|can admin read)\b/i],
    reply: () =>
      "1-on-1 **Peer chats** in **Community → Peers** are **end-to-end encrypted (X25519 + XSalsa20-Poly1305)** directly on your device — only you and the other person can read the message text. Admins can only see thread metadata (participant names and message count), never message contents.",
    actions: [{ label: "Explore Circles", kind: "circles" }],
  },
  {
    id: "app_faq",
    patterns: [/\b(faq|search question|already answered|rephrase)\b/i],
    reply: () =>
      "Open **Community → Circles → FAQ & Search** to search across every Guide's saved Guidance, videos, pictures, and Q&A replies using everyday keywords or rephrased questions (e.g., *\"can't sleep\"* finds bedtime wind-down guides).",
    actions: [{ label: "Open FAQ & Search", kind: "faq" }],
  },
  {
    id: "app_streak",
    patterns: [/\b(streaks?|fireballs?|calendars?|months?|history|check[- ]in logs?)\b/i],
    reply: () =>
      "Your **streak** updates automatically whenever you log a **mood**, finish an **activity**, or write a **micro-journal** entry.\n• View the Sunday–Saturday strip on **Today** or **You**.\n• Tap the **calendar expand icon** beside your streak to browse full months and years — all stored privately on your device.",
    actions: [{ label: "4-2-4 Breathing", kind: "activity", activityId: "breathe" }],
  },
  {
    id: "app_privacy_selfie",
    patterns: [/\b(selfie|camera|face scan|ml model|upload photo|privacy policy|local data)\b/i],
    reply: () =>
      "Your **selfie expression check** runs **100% on-device** using a bundled local model — your photo is never uploaded or saved to any server. You can also adjust the detected mood manually after scanning, or check **Settings → Privacy Policy** to view or clear local data.",
    actions: [{ label: "4-2-4 Breathing", kind: "activity", activityId: "breathe" }],
  },
  {
    id: "app_settings",
    patterns: [/\b(dark mode|light mode|themes?|languages?|translate|hindi|spanish|haptics?|vibrations?|app lock|passcodes?|biometrics?|fingerprint|face unlock|notifications?|mute|silent)\b/i],
    reply: () =>
      "Tap your **profile icon in the top-right corner** to open **Settings**:\n• **Appearance:** Light / Dark mode\n• **Language:** 15 languages\n• **Notifications:** App & Community alert toggle\n• **Haptics:** Turn touch vibrations on/off\n• **Security:** 4-digit App Lock passcode & Face/Fingerprint unlock\n• **Privacy Policy & Help & Support**",
    actions: [],
  },
  {
    id: "app_music_noise",
    patterns: [/\b(spotify|playlist|white noise|brown noise|pink noise|green noise|ambient sound|music player)\b/i],
    reply: () =>
      "Open **Discover → One song, all yours** (or pick a mood on **Today**) to explore **two curated playlists per mood**, open them in Spotify, or play **White, Pink, Brown, and Green ambient noise** directly inside Moxie with play/pause, shuffle, and loop controls.",
    actions: [{ label: "Open Music Activity", kind: "activity", activityId: "music" }],
  },
  {
    id: "app_activities",
    patterns: [/\b(what activities|which activity|all 8|list activities|walk|doodle|paint|color wheel|stretch|journal|grounding|hello activity)\b/i],
    reply: () =>
      "Moxie includes **8 interactive resets** under **Discover**:\n1. **Take the scenic route** (distance & step walk tracker)\n2. **Find a softer pace** (touch-synced 4-2-4 breathing)\n3. **Let your pen wander** (painting canvas with a full color wheel, no stroke limits)\n4. **One song, all yours** (music + reflection)\n5. **Unfold your day** (4-step stretch guide with videos)\n6. **Send a little hello** (share a quick note)\n7. **Collect tiny details** (3-2-1 grounding: 3 see, 2 hear, 1 touch)\n8. **A page without rules** (private micro-journal, no word limits)",
    actions: [
      { label: "4-2-4 Breathing", kind: "activity", activityId: "breathe" },
      { label: "Guided Stretches", kind: "activity", activityId: "stretch" },
    ],
  },
  {
    id: "app_otp_account",
    patterns: [/\b(otp|verify email|forgot password|reset password|delete account|support ticket)\b/i],
    reply: () =>
      "Open **Settings → Account** to verify your email via OTP, edit your profile & 1:1 cropped photo, reset your password, or permanently delete your account. For issues or feedback, open **Settings → Help & Support** to send a ticket straight to the Admin Console.",
    actions: [],
  },
];

const WELLNESS_INTENTS = [
  {
    id: "crisis",
    priority: 100,
    patterns: [
      /\b(kill myself|end my life|suicide|suicidal|want to die|self[- ]?harm|cut myself|hurt myself|no reason to live|can'?t go on|ending it all|don'?t want to live|better off dead)\b/i,
    ],
  },
  {
    id: "panic_attack",
    priority: 50,
    patterns: [
      /\b(panic attack|having a panic|can'?t breathe|hyperventilat|chest tight|heart pounding|freaking out|spiraling right now|losing control)\b/i,
    ],
  },
  {
    id: "want_guide",
    priority: 38,
    patterns: [
      /\b(therapist|psychologist|psychiatrist|counselor|counsellor|doctor|expert|professional|verified guide|human help|real person|mentor)\b/i,
    ],
  },
  {
    id: "breakup",
    priority: 30,
    patterns: [/\b(breakup|broke up|heartbreak|ex |dumped|divorce|cheated|lost someone|grief|passed away|mourning)\b/i],
  },
  {
    id: "relationships",
    priority: 26,
    patterns: [/\b(girlfriend|boyfriend|partner|relationship|crush|best friend|friendship|ghosted|ignored me|trust issues|toxic friend)\b/i],
  },
  {
    id: "family",
    priority: 26,
    patterns: [/\b(parents|mom|dad|mother|father|family|sibling|brother|sister|household|expectations from parents)\b/i],
  },
  {
    id: "exam_stress",
    priority: 28,
    patterns: [
      /\b(exam|exams|test|finals|midterm|study|studying|grades|gpa|fail|failing|assignment|syllabus|viva|marks|result|college pressure|backlog|jee|neet|semester)\b/i,
    ],
  },
  {
    id: "sleep",
    priority: 27,
    patterns: [
      /\b(sleep|insomnia|awake|can'?t sleep|bedtime|tired|exhausted|fatigue|nap|nightmare|restless night|3am|2am|4am|all[- ]?nighter|wake up tired)\b/i,
    ],
  },
  {
    id: "procrastination",
    priority: 27,
    patterns: [/\b(procrastinat|keep putting off|lazy|can'?t start|stuck scrolling|doomscroll|distracted|phone addiction|reels|waste.*time|unproductive)\b/i],
  },
  {
    id: "focus",
    priority: 25,
    patterns: [/\b(focus|concentrat|brain fog|scattered|adhd|can'?t study|attention|distract)\b/i],
  },
  {
    id: "overthinking",
    priority: 26,
    patterns: [
      /\b(overthink|overthinking|spiral|racing thoughts|anxious|anxiety|worried|worry|what if|can'?t stop thinking|mind won'?t stop|nervous|dread|restless mind)\b/i,
    ],
  },
  {
    id: "loneliness",
    priority: 25,
    patterns: [
      /\b(lonely|alone|isolated|no friends|left out|nobody cares|no one to talk|miss home|homesick|disconnected|invisible|empty room)\b/i,
    ],
  },
  {
    id: "comparison",
    priority: 25,
    patterns: [/\b(compare|comparing|everyone else is ahead|behind in life|jealous|envy|not good enough|imposter|loser|worthless)\b/i],
  },
  {
    id: "confidence",
    priority: 24,
    patterns: [/\b(confidence|self[- ]?esteem|insecure|hate myself|self[- ]?doubt|believe in myself|afraid to fail)\b/i],
  },
  {
    id: "decision",
    priority: 24,
    patterns: [/\b(decide|decision|confused about|what should i do|stuck between|two options|dilemma|career path|choice)\b/i],
  },
  {
    id: "money_stress",
    priority: 24,
    patterns: [/\b(money|broke|debt|loan|rent|fees|salary|financial|afford|tuition|stipend)\b/i],
  },
  {
    id: "career",
    priority: 24,
    patterns: [/\b(job|internship|placement|interview|resume|career|boss|coworker|office|workplace|fired|rejected from)\b/i],
  },
  {
    id: "guilt",
    priority: 24,
    patterns: [/\b(guilt|guilty|regret|shame|messed up|my fault|apologize|forgive myself)\b/i],
  },
  {
    id: "low_mood",
    priority: 23,
    patterns: [
      /\b(sad|low|depressed|empty|numb|hopeless|crying|cry|down|heavy|unmotivated|don'?t feel like|drained|blue|hurt)\b/i,
    ],
  },
  {
    id: "anger",
    priority: 24,
    patterns: [
      /\b(angry|anger|mad|furious|frustrated|irritated|annoyed|rage|fight|argument|unfair|hate this|snapping|pissed)\b/i,
    ],
  },
  {
    id: "burnout",
    priority: 23,
    patterns: [
      /\b(burnout|burned out|burnt out|overwhelmed|too much|deadline|work stress|exhausting|no energy)\b/i,
    ],
  },
  {
    id: "social_anxiety",
    priority: 22,
    patterns: [
      /\b(awkward|judged|embarrassed|presentation|public speaking|crowd|social anxiety|shy|fitting in|rejection|stage fright)\b/i,
    ],
  },
  {
    id: "body_tension",
    priority: 21,
    patterns: [
      /\b(headache|neck|shoulder|tight chest|jaw|back pain|tense|stiff|body hurts|shaking|heart racing|dizzy|migraine)\b/i,
    ],
  },
  {
    id: "motivation",
    priority: 20,
    patterns: [/\b(motivat|discipline|habit|routine|get my life together|start fresh|improve myself|glow up|consistent)\b/i],
  },
  {
    id: "bored",
    priority: 18,
    patterns: [/\b(bored|boring|nothing to do|meh|blah|flat|mid)\b/i],
  },
  {
    id: "positive",
    priority: 16,
    patterns: [
      /\b(happy|good|better|great|proud|calm|relieved|grateful|excited|passed|smile|peaceful|thankful|progress|feeling okay|awesome|amazing|nice|won)\b/i,
    ],
  },
  {
    id: "thanks",
    priority: 15,
    patterns: [/\b(thanks|thank you|thx|tysm|helpful|appreciate|helped me|got it|makes sense|cool)\b/i],
  },
  {
    id: "goodbye",
    priority: 14,
    patterns: [/^\s*(bye|goodbye|good night|goodnight|gn|see ya|later|cya|take care)\b/i],
  },
  {
    id: "how_are_you",
    priority: 13,
    patterns: [/\b(how are you|how r u|how'?s it going|what'?s up|sup|wyd)\b/i],
  },
  {
    id: "greeting",
    priority: 12,
    patterns: [/^\s*(hi|hey|hello|heya|yo|namaste|good morning|good evening|good afternoon|hii+|helloo+)\b/i],
  },
];

const RESPONSE_BANK = {
  crisis: (name) =>
    `${name ? `${name}, I` : "I"}'m really glad you reached out — you don't have to carry this alone right now. Please talk to a real person immediately:\n• **Tele-MANAS (India, 24×7 free & confidential): call 14416 or 1-800-891-4416**\n• Or reach out to a trusted friend, family member, or campus counselor.\n\nAre you somewhere safe right now?`,
  panic_attack: () =>
    "Let's slow your body down right now — you are safe and this wave will peak and pass:\n1. **Double inhale** through your nose (one deep, one tiny top-up sip).\n2. **Long slow exhale** through your mouth like blowing through a straw.\n3. Repeat **4 times**.\n4. Now name **3 blue or green objects** you can see near you.\n\nReply **done** when you've taken 4 breaths and we'll go step by step.",
  want_guide: () =>
    "Talking to a real specialist is one of the strongest steps you can take when something feels persistent or heavy. Head to **Community → Circles** to join a Circle run by a **verified Guide** (psychologists, doctors, counselors & wellness trainers), read their reusable Guidance, videos & FAQs, or connect 1-on-1 over encrypted chat.",
  breakup: (name) =>
    `I'm really sorry you're going through that${name ? `, ${name}` : ""}. Grief and heartbreak don't move in a straight line — some hours feel numb, others hit out of nowhere.\n• For today, shrink your horizon to **the next 2 hours**: water, a meal, and one familiar voice or calm playlist.\n• Resist checking old chats tonight; give your nervous system a break.\n\nWould you like **(a) a quick grounding reset**, **(b) practical boundaries for tonight**, or **(c) just a space to vent**?`,
  relationships: () =>
    "Relationships carry a lot of emotional weight — especially when communication feels unclear or one-sided. Before reacting, try writing down:\n1. **What actually happened** (facts only).\n2. **What story your mind added** (e.g., *\"they don't care\"*).\n3. **One calm sentence** explaining what you need.\n\nWhat happened between you two? I'm listening.",
  family: () =>
    "Family dynamics hit deep because you can't just mute them the way you mute an app. It's completely possible to care about your family *and* feel suffocated by their expectations at the same time.\n• Pick one small boundary you can hold today (like taking a 15-minute walk when voices rise).\n\nWhat's the toughest part of things at home right now?",
  exam_stress: () =>
    "Exam pressure tricks your brain into treating the entire syllabus like one giant monster. Let's shrink it right now:\n1. Pick **ONE tiny 20-minute topic** — ignore the rest until the timer ends.\n2. Do a **2-minute stretch** or **4-2-4 breathing** before starting so your brain switches out of alarm mode.\n3. Close extra tabs and try **Brown Noise** inside Moxie.\n\nWhich subject or deadline is stressing you most? Tell me the time you have left and we'll break it down.",
  sleep: () =>
    "Racing nights are exhausting — and trying to *force* sleep usually wakes your brain up more. Try this low-effort wind-down:\n1. Lower screen brightness and put the phone face-down after setting an alarm.\n2. Relax your jaw and tongue, drop your shoulders, and try **6 cycles of 4-2-4 breathing**.\n3. Play **Brown or Pink Noise** under Moxie's Music activity.\n\nIs it looping thoughts keeping you awake, or physical restlessness?",
  procrastination: () =>
    "Procrastination is rarely laziness — it's usually your brain dodging overwhelm or perfectionism. Use the **2-Minute Rule**:\n• Commit to doing **only 2 ugly minutes** of the task (open the doc, write 1 messy sentence, solve 1 easy example).\n• Put your phone in another room for those 15 minutes.\n\nWhat's the one task you've been avoiding today? Let's cut it into a tiny first step.",
  focus: () =>
    "When focus scatters, pushing harder usually burns fuel without results. Try a **25 / 5 reset**:\n1. Write your **single target** for the next 25 minutes on paper.\n2. Mute notifications in **Settings → Notifications** for an hour.\n3. Pair with **Green or Brown Noise** inside Moxie to block distracting chatter.\n\nWant help prioritizing the top 2 things on your list?",
  overthinking: () =>
    "Overthinking loves looping on *\"what ifs\"* that have no answer at midnight. Let's interrupt the loop gently:\n1. Ask: **\"Can I act on this in the next 15 minutes?\"** If no, park it on paper for tomorrow morning.\n2. Ground in your senses — try **Collect tiny details** (1 thing you see, hear, and feel).\n\nWant to share the exact thought looping right now? We can untangle it together.",
  loneliness: (name) =>
    `Feeling lonely hurts quietly, even when people are around${name ? ` — I hear you, ${name}` : ""}. Reaching out here counts.\n• A tiny low-pressure step: use **Send a little hello** to check in on one familiar person.\n• Or join a **Mood Room** under **Community → Rooms** to sit with others sharing a similar day.\n\nDid something shift recently, or has this feeling been building for a while?`,
  comparison: () =>
    "Comparison almost always compares someone else's highlight reel to your behind-the-scenes. You only ever see the finished result — never their doubts, sleepless nights, or head starts.\n• Try naming **one small thing** you handled this week that past-you would appreciate.\n\nWhat triggered the comparison today?",
  confidence: () =>
    "Confidence rarely arrives *before* you act — it grows from keeping tiny promises to yourself. Pick one small action you can finish today (a 10-minute walk, one study block, sending one message), and let that be your proof.\n\nWhere are you feeling self-doubt the most right now?",
  decision: () =>
    "When you're stuck between options, clarity usually comes from shrinking the test:\n1. List the **worst realistic downside** of each choice (not the catastrophic fantasy).\n2. Flip a mental coin: notice whether you feel **relief** or **disappointment** when it lands — that reveals what you already lean toward.\n3. Ask what advice you'd give a close friend in your shoes.\n\nTell me the two options you're weighing and I'll help you lay them out clearly.",
  money_stress: () =>
    "Financial stress sits heavy on your nervous system because it touches safety and future plans. Give yourself calm footing before crunching numbers:\n1. Separate **urgent this-week costs** from **later worries**.\n2. Write down the exact number on paper — vague fear is almost always scarier than the concrete figure.\n3. Consider speaking privately with a campus advisor, mentor, or family member if fees/rent are piling up.",
  career: () =>
    "Job, placement, and interview stress can make one rejection feel like a verdict on your worth — it isn't. Hiring is noisy and timing-heavy.\n• Break prep into **one daily 30-minute block** (one problem, one mock question, or one application).\n• If a workplace situation is draining you, venting it in **A page without rules** helps clear the fog before you respond.\n\nAre you prepping for something upcoming or dealing with a rough week at work?",
  guilt: () =>
    "Guilt says *\"I did something I want to fix\"* (useful), while shame says *\"I am bad\"* (not true). Ask yourself two honest questions:\n1. Is there **one concrete repair** I can make (an apology, correcting a mistake)?\n2. If not, what **one lesson** am I taking forward so I can set this down?\n\nWant to talk through what happened?",
  low_mood: (name) =>
    `I hear you${name ? `, ${name}` : ""}. On heavy days, don't ask yourself for a marathon — ask for a **2% step**:\n• Drink a glass of water or step near sunlight for 2 minutes.\n• Play the **Soft Blanket** or comfort playlist inside Moxie.\n• Write 25 unedited words in **A page without rules**.\n\nDid something specific drain you today, or did the heaviness creep in slowly?`,
  anger: () =>
    "Anger usually signals a crossed boundary or built-up pressure. Give your body 2 minutes *before* replying to whoever sparked it:\n• Drop your jaw & shoulders, take a brisk 5-minute walk (**Take the scenic route**), or do **4-step neck & shoulder stretches**.\n• Draft what you *want* to say in the private micro-journal first, then decide.\n\nWhat happened that pushed things over the edge?",
  burnout: () =>
    "Burnout isn't laziness — it's your system asking for recovery after running hot for too long.\n• Pick **one** must-do today and defer everything non-essential.\n• Take a genuine **screen-free 3-minute stretch break**.\n• Mute noisy alerts in **Settings → Notifications** for an hour.\n\nWhat's draining the most energy right now — workload, expectations, or lack of sleep?",
  social_anxiety: () =>
    "Before presentations or crowds, your brain often treats minor awkwardness like danger. Try this 30-second reset:\n1. Make your **exhale longer than your inhale** for 3 cycles.\n2. Shift attention **outward** — notice 2 colors in the room instead of monitoring yourself.\n3. Remember: people remember warmth far more than tiny stumbles.\n\nDo you have a specific conversation or presentation coming up?",
  body_tension: () =>
    "Stress loves hiding in tight shoulders, clenched jaws, and shallow breathing.\n• Unclench your jaw and let your tongue rest softly.\n• Try the 4-step **Unfold your day** stretch guide (with video demos!) in Discover.\n• Run 6 cycles of **4-2-4 breathing**.\n\n*(If you ever experience sudden severe chest pain, faintness, or symptoms that don't ease, seek medical attention promptly.)*",
  motivation: () =>
    "Real momentum starts smaller than motivation posts pretend:\n• Pick **1 tiny anchor habit** at the same time each day (e.g., 1 glass of water + 2 minutes of breathing right after waking).\n• Track it with Moxie's **Streak Calendar** so small wins become visible.\n\nWhat habit are you trying to build right now?",
  bored: () =>
    "A flat or bored stretch is a great cue for a tiny change of scene! Pick one:\n• Sketch something messy in **Let your pen wander**\n• Take a quick 5-minute **Scenic Walk**\n• Check out a new playlist under **Music**\n\nOr tell me what kind of mood you want to shift into — energized, relaxed, or focused?",
  positive: (name) =>
    `Love hearing that${name ? `, ${name}` : ""}! Pause for 10 real seconds to let the good feeling sink in instead of rushing past it — logging your mood keeps your streak alive and leaves a reminder for tougher days.\n\nWhat brought this lighter energy today?`,
  thanks: () =>
    "Anytime! Glad that helped. Take it one gentle step at a time — and remember **verified Guides** are always in **Community → Circles** if you want deeper human support.",
  goodbye: (name) =>
    `Take good care of yourself${name ? `, ${name}` : ""}. I'm here anytime you want to check in, untangle thoughts, or find a calming reset.`,
  how_are_you: (name) =>
    `Doing steady and ready to listen${name ? `, ${name}` : ""}! How are *you* really holding up today?`,
  greeting: (name) =>
    `Hey${name ? ` ${name}` : ""}! I'm **Moxie Companion**. You can talk through stress, exams, sleep, relationships, motivation, or ask me how anything in Moxie works. What's on your mind?`,
};

function handleFollowUp(cleanMsg, history, name) {
  const lower = cleanMsg.toLowerCase().trim();
  const lastBot = [...history].reverse().find((h) => h.role === "assistant")?.text || "";

  // Handle explicit (a)/(b)/(c) choices from our earlier message
  if (lastBot.includes("(a)") && lastBot.includes("(b)")) {
    if (/^(a|option a|grounding|reset|quick grounding)/i.test(lower)) {
      return {
        intent: "followup_grounding",
        reply:
          "Let's do a quick **5-4-3-2-1 grounding reset** right here:\n• **3 things** you can see right now\n• **2 things** you can physically feel (chair, shirt, feet on floor)\n• **1 sound** in the background\n\nTake one slow exhale — type them out here if it helps anchor your mind.",
        actions: [{ label: "3-2-1 Grounding", kind: "activity", activityId: "notice" }],
      };
    }
    if (/^(b|option b|steps|practical)/i.test(lower)) {
      return {
        intent: "followup_steps",
        reply:
          "Here's a clean **3-step practical reset**:\n1. **Shrink:** Pick the single smallest action you can finish in 10 minutes.\n2. **Protect:** Silence alerts and drop one non-urgent thing from today.\n3. **Recover:** Drink water, unclench your shoulders, then take the first step.\n\nTell me the situation in one sentence and I'll tailor step 1 specifically for you.",
        actions: [{ label: "Micro-Journal", kind: "activity", activityId: "write" }],
      };
    }
    if (/^(c|option c|heard|listen|vent|just being heard)/i.test(lower)) {
      return {
        intent: "followup_listen",
        reply:
          `I'm right here${name ? `, ${name}` : ""} — no fixing, no checklist, no pressure. Go ahead and write it out exactly as messy or honest as it feels.`,
        actions: [],
      };
    }
  }

  // Handle "done" after panic breathing prompt
  if (lastBot.includes("Reply **done**") && /\b(done|finished|better|okay|ok|helped)\b/i.test(lower)) {
    return {
      intent: "followup_panic_done",
      reply:
        "Really proud of you for riding that wave out. Drop your shoulders one more inch, sip some water if it's nearby, and take the next 5 minutes slow. Feel free to stay and chat — or open **4-2-4 Breathing** if you'd like visual pacing.",
      actions: [{ label: "4-2-4 Breathing", kind: "activity", activityId: "breathe" }],
    };
  }

  // Handle sleep follow-up (thoughts vs restlessness)
  if (lastBot.includes("looping thoughts") && /\b(thought|mind|brain|overthink|worry|stress)\b/i.test(lower)) {
    return {
      intent: "sleep_thoughts",
      reply:
        "For looping thoughts at night, do a **60-second brain dump** in **A page without rules**: write the nagging thought once so your brain stops looping to remind you, then switch on **Brown Noise** under Moxie's Music tab so your mind has a soft steady blanket to focus on.",
      actions: [
        { label: "Micro-Journal", kind: "activity", activityId: "write" },
        { label: "Open Music / Noise", kind: "activity", activityId: "music" },
      ],
    };
  }
  if (lastBot.includes("physical restlessness") && /\b(body|restless|physical|tense|energy|leg)\b/i.test(lower)) {
    return {
      intent: "sleep_body",
      reply:
        "Try **progressive release**: lie still, tense your feet for 4 seconds, then let go completely. Work upward — calves, fists, shoulders, jaw. Pair it with 4 slow stretches from **Unfold your day** before lying back down.",
      actions: [{ label: "Guided Stretches", kind: "activity", activityId: "stretch" }],
    };
  }

  return null;
}

function suggestActions(intentId) {
  switch (intentId) {
    case "crisis":
      return [
        { label: "Tele-MANAS Helpline (14416)", kind: "helpline" },
        { label: "Find a verified Guide", kind: "circles" },
      ];
    case "panic_attack":
      return [
        { label: "4-2-4 Breathing", kind: "activity", activityId: "breathe" },
        { label: "3-2-1 Grounding", kind: "activity", activityId: "notice" },
      ];
    case "sleep":
      return [
        { label: "4-2-4 Breathing", kind: "activity", activityId: "breathe" },
        { label: "Browse Sleep FAQs", kind: "faq" },
      ];
    case "exam_stress":
    case "procrastination":
    case "focus":
      return [
        { label: "Join Exam Pressure Room", kind: "rooms" },
        { label: "Micro-Journal", kind: "activity", activityId: "write" },
      ];
    case "overthinking":
    case "decision":
    case "guilt":
      return [
        { label: "3-2-1 Grounding", kind: "activity", activityId: "notice" },
        { label: "Ask a verified Guide", kind: "circles" },
      ];
    case "low_mood":
    case "loneliness":
    case "breakup":
    case "relationships":
    case "family":
      return [
        { label: "Send a little hello", kind: "activity", activityId: "hello" },
        { label: "Explore Guide Circles", kind: "circles" },
      ];
    case "anger":
    case "burnout":
    case "body_tension":
    case "bored":
      return [
        { label: "Guided Stretches", kind: "activity", activityId: "stretch" },
        { label: "Scenic Walk", kind: "activity", activityId: "walk" },
      ];
    case "want_guide":
    case "money_stress":
    case "career":
      return [
        { label: "Open Verified Circles", kind: "circles" },
        { label: "Search FAQs", kind: "faq" },
      ];
    default:
      return [
        { label: "Explore Circles", kind: "circles" },
        { label: "4-2-4 Breathing", kind: "activity", activityId: "breathe" },
      ];
  }
}

export async function generateCompanionReply({
  message,
  history = [],
  mood = null,
  user = null,
}) {
  const cleanMsg = String(message || "").trim().slice(0, 1200);
  const firstName = user?.name ? String(user.name).trim().split(/\s+/)[0] : "";

  // 1. Crisis safety ALWAYS uses vetted deterministic helpline response
  const crisisHit = WELLNESS_INTENTS[0].patterns.some((re) => re.test(cleanMsg));
  if (crisisHit) {
    return {
      reply: RESPONSE_BANK.crisis(firstName),
      intent: "crisis",
      suggestGuide: true,
      actions: suggestActions("crisis"),
      source: "moxie-companion-safety",
    };
  }

  // 2. Direct personal profile questions ("what is my name?", "who am i?")
  if (/\b(what'?s my name|what is my name|do you know my name|who am i|my name\??|tell me my name)\b/i.test(cleanMsg)) {
    const reply = user?.name
      ? `Your name is **${user.name}**${user.role ? ` (${user.isVerifiedGuide ? "Verified Guide" : user.role})` : ""}${mood ? `, and your current mood is set to **${mood}**` : ""}. How are you feeling today, ${firstName}?`
      : "I don't see your name attached right now — make sure you're signed in under **Settings → Account**. What would you like me to call you?";
    return {
      reply,
      intent: "ask_name",
      suggestGuide: false,
      actions: [],
      source: "moxie-companion-model",
    };
  }

  // 3. Bot identity / capabilities ("who are you?", "what can you do?")
  if (/\b(who are you|what are you|are you (an? )?(ai|bot|human|real|therapist)|what can you do|how can you help)\b/i.test(cleanMsg)) {
    return {
      reply: `I'm **Moxie Companion** — Moxie's built-in wellness and app assistant (not a human therapist). I can:\n• Help you talk through **stress, exams, sleep, overthinking, burnout, motivation, relationships, or low mood**\n• Guide you through quick **breathing or grounding resets** right here\n• Explain **any Moxie feature** (Circles, Rooms, E2EE chat, Streaks, App Lock, Music & Noises)\n• Point you to a **verified human Guide** in Circles whenever you want deeper care.`,
      intent: "bot_identity",
      suggestGuide: false,
      actions: [{ label: "Explore Circles", kind: "circles" }, { label: "4-2-4 Breathing", kind: "activity", activityId: "breathe" }],
      source: "moxie-companion-model",
    };
  }

  // 4. Optional live Gemini API upgrade when GEMINI_API_KEY is configured on Render
  const geminiKey = process.env.GEMINI_API_KEY;
  if (geminiKey) {
    try {
      const sysPrompt = `You are Moxie Companion, a warm, genuinely helpful wellness & app assistant inside the Moxie app.
Current user: ${user?.name || "Member"} (role: ${user?.role || "member"}${user?.isVerifiedGuide ? ", verified Guide" : ""})${mood ? `, current mood: ${mood}` : ""}.
App features you can reference accurately:
- Today (selfie ML check-in, 100% on-device, never uploaded; Quick Mood Pulse; Weekly Streak)
- Discover (8 interactive activities: Walk, 4-2-4 Touch Breathing, Doodle canvas with color wheel, Music + White/Pink/Brown/Green noise, Stretch videos, Hello note, 3-2-1 Grounding, private Micro-Journal)
- Community (Verified Guide Circles w/ Guidance/Video/Image/FAQ + Smart Search, Mood Rooms w/ 6-char codes, E2EE 1-on-1 Peer chats, Inbox, Companion)
- Settings (top-right profile icon: Account, Dark/Light mode, 15 Languages, Notifications, Haptics, 4-digit App Lock + Biometrics, Privacy Policy, Help & Support)
Rules: Answer the user's actual question directly first (e.g., if they ask their name, tell them!). Never diagnose or prescribe medication. For crisis/self-harm, immediately share Tele-MANAS 14416 (India, 24x7 free). Keep replies warm, clear, concise (under 140 words).`;
      const contents = [
        ...history.slice(-8).map((m) => ({
          role: m.role === "assistant" ? "model" : "user",
          parts: [{ text: String(m.text || "").slice(0, 600) }],
        })),
        { role: "user", parts: [{ text: cleanMsg }] },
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
            intent: "ai_live",
            suggestGuide: false,
            actions: [{ label: "Explore Circles", kind: "circles" }],
            source: "moxie-companion-ai",
          };
        }
      }
    } catch {
      // Gracefully fall through to built-in context-aware engine
    }
  }

  // 5. Contextual follow-up choices ("a", "b", "c", "done", sleep answers)
  const followUp = handleFollowUp(cleanMsg, history, firstName);
  if (followUp) {
    return {
      reply: followUp.reply,
      intent: followUp.intent,
      suggestGuide: false,
      actions: followUp.actions,
      source: "moxie-companion-model",
    };
  }

  // 6. Specific Moxie feature / how-to questions
  for (const feat of MOXIE_FEATURE_GUIDE) {
    if (feat.patterns.some((re) => re.test(cleanMsg))) {
      return {
        reply: feat.reply(),
        intent: feat.id,
        suggestGuide: feat.id === "app_circles",
        actions: feat.actions,
        source: "moxie-companion-model",
      };
    }
  }

  // 7. Score wellness & conversation intents
  let best = { id: null, priority: 0 };
  for (const intent of WELLNESS_INTENTS) {
    if (intent.id === "crisis") continue;
    let hits = 0;
    for (const re of intent.patterns) {
      if (re.test(cleanMsg)) hits++;
    }
    if (hits > 0) {
      const score = intent.priority + hits * 2;
      if (score > best.priority) best = { id: intent.id, priority: score };
    }
  }

  if (best.id && RESPONSE_BANK[best.id]) {
    return {
      reply: RESPONSE_BANK[best.id](firstName),
      intent: best.id,
      suggestGuide: ["want_guide", "low_mood", "overthinking", "sleep", "loneliness", "burnout", "breakup"].includes(best.id),
      actions: suggestActions(best.id),
      source: "moxie-companion-model",
    };
  }

  // 8. Honest handling for general / factual questions (never give fake grief sympathy!)
  if (/^(what|who|where|when|why|how|which|can you|is |are |do |does |tell me|explain|calculate|define)\b/i.test(cleanMsg) || cleanMsg.endsWith("?")) {
    return {
      reply: `I don't have open-ended web lookup built into my offline mode, so I don't want to guess on that question${firstName ? `, ${firstName}` : ""}.\n\nHere's what I *can* help with right now:\n• **Talk through how you're feeling** (stress, exams, sleep, overthinking, burnout, relationships, motivation)\n• **Walk through any Moxie feature** (Circles, Rooms, Streaks, Music/Noises, Settings, Privacy)\n• **Connect you with a verified Guide** inside Circles.`,
      intent: "general_question",
      suggestGuide: false,
      actions: [{ label: "Search Guide FAQs", kind: "faq" }, { label: "Explore Circles", kind: "circles" }],
      source: "moxie-companion-model",
    };
  }

  // 9. Gentle, non-presumptuous conversational fallback
  return {
    reply: `Got it${firstName ? `, ${firstName}` : ""}. Tell me a little more — are you looking to **(a) unwind with a quick reset**, **(b) work through a specific problem**, or **(c) ask about a Moxie feature**?`,
    intent: "fallback",
    suggestGuide: false,
    actions: suggestActions("fallback"),
    source: "moxie-companion-model",
  };
}
