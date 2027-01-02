import React, { useEffect, useRef, useState } from "react";
import {
  AppState,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { moods, type Mood } from "./domain";
import { roles, roomTags } from "../shared/community.mjs";
import {
  api,
  apiBase,
  ApiError,
  type ChatMessage,
  type CircleGuide,
  type CircleSummary,
  type Connection,
  type GroupMessage,
  type GuidePostKind,
  type InboxNotification,
  type MoodRoom,
  type Peer,
  type UserProfile,
} from "./services/api";
import {
  decryptPeerMessage,
  encryptPeerMessage,
  getOrCreateKeyPair,
  type KeyPair,
} from "./services/e2ee";
import {
  requestNotificationPermission,
  showLocalCommunityNotification,
} from "./services/push";
import { clearSession, getSession } from "./services/session";
import { CommunityInboxView } from "./components/CommunityInboxView";
import { CommunitySkeleton, MoxieCenterSpinner } from "./components/CommunitySkeleton";
import { CompanionChat } from "./components/CompanionChat";
import { TypingDots } from "./components/TypingDots";
import { AvatarView } from "./components/AvatarView";
import { FaqSearchView } from "./components/FaqSearchView";
import { GuideMediaCard } from "./components/GuideMediaCard";
import { GuideVerifyChatModal } from "./components/GuideVerifyChatModal";
import { pickCircleMedia, type PickedFile } from "./components/MediaPickers";
import { triggerHaptic } from "./services/haptics";
import { useI18n } from "./i18n";
import { useTheme } from "./theme";
import {
  AmbientOrbs,
  AnimatedNotice,
  Button,
  cardShadow,
  GuideBadge,
  Icon,
  ShakeView,
  styles as ui,
  useLayout,
} from "./ui";

type Section = "circles" | "rooms" | "peers" | "companion" | "inbox";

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
  onOpenSettings,
  onOpenActivity,
}: {
  mood: Mood | null;
  invite?: string;
  roomCode?: string;
  onAuthChange?: (user: UserProfile | null) => void;
  onOpenAccount?: () => void;
  onOpenSettings?: () => void;
  onOpenActivity?: (activityId: string) => void;
}) {
  const { palette, isDark } = useTheme();
  const { t } = useI18n();
  const s = React.useMemo(() => makeStyles(palette, isDark), [palette, isDark]);
  const { isWide } = useLayout();
  const [token, setToken] = useState<string | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [keyPair, setKeyPair] = useState<KeyPair | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [shakeKey, setShakeKey] = useState(0);

  // Navigation within Community
  const [section, setSection] = useState<Section>(
    initialInvite ? "peers" : initialRoomCode ? "rooms" : "circles",
  );
  const [circleSubTab, setCircleSubTab] = useState<"browse" | "faq">("browse");
  const [revision, setRevision] = useState(0);

  // Inbox & Notifications
  const [notifications, setNotifications] = useState<InboxNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [guideChatOpen, setGuideChatOpen] = useState(false);
  const seenNotifIds = useRef<Set<string>>(new Set());
  const firstNotifLoad = useRef(true);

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
  const [guideKind, setGuideKind] = useState<GuidePostKind>("guidance");
  const [guideTitle, setGuideTitle] = useState("");
  const [guideBody, setGuideBody] = useState("");
  const [guideMediaUrl, setGuideMediaUrl] = useState("");
  const [guidePickedFile, setGuidePickedFile] = useState<PickedFile | null>(null);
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
  const [typingNames, setTypingNames] = useState<string[]>([]);
  const lastTypingPing = useRef(0);

  const live = useRef(true);
  const actionLock = useRef(false);
  const refresh = () => setRevision((v) => v + 1);

  const pingTyping = (scope: "connection" | "room" | "circle", targetId: string, typing: boolean) => {
    if (!token) return;
    const now = Date.now();
    if (typing && now - lastTypingPing.current < 2600) return;
    lastTypingPing.current = typing ? now : 0;
    void api("/api/typing", {
      method: "POST",
      token,
      body: { scope, targetId, typing },
    }).catch(() => {});
  };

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

  // Ensure E2EE keypair & public key are synced for signed-in user
  useEffect(() => {
    if (!token || !profile?.id) return;
    let active = true;
    void (async () => {
      const kp = await getOrCreateKeyPair(profile.id);
      if (!active) return;
      setKeyPair(kp);
      if (profile.publicKey !== kp.publicKey) {
        await api<UserProfile>("/api/me", {
          method: "PATCH",
          token,
          body: { publicKey: kp.publicKey },
        }).catch(() => {});
      }
      if (!profile.notificationsSilent) {
        void requestNotificationPermission();
      }
    })();
    return () => {
      active = false;
    };
  }, [token, profile?.id, profile?.publicKey, profile?.notificationsSilent]);

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    let fetching = false;
    async function load() {
      if (fetching || AppState.currentState === "background") return;
      fetching = true;
      try {
        const opts = { token: token!, signal: controller.signal };
        const [me, links, people, circleRes, roomRes, notifRes] =
          await Promise.all([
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
            api<{
              unreadCount: number;
              silent: boolean;
              notifications: InboxNotification[];
            }>("/api/notifications", opts),
          ]);
        if (controller.signal.aborted) return;
        setProfile(me);
        onAuthChange?.(me);
        setConnections(links.connections);
        setPeers(people.peers);
        setCircles(circleRes.circles);
        setRooms(roomRes.rooms);
        setNotifications(notifRes.notifications);
        setUnreadCount(notifRes.unreadCount);

        // Trigger local notification for brand-new unread items (if not silent)
        if (firstNotifLoad.current) {
          notifRes.notifications.forEach((n) => seenNotifIds.current.add(n.id));
          firstNotifLoad.current = false;
        } else {
          for (const n of notifRes.notifications) {
            if (!n.isRead && !seenNotifIds.current.has(n.id)) {
              seenNotifIds.current.add(n.id);
              void showLocalCommunityNotification(
                n.title,
                n.body,
                notifRes.silent,
              );
            }
          }
        }

        if (activeCircleId) {
          const [detail, tp] = await Promise.all([
            api<{
              circle: CircleSummary;
              guides: CircleGuide[];
              messages: GroupMessage[];
            }>(`/api/circles/${activeCircleId}`, opts),
            api<{ typing: { id: string; name: string }[] }>(
              `/api/typing?scope=circle&targetId=${encodeURIComponent(activeCircleId)}`,
              opts,
            ).catch(() => ({ typing: [] })),
          ]);
          if (!controller.signal.aborted) {
            setActiveCircle(detail.circle);
            setCircleGuides(detail.guides);
            setCircleMessages(detail.messages);
            setTypingNames(tp.typing.map((u) => u.name));
          }
        }

        if (activeRoomId) {
          const stillIn = roomRes.rooms.find((r) => r.id === activeRoomId);
          if (!stillIn) {
            setActiveRoom(null);
            setRoomMessages([]);
            setTypingNames([]);
            setNotice("This room has ended or you are no longer a member.");
          } else {
            setActiveRoom(stillIn);
            const [data, tp] = await Promise.all([
              api<{ messages: GroupMessage[] }>(
                `/api/rooms/${activeRoomId}/messages`,
                opts,
              ),
              api<{ typing: { id: string; name: string }[] }>(
                `/api/typing?scope=room&targetId=${encodeURIComponent(activeRoomId)}`,
                opts,
              ).catch(() => ({ typing: [] })),
            ]);
            if (!controller.signal.aborted) {
              setRoomMessages(data.messages);
              setTypingNames(tp.typing.map((u) => u.name));
            }
          }
        }

        if (activeChatId) {
          const updatedConn = links.connections.find(
            (c) => c.id === activeChatId && c.status === "accepted",
          );
          if (!updatedConn) {
            setChat(null);
            setMessages([]);
            setTypingNames([]);
            setNotice("This connection is no longer available.");
          } else {
            setChat(updatedConn);
            const [data, tp] = await Promise.all([
              api<{ messages: ChatMessage[] }>(
                `/api/connections/${activeChatId}/messages`,
                opts,
              ),
              api<{ typing: { id: string; name: string }[] }>(
                `/api/typing?scope=connection&targetId=${encodeURIComponent(activeChatId)}`,
                opts,
              ).catch(() => ({ typing: [] })),
            ]);
            if (!controller.signal.aborted) {
              setMessages(data.messages);
              setTypingNames(tp.typing.map((u) => u.name));
            }
          }
        }
        if (!activeCircleId && !activeRoomId && !activeChatId) {
          if (!controller.signal.aborted) setTypingNames([]);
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
  }, [
    token,
    circleFilter,
    activeCircleId,
    activeRoomId,
    activeChatId,
    inLiveFeed,
    revision,
    onAuthChange,
  ]);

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

  async function shareCode(title: string, text: string, codeValue: string) {
    if (Platform.OS === "web") {
      if (typeof navigator !== "undefined" && navigator.share) {
        try {
          await navigator.share({ title, text });
          return;
        } catch {
          // Fall through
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

  async function openCircleById(circleId: string) {
    setSection("circles");
    setError("");
    setNotice("");
    setCircleGuides([]);
    setCircleMessages([]);
    setShowNewGuide(false);
    try {
      const detail = await request<{
        circle: CircleSummary;
        guides: CircleGuide[];
        messages: GroupMessage[];
      }>(`/api/circles/${circleId}`, undefined, "GET");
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
    setSection("rooms");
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
    setSection("peers");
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
    void triggerHaptic("selection");
    setSection(next);
    setActiveCircle(null);
    setActiveRoom(null);
    setChat(null);
    setTypingNames([]);
    setError("");
    setNotice("");
  };

  const canEncryptWithPeer = Boolean(chat?.peer.publicKey && keyPair?.secretKey);
  const activeFg = isDark ? "#14110E" : "#FFFBF0";

  return (
    <View style={{ gap: 16 }}>
      <View style={s.headerBanner}>
        <AmbientOrbs compact />
        <Text style={[ui.eyebrow, { color: palette.terracotta }]}>
          {t.moxieCommunity}
        </Text>
        <Text
          style={[
            ui.title,
            { color: palette.ink },
            isWide && { fontSize: 32, lineHeight: 38 },
          ]}
        >
          {t.groundedCompany}
        </Text>
        <Text style={[ui.body, { color: palette.muted, maxWidth: 560 }]}>
          {t.communityDesc}
        </Text>
      </View>

      <AnimatedNotice tone="error" message={error} />
      <AnimatedNotice tone="success" message={notice} />

      {(loading || (Boolean(token) && !profile)) && <CommunitySkeleton />}

      {/* Signed-Out: Direct to unified Account screen */}
      {!loading && !token && (
        <View style={[isWide && s.authSplit, { gap: 16 }]}>
          <View style={[s.card, { flex: 1 }]}>
            <Text style={s.heading}>{t.signInJoinTitle}</Text>
            <Text style={[ui.body, { color: palette.muted }]}>
              {t.signInJoinBody}
            </Text>
            <View style={{ gap: 8 }}>
              {[
                { icon: "award" as const, text: "Guide Circles with Guidance, videos & pictures" },
                { icon: "search" as const, text: "Auto-sorted FAQ & smart keyword search" },
                { icon: "inbox" as const, text: "Community Inbox with silent alert toggle" },
                { icon: "lock" as const, text: "End-to-end encrypted 1-on-1 peer chats" },
              ].map((feat) => (
                <View key={feat.text} style={{ flexDirection: "row", alignItems: "center", gap: 9 }}>
                  <Icon name={feat.icon} size={15} color={palette.accent} />
                  <Text style={{ fontSize: 13, color: palette.ink, flex: 1 }}>
                    {feat.text}
                  </Text>
                </View>
              ))}
            </View>
            <Button
              title={apiBase ? t.signInCreateBtn : "Community offline"}
              icon="user"
              disabled={!apiBase}
              onPress={() => onOpenAccount?.()}
            />
          </View>
        </View>
      )}

      {/* Signed-In Community */}
      {profile && (
        <>
          <View style={s.profileBar}>
            <AvatarView
              name={profile.name}
              avatarUrl={profile.avatarUrl}
              size={42}
            />
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={s.heading}>{t.helloPrefix}, {profile.name}</Text>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                {profile.isVerifiedGuide ? (
                  <GuideBadge specialty={profile.specialty} />
                ) : profile.verificationStatus === "pending" ? (
                  <Text style={[s.small, { color: palette.amber, fontWeight: "700" }]}>
                    Guide review pending
                  </Text>
                ) : (
                  <Text style={s.small}>
                    {roles.find((r) => r.id === profile.role)?.label ?? "Member"}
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
              {busy ? (
                <View style={s.miniIconBtn}>
                  <MoxieCenterSpinner size={18} />
                </View>
              ) : (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Refresh community"
                  onPress={refresh}
                  style={s.miniIconBtn}
                >
                  <Icon name="refresh-cw" size={16} color={palette.ink} />
                </Pressable>
              )}
            </View>
          </View>

          {!activeCircle && !activeRoom && !chat && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={s.segmentsScroll}
              style={s.segmentsOuter}
            >
              {(
                [
                  { id: "circles", label: t.circles },
                  { id: "rooms", label: t.rooms },
                  { id: "peers", label: t.peers },
                  { id: "companion", label: t.companion },
                  { id: "inbox", label: unreadCount > 0 ? `${t.inbox} (${unreadCount})` : t.inbox },
                ] as const
              ).map((tab) => {
                const active = section === tab.id;
                return (
                  <Pressable
                    key={tab.id}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active }}
                    onPress={() => switchSection(tab.id)}
                    style={[
                      s.segmentPill,
                      active && { backgroundColor: palette.accent },
                    ]}
                  >
                    <Text
                      numberOfLines={1}
                      style={[
                        s.segmentText,
                        active && { color: activeFg },
                      ]}
                    >
                      {tab.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          )}

          {/* ================= COMPANION AI ================= */}
          {section === "companion" && (
            <CompanionChat
              token={token!}
              mood={mood}
              onOpenCircles={() => {
                setCircleSubTab("browse");
                switchSection("circles");
              }}
              onOpenFaq={() => {
                setCircleSubTab("faq");
                switchSection("circles");
              }}
              onOpenRooms={() => switchSection("rooms")}
              onOpenActivity={onOpenActivity}
            />
          )}

          {/* ================= INBOX ================= */}
          {section === "inbox" && (
            <CommunityInboxView
              notifications={notifications}
              unreadCount={unreadCount}
              silent={profile.notificationsSilent}
              busy={busy}
              onOpenSettings={onOpenSettings}
              onMarkRead={(id) =>
                void act(async () => {
                  await request("/api/notifications/read", { id });
                })
              }
              onMarkAllRead={() =>
                void act(async () => {
                  await request("/api/notifications/read", { all: true });
                })
              }
              onClearAll={() =>
                void act(async () => {
                  await request("/api/notifications", undefined, "DELETE");
                  seenNotifIds.current.clear();
                })
              }
              onOpenNotification={(item) => {
                if (item.refType === "circle" && item.refId) {
                  void openCircleById(item.refId);
                } else if (item.refType === "room" && item.refId) {
                  const found = rooms.find((r) => r.id === item.refId);
                  if (found) void openRoom(found);
                  else switchSection("rooms");
                } else if (item.refType === "connection") {
                  switchSection("peers");
                } else if (item.refType === "guide_chat" || item.refType === "guide") {
                  setGuideChatOpen(true);
                } else if (item.refType === "ticket") {
                  onOpenAccount?.();
                }
              }}
            />
          )}

          {/* ================= CIRCLES & FAQ ================= */}
          {section === "circles" && !activeCircle && (
            <View style={{ gap: 14 }}>
              <View style={s.segments}>
                {(
                  [
                    { id: "browse", label: t.browseCircles },
                    { id: "faq", label: t.faqSearch },
                  ] as const
                ).map((sub) => {
                  const active = circleSubTab === sub.id;
                  return (
                    <Pressable
                      key={sub.id}
                      onPress={() => setCircleSubTab(sub.id)}
                      style={[
                        s.segment,
                        active && { backgroundColor: palette.terracotta },
                      ]}
                    >
                      <Text
                        style={[
                          s.segmentText,
                          active && { color: "#FFFBF0" },
                        ]}
                      >
                        {sub.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {circleSubTab === "faq" ? (
                <FaqSearchView
                  token={token!}
                  onOpenCircleId={(id) => void openCircleById(id)}
                />
              ) : (
                <>
                  <View style={s.chipWrap}>
                    {(["all", ...moods.map((m) => m.id)] as const).map(
                      (value) => {
                        const active = circleFilter === value;
                        return (
                          <Pressable
                            key={value}
                            onPress={() => setCircleFilter(value)}
                            style={[s.tagChip, active && s.tagChipActive]}
                          >
                            <Text
                              style={[
                                s.tagChipText,
                                active && { color: activeFg },
                              ]}
                            >
                              {value === "all" ? t.allMoods : moodLabel(value)}
                            </Text>
                          </Pressable>
                        );
                      },
                    )}
                  </View>

                  {profile.isVerifiedGuide && (
                    <View style={s.card}>
                      <Button
                        secondary
                        icon={showNewCircle ? "chevron-up" : "plus"}
                        title={
                          showNewCircle
                            ? "Hide Circle form"
                            : "Create a Circle"
                        }
                        onPress={() => setShowNewCircle((v) => !v)}
                      />
                      {showNewCircle && (
                        <View style={{ gap: 10 }}>
                          <TextInput
                            placeholder="Circle title (e.g., Calm Exam Nights)"
                            placeholderTextColor={palette.muted}
                            value={newCircleTitle}
                            onChangeText={setNewCircleTitle}
                            maxLength={80}
                            style={s.input}
                          />
                          <TextInput
                            placeholder="What will people find in this Circle?"
                            placeholderTextColor={palette.muted}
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
                                      color: activeFg,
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
                                await openCircleById(res.circle.id);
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
                          ? "Create the first Guide-led Circle to share routines, videos, pictures, and FAQs."
                          : "Check back soon or try another mood filter."}
                      </Text>
                    </View>
                  )}

                  <View style={[isWide ? s.gridWrap : { gap: 14 }]}>
                    {circles.map((circle) => (
                      <View
                        key={circle.id}
                        style={[s.card, isWide && s.gridCard]}
                      >
                        <View style={ui.row}>
                          <Text style={s.moodPill}>
                            {moodLabel(circle.moodTag)}
                          </Text>
                          <Text style={s.small}>
                            {circle.memberCount} members · {circle.guideCount}{" "}
                            posts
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
                            <Text style={s.small}>
                              Hosted by {circle.creator.name}
                            </Text>
                            {circle.creator.isVerifiedGuide && (
                              <GuideBadge
                                specialty={circle.creator.specialty}
                              />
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
                                await request(`/api/circles/${circle.id}/join`);
                              }
                              await openCircleById(circle.id);
                            })
                          }
                        />
                      </View>
                    ))}
                  </View>
                </>
              )}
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
              {activeCircle.isCreator && profile.isVerifiedGuide && (
                <View style={s.card}>
                  <Button
                    secondary
                    icon={showNewGuide ? "chevron-up" : "plus-circle"}
                    title={
                      showNewGuide
                        ? "Hide post form"
                        : "Post Guidance, Video, Picture or FAQ"
                    }
                    onPress={() => setShowNewGuide((v) => !v)}
                  />
                  {showNewGuide && (
                    <View style={{ gap: 10 }}>
                      <View style={s.chipWrap}>
                        {(
                          [
                            { id: "guidance", label: "Guidance" },
                            { id: "video", label: "Video" },
                            { id: "image", label: "Picture" },
                            { id: "faq", label: "FAQ" },
                          ] as const
                        ).map((k) => (
                          <Pressable
                            key={k.id}
                            onPress={() => {
                              setGuideKind(k.id);
                              setGuidePickedFile(null);
                              setGuideMediaUrl("");
                            }}
                            style={[
                              s.tagChip,
                              guideKind === k.id && s.tagChipActive,
                            ]}
                          >
                            <Text
                              style={[
                                s.tagChipText,
                                guideKind === k.id && { color: activeFg },
                              ]}
                            >
                              {k.label}
                            </Text>
                          </Pressable>
                        ))}
                      </View>
                      <TextInput
                        placeholder={
                          guideKind === "faq"
                            ? "Question (e.g., How do I stop overthinking at night?)"
                            : "Title"
                        }
                        placeholderTextColor={palette.muted}
                        value={guideTitle}
                        onChangeText={setGuideTitle}
                        maxLength={120}
                        style={s.input}
                      />
                      <TextInput
                        placeholder={
                          guideKind === "faq"
                            ? "Clear answer members can search anytime…"
                            : "Write clear steps or notes…"
                        }
                        placeholderTextColor={palette.muted}
                        value={guideBody}
                        onChangeText={setGuideBody}
                        multiline
                        maxLength={3000}
                        style={[s.input, { minHeight: 90 }]}
                      />
                      {(guideKind === "video" || guideKind === "image") && (
                        <View style={{ gap: 8 }}>
                          <Button
                            subtle
                            compact
                            icon="upload"
                            title={
                              guidePickedFile
                                ? `Picked: ${guidePickedFile.name}`
                                : `Upload ${guideKind === "video" ? "video clip" : "photo"}`
                            }
                            onPress={() =>
                              void act(async () => {
                                const picked = await pickCircleMedia(guideKind);
                                if (picked) {
                                  setGuidePickedFile(picked);
                                  setGuideMediaUrl("");
                                }
                              })
                            }
                          />
                          <TextInput
                            placeholder={`Or paste ${guideKind} https:// link`}
                            placeholderTextColor={palette.muted}
                            value={guideMediaUrl}
                            onChangeText={(t) => {
                              setGuideMediaUrl(t);
                              if (t.trim()) setGuidePickedFile(null);
                            }}
                            autoCapitalize="none"
                            style={s.input}
                          />
                        </View>
                      )}
                      <View style={s.switchRow}>
                        <Switch
                          value={guidePinned}
                          onValueChange={setGuidePinned}
                          thumbColor={
                            guidePinned
                              ? "#FFFBF0"
                              : isDark
                                ? "#B4A491"
                                : "#FAF6E6"
                          }
                          trackColor={{
                            false: isDark ? "#3B3128" : "#D6CEB4",
                            true: palette.accent,
                          }}
                        />
                        <Text style={[s.small, { flex: 1 }]}>Pin to top</Text>
                      </View>
                      <Button
                        title="Publish post"
                        disabled={
                          busy ||
                          !guideTitle.trim() ||
                          !guideBody.trim() ||
                          ((guideKind === "video" || guideKind === "image") &&
                            !guidePickedFile &&
                            !guideMediaUrl.trim())
                        }
                        onPress={() =>
                          void act(async () => {
                            await request(
                              `/api/circles/${activeCircle.id}/guides`,
                              {
                                kind: guideKind,
                                title: guideTitle,
                                body: guideBody,
                                mediaUrl:
                                  guidePickedFile?.dataUrl ||
                                  guideMediaUrl.trim() ||
                                  undefined,
                                mediaMime: guidePickedFile?.mime,
                                pinned: guidePinned,
                              },
                            );
                            setGuideTitle("");
                            setGuideBody("");
                            setGuideMediaUrl("");
                            setGuidePickedFile(null);
                            setShowNewGuide(false);
                          })
                        }
                      />
                    </View>
                  )}
                </View>
              )}

              {!circleGuides.length ? (
                <Text style={ui.body}>No Guide posts yet.</Text>
              ) : (
                circleGuides.map((guide) => (
                  <View
                    key={guide.id}
                    style={[
                      s.card,
                      guide.pinned && { borderColor: palette.accent },
                    ]}
                  >
                    <View style={ui.row}>
                      <Text style={ui.eyebrow}>
                        {guide.pinned ? "PINNED · " : ""}
                        {(guide.kind || "guidance").toUpperCase()}
                      </Text>
                      {activeCircle.isCreator && (
                        <View style={{ flexDirection: "row", gap: 10 }}>
                          <Pressable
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
                            <Text
                              style={[s.actionLink, { color: palette.error }]}
                            >
                              Delete
                            </Text>
                          </Pressable>
                        </View>
                      )}
                    </View>
                    <Text style={s.heading}>{guide.title}</Text>
                    <GuideMediaCard guide={guide} />
                    <Text style={{ color: palette.ink, lineHeight: 21 }}>
                      {guide.body}
                    </Text>
                  </View>
                ))
              )}

              <Text style={s.heading}>Group Discussion</Text>
              {!circleMessages.length && (
                <Text style={ui.body}>
                  Ask the Circle a question — Guide replies are automatically
                  indexed in FAQ &amp; Search.
                </Text>
              )}
              {circleMessages.map((m) => (
                <View
                  key={m.id}
                  style={[
                    s.bubble,
                    m.senderId === profile.id && {
                      backgroundColor: isDark ? "#353B27" : palette.sageMist,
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
              {typingNames.length > 0 && (
                <TypingDots
                  label={`${typingNames.slice(0, 2).join(", ")} typing…`}
                />
              )}
              <TextInput
                multiline
                maxLength={1000}
                placeholder="Write a message to this Circle…"
                placeholderTextColor={palette.muted}
                value={circleDraft}
                onChangeText={(txt) => {
                  setCircleDraft(txt);
                  pingTyping("circle", activeCircle.id, txt.trim().length > 0);
                }}
                style={[s.input, { minHeight: 72 }]}
              />
              <Button
                title="Send message"
                disabled={busy || !circleDraft.trim()}
                onPress={() =>
                  void act(async () => {
                    void triggerHaptic("light");
                    await request(`/api/circles/${activeCircle.id}/messages`, {
                      body: circleDraft,
                    });
                    pingTyping("circle", activeCircle.id, false);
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
                <Text style={s.heading}>Auto-match by mood &amp; tags</Text>
                <View style={s.chipWrap}>
                  {moods.map((item) => (
                    <Pressable
                      key={item.id}
                      onPress={() => setRoomMood(item.id)}
                      style={[
                        s.tagChip,
                        roomMood === item.id && s.tagChipActive,
                      ]}
                    >
                      <Text
                        style={[
                          s.tagChipText,
                          roomMood === item.id && { color: activeFg },
                        ]}
                      >
                        {item.face} {item.label}
                      </Text>
                    </Pressable>
                  ))}
                </View>
                <View style={s.chipWrap}>
                  {roomTags.map((tag) => {
                    const active = selectedTags.includes(tag);
                    return (
                      <Pressable
                        key={tag}
                        onPress={() => toggleTag(tag)}
                        style={[s.tagChip, active && s.tagChipActive]}
                      >
                        <Text
                          style={[
                            s.tagChipText,
                            active && { color: activeFg },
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
                    showCreateRoom
                      ? "Hide custom room form"
                      : "Create custom room"
                  }
                  onPress={() => setShowCreateRoom((v) => !v)}
                />
                {showCreateRoom && (
                  <View style={s.subCard}>
                    <TextInput
                      placeholder="Room name (optional)"
                      placeholderTextColor={palette.muted}
                      value={customRoomName}
                      onChangeText={setCustomRoomName}
                      maxLength={60}
                      style={s.input}
                    />
                    <View style={s.switchRow}>
                      <Switch
                        value={customRoomPrivate}
                        onValueChange={setCustomRoomPrivate}
                        thumbColor={
                          customRoomPrivate
                            ? "#FFFBF0"
                            : isDark
                              ? "#B4A491"
                              : "#FAF6E6"
                        }
                        trackColor={{
                          false: isDark ? "#3B3128" : "#D6CEB4",
                          true: palette.accent,
                        }}
                      />
                      <Text style={[s.small, { flex: 1 }]}>
                        Private room (code only)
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
                  placeholder="6-character code"
                  placeholderTextColor={palette.muted}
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

              {rooms.length > 0 && (
                <View style={[isWide ? s.gridWrap : { gap: 14 }]}>
                  {rooms.map((room) => (
                    <View
                      key={room.id}
                      style={[s.card, isWide && s.gridCard]}
                    >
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
                      <Button
                        title="Open room"
                        onPress={() => void openRoom(room)}
                      />
                    </View>
                  ))}
                </View>
              )}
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
                          `Join my Moxie room "${activeRoom.name}" with code: ${activeRoom.code}`,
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
              {roomMessages.map((m) => (
                <View
                  key={m.id}
                  style={[
                    s.bubble,
                    m.senderId === profile.id && {
                      backgroundColor: isDark ? "#353B27" : palette.sageMist,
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
              {typingNames.length > 0 && (
                <TypingDots
                  label={`${typingNames.slice(0, 2).join(", ")} typing…`}
                />
              )}
              <TextInput
                multiline
                maxLength={1000}
                placeholder="Write a message to this room…"
                placeholderTextColor={palette.muted}
                value={roomDraft}
                onChangeText={(txt) => {
                  setRoomDraft(txt);
                  pingTyping("room", activeRoom.id, txt.trim().length > 0);
                }}
                style={[s.input, { minHeight: 72 }]}
              />
              <Button
                title="Send message"
                disabled={busy || !roomDraft.trim()}
                onPress={() =>
                  void act(async () => {
                    void triggerHaptic("light");
                    await request(`/api/rooms/${activeRoom.id}/messages`, {
                      body: roomDraft,
                    });
                    pingTyping("room", activeRoom.id, false);
                    setRoomDraft("");
                  })
                }
              />
            </View>
          )}

          {/* ================= 1-ON-1 PEERS (E2EE) ================= */}
          {section === "peers" && !chat && (
            <View style={{ gap: 14 }}>
              <View style={s.segments}>
                {(["friends", "similar"] as const).map((value) => (
                  <Pressable
                    key={value}
                    onPress={() => setPeerSub(value)}
                    style={[
                      s.segment,
                      peerSub === value && { backgroundColor: palette.accent },
                    ]}
                  >
                    <Text
                      style={[
                        s.segmentText,
                        peerSub === value && { color: activeFg },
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
                        <Text selectable style={s.code}>
                          {invite}
                        </Text>
                      </View>
                      <Button
                        title="Share friend invite"
                        onPress={() =>
                          void act(() =>
                            shareCode(
                              "Moxie Friend Invite",
                              `Join me on Moxie with code: ${invite}`,
                              invite,
                            ),
                          )
                        }
                        disabled={busy}
                      />
                    </>
                  )}
                  <TextInput
                    value={code}
                    onChangeText={setCode}
                    autoCapitalize="characters"
                    autoCorrect={false}
                    maxLength={100}
                    placeholder="Paste your friend’s code"
                    placeholderTextColor={palette.muted}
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
                        setNotice("Request sent.");
                      })
                    }
                  />
                </View>
              ) : (
                <View style={s.card}>
                  <Text style={s.heading}>Find a similar mood</Text>
                  <View style={s.chipWrap}>
                    {moods.map((item) => (
                      <Pressable
                        key={item.id}
                        onPress={() => setSharedMood(item.id)}
                        style={[
                          s.tagChip,
                          sharedMood === item.id && s.tagChipActive,
                        ]}
                      >
                        <Text
                          style={[
                            s.tagChipText,
                            sharedMood === item.id && { color: activeFg },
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
                        ? "Update shared mood"
                        : "Share mood & find peers"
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
                    <Button
                      subtle
                      title="Stop sharing mood"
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
                  )}
                  {profile.discoverable &&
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
                    ))}
                </View>
              )}

              <Text style={s.heading}>Your connections</Text>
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
                        ? "Wants to connect with you"
                        : "Waiting for acceptance"}
                  </Text>
                  {connection.status === "accepted" ? (
                    <View style={{ gap: 8 }}>
                      <Button
                        title={`Chat with ${connection.peer.name}`}
                        onPress={() => openChat(connection)}
                      />
                      {removePromptId === connection.id ? (
                        <View style={s.subCard}>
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
                            title="Cancel"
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
                    <View style={{ gap: 8 }}>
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
                          connection.incoming ? "Decline" : "Cancel request"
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
                    </View>
                  )}
                </View>
              ))}
            </View>
          )}

          {section === "peers" && chat && (
            <ShakeView trigger={shakeKey}>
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
                <View style={{ gap: 4 }}>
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
                  {/* Small E2EE notice ONLY in peer-to-peer chats */}
                  <View style={s.e2eeRow}>
                    <Icon name="lock" size={11} color={palette.success} />
                    <Text style={{ fontSize: 11, fontWeight: "600", color: palette.success }}>
                      End-to-end encrypted
                    </Text>
                  </View>
                </View>

                {!messages.length && (
                  <Text style={ui.body}>Start with a little hello.</Text>
                )}
                {messages.map((message) => {
                  const readable = decryptPeerMessage(
                    message.body,
                    chat.peer.publicKey,
                    keyPair?.secretKey,
                    Boolean(message.encrypted),
                  );
                  return (
                    <View
                      key={message.id}
                      style={[
                        s.bubble,
                        message.sender === profile.id && {
                          backgroundColor: isDark ? "#353B27" : palette.sageMist,
                          alignSelf: "flex-end",
                        },
                      ]}
                    >
                      <Text style={s.bubbleSender}>
                        {message.sender === profile.id
                          ? "You"
                          : chat.peer.name}
                      </Text>
                      <Text style={s.bubbleText}>{readable}</Text>
                    </View>
                  );
                })}
                {typingNames.length > 0 && (
                  <TypingDots label={`${typingNames[0]} is typing…`} />
                )}
                <TextInput
                  multiline
                  maxLength={1000}
                  placeholder="Write a message…"
                  placeholderTextColor={palette.muted}
                  value={draft}
                  onChangeText={(txt) => {
                    setDraft(txt);
                    pingTyping("connection", chat.id, txt.trim().length > 0);
                  }}
                  editable={!busy}
                  style={[s.input, { minHeight: 76 }]}
                />
                <Button
                  title="Send message"
                  disabled={busy || !draft.trim()}
                  onPress={() =>
                    void act(async () => {
                      void triggerHaptic("light");
                      const body = canEncryptWithPeer
                        ? encryptPeerMessage(
                            draft,
                            chat.peer.publicKey!,
                            keyPair!.secretKey,
                          )
                        : draft;
                      await request(`/api/connections/${chat.id}/messages`, {
                        body,
                        encrypted: canEncryptWithPeer,
                      });
                      pingTyping("connection", chat.id, false);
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
                      setNotice("Blocked.");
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
                    <TextInput
                      multiline
                      placeholder="Describe the concern…"
                      placeholderTextColor={palette.muted}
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
            </ShakeView>
          )}
        </>
      )}
      <GuideVerifyChatModal
        visible={guideChatOpen}
        onClose={() => setGuideChatOpen(false)}
        token={token}
      />
    </View>
  );
}

function makeStyles(
  colors: ReturnType<typeof useTheme>["palette"],
  isDark: boolean,
) {
  return StyleSheet.create({
    headerBanner: {
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 24,
      padding: 22,
      gap: 8,
      overflow: "hidden",
      ...cardShadow,
    },
    authSplit: { flexDirection: "row", alignItems: "stretch" },
    gridWrap: { flexDirection: "row", flexWrap: "wrap", gap: 14 },
    gridCard: { flexBasis: "48%", flexGrow: 1, minWidth: 260 },
    card: {
      padding: 18,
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
    small: { fontSize: 12, lineHeight: 18, color: colors.muted },
    input: {
      padding: 12,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.card,
      fontSize: 14,
      color: colors.ink,
    },
    switchRow: { flexDirection: "row", gap: 10, alignItems: "center" },
    segmentsOuter: {
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 14,
      flexGrow: 0,
    },
    segmentsScroll: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      padding: 4,
      flexGrow: 1,
    },
    segmentPill: {
      flexGrow: 1,
      paddingVertical: 9,
      paddingHorizontal: 13,
      borderRadius: 10,
      alignItems: "center",
      justifyContent: "center",
    },
    segments: {
      flexDirection: "row",
      gap: 4,
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 4,
      borderRadius: 14,
    },
    segment: {
      flex: 1,
      paddingVertical: 9,
      paddingHorizontal: 6,
      borderRadius: 10,
      alignItems: "center",
    },
    segmentText: { fontSize: 12, fontWeight: "700", color: colors.ink },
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
      backgroundColor: isDark ? "#28221B" : colors.surface,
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
    e2eeRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
      alignSelf: "flex-start",
      backgroundColor: isDark ? "#1F2E1E" : "#EDF4E6",
      paddingHorizontal: 9,
      paddingVertical: 3,
      borderRadius: 999,
    },
  });
}
