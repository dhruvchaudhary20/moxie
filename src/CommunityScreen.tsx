import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  Platform,
  Pressable,
  Share,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { moods, type Mood } from "./domain";
import {
  roles,
  roomTags,
  specialistSuggestions,
  type UserRole,
} from "../shared/community.mjs";
import {
  api,
  apiBase,
  ApiError,
  type ChatMessage,
  type CircleGuide,
  type CircleSummary,
  type Connection,
  type GroupMessage,
  type MoodRoom,
  type Peer,
  type UserProfile,
} from "./services/api";
import { clearSession, getSession, saveSession } from "./services/session";
import { useTheme } from "./theme";
import {
  AmbientOrbs,
  AnimatedNotice,
  Button,
  cardShadow,
  colors,
  GuideBadge,
  Icon,
  serif,
  ShakeView,
  styles as ui,
  useLayout,
} from "./ui";

type Section = "circles" | "rooms" | "peers";
type AuthMode = "register" | "login";

const moodLabel = (mood: Mood) =>
  moods.find((item) => item.id === mood)?.label ?? mood;

const copyText = async (value: string) => {
  if (
    Platform.OS === "web" &&
    typeof navigator !== "undefined" &&
    navigator.clipboard?.writeText
  ) {
    try {
      await navigator.clipboard.writeText(value);
      return true;
    } catch {
      return false;
    }
  }
  return false;
};

export function CommunityScreen({
  mood,
  invite: initialInvite,
  roomCode: initialRoomCode,
  onAuthChange,
  onOpenAccount,
}: {
  mood: Mood | null;
  invite?: string;
  roomCode?: string;
  onAuthChange?: (user: UserProfile | null) => void;
  onOpenAccount?: () => void;
}) {
  const { palette } = useTheme();
  const s = React.useMemo(() => makeStyles(palette), [palette]);
  const { isWide } = useLayout();
  const [token, setToken] = useState<string | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [shakeKey, setShakeKey] = useState(0);

  // Auth form state
  const [authMode, setAuthMode] = useState<AuthMode>("register");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState<UserRole>("student");
  const [specialty, setSpecialty] = useState("");
  const [bio, setBio] = useState("");
  const [consent, setConsent] = useState(false);

  // Navigation within Community
  const [section, setSection] = useState<Section>(
    initialInvite ? "peers" : initialRoomCode ? "rooms" : "circles",
  );
  const [revision, setRevision] = useState(0);

  // Circles state
  const [circleFilter, setCircleFilter] = useState<Mood | "all">("all");
  const [circles, setCircles] = useState<CircleSummary[]>([]);
  const [activeCircle, setActiveCircle] = useState<CircleSummary | null>(null);
  const [circleGuides, setCircleGuides] = useState<CircleGuide[]>([]);
  const [circleMessages, setCircleMessages] = useState<GroupMessage[]>([]);
  const [circleDraft, setCircleDraft] = useState("");
  const [showNewCircle, setShowNewCircle] = useState(false);
  const [newCircleTitle, setNewCircleTitle] = useState("");
  const [newCircleDesc, setNewCircleDesc] = useState("");
  const [newCircleMood, setNewCircleMood] = useState<Mood>(mood ?? "calm");
  const [showNewGuide, setShowNewGuide] = useState(false);
  const [guideTitle, setGuideTitle] = useState("");
  const [guideBody, setGuideBody] = useState("");
  const [guidePinned, setGuidePinned] = useState(true);

  // Mood Rooms state
  const [rooms, setRooms] = useState<MoodRoom[]>([]);
  const [activeRoom, setActiveRoom] = useState<MoodRoom | null>(null);
  const [roomMessages, setRoomMessages] = useState<GroupMessage[]>([]);
  const [roomDraft, setRoomDraft] = useState("");
  const [roomMood, setRoomMood] = useState<Mood>(mood ?? "low");
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [showCreateRoom, setShowCreateRoom] = useState(false);
  const [customRoomName, setCustomRoomName] = useState("");
  const [customRoomPrivate, setCustomRoomPrivate] = useState(false);
  const [joinCode, setJoinCode] = useState(initialRoomCode || "");

  // Peers state
  const [peerSub, setPeerSub] = useState<"friends" | "similar">("friends");
  const [sharedMood, setSharedMood] = useState<Mood | null>(mood);
  const [invite, setInvite] = useState("");
  const [code, setCode] = useState(initialInvite || "");
  const [peers, setPeers] = useState<Peer[]>([]);
  const [connections, setConnections] = useState<Connection[]>([]);
  const [chat, setChat] = useState<Connection | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [report, setReport] = useState(false);
  const [reason, setReason] = useState("");
  const [removePromptId, setRemovePromptId] = useState<string | null>(null);

  const live = useRef(true);
  const actionLock = useRef(false);
  const refresh = () => setRevision((v) => v + 1);

  const inLiveFeed = Boolean(chat || activeRoom || activeCircle?.joined);
  const activeCircleId = activeCircle?.id ?? null;
  const activeRoomId = activeRoom?.id ?? null;
  const activeChatId = chat?.id ?? null;

  useEffect(() => {
    live.current = true;
    getSession()
      .then((saved) => {
        if (live.current) setToken(saved);
      })
      .catch(() => {
        if (live.current) setError("Could not read your saved session.");
      })
      .finally(() => {
        if (live.current) setLoading(false);
      });
    return () => {
      live.current = false;
    };
  }, []);

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    let fetching = false;
    async function load() {
      if (fetching || AppState.currentState === "background") return;
      fetching = true;
      try {
        const opts = { token: token!, signal: controller.signal };
        const [me, links, people, circleRes, roomRes] = await Promise.all([
          api<UserProfile>("/api/me", opts),
          api<{ connections: Connection[] }>("/api/connections", opts),
          api<{ peers: Peer[] }>("/api/peers", opts),
          api<{ circles: CircleSummary[] }>(
            circleFilter === "all"
              ? "/api/circles"
              : `/api/circles?mood=${circleFilter}`,
            opts,
          ),
          api<{ rooms: MoodRoom[] }>("/api/rooms", opts),
        ]);
        if (controller.signal.aborted) return;
        setProfile(me);
        onAuthChange?.(me);
        setConnections(links.connections);
        setPeers(people.peers);
        setCircles(circleRes.circles);
        setRooms(roomRes.rooms);

        if (activeCircleId) {
          const detail = await api<{
            circle: CircleSummary;
            guides: CircleGuide[];
            messages: GroupMessage[];
          }>(`/api/circles/${activeCircleId}`, opts);
          if (!controller.signal.aborted) {
            setActiveCircle(detail.circle);
            setCircleGuides(detail.guides);
            setCircleMessages(detail.messages);
          }
        }

        if (activeRoomId) {
          const stillIn = roomRes.rooms.find((r) => r.id === activeRoomId);
          if (!stillIn) {
            setActiveRoom(null);
            setRoomMessages([]);
            setNotice("This room has ended or you are no longer a member.");
          } else {
            setActiveRoom(stillIn);
            const data = await api<{ messages: GroupMessage[] }>(
              `/api/rooms/${activeRoomId}/messages`,
              opts,
            );
            if (!controller.signal.aborted) setRoomMessages(data.messages);
          }
        }

        if (activeChatId) {
          if (
            !links.connections.some(
              (c) => c.id === activeChatId && c.status === "accepted",
            )
          ) {
            setChat(null);
            setMessages([]);
            setNotice("This connection is no longer available.");
          } else {
            const data = await api<{ messages: ChatMessage[] }>(
              `/api/connections/${activeChatId}/messages`,
              opts,
            );
            if (!controller.signal.aborted) setMessages(data.messages);
          }
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        setError(
          err instanceof Error ? err.message : "Could not refresh community.",
        );
        if (err instanceof ApiError && err.status === 401) {
          setToken(null);
          setProfile(null);
          onAuthChange?.(null);
          setActiveCircle(null);
          setActiveRoom(null);
          setChat(null);
          await clearSession().catch(() => {});
        }
      } finally {
        fetching = false;
      }
    }
    void load();
    // Poll faster (3s) when inside an active chat, room, or circle feed.
    const intervalMs = inLiveFeed ? 3000 : 8000;
    const timer = setInterval(() => void load(), intervalMs);
    const listener = AppState.addEventListener("change", (state) => {
      if (state === "active") void load();
    });
    return () => {
      controller.abort();
      clearInterval(timer);
      listener.remove();
    };
  }, [token, circleFilter, activeCircleId, activeRoomId, activeChatId, inLiveFeed, revision, onAuthChange]);

  async function act(work: () => Promise<void>) {
    if (actionLock.current) return;
    actionLock.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await work();
      if (live.current) refresh();
    } catch (err) {
      if (live.current) {
        setError(err instanceof Error ? err.message : "Please try again.");
        setShakeKey((k) => k + 1);
      }
    } finally {
      actionLock.current = false;
      if (live.current) setBusy(false);
    }
  }

  const request = <T,>(path: string, body?: unknown, method = "POST") =>
    api<T>(path, { method, body, token: token! });

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag)
        ? prev.filter((item) => item !== tag)
        : prev.length < 2
          ? [...prev, tag]
          : prev,
    );
  };

  const resetLocalAuth = () => {
    setProfile(null);
    onAuthChange?.(null);
    setToken(null);
    setCircles([]);
    setActiveCircle(null);
    setCircleGuides([]);
    setCircleMessages([]);
    setRooms([]);
    setActiveRoom(null);
    setRoomMessages([]);
    setPeers([]);
    setConnections([]);
    setChat(null);
    setMessages([]);
    setInvite("");
  };

  async function shareCode(title: string, text: string, codeValue: string) {
    if (Platform.OS === "web") {
      if (typeof navigator !== "undefined" && navigator.share) {
        try {
          await navigator.share({ title, text });
          return;
        } catch {
          // Fall through to clipboard
        }
      }
      const copied = await copyText(codeValue);
      setNotice(
        copied
          ? `Copied code ${codeValue} to clipboard.`
          : `Select and copy the code: ${codeValue}`,
      );
    } else {
      await Share.share({ message: text });
    }
  }

  async function openCircle(circle: CircleSummary) {
    setError("");
    setNotice("");
    setCircleGuides([]);
    setCircleMessages([]);
    setShowNewGuide(false);
    setActiveCircle(circle);
    try {
      const detail = await request<{
        circle: CircleSummary;
        guides: CircleGuide[];
        messages: GroupMessage[];
      }>(`/api/circles/${circle.id}`, undefined, "GET");
      if (live.current) {
        setActiveCircle(detail.circle);
        setCircleGuides(detail.guides);
        setCircleMessages(detail.messages);
      }
    } catch (err) {
      if (live.current)
        setError(err instanceof Error ? err.message : "Could not open Circle.");
    }
  }

  async function openRoom(room: MoodRoom) {
    setError("");
    setNotice("");
    setRoomMessages([]);
    setRoomDraft("");
    setActiveRoom(room);
    try {
      const data = await request<{ messages: GroupMessage[] }>(
        `/api/rooms/${room.id}/messages`,
        undefined,
        "GET",
      );
      if (live.current) setRoomMessages(data.messages);
    } catch (err) {
      if (live.current)
        setError(err instanceof Error ? err.message : "Could not open room.");
    }
  }

  function openChat(connection: Connection) {
    setMessages([]);
    setDraft("");
    setReport(false);
    setReason("");
    setRemovePromptId(null);
    setChat(connection);
    setError("");
    setNotice("");
  }

  const switchSection = (next: Section) => {
    setSection(next);
    setActiveCircle(null);
    setActiveRoom(null);
    setChat(null);
    setError("");
    setNotice("");
  };

  return (
    <View style={{ gap: 18 }}>
      <View
        style={[
          s.headerBanner,
          { backgroundColor: palette.card, borderColor: palette.border },
        ]}
      >
        <AmbientOrbs compact />
        <Text style={[ui.eyebrow, { color: palette.terracotta }]}>
          MOXIE COMMUNITY
        </Text>
        <Text
          style={[
            ui.title,
            { color: palette.ink },
            isWide && { fontSize: 34, lineHeight: 40 },
          ]}
        >
          Grounded company, at your pace.
        </Text>
        <Text style={[ui.body, { color: palette.muted, maxWidth: 560 }]}>
          Join Guide-led Circles, drop into mood rooms with 6-character codes,
          or connect 1-on-1. Your selfies and journals never leave your device.
        </Text>
      </View>

      <AnimatedNotice tone="error" message={error} />
      <AnimatedNotice tone="success" message={notice} />

      {loading && <ActivityIndicator color={colors.accent} />}

      {/* --- Signed-Out Auth & Role Onboarding --- */}
      {!loading && !token && (
        <View style={[isWide && s.authSplit]}>
          {isWide && (
            <View style={s.authPitch}>
              <AmbientOrbs compact />
              <Text style={s.pitchEyebrow}>WHY JOIN COMMUNITY?</Text>
              <Text style={s.pitchTitle}>
                Real support without noise or feeds.
              </Text>
              {[
                {
                  icon: "award" as const,
                  title: "Expert-Led Circles",
                  body: "Verified Guides pin reusable routines and calming practices anyone in the Circle can revisit.",
                },
                {
                  icon: "hash" as const,
                  title: "Mood Rooms & Codes",
                  body: "Auto-match by mood and tags (Exam Pressure, Overthinking, Sleep) or share a 6-character code.",
                },
                {
                  icon: "shield" as const,
                  title: "Private by Default",
                  body: "Selfies, check-in streaks, and micro-journals stay strictly on your device.",
                },
              ].map((feat) => (
                <View key={feat.title} style={s.pitchItem}>
                  <View style={s.pitchIcon}>
                    <Icon name={feat.icon} size={16} color={colors.inkDark} />
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={s.pitchItemTitle}>{feat.title}</Text>
                    <Text style={s.pitchItemBody}>{feat.body}</Text>
                  </View>
                </View>
              ))}
              <View style={s.pitchFooter}>
                <Icon name="lock" size={13} color={colors.sage} />
                <Text style={s.pitchFooterText}>
                  Self-hosted Node.js + SQLite · Delete your account anytime
                </Text>
              </View>
            </View>
          )}
          <ShakeView
            trigger={shakeKey}
            style={isWide ? { flex: 1.15 } : undefined}
          >
          <View
            style={[
              s.card,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
          <View style={s.segments}>
            {(["register", "login"] as const).map((mode) => (
              <Pressable
                key={mode}
                accessibilityRole="tab"
                accessibilityState={{ selected: authMode === mode }}
                onPress={() => {
                  setAuthMode(mode);
                  setError("");
                }}
                style={[
                  s.segment,
                  authMode === mode && { backgroundColor: colors.accent },
                ]}
              >
                <Text
                  style={[
                    s.segmentText,
                    authMode === mode && { color: colors.white },
                  ]}
                >
                  {mode === "register" ? "Create account" : "Sign in"}
                </Text>
              </Pressable>
            ))}
          </View>

          {authMode === "register" ? (
            <>
              <Text style={[s.heading, { color: palette.ink }]}>
                What describes you best?
              </Text>
              <View style={{ gap: 8 }}>
                {roles.map((item) => {
                  const selected = role === item.id;
                  return (
                    <Pressable
                      key={item.id}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: selected }}
                      accessibilityLabel={item.label}
                      onPress={() => setRole(item.id)}
                      style={[
                        s.roleCard,
                        {
                          backgroundColor: selected
                            ? palette.sageMist
                            : palette.card,
                          borderColor: selected
                            ? palette.accent
                            : palette.border,
                        },
                      ]}
                    >
                      <View style={{ flex: 1, gap: 2 }}>
                        <View
                          style={{
                            flexDirection: "row",
                            alignItems: "center",
                            gap: 8,
                          }}
                        >
                          <Text style={[s.roleTitle, { color: palette.ink }]}>
                            {item.label}
                          </Text>
                          {item.id === "specialist" && <GuideBadge />}
                        </View>
                        <Text style={[s.small, { color: palette.muted }]}>
                          {item.description}
                        </Text>
                      </View>
                      {selected && (
                        <Icon
                          name="check-circle"
                          size={18}
                          color={palette.accent}
                        />
                      )}
                    </Pressable>
                  );
                })}
              </View>

              {role === "specialist" && (
                <View style={s.subCard}>
                  <Text style={s.label}>Specialty</Text>
                  <View style={s.chipWrap}>
                    {specialistSuggestions.map((item) => (
                      <Pressable
                        key={item}
                        accessibilityRole="button"
                        onPress={() => setSpecialty(item)}
                        style={[
                          s.tagChip,
                          specialty === item && s.tagChipActive,
                        ]}
                      >
                        <Text
                          style={[
                            s.tagChipText,
                            specialty === item && { color: colors.white },
                          ]}
                        >
                          {item}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                  <TextInput
                    accessibilityLabel="Specialty"
                    placeholder="e.g., Therapist, Counselor, Doctor"
                    placeholderTextColor={colors.muted}
                    value={specialty}
                    onChangeText={setSpecialty}
                    maxLength={60}
                    style={s.input}
                  />
                  <Text style={s.label}>Short bio</Text>
                  <TextInput
                    accessibilityLabel="Specialist bio"
                    placeholder="How you like to support people…"
                    placeholderTextColor={colors.muted}
                    value={bio}
                    onChangeText={setBio}
                    multiline
                    maxLength={300}
                    style={[s.input, { minHeight: 72 }]}
                  />
                  <Text style={s.small}>
                    Demo mode: Specialist accounts automatically receive a Guide
                    badge to host Circles and post reusable Guidance Cards.
                  </Text>
                </View>
              )}

              <Text style={s.label}>Display name</Text>
              <TextInput
                accessibilityLabel="Display name"
                placeholder="A name you’re comfortable sharing"
                placeholderTextColor={colors.muted}
                value={name}
                onChangeText={setName}
                maxLength={30}
                style={s.input}
              />
              <Text style={s.label}>Email</Text>
              <TextInput
                accessibilityLabel="Email"
                placeholder="you@example.com"
                placeholderTextColor={colors.muted}
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                maxLength={254}
                style={s.input}
              />
              <Text style={s.label}>Password (8+ characters)</Text>
              <TextInput
                accessibilityLabel="Password"
                placeholder="Create a password"
                placeholderTextColor={colors.muted}
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                maxLength={128}
                style={s.input}
              />
              <View style={s.switchRow}>
                <Switch
                  accessibilityLabel="Agree to Moxie community storage"
                  value={consent}
                  onValueChange={setConsent}
                  thumbColor={
                    consent
                      ? "#FFFBF0"
                      : palette.mode === "dark"
                        ? "#B4A491"
                        : "#FAF6E6"
                  }
                  trackColor={{
                    false: palette.mode === "dark" ? "#3B3128" : "#D6CEB4",
                    true: palette.accent,
                  }}
                />
                <Text style={[s.small, { flex: 1 }]}>
                  I agree to store my account, Circles, rooms, and messages on
                  the Moxie server. Chats are not end-to-end encrypted. Selfies
                  and local journals never leave my device.
                </Text>
              </View>
              <Button
                title={busy ? "Creating account…" : "Create Moxie account"}
                disabled={
                  busy ||
                  !consent ||
                  !name.trim() ||
                  !email.trim() ||
                  password.length < 8 ||
                  (role === "specialist" && !specialty.trim()) ||
                  !apiBase
                }
                onPress={() =>
                  void act(async () => {
                    const data = await api<{
                      token: string;
                      user: UserProfile;
                    }>("/api/auth/register", {
                      method: "POST",
                      body: {
                        email,
                        password,
                        name,
                        role,
                        ...(role === "specialist" ? { specialty, bio } : {}),
                        consent,
                      },
                    });
                    try {
                      await saveSession(data.token);
                    } catch {
                      await api("/api/me", {
                        method: "DELETE",
                        token: data.token,
                      }).catch(() => {});
                      throw new Error(
                        "Could not save your session securely. Please try again.",
                      );
                    }
                    if (live.current) {
                      setToken(data.token);
                      setProfile(data.user);
                      onAuthChange?.(data.user);
                      setPassword("");
                    }
                  })
                }
              />
            </>
          ) : (
            <>
              <Text style={s.heading}>Welcome back</Text>
              <Text style={s.label}>Email</Text>
              <TextInput
                accessibilityLabel="Email"
                placeholder="you@example.com"
                placeholderTextColor={colors.muted}
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                maxLength={254}
                style={s.input}
              />
              <Text style={s.label}>Password</Text>
              <TextInput
                accessibilityLabel="Password"
                placeholder="Your password"
                placeholderTextColor={colors.muted}
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                maxLength={128}
                style={s.input}
              />
              <Button
                title={busy ? "Signing in…" : "Sign in"}
                disabled={busy || !email.trim() || !password || !apiBase}
                onPress={() =>
                  void act(async () => {
                    const data = await api<{
                      token: string;
                      user: UserProfile;
                    }>("/api/auth/login", {
                      method: "POST",
                      body: { email, password },
                    });
                    await saveSession(data.token);
                    if (live.current) {
                      setToken(data.token);
                      setProfile(data.user);
                      onAuthChange?.(data.user);
                      setPassword("");
                    }
                  })
                }
              />
            </>
          )}

          {!apiBase && (
            <Text style={s.small}>
              The Community service is not configured for this build yet.
            </Text>
          )}
          </View>
          </ShakeView>
        </View>
      )}

      {!!token && !profile && (
        <Text style={ui.body}>Loading your Moxie profile…</Text>
      )}

      {/* --- Signed-In Community Shell --- */}
      {profile && (
        <>
          <View style={s.profileBar}>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={s.heading}>Hello, {profile.name}</Text>
              <View
                style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
              >
                {profile.isVerifiedGuide ? (
                  <GuideBadge specialty={profile.specialty} />
                ) : (
                  <Text style={s.small}>
                    {roles.find((r) => r.id === profile.role)?.label ??
                      "Member"}
                  </Text>
                )}
              </View>
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              {onOpenAccount && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Manage account"
                  onPress={onOpenAccount}
                  style={s.miniIconBtn}
                >
                  <Icon name="settings" size={15} color={palette.ink} />
                </Pressable>
              )}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Refresh community"
                onPress={refresh}
                style={s.miniIconBtn}
              >
                <Icon name="refresh-cw" size={16} color={palette.ink} />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Sign out"
                onPress={() =>
                  void act(async () => {
                    await request("/api/auth/logout").catch(() => {});
                    await clearSession();
                    if (live.current) resetLocalAuth();
                  })
                }
                style={s.miniIconBtn}
              >
                <Icon name="log-out" size={16} color={palette.ink} />
              </Pressable>
            </View>
          </View>

          {!activeCircle && !activeRoom && !chat && (
            <View style={s.segments}>
              {(["circles", "rooms", "peers"] as const).map((tab) => (
                <Pressable
                  key={tab}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: section === tab }}
                  accessibilityLabel={
                    tab === "circles"
                      ? "Circles"
                      : tab === "rooms"
                        ? "Rooms"
                        : "Peers"
                  }
                  onPress={() => switchSection(tab)}
                  style={[
                    s.segment,
                    section === tab && { backgroundColor: colors.accent },
                  ]}
                >
                  <Text
                    style={[
                      s.segmentText,
                      section === tab && { color: colors.white },
                    ]}
                  >
                    {tab === "circles"
                      ? "Circles"
                      : tab === "rooms"
                        ? "Rooms"
                        : "Peers"}
                  </Text>
                </Pressable>
              ))}
            </View>
          )}

          {/* ================= CIRCLES ================= */}
          {section === "circles" && !activeCircle && (
            <View style={{ gap: 14 }}>
              <View style={s.chipWrap}>
                {(["all", ...moods.map((m) => m.id)] as const).map((value) => {
                  const active = circleFilter === value;
                  return (
                    <Pressable
                      key={value}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      onPress={() => setCircleFilter(value)}
                      style={[s.tagChip, active && s.tagChipActive]}
                    >
                      <Text
                        style={[
                          s.tagChipText,
                          active && { color: colors.white },
                        ]}
                      >
                        {value === "all" ? "All moods" : moodLabel(value)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {profile.isVerifiedGuide && (
                <View style={s.card}>
                  <Button
                    secondary
                    icon={showNewCircle ? "chevron-up" : "plus"}
                    title={
                      showNewCircle ? "Hide Circle form" : "Create a Circle"
                    }
                    onPress={() => setShowNewCircle((v) => !v)}
                  />
                  {showNewCircle && (
                    <View style={{ gap: 10 }}>
                      <TextInput
                        accessibilityLabel="Circle title"
                        placeholder="Circle title (e.g., Calm Exam Nights)"
                        placeholderTextColor={colors.muted}
                        value={newCircleTitle}
                        onChangeText={setNewCircleTitle}
                        maxLength={80}
                        style={s.input}
                      />
                      <TextInput
                        accessibilityLabel="Circle description"
                        placeholder="What will people find in this Circle?"
                        placeholderTextColor={colors.muted}
                        value={newCircleDesc}
                        onChangeText={setNewCircleDesc}
                        multiline
                        maxLength={400}
                        style={[s.input, { minHeight: 72 }]}
                      />
                      <View style={s.chipWrap}>
                        {moods.map((item) => (
                          <Pressable
                            key={item.id}
                            accessibilityRole="radio"
                            accessibilityState={{
                              checked: newCircleMood === item.id,
                            }}
                            onPress={() => setNewCircleMood(item.id)}
                            style={[
                              s.tagChip,
                              newCircleMood === item.id && s.tagChipActive,
                            ]}
                          >
                            <Text
                              style={[
                                s.tagChipText,
                                newCircleMood === item.id && {
                                  color: colors.white,
                                },
                              ]}
                            >
                              {item.face} {item.label}
                            </Text>
                          </Pressable>
                        ))}
                      </View>
                      <Button
                        title="Publish Circle"
                        disabled={
                          busy ||
                          !newCircleTitle.trim() ||
                          !newCircleDesc.trim()
                        }
                        onPress={() =>
                          void act(async () => {
                            const res = await request<{
                              circle: CircleSummary;
                            }>("/api/circles", {
                              title: newCircleTitle,
                              description: newCircleDesc,
                              moodTag: newCircleMood,
                            });
                            setNewCircleTitle("");
                            setNewCircleDesc("");
                            setShowNewCircle(false);
                            await openCircle(res.circle);
                          })
                        }
                      />
                    </View>
                  )}
                </View>
              )}

              {!circles.length && (
                <View style={s.card}>
                  <Text style={s.heading}>No Circles yet</Text>
                  <Text style={ui.body}>
                    {profile.isVerifiedGuide
                      ? "Create the first Guide-led Circle to share reusable routines and guidance."
                      : "Check back soon or try another mood filter."}
                  </Text>
                </View>
              )}

              <View style={[isWide ? s.gridWrap : { gap: 14 }]}>
              {circles.map((circle) => (
                <View key={circle.id} style={[s.card, isWide && s.gridCard]}>
                  <View style={ui.row}>
                    <Text style={s.moodPill}>{moodLabel(circle.moodTag)}</Text>
                    <Text style={s.small}>
                      {circle.memberCount} members · {circle.guideCount} guides
                    </Text>
                  </View>
                  <Text style={s.heading}>{circle.title}</Text>
                  <Text style={ui.body}>{circle.description}</Text>
                  {circle.creator && (
                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 8,
                        flexWrap: "wrap",
                      }}
                    >
                      <Text style={s.small}>Hosted by {circle.creator.name}</Text>
                      {circle.creator.isVerifiedGuide && (
                        <GuideBadge specialty={circle.creator.specialty} />
                      )}
                    </View>
                  )}
                  <Button
                    secondary={!circle.joined}
                    title={circle.joined ? "Open Circle" : "Join Circle"}
                    disabled={busy}
                    onPress={() =>
                      void act(async () => {
                        if (!circle.joined) {
                          const res = await request<{ circle: CircleSummary }>(
                            `/api/circles/${circle.id}/join`,
                          );
                          await openCircle(res.circle);
                        } else {
                          await openCircle(circle);
                        }
                      })
                    }
                  />
                </View>
              ))}
              </View>
            </View>
          )}

          {section === "circles" && activeCircle && (
            <View style={{ gap: 14 }}>
              <Button
                subtle
                icon="arrow-left"
                title="Back to Circles"
                onPress={() => {
                  setActiveCircle(null);
                  setCircleGuides([]);
                  setCircleMessages([]);
                }}
              />
              <View style={s.card}>
                <View style={ui.row}>
                  <Text style={s.moodPill}>
                    {moodLabel(activeCircle.moodTag)}
                  </Text>
                  <Text style={s.small}>
                    {activeCircle.memberCount} members
                  </Text>
                </View>
                <Text style={ui.title}>{activeCircle.title}</Text>
                <Text style={ui.body}>{activeCircle.description}</Text>
                {activeCircle.creator && (
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 8,
                      flexWrap: "wrap",
                    }}
                  >
                    <Text style={s.small}>
                      Hosted by {activeCircle.creator.name}
                    </Text>
                    {activeCircle.creator.isVerifiedGuide && (
                      <GuideBadge specialty={activeCircle.creator.specialty} />
                    )}
                  </View>
                )}
                {activeCircle.joined && (
                  <Button
                    danger
                    title="Leave Circle"
                    disabled={busy}
                    onPress={() =>
                      void act(async () => {
                        await request(
                          `/api/circles/${activeCircle.id}/leave`,
                          undefined,
                          "DELETE",
                        );
                        setActiveCircle(null);
                        setCircleGuides([]);
                        setCircleMessages([]);
                        setNotice("You left the Circle.");
                      })
                    }
                  />
                )}
              </View>

              <Text style={s.heading}>Guidance Library</Text>
              {activeCircle.isCreator && (
                <View style={s.card}>
                  <Button
                    secondary
                    icon={showNewGuide ? "chevron-up" : "bookmark"}
                    title={
                      showNewGuide
                        ? "Hide Guidance form"
                        : "Post reusable Guidance Card"
                    }
                    onPress={() => setShowNewGuide((v) => !v)}
                  />
                  {showNewGuide && (
                    <View style={{ gap: 10 }}>
                      <TextInput
                        accessibilityLabel="Guidance title"
                        placeholder="Title (e.g., 3-minute pre-exam reset)"
                        placeholderTextColor={colors.muted}
                        value={guideTitle}
                        onChangeText={setGuideTitle}
                        maxLength={100}
                        style={s.input}
                      />
                      <TextInput
                        accessibilityLabel="Guidance body"
                        placeholder="Write clear steps or advice members can revisit anytime…"
                        placeholderTextColor={colors.muted}
                        value={guideBody}
                        onChangeText={setGuideBody}
                        multiline
                        maxLength={2000}
                        style={[s.input, { minHeight: 96 }]}
                      />
                      <View style={s.switchRow}>
                        <Switch
                          accessibilityLabel="Pin Guidance Card"
                          value={guidePinned}
                          onValueChange={setGuidePinned}
                          thumbColor={
                            guidePinned
                              ? "#FFFBF0"
                              : palette.mode === "dark"
                                ? "#B4A491"
                                : "#FAF6E6"
                          }
                          trackColor={{
                            false:
                              palette.mode === "dark" ? "#3B3128" : "#D6CEB4",
                            true: palette.accent,
                          }}
                        />
                        <Text style={[s.small, { flex: 1 }]}>
                          Pin this Guidance Card to the top
                        </Text>
                      </View>
                      <Button
                        title="Save Guidance Card"
                        disabled={busy || !guideTitle.trim() || !guideBody.trim()}
                        onPress={() =>
                          void act(async () => {
                            await request(
                              `/api/circles/${activeCircle.id}/guides`,
                              {
                                title: guideTitle,
                                body: guideBody,
                                pinned: guidePinned,
                              },
                            );
                            setGuideTitle("");
                            setGuideBody("");
                            setShowNewGuide(false);
                          })
                        }
                      />
                    </View>
                  )}
                </View>
              )}

              {!circleGuides.length ? (
                <Text style={ui.body}>
                  No Guidance Cards posted yet. Saved routines from the Guide
                  will appear here.
                </Text>
              ) : (
                circleGuides.map((guide) => (
                  <View
                    key={guide.id}
                    style={[
                      s.card,
                      guide.pinned && {
                        borderColor: colors.accent,
                        backgroundColor: colors.card,
                      },
                    ]}
                  >
                    <View style={ui.row}>
                      <Text style={ui.eyebrow}>
                        {guide.pinned ? "PINNED GUIDE" : "GUIDANCE CARD"}
                      </Text>
                      {activeCircle.isCreator && (
                        <View style={{ flexDirection: "row", gap: 10 }}>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={
                              guide.pinned ? "Unpin guide" : "Pin guide"
                            }
                            onPress={() =>
                              void act(async () => {
                                await request(
                                  `/api/circles/${activeCircle.id}/guides/${guide.id}`,
                                  { pinned: !guide.pinned },
                                  "PATCH",
                                );
                              })
                            }
                          >
                            <Text style={s.actionLink}>
                              {guide.pinned ? "Unpin" : "Pin"}
                            </Text>
                          </Pressable>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel="Delete guide"
                            onPress={() =>
                              void act(async () => {
                                await request(
                                  `/api/circles/${activeCircle.id}/guides/${guide.id}`,
                                  undefined,
                                  "DELETE",
                                );
                              })
                            }
                          >
                            <Text style={[s.actionLink, { color: colors.error }]}>
                              Delete
                            </Text>
                          </Pressable>
                        </View>
                      )}
                    </View>
                    <Text style={s.heading}>{guide.title}</Text>
                    <Text style={{ color: colors.ink, lineHeight: 21 }}>
                      {guide.body}
                    </Text>
                  </View>
                ))
              )}

              <Text style={s.heading}>Group Discussion</Text>
              <Text style={s.small}>
                Refreshes every 3 seconds while open. Showing latest 100
                messages.
              </Text>
              {!circleMessages.length && (
                <Text style={ui.body}>
                  Say hello or ask the Circle a question.
                </Text>
              )}
              {circleMessages.map((m) => (
                <View
                  key={m.id}
                  style={[
                    s.bubble,
                    m.senderId === profile.id && {
                      backgroundColor: colors.sage,
                      alignSelf: "flex-end",
                    },
                  ]}
                >
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 6,
                      flexWrap: "wrap",
                    }}
                  >
                    <Text style={s.bubbleSender}>
                      {m.senderId === profile.id ? "You" : m.sender.name}
                    </Text>
                    {m.sender.isVerifiedGuide && <GuideBadge />}
                  </View>
                  <Text style={s.bubbleText}>{m.body}</Text>
                </View>
              ))}
              <TextInput
                accessibilityLabel="Circle message"
                multiline
                maxLength={1000}
                placeholder="Write a message to this Circle…"
                placeholderTextColor={colors.muted}
                value={circleDraft}
                onChangeText={setCircleDraft}
                style={[s.input, { minHeight: 72 }]}
              />
              <Button
                title="Send message"
                disabled={busy || !circleDraft.trim()}
                onPress={() =>
                  void act(async () => {
                    await request(`/api/circles/${activeCircle.id}/messages`, {
                      body: circleDraft,
                    });
                    setCircleDraft("");
                  })
                }
              />
            </View>
          )}

          {/* ================= MOOD ROOMS ================= */}
          {section === "rooms" && !activeRoom && (
            <View style={{ gap: 14 }}>
              <View style={s.card}>
                <Text style={s.heading}>Auto-match by mood & tags</Text>
                <Text style={ui.body}>
                  Join an open room with people navigating a similar moment, or
                  start one automatically.
                </Text>
                <View style={s.chipWrap}>
                  {moods.map((item) => (
                    <Pressable
                      key={item.id}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: roomMood === item.id }}
                      onPress={() => setRoomMood(item.id)}
                      style={[
                        s.tagChip,
                        roomMood === item.id && s.tagChipActive,
                      ]}
                    >
                      <Text
                        style={[
                          s.tagChipText,
                          roomMood === item.id && { color: colors.white },
                        ]}
                      >
                        {item.face} {item.label}
                      </Text>
                    </Pressable>
                  ))}
                </View>
                <Text style={s.label}>Optional tags (up to 2)</Text>
                <View style={s.chipWrap}>
                  {roomTags.map((tag) => {
                    const active = selectedTags.includes(tag);
                    return (
                      <Pressable
                        key={tag}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        onPress={() => toggleTag(tag)}
                        style={[s.tagChip, active && s.tagChipActive]}
                      >
                        <Text
                          style={[
                            s.tagChipText,
                            active && { color: colors.white },
                          ]}
                        >
                          {tag}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
                <Button
                  title="Match me into a room"
                  icon="users"
                  disabled={busy}
                  onPress={() =>
                    void act(async () => {
                      const res = await request<{
                        room: MoodRoom;
                        matched: boolean;
                      }>("/api/rooms/match", {
                        mood: roomMood,
                        tags: selectedTags,
                      });
                      setNotice(
                        res.matched
                          ? "Matched into an open mood room."
                          : "Created a fresh room for your mood.",
                      );
                      await openRoom(res.room);
                    })
                  }
                />
                <Button
                  subtle
                  icon={showCreateRoom ? "chevron-up" : "plus"}
                  title={
                    showCreateRoom ? "Hide custom room form" : "Create custom room"
                  }
                  onPress={() => setShowCreateRoom((v) => !v)}
                />
                {showCreateRoom && (
                  <View style={s.subCard}>
                    <TextInput
                      accessibilityLabel="Custom room name"
                      placeholder="Room name (optional)"
                      placeholderTextColor={colors.muted}
                      value={customRoomName}
                      onChangeText={setCustomRoomName}
                      maxLength={60}
                      style={s.input}
                    />
                    <View style={s.switchRow}>
                      <Switch
                        accessibilityLabel="Private room"
                        value={customRoomPrivate}
                        onValueChange={setCustomRoomPrivate}
                        thumbColor={
                          customRoomPrivate
                            ? "#FFFBF0"
                            : palette.mode === "dark"
                              ? "#B4A491"
                              : "#FAF6E6"
                        }
                        trackColor={{
                          false:
                            palette.mode === "dark" ? "#3B3128" : "#D6CEB4",
                          true: palette.accent,
                        }}
                      />
                      <Text style={[s.small, { flex: 1 }]}>
                        Private room (join by 6-character code only)
                      </Text>
                    </View>
                    <Button
                      secondary
                      title="Create room & get code"
                      disabled={busy}
                      onPress={() =>
                        void act(async () => {
                          const res = await request<{ room: MoodRoom }>(
                            "/api/rooms",
                            {
                              mood: roomMood,
                              name: customRoomName || undefined,
                              tags: selectedTags,
                              isPrivate: customRoomPrivate,
                            },
                          );
                          setCustomRoomName("");
                          setNotice(`Room created! Code: ${res.room.code}`);
                          await openRoom(res.room);
                        })
                      }
                    />
                  </View>
                )}
              </View>

              <View style={s.card}>
                <Text style={s.heading}>Join with a room code</Text>
                <TextInput
                  accessibilityLabel="Room code"
                  placeholder="6-character code"
                  placeholderTextColor={colors.muted}
                  value={joinCode}
                  onChangeText={setJoinCode}
                  autoCapitalize="characters"
                  autoCorrect={false}
                  maxLength={10}
                  style={s.input}
                />
                <Button
                  secondary
                  title="Join room"
                  disabled={busy || !joinCode.trim()}
                  onPress={() =>
                    void act(async () => {
                      const res = await request<{ room: MoodRoom }>(
                        "/api/rooms/join",
                        { code: joinCode },
                      );
                      setJoinCode("");
                      await openRoom(res.room);
                    })
                  }
                />
              </View>

              <Text style={s.heading}>Your active rooms</Text>
              {!rooms.length && (
                <Text style={ui.body}>
                  Rooms last 24 hours and disappear automatically once everyone
                  leaves.
                </Text>
              )}
              <View style={[isWide ? s.gridWrap : { gap: 14 }]}>
              {rooms.map((room) => (
                <View key={room.id} style={[s.card, isWide && s.gridCard]}>
                  <View style={ui.row}>
                    <Text style={s.moodPill}>
                      {moodLabel(room.mood)}
                      {room.isPrivate ? " · Private" : ""}
                    </Text>
                    <Text style={s.small}>
                      {room.memberCount}/{room.maxMembers} · {room.code}
                    </Text>
                  </View>
                  <Text style={s.heading}>{room.name}</Text>
                  {room.tags.length > 0 && (
                    <View style={s.chipWrap}>
                      {room.tags.map((tag) => (
                        <Text key={tag} style={s.tagBadge}>
                          {tag}
                        </Text>
                      ))}
                    </View>
                  )}
                  <Button
                    title="Open room"
                    onPress={() => void openRoom(room)}
                  />
                </View>
              ))}
              </View>
            </View>
          )}

          {section === "rooms" && activeRoom && (
            <View style={{ gap: 14 }}>
              <Button
                subtle
                icon="arrow-left"
                title="Back to rooms"
                onPress={() => {
                  setActiveRoom(null);
                  setRoomMessages([]);
                }}
              />
              <View style={s.card}>
                <View style={ui.row}>
                  <Text style={s.moodPill}>
                    {moodLabel(activeRoom.mood)}
                    {activeRoom.isPrivate ? " · Private" : ""}
                  </Text>
                  <Text style={s.small}>
                    {activeRoom.memberCount}/{activeRoom.maxMembers} members
                  </Text>
                </View>
                <Text style={ui.title}>{activeRoom.name}</Text>
                {activeRoom.tags.length > 0 && (
                  <View style={s.chipWrap}>
                    {activeRoom.tags.map((tag) => (
                      <Text key={tag} style={s.tagBadge}>
                        {tag}
                      </Text>
                    ))}
                  </View>
                )}
                <View style={s.codeBox}>
                  <Text style={ui.eyebrow}>ROOM CODE</Text>
                  <Text selectable style={s.code}>
                    {activeRoom.code}
                  </Text>
                </View>
                <View style={{ gap: 8 }}>
                  <Button
                    secondary
                    icon="share-2"
                    title="Copy / share room code"
                    onPress={() =>
                      void act(() =>
                        shareCode(
                          "Moxie Mood Room",
                          `Join my Moxie room "${activeRoom.name}" with code: ${activeRoom.code}\n${apiBase}/?tab=Community&room=${activeRoom.code}`,
                          activeRoom.code,
                        ),
                      )
                    }
                  />
                  <Button
                    danger
                    title="Leave room"
                    disabled={busy}
                    onPress={() =>
                      void act(async () => {
                        await request(
                          `/api/rooms/${activeRoom.id}/leave`,
                          undefined,
                          "DELETE",
                        );
                        setActiveRoom(null);
                        setRoomMessages([]);
                        setNotice("You left the room.");
                      })
                    }
                  />
                </View>
              </View>

              <Text style={s.small}>
                Messages refresh every 3 seconds while open. Showing latest 100
                messages.
              </Text>
              {!roomMessages.length && (
                <Text style={ui.body}>Start gently with a quick hello.</Text>
              )}
              {roomMessages.map((m) => (
                <View
                  key={m.id}
                  style={[
                    s.bubble,
                    m.senderId === profile.id && {
                      backgroundColor: colors.sage,
                      alignSelf: "flex-end",
                    },
                  ]}
                >
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 6,
                      flexWrap: "wrap",
                    }}
                  >
                    <Text style={s.bubbleSender}>
                      {m.senderId === profile.id ? "You" : m.sender.name}
                    </Text>
                    {m.sender.isVerifiedGuide && <GuideBadge />}
                  </View>
                  <Text style={s.bubbleText}>{m.body}</Text>
                </View>
              ))}
              <TextInput
                accessibilityLabel="Room message"
                multiline
                maxLength={1000}
                placeholder="Write a message to this room…"
                placeholderTextColor={colors.muted}
                value={roomDraft}
                onChangeText={setRoomDraft}
                style={[s.input, { minHeight: 72 }]}
              />
              <Button
                title="Send message"
                disabled={busy || !roomDraft.trim()}
                onPress={() =>
                  void act(async () => {
                    await request(`/api/rooms/${activeRoom.id}/messages`, {
                      body: roomDraft,
                    });
                    setRoomDraft("");
                  })
                }
              />
            </View>
          )}

          {/* ================= 1-ON-1 PEERS ================= */}
          {section === "peers" && !chat && (
            <View style={{ gap: 14 }}>
              <View style={s.segments}>
                {(["friends", "similar"] as const).map((value) => (
                  <Pressable
                    accessibilityRole="tab"
                    accessibilityState={{ selected: peerSub === value }}
                    accessibilityLabel={
                      value === "friends" ? "Friends" : "Similar moods"
                    }
                    key={value}
                    onPress={() => setPeerSub(value)}
                    style={[
                      s.segment,
                      peerSub === value && { backgroundColor: colors.accent },
                    ]}
                  >
                    <Text
                      style={[
                        s.segmentText,
                        peerSub === value && { color: colors.white },
                      ]}
                    >
                      {value === "friends" ? "Friends" : "Similar moods"}
                    </Text>
                  </Pressable>
                ))}
              </View>

              {peerSub === "friends" ? (
                <View style={s.card}>
                  <Text style={s.heading}>Invite a friend (1-on-1)</Text>
                  <Text style={ui.body}>
                    Create a one-use code valid for 24 hours. You approve before
                    chatting starts.
                  </Text>
                  <Button
                    secondary
                    title={
                      invite ? "Replace invite code" : "Create friend invite"
                    }
                    disabled={busy}
                    onPress={() =>
                      void act(async () => {
                        const data = await request<{ code: string }>(
                          "/api/invites",
                        );
                        setInvite(data.code);
                      })
                    }
                  />
                  {!!invite && (
                    <>
                      <View style={s.codeBox}>
                        <Text selectable testID="friend-invite" style={s.code}>
                          {invite}
                        </Text>
                      </View>
                      <Button
                        title="Share friend invite"
                        onPress={() =>
                          void act(() =>
                            shareCode(
                              "Moxie Friend Invite",
                              `Join me on Moxie. Open Community → Peers → Friends and enter: ${invite}\n${apiBase}/?tab=Community&invite=${invite}`,
                              invite,
                            ),
                          )
                        }
                        disabled={busy}
                      />
                    </>
                  )}
                  <Text style={s.heading}>Have an invite?</Text>
                  <TextInput
                    accessibilityLabel="Friend invite code"
                    value={code}
                    onChangeText={setCode}
                    autoCapitalize="characters"
                    autoCorrect={false}
                    maxLength={100}
                    placeholder="Paste your friend’s code"
                    placeholderTextColor={colors.muted}
                    style={s.input}
                  />
                  <Button
                    secondary
                    title="Request friend connection"
                    disabled={busy || !code.trim()}
                    onPress={() =>
                      void act(async () => {
                        await request("/api/invites/redeem", { code });
                        setCode("");
                        setNotice(
                          "Request sent. Your friend needs to accept before you can chat.",
                        );
                      })
                    }
                  />
                </View>
              ) : (
                <View style={s.card}>
                  <Text style={s.heading}>Find a similar mood</Text>
                  <Text style={ui.body}>
                    Opt in to share a chosen mood for up to 24 hours. Your next
                    selfie never changes this.
                  </Text>
                  <View style={s.chipWrap}>
                    {moods.map((item) => (
                      <Pressable
                        key={item.id}
                        accessibilityRole="radio"
                        accessibilityLabel={`Share ${item.label} mood`}
                        accessibilityState={{ checked: sharedMood === item.id }}
                        onPress={() => setSharedMood(item.id)}
                        style={[
                          s.tagChip,
                          sharedMood === item.id && s.tagChipActive,
                        ]}
                      >
                        <Text
                          style={[
                            s.tagChipText,
                            sharedMood === item.id && { color: colors.white },
                          ]}
                        >
                          {item.face} {item.label}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                  <Button
                    title={
                      profile.discoverable
                        ? "Update shared mood for 24 hours"
                        : "Share this mood and find peers"
                    }
                    disabled={busy || !sharedMood}
                    onPress={() =>
                      void act(async () => {
                        const me = await request<UserProfile>(
                          "/api/me",
                          { mood: sharedMood, discoverable: true },
                          "PATCH",
                        );
                        setProfile(me);
                      })
                    }
                  />
                  {profile.discoverable && (
                    <>
                      <Text style={s.small}>
                        Currently sharing:{" "}
                        {profile.mood ? moodLabel(profile.mood) : "—"}
                      </Text>
                      <Button
                        subtle
                        title="Stop sharing my mood"
                        disabled={busy}
                        onPress={() =>
                          void act(async () => {
                            const me = await request<UserProfile>(
                              "/api/me",
                              { discoverable: false },
                              "PATCH",
                            );
                            setProfile(me);
                            setPeers([]);
                          })
                        }
                      />
                    </>
                  )}
                  {profile.discoverable &&
                    (peers.length ? (
                      peers.map((peer) => (
                        <View key={peer.id} style={s.person}>
                          <View
                            style={{
                              flexDirection: "row",
                              alignItems: "center",
                              gap: 8,
                              flexWrap: "wrap",
                            }}
                          >
                            <Text style={s.heading}>{peer.name}</Text>
                            {peer.isVerifiedGuide && (
                              <GuideBadge specialty={peer.specialty} />
                            )}
                          </View>
                          <Button
                            secondary
                            title={`Connect with ${peer.name}`}
                            disabled={busy}
                            onPress={() =>
                              void act(async () => {
                                await request("/api/connections", {
                                  peerId: peer.id,
                                });
                                setNotice("Connection request sent.");
                              })
                            }
                          />
                        </View>
                      ))
                    ) : (
                      <Text style={ui.body}>
                        No new peers with this mood yet. Try a Mood Room or
                        invite a friend.
                      </Text>
                    ))}
                </View>
              )}

              <Text style={s.heading}>Your connections</Text>
              {!connections.length && (
                <Text style={ui.body}>
                  No connections yet. Accepted friends and requests appear here.
                </Text>
              )}
              {connections.map((connection) => (
                <View key={connection.id} style={s.card}>
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 8,
                      flexWrap: "wrap",
                    }}
                  >
                    <Text style={s.heading}>{connection.peer.name}</Text>
                    {connection.peer.isVerifiedGuide && (
                      <GuideBadge specialty={connection.peer.specialty} />
                    )}
                  </View>
                  <Text style={s.small}>
                    {connection.status === "accepted"
                      ? "Connected"
                      : connection.incoming
                        ? "Would like to connect with you"
                        : "Waiting for them to accept"}
                  </Text>
                  {connection.status === "accepted" ? (
                    <View style={{ gap: 8 }}>
                      <Button
                        title={`Chat with ${connection.peer.name}`}
                        onPress={() => openChat(connection)}
                      />
                      {removePromptId === connection.id ? (
                        <View style={s.subCard}>
                          <Text style={s.small}>
                            Remove {connection.peer.name} from your connections?
                            Message history will be deleted.
                          </Text>
                          <Button
                            danger
                            title="Confirm remove connection"
                            disabled={busy}
                            onPress={() =>
                              void act(async () => {
                                await request(
                                  `/api/connections/${connection.id}`,
                                  undefined,
                                  "DELETE",
                                );
                                setRemovePromptId(null);
                                setNotice("Connection removed.");
                              })
                            }
                          />
                          <Button
                            subtle
                            title="Keep connection"
                            onPress={() => setRemovePromptId(null)}
                          />
                        </View>
                      ) : (
                        <Button
                          subtle
                          title="Remove connection"
                          onPress={() => setRemovePromptId(connection.id)}
                        />
                      )}
                    </View>
                  ) : (
                    <>
                      {connection.incoming && (
                        <Button
                          title={`Accept ${connection.peer.name}`}
                          disabled={busy}
                          onPress={() =>
                            void act(async () => {
                              await request(
                                `/api/connections/${connection.id}/accept`,
                              );
                            })
                          }
                        />
                      )}
                      <Button
                        subtle
                        title={
                          connection.incoming
                            ? "Decline request"
                            : "Cancel request"
                        }
                        disabled={busy}
                        onPress={() =>
                          void act(async () => {
                            await request(
                              `/api/connections/${connection.id}`,
                              undefined,
                              "DELETE",
                            );
                          })
                        }
                      />
                    </>
                  )}
                </View>
              ))}
            </View>
          )}

          {section === "peers" && chat && (
            <View style={{ gap: 14 }}>
              <Button
                subtle
                icon="arrow-left"
                title="Back to connections"
                onPress={() => {
                  setChat(null);
                  setMessages([]);
                  setError("");
                }}
              />
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 8,
                  flexWrap: "wrap",
                }}
              >
                <Text style={ui.title}>{chat.peer.name}</Text>
                {chat.peer.isVerifiedGuide && (
                  <GuideBadge specialty={chat.peer.specialty} />
                )}
              </View>
              <Text style={s.small}>
                Messages refresh every 3 seconds while open. Showing latest 100
                messages.
              </Text>
              {!messages.length && (
                <Text style={ui.body}>Start with a little hello.</Text>
              )}
              {messages.map((message) => (
                <View
                  key={message.id}
                  style={[
                    s.bubble,
                    message.sender === profile.id && {
                      backgroundColor: colors.sage,
                      alignSelf: "flex-end",
                    },
                  ]}
                >
                  <Text style={s.bubbleSender}>
                    {message.sender === profile.id ? "You" : chat.peer.name}
                  </Text>
                  <Text style={s.bubbleText}>{message.body}</Text>
                </View>
              ))}
              <TextInput
                accessibilityLabel="Message"
                multiline
                maxLength={1000}
                placeholder="Write a little hello…"
                placeholderTextColor={colors.muted}
                value={draft}
                onChangeText={setDraft}
                editable={!busy}
                style={[s.input, { minHeight: 76 }]}
              />
              <Button
                title="Send message"
                disabled={busy || !draft.trim()}
                onPress={() =>
                  void act(async () => {
                    await request(`/api/connections/${chat.id}/messages`, {
                      body: draft,
                    });
                    setDraft("");
                  })
                }
              />
              <Button
                subtle
                title="Block this person"
                disabled={busy}
                onPress={() =>
                  void act(async () => {
                    await request("/api/blocks", { peerId: chat.peer.id });
                    setChat(null);
                    setMessages([]);
                    setNotice(
                      "Blocked. You can no longer find or message each other.",
                    );
                  })
                }
              />
              {!report ? (
                <Button
                  subtle
                  title="Report a concern"
                  onPress={() => setReport(true)}
                />
              ) : (
                <View style={s.card}>
                  <Text style={ui.body}>
                    Submitting also blocks this person. Reports are stored for
                    the app operator; there is no live response service.
                  </Text>
                  <TextInput
                    accessibilityLabel="Report reason"
                    multiline
                    value={reason}
                    onChangeText={setReason}
                    maxLength={500}
                    style={s.input}
                  />
                  <Button
                    danger
                    title="Submit report and block"
                    disabled={busy || !reason.trim()}
                    onPress={() =>
                      void act(async () => {
                        await request("/api/reports", {
                          peerId: chat.peer.id,
                          reason,
                        });
                        setChat(null);
                        setMessages([]);
                        setNotice("Report saved and person blocked.");
                      })
                    }
                  />
                </View>
              )}
            </View>
          )}

          {/* Account management & deletion moved to the dedicated Account section (top-right icon). */}
        </>
      )}
    </View>
  );
}

function makeStyles(colors: ReturnType<typeof useTheme>["palette"]) {
  return StyleSheet.create({
  headerBanner: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 26,
    padding: 24,
    gap: 8,
    overflow: "hidden",
    ...cardShadow,
  },
  authSplit: { flexDirection: "row", gap: 22, alignItems: "stretch" },
  authPitch: {
    flex: 0.9,
    backgroundColor: colors.anchorBg,
    borderRadius: 26,
    padding: 26,
    gap: 18,
    overflow: "hidden",
    ...cardShadow,
  },
  pitchEyebrow: {
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1.6,
    color: colors.amber,
  },
  pitchTitle: {
    fontFamily: serif,
    fontSize: 28,
    lineHeight: 34,
    color: colors.anchorText,
    fontWeight: "700",
  },
  pitchItem: { flexDirection: "row", gap: 12, alignItems: "flex-start" },
  pitchIcon: {
    width: 34,
    height: 34,
    borderRadius: 12,
    backgroundColor: colors.amber,
    alignItems: "center",
    justifyContent: "center",
  },
  pitchItemTitle: { fontSize: 14, fontWeight: "700", color: colors.anchorText },
  pitchItemBody: { fontSize: 12, lineHeight: 18, color: colors.anchorMuted },
  pitchFooter: {
    marginTop: "auto",
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: "#4A3C31",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  pitchFooterText: { fontSize: 11, color: colors.anchorMuted, flex: 1 },
  gridWrap: { flexDirection: "row", flexWrap: "wrap", gap: 14 },
  gridCard: { flexBasis: "48%", flexGrow: 1, minWidth: 260 },
  card: {
    padding: 20,
    borderRadius: 22,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 12,
    ...cardShadow,
  },
  subCard: {
    padding: 14,
    borderRadius: 14,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 10,
  },
  profileBar: {
    padding: 14,
    borderRadius: 16,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  miniIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  heading: { fontSize: 17, fontWeight: "700", color: colors.ink },
  label: { fontSize: 12, fontWeight: "700", color: colors.ink },
  small: { fontSize: 12, lineHeight: 18, color: colors.muted },
  error: { color: colors.error, lineHeight: 20, fontWeight: "500" },
  notice: { color: colors.success, lineHeight: 20, fontWeight: "500" },
  input: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    fontSize: 14,
    color: colors.ink,
  },
  switchRow: { flexDirection: "row", gap: 10, alignItems: "flex-start" },
  segments: {
    flexDirection: "row",
    gap: 6,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 4,
    borderRadius: 14,
  },
  segment: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 10,
    alignItems: "center",
  },
  segmentText: { fontSize: 13, fontWeight: "700", color: colors.ink },
  roleCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  roleTitle: { fontSize: 14, fontWeight: "700", color: colors.ink },
  chipWrap: { flexDirection: "row", gap: 7, flexWrap: "wrap" },
  tagChip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  tagChipActive: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  tagChipText: { fontSize: 12, fontWeight: "600", color: colors.ink },
  tagBadge: {
    fontSize: 11,
    fontWeight: "600",
    color: colors.ink,
    backgroundColor: colors.canvas,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    overflow: "hidden",
  },
  moodPill: {
    fontSize: 11,
    fontWeight: "700",
    color: colors.ink,
    backgroundColor: colors.sageMist,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    overflow: "hidden",
  },
  codeBox: {
    backgroundColor: colors.canvas,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 12,
    alignItems: "center",
    gap: 4,
  },
  code: {
    fontSize: 22,
    fontWeight: "700",
    letterSpacing: 2,
    color: colors.ink,
    textAlign: "center",
  },
  person: {
    gap: 10,
    paddingTop: 12,
    borderTopWidth: 1,
    borderColor: colors.border,
  },
  bubble: {
    maxWidth: "90%",
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignSelf: "flex-start",
    padding: 13,
    borderRadius: 14,
    gap: 4,
  },
  bubbleSender: { fontSize: 11, fontWeight: "700", color: colors.muted },
  bubbleText: { color: colors.ink, fontSize: 14, lineHeight: 20 },
  actionLink: { fontSize: 12, fontWeight: "700", color: colors.accent },
});
}
