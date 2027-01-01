import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

export type LangCode =
  | "en" | "hi" | "es" | "fr" | "de" | "pt" | "bn" | "mr"
  | "ta" | "te" | "ar" | "zh" | "ja" | "ko" | "it";

export const LANGUAGES: { code: LangCode; label: string; native: string }[] = [
  { code: "en", label: "English", native: "English" },
  { code: "hi", label: "Hindi", native: "हिन्दी" },
  { code: "es", label: "Spanish", native: "Español" },
  { code: "fr", label: "French", native: "Français" },
  { code: "de", label: "German", native: "Deutsch" },
  { code: "pt", label: "Portuguese", native: "Português" },
  { code: "bn", label: "Bengali", native: "বাংলা" },
  { code: "mr", label: "Marathi", native: "मराठी" },
  { code: "ta", label: "Tamil", native: "தமிழ்" },
  { code: "te", label: "Telugu", native: "తెలుగు" },
  { code: "ar", label: "Arabic", native: "العربية" },
  { code: "zh", label: "Chinese", native: "中文" },
  { code: "ja", label: "Japanese", native: "日本語" },
  { code: "ko", label: "Korean", native: "한국어" },
  { code: "it", label: "Italian", native: "Italiano" },
];

export type TranslationKeys = {
  // Nav & Shell
  today: string;
  discover: string;
  saved: string;
  community: string;
  you: string;
  settings: string;
  account: string;
  dailyWellness: string;
  yourRhythm: string;
  startToday: string;
  onDevicePrivate: string;
  darkMode: string;
  lightMode: string;
  expressionCheck: string;
  yourCheckIn: string;
  accountData: string;
  activeSession: string;
  dayStreakShort: string;
  // Today
  dailySanctuary: string;
  eveningUnwind: string;
  steadySteps: string;
  aLittleMore: string;
  meetYourself: string;
  browseAll8: string;
  dailyCheckIn: string;
  candlelitCheckIn: string;
  innerWeather: string;
  thanksCheckIn: string;
  startPrivateScan: string;
  checkInAgain: string;
  checkInSelfie: string;
  chooseMood: string;
  zeroUploads: string;
  quickMoodPulse: string;
  tapWhereYouAre: string;
  weeklyRhythm: string;
  activeResets: string;
  smallThings: string;
  seeAll: string;
  findSoundtrack: string;
  chooseMoodMusicDesc: string;
  chooseMoodMusicBtn: string;
  communitySpotTitle: string;
  communitySpotBody: string;
  exploreCommunity: string;
  // Moods
  moodHappy: string;
  moodCalm: string;
  moodLow: string;
  moodTense: string;
  moodRestless: string;
  // Discover & Saved
  eightExperiences: string;
  findNextReset: string;
  discoverDesc: string;
  catAll: string;
  catMove: string;
  catUnwind: string;
  catCreate: string;
  catConnect: string;
  openInteractive: string;
  keepGoodClose: string;
  yourCollection: string;
  savedSub: string;
  nothingSaved: string;
  nothingSavedDesc: string;
  exploreActivities: string;
  // Streak & Weekdays
  startYourStreak: string;
  dayStreakExcl: string;
  weekdays: [string, string, string, string, string, string, string];
  // You
  yourSpace: string;
  smallSteps: string;
  dayStreak: string;
  momentsDone: string;
  localLogs: string;
  localLogsEmpty: string;
  needSomeone: string;
  needSomeoneBody: string;
  helplineTitle: string;
  helplineDetail: string;
  callHelpline: string;
  teleManasWeb: string;
  campusTitle: string;
  campusDetail: string;
  openSettingsPrivacy: string;
  // Community
  moxieCommunity: string;
  groundedCompany: string;
  communityDesc: string;
  signInJoinTitle: string;
  signInJoinBody: string;
  signInCreateBtn: string;
  companion: string;
  circles: string;
  rooms: string;
  peers: string;
  inbox: string;
  helloPrefix: string;
  browseCircles: string;
  faqSearch: string;
  allMoods: string;
  sendMessage: string;
  companionSub: string;
  companionPlaceholder: string;
  companionDisclaimer: string;
  thinking: string;
  allCaughtUp: string;
  alertsMuted: string;
  alertsActive: string;
  manageInSettings: string;
  // Settings & Lock
  preferences: string;
  experience: string;
  supportLegal: string;
  theme: string;
  language: string;
  notifications: string;
  haptics: string;
  security: string;
  privacy: string;
  support: string;
  about: string;
  alertsOffDesc: string;
  alertsOnDesc: string;
  hapticsOnDesc: string;
  hapticsOffDesc: string;
  mobileOnly: string;
  appLockTitle: string;
  appLockOnDesc: string;
  appLockOffDesc: string;
  changePin: string;
  privacyDesc: string;
  supportDesc: string;
  aboutDesc: string;
  signInCreateShort: string;
  syncDesc: string;
  moxieLocked: string;
  enterPasscode: string;
  incorrectPasscode: string;
  // Account
  manageAccount: string;
  signIn: string;
  signOut: string;
};

const BASE_EN: TranslationKeys = {
  today: "Today", discover: "Discover", saved: "Saved", community: "Community", you: "You",
  settings: "Settings", account: "Account",
  dailyWellness: "Daylight & night wellness", yourRhythm: "YOUR RHYTHM", startToday: "Start today",
  onDevicePrivate: "On-device ML · Private", darkMode: "Dark mode", lightMode: "Light mode",
  expressionCheck: "EXPRESSION CHECK", yourCheckIn: "YOUR CHECK-IN", accountData: "ACCOUNT & DATA",
  activeSession: "ACTIVE SESSION", dayStreakShort: "d streak",
  dailySanctuary: "DAILY SANCTUARY", eveningUnwind: "EVENING UNWIND",
  steadySteps: "Steady steps.", aLittleMore: "A little more",
  meetYourself: "Meet yourself where you are today.", browseAll8: "Browse all 8 activities",
  dailyCheckIn: "DAILY CHECK-IN", candlelitCheckIn: "CANDLELIT CHECK-IN",
  innerWeather: "How’s your inner weather?", thanksCheckIn: "Thanks for checking in.",
  startPrivateScan: "Start with a private on-device scan or tap a mood to explore guided, active resets.",
  checkInAgain: "Check in again", checkInSelfie: "Check in with a selfie", chooseMood: "Or choose your mood",
  zeroUploads: "On-device expression model · Zero uploads",
  quickMoodPulse: "QUICK MOOD PULSE", tapWhereYouAre: "Tap where you are",
  weeklyRhythm: "WEEKLY RHYTHM", activeResets: "ACTIVELY MONITORED RESETS",
  smallThings: "Small things, steady feelings", seeAll: "See all",
  findSoundtrack: "Find your soundtrack.",
  chooseMoodMusicDesc: "Choose how you feel to explore curated Spotify directions and optional live tracks.",
  chooseMoodMusicBtn: "Choose a mood for music",
  communitySpotTitle: "Circles, rooms & real company.",
  communitySpotBody: "Read reusable Guidance Cards from verified Guides, auto-match into a mood room, or chat 1-on-1 with a friend.",
  exploreCommunity: "Explore Community",
  moodHappy: "Happy", moodCalm: "Calm", moodLow: "Low", moodTense: "Tense", moodRestless: "Restless",
  eightExperiences: "8 ACTIVE INTERACTIVE EXPERIENCES", findNextReset: "Find your next",
  discoverDesc: "Walk tracker, touch-synced breathing, doodle canvas, active music listening, motion stretches, hello notes, grounding log, and 25-word journal.",
  catAll: "All", catMove: "Move", catUnwind: "Unwind", catCreate: "Create", catConnect: "Connect",
  openInteractive: "Open interactive", keepGoodClose: "KEEP THE GOOD ONES CLOSE",
  yourCollection: "Your collection.", savedSub: "Saved activities, ready whenever you need them.",
  nothingSaved: "Nothing saved yet.",
  nothingSavedDesc: "Tap the bookmark beside any activity to keep your favorite resets right here.",
  exploreActivities: "Explore activities",
  startYourStreak: "Start your streak", dayStreakExcl: "day streak!",
  weekdays: ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"],
  yourSpace: "YOUR SPACE", smallSteps: "Small steps count.", dayStreak: "day streak",
  momentsDone: "moments completed", localLogs: "Local Journal & Activity Logs",
  localLogsEmpty: "Complete any active check-in (walk, doodle, grounding log, or 25-word journal) to see your private on-device history here.",
  needSomeone: "Need someone to talk to?",
  needSomeoneBody: "Moxie offers everyday self-care, not crisis support. If things feel heavy, reaching out to a person can help.",
  helplineTitle: "Tele-MANAS (24×7 India Helpline)",
  helplineDetail: "Free, confidential mental health support — call 14416 or 1-800-891-4416.",
  callHelpline: "Call 14416", teleManasWeb: "Tele-MANAS web",
  campusTitle: "Campus Counseling Center",
  campusDetail: "Check your student portal or wellness office to book a private session on campus.",
  openSettingsPrivacy: "Open Settings & Privacy",
  moxieCommunity: "MOXIE COMMUNITY", groundedCompany: "Grounded company, at your pace.",
  communityDesc: "Join verified Guide Circles, search shared FAQs, drop into mood rooms, or connect 1-on-1.",
  signInJoinTitle: "Sign in to join Community",
  signInJoinBody: "Create an account with email or mobile number, verify your identity, or apply to become a verified Guide.",
  signInCreateBtn: "Sign in or Create Account",
  companion: "Companion", circles: "Circles", rooms: "Rooms", peers: "Peers", inbox: "Inbox",
  helloPrefix: "Hello", browseCircles: "Browse Circles", faqSearch: "FAQ & Search",
  allMoods: "All moods", sendMessage: "Send message",
  companionSub: "Built-in wellness assistant · not a human therapist",
  companionPlaceholder: "Tell Moxie Companion what's on your mind…",
  companionDisclaimer: "For crisis support in India call Tele-MANAS 14416 (24×7, free). Conversations are not saved to your public profile.",
  thinking: "Thinking…", allCaughtUp: "All caught up",
  alertsMuted: "Alerts muted", alertsActive: "Alerts active",
  manageInSettings: "Manage notification sound in Settings",
  preferences: "PREFERENCES", experience: "EXPERIENCE", supportLegal: "SUPPORT & LEGAL",
  theme: "Appearance", language: "Language", notifications: "Notifications",
  haptics: "Haptics", security: "Security & App Lock", privacy: "Privacy Policy",
  support: "Help & Support", about: "About Moxie",
  alertsOffDesc: "Silenced across app & community",
  alertsOnDesc: "Active for Circle joins, Rooms & replies",
  hapticsOnDesc: "Gentle touch feedback enabled",
  hapticsOffDesc: "Vibration & touch feedback off",
  mobileOnly: "Available on mobile app",
  appLockTitle: "App Lock (4-digit passcode)",
  appLockOnDesc: "Locks on cold start & background resume",
  appLockOffDesc: "Require passcode when opening Moxie",
  changePin: "Change 4-digit passcode",
  privacyDesc: "On-device ML, local data reset & account policy",
  supportDesc: "Contact support or check your ticket replies",
  aboutDesc: "Moxie v1.4.0 · Self-care, Circles & E2EE peer chat",
  signInCreateShort: "Sign in or create account",
  syncDesc: "Sync Circles, Rooms, Inbox & encrypted peer chats",
  moxieLocked: "Moxie is locked", enterPasscode: "Enter your 4-digit passcode",
  incorrectPasscode: "Incorrect passcode.",
  manageAccount: "Manage your account.", signIn: "Sign in", signOut: "Sign out",
};

const DICTS: Record<LangCode, TranslationKeys> = {
  en: BASE_EN,
  hi: {
    ...BASE_EN,
    today: "आज", discover: "खोजें", saved: "सहेजे गए", community: "समुदाय", you: "आप",
    settings: "सेटिंग्स", account: "खाता",
    dailyWellness: "दिन और रात की सेहत", yourRhythm: "आपकी लय", startToday: "आज शुरू करें",
    onDevicePrivate: "ऑन-डिवाइस ML · निजी", darkMode: "डार्क मोड", lightMode: "लाइट मोड",
    expressionCheck: "भाव जांच", yourCheckIn: "आपका चेक-इन", accountData: "खाता और डेटा",
    activeSession: "सक्रिय सत्र", dayStreakShort: " दिन स्ट्रीक",
    dailySanctuary: "दैनिक शांति स्थल", eveningUnwind: "शाम का आराम",
    steadySteps: "सधे हुए कदम।", aLittleMore: "थोड़ा और",
    meetYourself: "आज आप जहां हैं, खुद से मिलें।", browseAll8: "सभी 8 गतिविधियां देखें",
    dailyCheckIn: "दैनिक चेक-इन", candlelitCheckIn: "शांतिपूर्ण चेक-इन",
    innerWeather: "आज आपका मन कैसा है?", thanksCheckIn: "चेक-इन करने के लिए धन्यवाद।",
    startPrivateScan: "निजी ऑन-डिवाइस स्कैन से शुरू करें या निर्देशित अभ्यास के लिए मूड चुनें।",
    checkInAgain: "फिर से चेक-इन करें", checkInSelfie: "सेल्फी से जांचें", chooseMood: "या अपना मूड चुनें",
    zeroUploads: "ऑन-डिवाइस भाव मॉडल · कोई अपलोड नहीं",
    quickMoodPulse: "त्वरित मूड पल्स", tapWhereYouAre: "अभी जैसा महसूस हो चुनें",
    weeklyRhythm: "साप्ताहिक लय", activeResets: "सक्रिय अभ्यास",
    smallThings: "छोटी बातें, शांत मन", seeAll: "सभी देखें",
    findSoundtrack: "अपना संगीत खोजें।",
    chooseMoodMusicDesc: "चुने हुए Spotify प्लेलिस्ट और ध्वनियां पाने के लिए मूड चुनें।",
    chooseMoodMusicBtn: "संगीत के लिए मूड चुनें",
    communitySpotTitle: "सर्कल, रूम्स और सच्चा साथ।",
    communitySpotBody: "सत्यापित गाइड के कार्ड पढ़ें, मूड रूम से जुड़ें या 1-ऑन-1 चैट करें।",
    exploreCommunity: "समुदाय देखें",
    moodHappy: "खुश", moodCalm: "शांत", moodLow: "उदास", moodTense: "तनाव", moodRestless: "बेचैन",
    eightExperiences: "8 सक्रिय इंटरैक्टिव अभ्यास", findNextReset: "खोजें अपना अगला",
    discoverDesc: "वॉक ट्रैकर, ब्रीदिंग, डूडल, संगीत, स्ट्रेचिंग, हेलो नोट, ग्राउंडिंग लॉग और जर्नल।",
    catAll: "सभी", catMove: "चलें", catUnwind: "आराम", catCreate: "रचना", catConnect: "जुड़ें",
    openInteractive: "अभ्यास खोलें", keepGoodClose: "पसंदीदा पास रखें",
    yourCollection: "आपका संग्रह।", savedSub: "जब भी जरूरत हो, सहेजी गई गतिविधियां तैयार हैं।",
    nothingSaved: "अभी कुछ सहेजा नहीं गया।",
    nothingSavedDesc: "किसी भी गतिविधि के बुकमार्क पर टैप करके उसे यहां सहेजें।",
    exploreActivities: "गतिविधियां देखें",
    startYourStreak: "अपनी स्ट्रीक शुरू करें", dayStreakExcl: "दिन की स्ट्रीक!",
    weekdays: ["र", "सो", "मं", "बु", "गु", "शु", "श"],
    yourSpace: "आपकी जगह", smallSteps: "छोटे कदम मायने रखते हैं।", dayStreak: "दिन की स्ट्रीक",
    momentsDone: "पूरे किए पल", localLogs: "स्थानीय जर्नल और गतिविधि लॉग",
    localLogsEmpty: "अपना निजी इतिहास देखने के लिए कोई भी चेक-इन पूरा करें।",
    needSomeone: "क्या किसी से बात करनी है?",
    needSomeoneBody: "Moxie रोजमर्रा की देखभाल के लिए है, आपातकालीन सहायता नहीं। भारी लगे तो किसी से बात करें।",
    helplineTitle: "Tele-MANAS (24×7 भारत हेल्पलाइन)",
    helplineDetail: "मुफ्त और गोपनीय मानसिक स्वास्थ्य सहायता — 14416 या 1-800-891-4416 पर कॉल करें।",
    callHelpline: "14416 पर कॉल करें", teleManasWeb: "Tele-MANAS वेबसाइट",
    campusTitle: "कैंपस काउंसलिंग सेंटर",
    campusDetail: "निजी सत्र बुक करने के लिए अपने छात्र पोर्टल या वेलनेस कार्यालय से संपर्क करें।",
    openSettingsPrivacy: "सेटिंग्स और गोपनीयता खोलें",
    moxieCommunity: "MOXIE समुदाय", groundedCompany: "अपनी गति से सच्चा साथ।",
    communityDesc: "सत्यापित गाइड सर्कल, FAQ खोज, मूड रूम्स या 1-ऑन-1 चैट से जुड़ें।",
    signInJoinTitle: "समुदाय से जुड़ने के लिए साइन इन करें",
    signInJoinBody: "ईमेल या मोबाइल नंबर से खाता बनाएं या सत्यापित गाइड बनने के लिए आवेदन करें।",
    signInCreateBtn: "साइन इन या खाता बनाएं",
    companion: "साथी AI", circles: "सर्कल", rooms: "रूम्स", peers: "साथी", inbox: "इनबॉक्स",
    helloPrefix: "नमस्ते", browseCircles: "सर्कल देखें", faqSearch: "FAQ और खोज",
    allMoods: "सभी मूड", sendMessage: "संदेश भेजें",
    companionSub: "इन-बिल्ट वेलनेस सहायक · मानव थेरेपिस्ट नहीं",
    companionPlaceholder: "अपने मन की बात Moxie साथी से कहें…",
    companionDisclaimer: "संकट सहायता हेतु 14416 (Tele-MANAS, 24×7 मुफ्त) पर कॉल करें।",
    thinking: "सोच रहा हूँ…", allCaughtUp: "सब पढ़ लिया गया",
    alertsMuted: "अलर्ट म्यूट हैं", alertsActive: "अलर्ट चालू हैं",
    manageInSettings: "सेटिंग्स में सूचना ध्वनि प्रबंधित करें",
    preferences: "प्राथमिकताएं", experience: "अनुभव", supportLegal: "सहायता और नीति",
    theme: "थीम", language: "भाषा", notifications: "सूचनाएं",
    haptics: "हैप्टिक्स", security: "सुरक्षा और ऐप लॉक", privacy: "गोपनीयता नीति",
    support: "सहायता और समर्थन", about: "Moxie के बारे में",
    alertsOffDesc: "ऐप और समुदाय में म्यूट", alertsOnDesc: "सर्कल, रूम्स और उत्तर के लिए चालू",
    hapticsOnDesc: "हल्का स्पर्श फीडबैक चालू", hapticsOffDesc: "वाइब्रेशन बंद",
    mobileOnly: "मोबाइल ऐप पर उपलब्ध",
    appLockTitle: "ऐप लॉक (4-अंक पासकोड)",
    appLockOnDesc: "ऐप खोलने पर लॉक होगा", appLockOffDesc: "Moxie खोलने के लिए पासकोड मांगें",
    changePin: "पासकोड बदलें", privacyDesc: "ऑन-डिवाइस ML, डेटा रीसेट और नीति",
    supportDesc: "सहायता से संपर्क करें या उत्तर देखें", aboutDesc: "Moxie v1.4.0 · सर्कल और निजी चैट",
    signInCreateShort: "साइन इन या खाता बनाएं", syncDesc: "सर्कल, रूम्स और चैट सिंक करें",
    moxieLocked: "Moxie लॉक है", enterPasscode: "अपना 4-अंकों का पासकोड दर्ज करें",
    incorrectPasscode: "गलत पासकोड।", manageAccount: "अपना खाता प्रबंधित करें।",
    signIn: "साइन इन", signOut: "साइन आउट",
  },
  es: {
    ...BASE_EN,
    today: "Hoy", discover: "Explorar", saved: "Guardados", community: "Comunidad", you: "Tú",
    settings: "Ajustes", account: "Cuenta", dailyWellness: "Bienestar día y noche",
    yourRhythm: "TU RITMO", startToday: "Empieza hoy", onDevicePrivate: "ML local · Privado",
    darkMode: "Modo oscuro", lightMode: "Modo claro", dailySanctuary: "REFUGIO DIARIO",
    eveningUnwind: "PAUSA NOCTURNA", steadySteps: "Pasos firmes.", aLittleMore: "Un poco más de",
    meetYourself: "Acompáñate tal como estás hoy.", browseAll8: "Ver las 8 actividades",
    innerWeather: "¿Cómo está tu clima interior?", checkInSelfie: "Check-in con selfie",
    chooseMood: "O elige tu ánimo", quickMoodPulse: "PULSO RÁPIDO", tapWhereYouAre: "Toca cómo te sientes",
    weeklyRhythm: "RITMO SEMANAL", activeResets: "PAUSAS ACTIVAS", smallThings: "Pequeños pasos, mente calma",
    seeAll: "Ver todo", findSoundtrack: "Encuentra tu música.", exploreCommunity: "Explorar Comunidad",
    moodHappy: "Feliz", moodCalm: "Calma", moodLow: "Bajo", moodTense: "Tenso", moodRestless: "Inquieto",
    catAll: "Todo", catMove: "Mover", catUnwind: "Calma", catCreate: "Crear", catConnect: "Conectar",
    yourCollection: "Tu colección.", nothingSaved: "Aún no hay guardados.",
    startYourStreak: "Empieza tu racha", dayStreakExcl: "¡días seguidos!",
    weekdays: ["Do", "Lu", "Ma", "Mi", "Ju", "Vi", "Sá"],
    yourSpace: "TU ESPACIO", smallSteps: "Los pequeños pasos cuentan.", dayStreak: "días seguidos",
    momentsDone: "momentos hechos", localLogs: "Diario y registros locales",
    localLogsEmpty: "Completa una actividad para ver tu historial privado aquí.",
    needSomeone: "¿Necesitas hablar con alguien?",
    needSomeoneBody: "Moxie ofrece autocuidado diario, no atención de crisis.",
    openSettingsPrivacy: "Abrir Ajustes y Privacidad",
    companion: "Asistente", circles: "Círculos", rooms: "Salas", peers: "Pares", inbox: "Buzón",
    helloPrefix: "Hola", browseCircles: "Ver Círculos", faqSearch: "FAQ y Búsqueda",
    allMoods: "Todos", sendMessage: "Enviar", thinking: "Pensando…",
    preferences: "PREFERENCIAS", experience: "EXPERIENCIA", supportLegal: "SOPORTE Y LEGAL",
    theme: "Apariencia", language: "Idioma", notifications: "Notificaciones",
    haptics: "Hápticos", security: "Seguridad", privacy: "Privacidad", support: "Ayuda", about: "Acerca de",
    moxieLocked: "Moxie está bloqueado", enterPasscode: "Ingresa tu código de 4 dígitos",
    incorrectPasscode: "Código incorrecto.", manageAccount: "Gestiona tu cuenta.",
    signIn: "Entrar", signOut: "Salir",
  },
  fr: {
    ...BASE_EN,
    today: "Aujourd'hui", discover: "Découvrir", saved: "Favoris", community: "Communauté", you: "Vous",
    settings: "Réglages", account: "Compte", dailyWellness: "Bien-être jour et nuit",
    yourRhythm: "VOTRE RYTHME", startToday: "Commencer", onDevicePrivate: "IA locale · Privée",
    darkMode: "Mode sombre", lightMode: "Mode clair", steadySteps: "Pas sereins.",
    aLittleMore: "Un peu plus de", innerWeather: "Quel est votre climat intérieur ?",
    checkInSelfie: "Scanner en selfie", chooseMood: "Ou choisir votre humeur",
    quickMoodPulse: "POULS RAPIDE", tapWhereYouAre: "Touchez votre humeur",
    weeklyRhythm: "RYTHME HEBDO", seeAll: "Tout voir", exploreCommunity: "Explorer la Communauté",
    moodHappy: "Joyeux", moodCalm: "Calme", moodLow: "Bas", moodTense: "Tendu", moodRestless: "Agité",
    catAll: "Tout", catMove: "Bouger", catUnwind: "Détente", catCreate: "Créer", catConnect: "Lien",
    yourCollection: "Votre collection.", startYourStreak: "Lancez votre série", dayStreakExcl: "jours !",
    weekdays: ["Di", "Lu", "Ma", "Me", "Je", "Ve", "Sa"],
    yourSpace: "VOTRE ESPACE", smallSteps: "Chaque petit pas compte.", dayStreak: "jours de série",
    momentsDone: "moments faits", localLogs: "Journal et activités locaux",
    needSomeone: "Besoin de parler à quelqu'un ?", openSettingsPrivacy: "Ouvrir Réglages & Confidentialité",
    companion: "Compagnon", circles: "Cercles", rooms: "Salons", peers: "Pairs", inbox: "Boîte",
    helloPrefix: "Bonjour", browseCircles: "Voir les Cercles", faqSearch: "FAQ & Recherche",
    sendMessage: "Envoyer", thinking: "Réflexion…",
    preferences: "PRÉFÉRENCES", experience: "EXPÉRIENCE", supportLegal: "AIDE & LÉGAL",
    theme: "Apparence", language: "Langue", notifications: "Notifications",
    haptics: "Haptique", security: "Sécurité", privacy: "Confidentialité", support: "Aide", about: "À propos",
    moxieLocked: "Moxie est verrouillé", enterPasscode: "Entrez votre code à 4 chiffres",
    incorrectPasscode: "Code incorrect.", manageAccount: "Gérer votre compte.",
    signIn: "Connexion", signOut: "Déconnexion",
  },
  de: {
    ...BASE_EN,
    today: "Heute", discover: "Entdecken", saved: "Gespeichert", community: "Community", you: "Du",
    settings: "Einstellungen", account: "Konto", dailyWellness: "Wohlbefinden Tag & Nacht",
    yourRhythm: "DEIN RHYTHMUS", startToday: "Heute starten", onDevicePrivate: "Lokal · Privat",
    darkMode: "Dunkel", lightMode: "Hell", steadySteps: "Ruhige Schritte.",
    aLittleMore: "Etwas mehr", innerWeather: "Wie ist dein inneres Wetter?",
    checkInSelfie: "Selfie-Check-in", chooseMood: "Stimmung wählen",
    quickMoodPulse: "SCHNELLE STIMMUNG", tapWhereYouAre: "Tippe, wie du dich fühlst",
    weeklyRhythm: "WOCHENRHYTHMUS", seeAll: "Alle ansehen", exploreCommunity: "Community öffnen",
    moodHappy: "Froh", moodCalm: "Ruhig", moodLow: "Tief", moodTense: "Angespannt", moodRestless: "Unruhig",
    catAll: "Alle", catMove: "Bewegen", catUnwind: "Ruhe", catCreate: "Kreativ", catConnect: "Kontakt",
    yourCollection: "Deine Sammlung.", startYourStreak: "Starte deine Serie", dayStreakExcl: "Tage Serie!",
    weekdays: ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"],
    yourSpace: "DEIN BEREICH", smallSteps: "Kleine Schritte zählen.", dayStreak: "Tage Serie",
    momentsDone: "Momente geschafft", localLogs: "Lokales Journal & Verlauf",
    needSomeone: "Brauchst du jemanden zum Reden?", openSettingsPrivacy: "Einstellungen & Datenschutz",
    companion: "Begleiter", circles: "Kreise", rooms: "Räume", peers: "Peers", inbox: "Postfach",
    helloPrefix: "Hallo", browseCircles: "Kreise ansehen", faqSearch: "FAQ & Suche",
    sendMessage: "Senden", thinking: "Denkt nach…",
    preferences: "EINSTELLUNGEN", experience: "ERLEBNIS", supportLegal: "HILFE & RECHT",
    theme: "Design", language: "Sprache", notifications: "Mitteilungen",
    haptics: "Haptik", security: "Sicherheit", privacy: "Datenschutz", support: "Hilfe", about: "Über Moxie",
    moxieLocked: "Moxie ist gesperrt", enterPasscode: "4-stelligen Code eingeben",
    incorrectPasscode: "Falscher Code.", manageAccount: "Konto verwalten.",
    signIn: "Anmelden", signOut: "Abmelden",
  },
  pt: {
    ...BASE_EN,
    today: "Hoje", discover: "Descobrir", saved: "Salvos", community: "Comunidade", you: "Você",
    settings: "Ajustes", account: "Conta", dailyWellness: "Bem-estar dia e noite",
    yourRhythm: "SEU RITMO", startToday: "Comece hoje", onDevicePrivate: "IA local · Privada",
    darkMode: "Modo escuro", lightMode: "Modo claro", steadySteps: "Passos firmes.",
    checkInSelfie: "Check-in selfie", chooseMood: "Escolha seu humor",
    quickMoodPulse: "HUMOR RÁPIDO", weeklyRhythm: "RITMO SEMANAL",
    moodHappy: "Feliz", moodCalm: "Calmo", moodLow: "Baixo", moodTense: "Tenso", moodRestless: "Inquieto",
    weekdays: ["Do", "Se", "Te", "Qu", "Qu", "Se", "Sá"],
    yourSpace: "SEU ESPAÇO", smallSteps: "Pequenos passos contam.", dayStreak: "dias seguidos",
    momentsDone: "momentos feitos", localLogs: "Diário e registros locais",
    needSomeone: "Precisa conversar com alguém?", openSettingsPrivacy: "Abrir Ajustes e Privacidade",
    companion: "Companhia", circles: "Círculos", rooms: "Salas", peers: "Pares", inbox: "Caixa",
    helloPrefix: "Olá", sendMessage: "Enviar", thinking: "Pensando…",
    theme: "Aparência", language: "Idioma", notifications: "Notificações",
    haptics: "Vibração", security: "Segurança", privacy: "Privacidade", support: "Ajuda", about: "Sobre",
    moxieLocked: "Moxie está bloqueado", enterPasscode: "Digite sua senha de 4 dígitos",
    incorrectPasscode: "Senha incorreta.", signIn: "Entrar", signOut: "Sair",
  },
  bn: {
    ...BASE_EN,
    today: "আজ", discover: "খুঁজুন", saved: "সংরক্ষিত", community: "কমিউনিটি", you: "আপনি",
    settings: "সেটিংস", account: "অ্যাকাউন্ট", darkMode: "ডার্ক মোড", lightMode: "লাইট মোড",
    yourRhythm: "আপনার ছন্দ", startToday: "আজ শুরু করুন", onDevicePrivate: "অন-ডিভাইস · ব্যক্তিগত",
    checkInSelfie: "সেলফি চেক-ইন", chooseMood: "মুড বেছে নিন",
    moodHappy: "খুশি", moodCalm: "শান্ত", moodLow: "মন খারাপ", moodTense: "চাপে", moodRestless: "অস্থির",
    weekdays: ["র", "সো", "ম", "বু", "বৃ", "শু", "শ"],
    yourSpace: "আপনার জায়গা", smallSteps: "ছোট পদক্ষেপ গুরুত্বপূর্ণ।", dayStreak: "দিনের স্ট্রিক",
    momentsDone: "সম্পন্ন মুহূর্ত", localLogs: "স্থানীয় জার্নাল ও লগ",
    needSomeone: "কারও সাথে কথা বলা দরকার?", openSettingsPrivacy: "সেটিংস ও গোপনীয়তা",
    companion: "সঙ্গী", circles: "সার্কেল", rooms: "রুম", peers: "বন্ধু", inbox: "ইনবক্স",
    helloPrefix: "হ্যালো", sendMessage: "পাঠান", thinking: "ভাবছি…",
    theme: "থিম", language: "ভাষা", notifications: "বিজ্ঞপ্তি",
    haptics: "হ্যাপটিক্স", security: "সুরক্ষা", privacy: "গোপনীয়তা", support: "সহায়তা", about: "সম্পর্কে",
    moxieLocked: "Moxie লক করা আছে", enterPasscode: "৪-সংখ্যার পাসকোড দিন",
  },
  mr: {
    ...BASE_EN,
    today: "आज", discover: "शोधा", saved: "जतन", community: "समुदाय", you: "तुम्ही",
    settings: "सेटिंग्ज", account: "खाते", darkMode: "डार्क मोड", lightMode: "लाइट मोड",
    yourRhythm: "तुमची लय", startToday: "आज सुरू करा", onDevicePrivate: "ऑन-डिव्हाइस · खाजगी",
    checkInSelfie: "सेल्फी चेक-इन", chooseMood: "मूड निवडा",
    moodHappy: "आनंदी", moodCalm: "शांत", moodLow: "उदास", moodTense: "तणाव", moodRestless: "अस्वस्थ",
    weekdays: ["र", "सो", "मं", "बु", "गु", "शु", "श"],
    yourSpace: "तुमची जागा", smallSteps: "छोटी पावले महत्त्वाची.", dayStreak: "दिवसांची स्ट्रीक",
    momentsDone: "पूर्ण क्षण", localLogs: "स्थानिक जर्नल व नोंदी",
    needSomeone: "कोणाशी बोलायचे आहे का?", openSettingsPrivacy: "सेटिंग्ज व गोपनीयता",
    companion: "मदतनीस", circles: "सर्कल", rooms: "रूम्स", peers: "मित्र", inbox: "इनबॉक्स",
    helloPrefix: "नमस्कार", sendMessage: "पाठवा", thinking: "विचार करत आहे…",
    theme: "थीम", language: "भाषा", notifications: "सूचना",
    haptics: "हॅप्टिक्स", security: "सुरक्षा", privacy: "गोपनीयता", support: "मदत", about: "माहिती",
    moxieLocked: "Moxie लॉक आहे", enterPasscode: "4-अंकी पासकोड टाका",
  },
  ta: {
    ...BASE_EN,
    today: "இன்று", discover: "அறிக", saved: "சேமிப்பு", community: "சமூகம்", you: "நீங்கள்",
    settings: "அமைப்புகள்", account: "கணக்கு", darkMode: "இருண்ட", lightMode: "ஒளி",
    yourRhythm: "உங்கள் தாளம்", startToday: "இன்று தொடங்குங்கள்", onDevicePrivate: "தனிப்பட்டது",
    checkInSelfie: "செல்பி சரிபார்ப்பு", chooseMood: "மனநிலையைத் தேர்வு செய்",
    moodHappy: "மகிழ்ச்சி", moodCalm: "அமைதி", moodLow: "சோர்வு", moodTense: "பதற்றம்", moodRestless: "அமைதியற்ற",
    weekdays: ["ஞா", "தி", "செ", "பு", "வி", "வெ", "ச"],
    yourSpace: "உங்கள் இடம்", smallSteps: "சிறிய படிகளும் முக்கியம்.", dayStreak: "நாள் தொடர்",
    momentsDone: "முடித்த தருணங்கள்", localLogs: "உள்ளூர் குறிப்புகள்",
    needSomeone: "யாரிடமாவது பேச வேண்டுமா?", openSettingsPrivacy: "அமைப்புகள் & தனியுரிமை",
    companion: "துணை", circles: "வட்டம்", rooms: "அறைகள்", peers: "நண்பர்கள்", inbox: "இன்பாக்ஸ்",
    helloPrefix: "வணக்கம்", sendMessage: "அனுப்பு", thinking: "சிந்திக்கிறது…",
    theme: "தீம்", language: "மொழி", notifications: "அறிவிப்பு",
    haptics: "ஹாப்டிக்ஸ்", security: "பாதுகாப்பு", privacy: "தனியுரிமை", support: "உதவி", about: "பற்றி",
    moxieLocked: "Moxie பூட்டப்பட்டுள்ளது", enterPasscode: "4-இலக்க கடவுச்சொல்",
  },
  te: {
    ...BASE_EN,
    today: "ఈరోజు", discover: "కనుగొను", saved: "సేవ్", community: "సమాజం", you: "మీరు",
    settings: "సెట్టింగులు", account: "ఖాతా", darkMode: "డార్క్", lightMode: "లైట్",
    yourRhythm: "మీ లయ", startToday: "ఈరోజు ప్రారంభించండి", onDevicePrivate: "ప్రైవేట్ ML",
    checkInSelfie: "సెల్ఫీ చెక్-ఇన్", chooseMood: "మూడ్ ఎంచుకోండి",
    moodHappy: "సంతోషం", moodCalm: "ప్రశాంతం", moodLow: "బాధ", moodTense: "ఒత్తిడి", moodRestless: "ఆందోళన",
    weekdays: ["ఆ", "సో", "మ", "బు", "గు", "శు", "శ"],
    yourSpace: "మీ స్థలం", smallSteps: "చిన్న అడుగులు ముఖ్యం.", dayStreak: "రోజుల స్ట్రీక్",
    momentsDone: "పూర్తయినవి", localLogs: "స్థానిక జర్నల్ & లాగ్స్",
    needSomeone: "ఎవరితోనైనా మాట్లాడాలా?", openSettingsPrivacy: "సెట్టింగులు & గోప్యత",
    companion: "నేస్తం", circles: "సర్కిల్స్", rooms: "రూమ్స్", peers: "మిత్రులు", inbox: "ఇన్‌బాక్స్",
    helloPrefix: "నమస్కారం", sendMessage: "పంపు", thinking: "ఆలోచిస్తోంది…",
    theme: "థీమ్", language: "భాష", notifications: "నోటిఫికేషన్లు",
    haptics: "హాప్టిక్స్", security: "భద్రత", privacy: "గోప్యత", support: "సహాయం", about: "గురించి",
    moxieLocked: "Moxie లాక్ చేయబడింది", enterPasscode: "4 అంకెల పిన్ ఇవ్వండి",
  },
  ar: {
    ...BASE_EN,
    today: "اليوم", discover: "اكتشف", saved: "المحفوظ", community: "المجتمع", you: "أنت",
    settings: "الإعدادات", account: "الحساب", darkMode: "داكن", lightMode: "فاتح",
    yourRhythm: "إيقاعك", startToday: "ابدأ اليوم", onDevicePrivate: "خاص على الجهاز",
    checkInSelfie: "فحص سيلفي", chooseMood: "اختر مزاجك",
    moodHappy: "سعيد", moodCalm: "هادئ", moodLow: "منخفض", moodTense: "متوتر", moodRestless: "قلق",
    weekdays: ["ح", "ن", "ث", "ر", "خ", "ج", "س"],
    yourSpace: "مساحتك", smallSteps: "الخطوات الصغيرة مهمة.", dayStreak: "أيام متتالية",
    momentsDone: "لحظات مكتملة", localLogs: "السجل اليومي الخاص",
    needSomeone: "هل تحتاج للتحدث مع أحد؟", openSettingsPrivacy: "الإعدادات والخصوصية",
    companion: "الرفيق", circles: "دوائر", rooms: "غرف", peers: "أقران", inbox: "الوارد",
    helloPrefix: "مرحباً", sendMessage: "إرسال", thinking: "جارٍ التفكير…",
    theme: "المظهر", language: "اللغة", notifications: "الإشعارات",
    haptics: "الاهتزاز", security: "الأمان", privacy: "الخصوصية", support: "الدعم", about: "حول",
    moxieLocked: "Moxie مقفل", enterPasscode: "أدخل الرمز المكون من 4 أرقام",
    signIn: "دخول", signOut: "خروج",
  },
  zh: {
    ...BASE_EN,
    today: "今天", discover: "探索", saved: "收藏", community: "社区", you: "我",
    settings: "设置", account: "账户", dailyWellness: "昼夜身心护理",
    yourRhythm: "你的节奏", startToday: "今天开始", onDevicePrivate: "本地模型 · 私密",
    darkMode: "深色", lightMode: "浅色", steadySteps: "稳步前行。",
    checkInSelfie: "自拍情绪检测", chooseMood: "或选择心情",
    quickMoodPulse: "快速心情", weeklyRhythm: "每周节奏",
    moodHappy: "开心", moodCalm: "平静", moodLow: "低落", moodTense: "紧张", moodRestless: "焦躁",
    weekdays: ["日", "一", "二", "三", "四", "五", "六"],
    yourSpace: "你的空间", smallSteps: "每一小步都很重要。", dayStreak: "天连续",
    momentsDone: "已完成", localLogs: "本地日记与记录",
    needSomeone: "需要找人聊聊吗？", openSettingsPrivacy: "打开设置与隐私",
    companion: "伙伴", circles: "圈子", rooms: "房间", peers: "同行", inbox: "收件箱",
    helloPrefix: "你好", sendMessage: "发送", thinking: "思考中…",
    theme: "外观", language: "语言", notifications: "通知",
    haptics: "触感", security: "安全锁", privacy: "隐私政策", support: "帮助", about: "关于",
    moxieLocked: "Moxie 已锁定", enterPasscode: "请输入 4 位密码",
    incorrectPasscode: "密码错误。", signIn: "登录", signOut: "退出",
  },
  ja: {
    ...BASE_EN,
    today: "今日", discover: "探す", saved: "保存", community: "コミュニティ", you: "あなた",
    settings: "設定", account: "アカウント", darkMode: "ダーク", lightMode: "ライト",
    yourRhythm: "リズム", startToday: "今日から始める", onDevicePrivate: "端末内 · 秘密",
    checkInSelfie: "セルフィー確認", chooseMood: "気分を選ぶ",
    moodHappy: "嬉しい", moodCalm: "穏やか", moodLow: "落ち込み", moodTense: "緊張", moodRestless: "落ち着かない",
    weekdays: ["日", "月", "火", "水", "木", "金", "土"],
    yourSpace: "あなたの記録", smallSteps: "小さな一歩が大切です。", dayStreak: "日連続",
    momentsDone: "完了した数", localLogs: "ローカル日記・記録",
    needSomeone: "誰かと話したいですか？", openSettingsPrivacy: "設定とプライバシーを開く",
    companion: "コンパニオン", circles: "サークル", rooms: "ルーム", peers: "ピア", inbox: "受信箱",
    helloPrefix: "こんにちは", sendMessage: "送信", thinking: "考え中…",
    theme: "外観", language: "言語", notifications: "通知",
    haptics: "触覚", security: "ロック", privacy: "プライバシー", support: "サポート", about: "概要",
    moxieLocked: "Moxie はロック中", enterPasscode: "4桁のパスコードを入力",
    signIn: "ログイン", signOut: "ログアウト",
  },
  ko: {
    ...BASE_EN,
    today: "오늘", discover: "탐색", saved: "저장", community: "커뮤니티", you: "나",
    settings: "설정", account: "계정", darkMode: "다크", lightMode: "라이트",
    yourRhythm: "나의 리듬", startToday: "오늘 시작", onDevicePrivate: "기기 내 · 비공개",
    checkInSelfie: "셀카 체크인", chooseMood: "기분 선택",
    moodHappy: "행복", moodCalm: "차분", moodLow: "우울", moodTense: "긴장", moodRestless: "불안",
    weekdays: ["일", "월", "화", "수", "목", "금", "토"],
    yourSpace: "나의 공간", smallSteps: "작은 걸음이 소중해요.", dayStreak: "일 연속",
    momentsDone: "완료된 활동", localLogs: "로컬 일기 및 기록",
    needSomeone: "누군가와 대화하고 싶나요?", openSettingsPrivacy: "설정 및 개인정보 열기",
    companion: "도우미", circles: "서클", rooms: "룸", peers: "친구", inbox: "받은편지",
    helloPrefix: "안녕하세요", sendMessage: "전송", thinking: "생각 중…",
    theme: "테마", language: "언어", notifications: "알림",
    haptics: "햅틱", security: "보안", privacy: "개인정보", support: "지원", about: "정보",
    moxieLocked: "Moxie 잠금", enterPasscode: "4자리 비밀번호 입력",
    signIn: "로그인", signOut: "로그아웃",
  },
  it: {
    ...BASE_EN,
    today: "Oggi", discover: "Scopri", saved: "Salvati", community: "Community", you: "Tu",
    settings: "Impostazioni", account: "Account", darkMode: "Scuro", lightMode: "Chiaro",
    yourRhythm: "IL TUO RITMO", startToday: "Inizia oggi", onDevicePrivate: "Locale · Privato",
    checkInSelfie: "Check-in selfie", chooseMood: "Scegli l'umore",
    moodHappy: "Felice", moodCalm: "Calmo", moodLow: "Giù", moodTense: "Teso", moodRestless: "Agitato",
    weekdays: ["Do", "Lu", "Ma", "Me", "Gi", "Ve", "Sa"],
    yourSpace: "IL TUO SPAZIO", smallSteps: "I piccoli passi contano.", dayStreak: "giorni di fila",
    momentsDone: "momenti fatti", localLogs: "Diario e attività locali",
    needSomeone: "Hai bisogno di parlare con qualcuno?", openSettingsPrivacy: "Impostazioni e Privacy",
    companion: "Compagno", circles: "Cerchi", rooms: "Stanze", peers: "Pari", inbox: "Posta",
    helloPrefix: "Ciao", sendMessage: "Invia", thinking: "Sto pensando…",
    theme: "Aspetto", language: "Lingua", notifications: "Notifiche",
    haptics: "Tattile", security: "Sicurezza", privacy: "Privacy", support: "Aiuto", about: "Info",
    moxieLocked: "Moxie è bloccato", enterPasscode: "Inserisci il codice a 4 cifre",
    signIn: "Accedi", signOut: "Esci",
  },
};

const LANG_KEY = "moxie.lang.v1";

type I18nCtx = {
  lang: LangCode;
  t: TranslationKeys;
  setLang: (code: LangCode) => void;
};

const I18nContext = createContext<I18nCtx>({
  lang: "en",
  t: BASE_EN,
  setLang: () => {},
});

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<LangCode>("en");

  useEffect(() => {
    void AsyncStorage.getItem(LANG_KEY)
      .then((saved) => {
        if (saved && Object.hasOwn(DICTS, saved)) setLangState(saved as LangCode);
      })
      .catch(() => {});
  }, []);

  const setLang = (code: LangCode) => {
    setLangState(code);
    void AsyncStorage.setItem(LANG_KEY, code).catch(() => {});
  };

  const value = useMemo(
    () => ({ lang, t: DICTS[lang] ?? BASE_EN, setLang }),
    [lang],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  return useContext(I18nContext);
}
