import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { api, type SupportTicket } from "../services/api";
import { useTheme } from "../theme";
import { AnimatedNotice, Button, Icon, serif } from "../ui";

const CATEGORIES = [
  { id: "account", label: "Account" },
  { id: "guide", label: "Guide ID" },
  { id: "bug", label: "Bug" },
  { id: "safety", label: "Safety" },
  { id: "feedback", label: "Feedback" },
];

export function SupportModal({
  visible,
  onClose,
  token,
}: {
  visible: boolean;
  onClose: () => void;
  token: string | null;
}) {
  const { palette } = useTheme();
  const [category, setCategory] = useState("account");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!visible || !token) return;
    let active = true;
    void Promise.resolve().then(() => {
      if (active) setLoading(true);
    });
    api<{ tickets: SupportTicket[] }>("/api/support/tickets", { token })
      .then((res) => {
        if (active) setTickets(res.tickets);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [visible, token]);

  async function submit() {
    if (!token) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api("/api/support/tickets", {
        method: "POST",
        token,
        body: { category, subject: subject.trim(), body: body.trim() },
      });
      setSubject("");
      setBody("");
      setNotice("Support ticket sent! Replies appear here and in your Community Inbox.");
      const res = await api<{ tickets: SupportTicket[] }>("/api/support/tickets", { token });
      setTickets(res.tickets);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send ticket.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={s.backdrop}>
        <View
          style={[
            s.sheet,
            { backgroundColor: palette.card, borderColor: palette.border },
          ]}
        >
          <View style={s.header}>
            <Text style={[s.title, { color: palette.ink }]}>
              Help &amp; Support
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close help and support"
              onPress={onClose}
              style={{ padding: 6 }}
            >
              <Icon name="x" size={20} color={palette.ink} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={{ gap: 14 }} showsVerticalScrollIndicator={false}>
            <AnimatedNotice tone="error" message={error} />
            <AnimatedNotice tone="success" message={notice} />

            {!token ? (
              <Text style={{ fontSize: 13, color: palette.muted, lineHeight: 20 }}>
                Sign in to your Moxie account to send a support request and receive replies from the admin team.
              </Text>
            ) : (
              <>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 7 }}>
                  {CATEGORIES.map((c) => {
                    const active = category === c.id;
                    return (
                      <Pressable
                        key={c.id}
                        onPress={() => setCategory(c.id)}
                        style={[
                          s.catChip,
                          {
                            backgroundColor: active ? palette.accent : palette.surface,
                            borderColor: active ? palette.accent : palette.border,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: "700",
                            color: active ? "#FFFBF0" : palette.ink,
                          }}
                        >
                          {c.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <TextInput
                  placeholder="Subject (e.g., Help verifying Guide ID)"
                  placeholderTextColor={palette.muted}
                  value={subject}
                  onChangeText={setSubject}
                  maxLength={100}
                  style={[
                    s.input,
                    { backgroundColor: palette.surface, borderColor: palette.border, color: palette.ink },
                  ]}
                />
                <TextInput
                  placeholder="Describe how we can help…"
                  placeholderTextColor={palette.muted}
                  value={body}
                  onChangeText={setBody}
                  multiline
                  maxLength={2000}
                  style={[
                    s.input,
                    { minHeight: 84, backgroundColor: palette.surface, borderColor: palette.border, color: palette.ink },
                  ]}
                />
                <Button
                  title={busy ? "Sending request…" : "Submit support ticket"}
                  disabled={busy || !subject.trim() || !body.trim()}
                  onPress={() => void submit()}
                />

                <Text style={{ fontSize: 12, fontWeight: "700", color: palette.muted, marginTop: 6 }}>
                  YOUR PAST TICKETS
                </Text>
                {loading ? (
                  <ActivityIndicator color={palette.accent} />
                ) : tickets.length === 0 ? (
                  <Text style={{ fontSize: 12, color: palette.muted }}>
                    No tickets yet.
                  </Text>
                ) : (
                  tickets.map((t) => (
                    <View
                      key={t.id}
                      style={[
                        s.ticketCard,
                        { backgroundColor: palette.surface, borderColor: palette.border },
                      ]}
                    >
                      <View style={s.header}>
                        <Text style={{ fontSize: 13, fontWeight: "700", color: palette.ink, flex: 1 }}>
                          {t.subject}
                        </Text>
                        <Text style={{ fontSize: 11, fontWeight: "700", color: palette.accent }}>
                          {t.status.toUpperCase()}
                        </Text>
                      </View>
                      <Text style={{ fontSize: 12, color: palette.muted }}>{t.body}</Text>
                      {!!t.adminReply && (
                        <View
                          style={[
                            s.replyBox,
                            { backgroundColor: palette.sageMist, borderColor: palette.border },
                          ]}
                        >
                          <Text style={{ fontSize: 11, fontWeight: "700", color: palette.ink }}>
                            Moxie Team Reply
                          </Text>
                          <Text style={{ fontSize: 12, color: palette.ink }}>{t.adminReply}</Text>
                        </View>
                      )}
                    </View>
                  ))
                )}
              </>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.68)",
    justifyContent: "center",
    padding: 18,
  },
  sheet: {
    borderWidth: 1,
    borderRadius: 24,
    padding: 20,
    gap: 14,
    maxHeight: "90%",
    maxWidth: 500,
    width: "100%",
    alignSelf: "center",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  title: { fontFamily: serif, fontSize: 22, fontWeight: "700" },
  catChip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  input: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 13,
    paddingVertical: 10,
    fontSize: 14,
  },
  ticketCard: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    gap: 6,
  },
  replyBox: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    gap: 3,
    marginTop: 4,
  },
});
