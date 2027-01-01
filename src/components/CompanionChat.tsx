import React, { useRef, useState } from "react";
import {
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import type { Mood } from "../domain";
import { api } from "../services/api";
import { triggerHaptic } from "../services/haptics";
import { useTheme } from "../theme";
import { cardShadow, Icon, serif } from "../ui";
import { TypingDots } from "./TypingDots";

type ActionChip = {
  label: string;
  kind: "helpline" | "circles" | "faq" | "rooms" | "activity";
  activityId?: string;
};

type ChatEntry = {
  id: string;
  role: "user" | "assistant";
  text: string;
  actions?: ActionChip[];
  source?: string;
};

const STARTERS = [
  "I can't stop overthinking tonight",
  "Exam pressure feels overwhelming",
  "I'm having trouble sleeping",
  "Feeling lonely lately",
];

function RichText({ text, color }: { text: string; color: string }) {
  // Lightweight safe bold renderer for **emphasized** segments
  const segments = text.split(/(\*\*[^*]+\*\*)/g);
  return (
    <Text style={{ fontSize: 13.5, lineHeight: 20, color }}>
      {segments.map((seg, idx) =>
        seg.startsWith("**") && seg.endsWith("**") ? (
          <Text key={idx} style={{ fontWeight: "700" }}>
            {seg.slice(2, -2)}
          </Text>
        ) : (
          seg
        ),
      )}
    </Text>
  );
}

export function CompanionChat({
  token,
  mood,
  onOpenCircles,
  onOpenFaq,
  onOpenRooms,
  onOpenActivity,
}: {
  token: string;
  mood: Mood | null;
  onOpenCircles: () => void;
  onOpenFaq: () => void;
  onOpenRooms: () => void;
  onOpenActivity?: (activityId: string) => void;
}) {
  const { palette, isDark } = useTheme();
  const [messages, setMessages] = useState<ChatEntry[]>([
    {
      id: "welcome",
      role: "assistant",
      text: "Hey — I'm **Moxie Companion**. If you don't feel ready to talk to a person or Guide yet, you can share what's on your mind here. I'll suggest grounded resets, help you untangle thoughts, or point you to a verified Guide inside Circles when needed.",
      actions: [
        { label: "Explore Guide Circles", kind: "circles" },
        { label: "4-2-4 Breathing", kind: "activity", activityId: "breathe" },
      ],
    },
  ]);
  const [draft, setDraft] = useState("");
  const [thinking, setThinking] = useState(false);
  const [error, setError] = useState("");
  const scrollRef = useRef<React.ElementRef<typeof ScrollView>>(null);
  const seqRef = useRef(1);

  const sendMessage = async (rawText: string) => {
    const clean = rawText.trim();
    if (!clean || thinking) return;
    void triggerHaptic("light");
    setError("");
    setDraft("");

    const userMsg: ChatEntry = {
      id: `u-${seqRef.current++}`,
      role: "user",
      text: clean,
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setThinking(true);
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);

    try {
      const res = await api<{
        reply: string;
        intent: string;
        suggestGuide: boolean;
        actions: ActionChip[];
        source?: string;
      }>("/api/companion", {
        method: "POST",
        token,
        body: {
          message: clean,
          mood,
          history: nextHistory
            .slice(-8)
            .map((m) => ({ role: m.role, text: m.text })),
        },
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${seqRef.current++}`,
          role: "assistant",
          text: res.reply,
          actions: res.actions,
          source: res.source,
        },
      ]);
      void triggerHaptic("selection");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not reach Moxie Companion right now.",
      );
    } finally {
      setThinking(false);
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);
    }
  };

  const handleAction = (chip: ActionChip) => {
    void triggerHaptic("selection");
    if (chip.kind === "helpline") {
      void Linking.openURL("tel:14416").catch(() => {});
    } else if (chip.kind === "circles") {
      onOpenCircles();
    } else if (chip.kind === "faq") {
      onOpenFaq();
    } else if (chip.kind === "rooms") {
      onOpenRooms();
    } else if (chip.kind === "activity" && chip.activityId) {
      onOpenActivity?.(chip.activityId);
    }
  };

  return (
    <View
      style={[
        s.card,
        { backgroundColor: palette.surface, borderColor: palette.border },
      ]}
    >
      <View style={s.header}>
        <View
          style={[
            s.badgeOrb,
            { backgroundColor: palette.sageMist, borderColor: palette.accent },
          ]}
        >
          <Icon name="cpu" size={18} color={palette.accent} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[s.title, { color: palette.ink }]}>
            Moxie Companion
          </Text>
          <Text style={{ fontSize: 11.5, color: palette.muted }}>
            Built-in wellness assistant · not a human therapist
          </Text>
        </View>
        {messages.length > 1 && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear companion chat"
            onPress={() => {
              void triggerHaptic("light");
              setMessages((prev) => prev.slice(0, 1));
              setError("");
            }}
            style={[
              s.resetBtn,
              { backgroundColor: palette.card, borderColor: palette.border },
            ]}
          >
            <Icon name="refresh-cw" size={14} color={palette.muted} />
          </Pressable>
        )}
      </View>

      <ScrollView
        ref={scrollRef}
        style={s.feed}
        contentContainerStyle={{ gap: 10, paddingVertical: 6 }}
        showsVerticalScrollIndicator={false}
        nestedScrollEnabled
      >
        {messages.map((m) => {
          const isUser = m.role === "user";
          return (
            <View
              key={m.id}
              style={[
                s.bubble,
                isUser
                  ? {
                      alignSelf: "flex-end",
                      backgroundColor: isDark ? "#353B27" : palette.sageMist,
                      borderColor: palette.accent,
                    }
                  : {
                      alignSelf: "flex-start",
                      backgroundColor: palette.card,
                      borderColor: palette.border,
                    },
              ]}
            >
              <Text
                style={{
                  fontSize: 10.5,
                  fontWeight: "700",
                  color: palette.muted,
                  marginBottom: 2,
                }}
              >
                {isUser ? "You" : "Moxie Companion"}
              </Text>
              <RichText text={m.text} color={palette.ink} />
              {!isUser && m.actions && m.actions.length > 0 && (
                <View style={s.chipRow}>
                  {m.actions.map((chip) => (
                    <Pressable
                      key={`${m.id}-${chip.label}`}
                      onPress={() => handleAction(chip)}
                      style={[
                        s.actionChip,
                        {
                          backgroundColor:
                            chip.kind === "helpline"
                              ? palette.terracotta
                              : palette.surface,
                          borderColor:
                            chip.kind === "helpline"
                              ? palette.terracotta
                              : palette.accent,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: 11.5,
                          fontWeight: "700",
                          color:
                            chip.kind === "helpline"
                              ? "#FFFBF0"
                              : palette.accent,
                        }}
                      >
                        {chip.label} ↗
                      </Text>
                    </Pressable>
                  ))}
                </View>
              )}
            </View>
          );
        })}

        {thinking && <TypingDots label="Thinking…" />}
      </ScrollView>

      {messages.length === 1 && !thinking && (
        <View style={s.chipRow}>
          {STARTERS.map((prompt) => (
            <Pressable
              key={prompt}
              onPress={() => void sendMessage(prompt)}
              style={[
                s.starterChip,
                { backgroundColor: palette.card, borderColor: palette.border },
              ]}
            >
              <Text style={{ fontSize: 11.5, fontWeight: "600", color: palette.ink }}>
                {prompt}
              </Text>
            </Pressable>
          ))}
        </View>
      )}

      {!!error && (
        <Text style={{ fontSize: 12, color: palette.error }}>{error}</Text>
      )}

      <View style={s.composer}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          placeholder="Tell Moxie Companion what's on your mind…"
          placeholderTextColor={palette.muted}
          returnKeyType="send"
          onSubmitEditing={() => void sendMessage(draft)}
          maxLength={1200}
          style={[
            s.input,
            {
              color: palette.ink,
              backgroundColor: palette.card,
              borderColor: palette.border,
            },
          ]}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Send message"
          disabled={thinking || !draft.trim()}
          onPress={() => void sendMessage(draft)}
          style={[
            s.sendBtn,
            {
              backgroundColor:
                thinking || !draft.trim() ? palette.border : palette.accent,
            },
          ]}
        >
          <Icon
            name="send"
            size={16}
            color={isDark ? "#14110E" : "#FFFBF0"}
          />
        </Pressable>
      </View>

      <Text
        style={{
          fontSize: 11,
          color: palette.muted,
          textAlign: "center",
          lineHeight: 15,
        }}
      >
        For crisis support in India call Tele-MANAS 14416 (24×7, free). Conversations are not saved to your public profile.
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: 22,
    padding: 16,
    gap: 12,
    ...cardShadow,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  badgeOrb: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontFamily: serif,
    fontSize: 19,
    fontWeight: "700",
  },
  resetBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  feed: {
    maxHeight: 380,
    minHeight: 180,
  },
  bubble: {
    maxWidth: "92%",
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 13,
    paddingVertical: 10,
    gap: 4,
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 4,
  },
  actionChip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  starterChip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  composer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontSize: 13.5,
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
  },
});
