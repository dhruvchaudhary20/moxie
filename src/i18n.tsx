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
  today: string;
  discover: string;
  saved: string;
  community: string;
  you: string;
  settings: string;
  account: string;
  theme: string;
  language: string;
  notifications: string;
  haptics: string;
  security: string;
  privacy: string;
  support: string;
  about: string;
  darkMode: string;
  lightMode: string;
  checkInSelfie: string;
  chooseMood: string;
  smallSteps: string;
  dayStreak: string;
  momentsDone: string;
  localLogs: string;
  needSomeone: string;
  companion: string;
  circles: string;
  rooms: string;
  peers: string;
  inbox: string;
  signIn: string;
  signOut: string;
};

const BASE_EN: TranslationKeys = {
  today: "Today",
  discover: "Discover",
  saved: "Saved",
  community: "Community",
  you: "You",
  settings: "Settings",
  account: "Account",
  theme: "Appearance",
  language: "Language",
  notifications: "Notifications",
  haptics: "Haptics",
  security: "Security & App Lock",
  privacy: "Privacy Policy",
  support: "Help & Support",
  about: "About Moxie",
  darkMode: "Dark mode",
  lightMode: "Light mode",
  checkInSelfie: "Check in with a selfie",
  chooseMood: "Or choose your mood",
  smallSteps: "Small steps count.",
  dayStreak: "day streak",
  momentsDone: "moments completed",
  localLogs: "Local Journal & Activity Logs",
  needSomeone: "Need someone to talk to?",
  companion: "Companion",
  circles: "Circles",
  rooms: "Rooms",
  peers: "Peers",
  inbox: "Inbox",
  signIn: "Sign in",
  signOut: "Sign out",
};

const DICTS: Record<LangCode, TranslationKeys> = {
  en: BASE_EN,
  hi: {
    ...BASE_EN,
    today: "आज", discover: "खोजें", saved: "सहेजे गए", community: "समुदाय", you: "आप",
    settings: "सेटिंग्स", account: "खाता", theme: "थीम", language: "भाषा",
    notifications: "सूचनाएं", haptics: "हैप्टिक्स", security: "सुरक्षा और ऐप लॉक",
    privacy: "गोपनीयता नीति", support: "सहायता", about: "Moxie के बारे में",
    darkMode: "डार्क मोड", lightMode: "लाइट मोड", checkInSelfie: "सेल्फी से जांचें",
    chooseMood: "अपना मूड चुनें", smallSteps: "छोटे कदम मायने रखते हैं।",
    dayStreak: "दिन की स्ट्रीक", momentsDone: "पूरे किए पल", companion: "साथी AI",
    circles: "सर्कल", rooms: "रूम्स", peers: "साथी", inbox: "इनबॉक्स",
    signIn: "साइन इन", signOut: "साइन आउट",
  },
  es: {
    ...BASE_EN,
    today: "Hoy", discover: "Explorar", saved: "Guardados", community: "Comunidad", you: "Tú",
    settings: "Ajustes", account: "Cuenta", theme: "Apariencia", language: "Idioma",
    notifications: "Notificaciones", haptics: "Hápticos", security: "Seguridad",
    privacy: "Privacidad", support: "Ayuda", about: "Acerca de",
    darkMode: "Modo oscuro", lightMode: "Modo claro", checkInSelfie: "Check-in con selfie",
    chooseMood: "O elige tu ánimo", smallSteps: "Los pequeños pasos cuentan.",
    dayStreak: "días seguidos", momentsDone: "momentos hechos", companion: "Asistente",
    circles: "Círculos", rooms: "Salas", peers: "Pares", inbox: "Buzón",
    signIn: "Entrar", signOut: "Salir",
  },
  fr: {
    ...BASE_EN,
    today: "Aujourd'hui", discover: "Découvrir", saved: "Favoris", community: "Communauté", you: "Vous",
    settings: "Réglages", account: "Compte", theme: "Apparence", language: "Langue",
    notifications: "Notifications", haptics: "Haptique", security: "Sécurité",
    privacy: "Confidentialité", support: "Aide", about: "À propos",
    darkMode: "Mode sombre", lightMode: "Mode clair", checkInSelfie: "Scanner en selfie",
    chooseMood: "Ou choisir votre humeur", smallSteps: "Chaque petit pas compte.",
    dayStreak: "jours de série", momentsDone: "moments faits", companion: "Compagnon",
    circles: "Cercles", rooms: "Salons", peers: "Pairs", inbox: "Boîte",
    signIn: "Connexion", signOut: "Déconnexion",
  },
  de: {
    ...BASE_EN,
    today: "Heute", discover: "Entdecken", saved: "Gespeichert", community: "Community", you: "Du",
    settings: "Einstellungen", account: "Konto", theme: "Design", language: "Sprache",
    notifications: "Mitteilungen", haptics: "Haptik", security: "Sicherheit",
    privacy: "Datenschutz", support: "Hilfe", about: "Über Moxie",
    darkMode: "Dunkel", lightMode: "Hell", checkInSelfie: "Selfie-Check-in",
    chooseMood: "Stimmung wählen", smallSteps: "Kleine Schritte zählen.",
    dayStreak: "Tage Serie", momentsDone: "Momente geschafft", companion: "Begleiter",
    circles: "Kreise", rooms: "Räume", peers: "Peers", inbox: "Postfach",
    signIn: "Anmelden", signOut: "Abmelden",
  },
  pt: {
    ...BASE_EN,
    today: "Hoje", discover: "Descobrir", saved: "Salvos", community: "Comunidade", you: "Você",
    settings: "Ajustes", account: "Conta", theme: "Aparência", language: "Idioma",
    notifications: "Notificações", haptics: "Vibração", security: "Segurança",
    privacy: "Privacidade", support: "Ajuda", about: "Sobre",
    darkMode: "Modo escuro", lightMode: "Modo claro", checkInSelfie: "Check-in selfie",
    chooseMood: "Escolha seu humor", smallSteps: "Pequenos passos contam.",
    dayStreak: "dias seguidos", momentsDone: "momentos feitos", companion: "Companhia",
    circles: "Círculos", rooms: "Salas", peers: "Pares", inbox: "Caixa",
    signIn: "Entrar", signOut: "Sair",
  },
  bn: {
    ...BASE_EN,
    today: "আজ", discover: "খুঁজুন", saved: "সংরক্ষিত", community: "কমিউনিটি", you: "আপনি",
    settings: "সেটিংস", account: "অ্যাকাউন্ট", theme: "থিম", language: "ভাষা",
    notifications: "বিজ্ঞপ্তি", haptics: "হ্যাপটিক্স", security: "সুরক্ষা",
    privacy: "গোপনীয়তা", support: "সহায়তা", about: "সম্পর্কে",
    darkMode: "ডার্ক মোড", lightMode: "লাইট মোড", companion: "সঙ্গী",
    circles: "সার্কেল", rooms: "রুম", peers: "বন্ধু", inbox: "ইনবক্স",
  },
  mr: {
    ...BASE_EN,
    today: "आज", discover: "शोधा", saved: "जतन", community: "समुदाय", you: "तुम्ही",
    settings: "सेटिंग्ज", account: "खाते", theme: "थीम", language: "भाषा",
    notifications: "सूचना", haptics: "हॅप्टिक्स", security: "सुरक्षा",
    privacy: "गोपनीयता", support: "मदत", about: "माहिती",
    darkMode: "डार्क मोड", lightMode: "लाइट मोड", companion: "मदतनीस",
    circles: "सर्कल", rooms: "रूम्स", peers: "मित्र", inbox: "इनबॉक्स",
  },
  ta: {
    ...BASE_EN,
    today: "இன்று", discover: "அறிக", saved: "சேமிப்பு", community: "சமூகம்", you: "நீங்கள்",
    settings: "அமைப்புகள்", account: "கணக்கு", theme: "தீம்", language: "மொழி",
    notifications: "அறிவிப்பு", haptics: "ஹாப்டிக்ஸ்", security: "பாதுகாப்பு",
    privacy: "தனியுரிமை", support: "உதவி", about: "பற்றி",
    darkMode: "இருண்ட", lightMode: "ஒளி", companion: "துணை",
    circles: "வட்டம்", rooms: "அறைகள்", peers: "நண்பர்கள்", inbox: "இன்பாக்ஸ்",
  },
  te: {
    ...BASE_EN,
    today: "ఈరోజు", discover: "కనుగొను", saved: "సేవ్", community: "సమాజం", you: "మీరు",
    settings: "సెట్టింగులు", account: "ఖాతా", theme: "థీమ్", language: "భాష",
    notifications: "నోటిఫికేషన్లు", haptics: "హాప్టిక్స్", security: "భద్రత",
    privacy: "గోప్యత", support: "సహాయం", about: "గురించి",
    darkMode: "డార్క్", lightMode: "లైట్", companion: "నేస్తం",
    circles: "సర్కిల్స్", rooms: "రూమ్స్", peers: "మిత్రులు", inbox: "ఇన్‌బాక్స్",
  },
  ar: {
    ...BASE_EN,
    today: "اليوم", discover: "اكتشف", saved: "المحفوظ", community: "المجتمع", you: "أنت",
    settings: "الإعدادات", account: "الحساب", theme: "المظهر", language: "اللغة",
    notifications: "الإشعارات", haptics: "الاهتزاز", security: "الأمان",
    privacy: "الخصوصية", support: "الدعم", about: "حول",
    darkMode: "داكن", lightMode: "فاتح", companion: "الرفيق",
    circles: "دوائر", rooms: "غرف", peers: "أقران", inbox: "الوارد",
    signIn: "دخول", signOut: "خروج",
  },
  zh: {
    ...BASE_EN,
    today: "今天", discover: "探索", saved: "收藏", community: "社区", you: "我",
    settings: "设置", account: "账户", theme: "外观", language: "语言",
    notifications: "通知", haptics: "触感", security: "安全锁",
    privacy: "隐私政策", support: "帮助", about: "关于",
    darkMode: "深色", lightMode: "浅色", checkInSelfie: "自拍情绪检测",
    chooseMood: "或选择心情", smallSteps: "每一小步都很重要。",
    dayStreak: "天连续", momentsDone: "已完成", companion: "伙伴",
    circles: "圈子", rooms: "房间", peers: "同行", inbox: "收件箱",
    signIn: "登录", signOut: "退出",
  },
  ja: {
    ...BASE_EN,
    today: "今日", discover: "探す", saved: "保存", community: "コミュニティ", you: "あなた",
    settings: "設定", account: "アカウント", theme: "外観", language: "言語",
    notifications: "通知", haptics: "触覚", security: "ロック",
    privacy: "プライバシー", support: "サポート", about: "概要",
    darkMode: "ダーク", lightMode: "ライト", companion: "コンパニオン",
    circles: "サークル", rooms: "ルーム", peers: "ピア", inbox: "受信箱",
    signIn: "ログイン", signOut: "ログアウト",
  },
  ko: {
    ...BASE_EN,
    today: "오늘", discover: "탐색", saved: "저장", community: "커뮤니티", you: "나",
    settings: "설정", account: "계정", theme: "테마", language: "언어",
    notifications: "알림", haptics: "햅틱", security: "보안",
    privacy: "개인정보", support: "지원", about: "정보",
    darkMode: "다크", lightMode: "라이트", companion: "도우미",
    circles: "서클", rooms: "룸", peers: "친구", inbox: "받은편지",
    signIn: "로그인", signOut: "로그아웃",
  },
  it: {
    ...BASE_EN,
    today: "Oggi", discover: "Scopri", saved: "Salvati", community: "Community", you: "Tu",
    settings: "Impostazioni", account: "Account", theme: "Aspetto", language: "Lingua",
    notifications: "Notifiche", haptics: "Tattile", security: "Sicurezza",
    privacy: "Privacy", support: "Aiuto", about: "Info",
    darkMode: "Scuro", lightMode: "Chiaro", companion: "Compagno",
    circles: "Cerchi", rooms: "Stanze", peers: "Pari", inbox: "Posta",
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
