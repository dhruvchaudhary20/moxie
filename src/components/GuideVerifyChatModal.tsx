import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  api,
  apiBase,
  type GuideMessage,
  type GuideMessagesResponse,
} from "../services/api";
import { useTheme } from "../theme";
import { Button, Icon, serif } from "../ui";
import { pickChatAttachment, type PickedFile } from "./MediaPickers";

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunk = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  if (typeof globalThis.btoa === "function") return globalThis.btoa(binary);
  return "";
}

function AttachmentView({
  msg,
  token,
}: {
  msg: GuideMessage;
  token: string;
}) {
  const { palette } = useTheme();
  const [imgUri, setImgUri] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const isImage = Boolean(msg.attachmentMime?.startsWith("image/"));
  const url = `${apiBase}/api/guide/messages/${msg.id}/attachment`;

  useEffect(() => {
    if (!isImage || !msg.hasAttachment || !apiBase) return;
    let alive = true;
    let blobUrl: string | null = null;
    void (async () => {
      try {
        const res = await fetch(url, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) return;
        if (Platform.OS === "web") {
          const blob = await res.blob();
          blobUrl = URL.createObjectURL(blob);
          if (alive) setImgUri(blobUrl);
        } else {
          const buf = await res.arrayBuffer();
          const b64 = arrayBufferToBase64(buf);
          if (alive && b64) {
            setImgUri(`data:${msg.attachmentMime || "image/jpeg"};base64,${b64}`);
          }
        }
      } catch {
        // Non-fatal preview error
      }
    })();
    return () => {
      alive = false;
      if (blobUrl && typeof URL !== "undefined") URL.revokeObjectURL(blobUrl);
    };
  }, [isImage, msg.hasAttachment, msg.attachmentMime, token, url]);

  const handleDownload = async () => {
    setBusy(true);
    setErr("");
    try {
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Could not download attachment.");
      if (Platform.OS === "web") {
        const blob = await res.blob();
        const dl = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = dl;
        a.download = msg.attachmentName || "attachment";
        a.click();
        setTimeout(() => URL.revokeObjectURL(dl), 1500);
      } else {
        const buf = await res.arrayBuffer();
        const b64 = arrayBufferToBase64(buf);
        const dataUrl = `data:${msg.attachmentMime || "application/octet-stream"};base64,${b64}`;
        await Linking.openURL(dataUrl).catch(() => {
          setErr("Saved attachment is available on the web portal.");
        });
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Download failed.");
    } finally {
      setBusy(false);
    }
  };

  if (isImage && imgUri) {
    return (
      <Pressable
        onPress={() => {
          if (Platform.OS === "web") window.open(imgUri, "_blank");
        }}
        style={{ gap: 4 }}
      >
        <Image
          source={{ uri: imgUri }}
          accessibilityLabel={msg.attachmentName || "Attachment image"}
          style={[s.attImg, { borderColor: palette.border }]}
        />
        <Text style={{ fontSize: 10.5, color: palette.muted }}>
          {msg.attachmentName || "Image"}
        </Text>
      </Pressable>
    );
  }

  return (
    <View style={{ gap: 4 }}>
      <Pressable
        accessibilityRole="button"
        onPress={() => void handleDownload()}
        disabled={busy}
        style={[
          s.attDoc,
          { backgroundColor: palette.card, borderColor: palette.border },
        ]}
      >
        <Icon name="paperclip" size={14} color={palette.ink} />
        <Text
          numberOfLines={1}
          style={{ flex: 1, fontSize: 12, fontWeight: "700", color: palette.ink }}
        >
          {busy ? "Opening…" : msg.attachmentName || "Document"}
        </Text>
        <Icon name="download" size={14} color={palette.muted} />
      </Pressable>
      {!!err && (
        <Text style={{ fontSize: 10.5, color: palette.error }}>{err}</Text>
      )}
    </View>
  );
}

export function GuideVerifyChatModal({
  visible,
  token,
  onClose,
}: {
  visible: boolean;
  token: string | null;
  onClose: () => void;
}) {
  const { palette, isDark } = useTheme();
  const scrollRef = useRef<React.ElementRef<typeof ScrollView>>(null);
  const [data, setData] = useState<GuideMessagesResponse | null>(null);
  const [sending, setSending] = useState(false);
  const [draft, setDraft] = useState("");
  const [att, setAtt] = useState<PickedFile | null>(null);
  const [error, setError] = useState("");

  const loadThread = useCallback(async () => {
    if (!token) return;
    try {
      const res = await api<GuideMessagesResponse>("/api/guide/messages", {
        token,
      });
      setData(res);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load chat.");
    }
  }, [token]);

  useEffect(() => {
    if (!visible || !token) return;
    let alive = true;
    const tick = async () => {
      try {
        const res = await api<GuideMessagesResponse>("/api/guide/messages", {
          token,
        });
        if (!alive) return;
        setData(res);
        setError("");
      } catch (e) {
        if (!alive) return;
        setError(e instanceof Error ? e.message : "Could not load chat.");
      }
    };
    const init = setTimeout(() => void tick(), 0);
    const id = setInterval(() => {
      void tick();
    }, 4000);
    return () => {
      alive = false;
      clearTimeout(init);
      clearInterval(id);
    };
  }, [visible, token]);

  const handleAttach = async () => {
    setError("");
    try {
      const picked = await pickChatAttachment();
      if (picked) setAtt(picked);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not attach file.");
    }
  };

  const handleSend = async () => {
    if (!token || sending || (!draft.trim() && !att)) return;
    setSending(true);
    setError("");
    try {
      await api("/api/guide/messages", {
        method: "POST",
        token,
        body: {
          body: draft.trim(),
          ...(att
            ? {
                attachmentName: att.name,
                attachmentMime: att.mime,
                attachmentData: att.dataUrl,
              }
            : {}),
        },
      });
      setDraft("");
      setAtt(null);
      await loadThread();
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 120);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not send message.");
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: palette.canvas }}>
        <View style={[s.header, { borderBottomColor: palette.border }]}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[s.title, { color: palette.ink }]}>
              Guide Verification Chat
            </Text>
            <Text style={{ fontSize: 12, color: palette.muted }}>
              {data?.application
                ? `Status: ${data.application.status.toUpperCase()} · ${data.application.licenseNumber}`
                : "Message Moxie Review Team & upload supporting docs"}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={onClose}
            style={[s.closeBtn, { backgroundColor: palette.surface, borderColor: palette.border }]}
          >
            <Icon name="x" size={18} color={palette.ink} />
          </Pressable>
        </View>

        <ScrollView
          ref={scrollRef}
          style={{ flex: 1 }}
          contentContainerStyle={{ padding: 16, gap: 10 }}
          onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: false })}
        >
          {!data && !error && (
            <ActivityIndicator color={palette.accent} style={{ marginTop: 24 }} />
          )}

          {data && !data.application && (
            <View
              style={[
                s.emptyCard,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              <Icon name="award" size={26} color={palette.muted} />
              <Text style={{ fontSize: 14, fontWeight: "700", color: palette.ink }}>
                No Guide application yet
              </Text>
              <Text style={{ fontSize: 12.5, color: palette.muted, textAlign: "center" }}>
                Submit your Guide application from Account first, then use this thread to reply or send extra verification documents.
              </Text>
            </View>
          )}

          {data?.application && data.messages.length === 0 && (
            <View
              style={[
                s.emptyCard,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              <Icon name="message-circle" size={26} color={palette.muted} />
              <Text style={{ fontSize: 14, fontWeight: "700", color: palette.ink }}>
                Direct line to Moxie Review
              </Text>
              <Text style={{ fontSize: 12.5, color: palette.muted, textAlign: "center" }}>
                Share additional certificates, degree scans, PDFs, or questions about your verification here.
              </Text>
            </View>
          )}

          {data?.messages.map((m) => {
            const isUser = m.senderRole === "user";
            return (
              <View
                key={m.id}
                style={[
                  s.bubble,
                  isUser
                    ? {
                        alignSelf: "flex-end",
                        backgroundColor: palette.sageMist,
                        borderColor: palette.accent,
                      }
                    : {
                        alignSelf: "flex-start",
                        backgroundColor: palette.card,
                        borderColor: palette.border,
                      },
                ]}
              >
                <Text style={{ fontSize: 10.5, fontWeight: "700", color: palette.muted }}>
                  {isUser ? "You" : `Moxie Review Team (${m.senderName})`} ·{" "}
                  {new Date(m.created).toLocaleString()}
                </Text>
                {!!m.body && (
                  <Text style={{ fontSize: 13.5, color: palette.ink, lineHeight: 19 }}>
                    {m.body}
                  </Text>
                )}
                {m.hasAttachment && token && (
                  <AttachmentView msg={m} token={token} />
                )}
              </View>
            );
          })}
        </ScrollView>

        {data?.application && (
          <View
            style={[
              s.composer,
              { backgroundColor: palette.surface, borderTopColor: palette.border },
            ]}
          >
            {!!error && (
              <Text style={{ fontSize: 12, color: palette.error }}>{error}</Text>
            )}
            {att && (
              <View
                style={[
                  s.attPill,
                  { backgroundColor: palette.card, borderColor: palette.border },
                ]}
              >
                <Icon name="paperclip" size={14} color={palette.accent} />
                <Text numberOfLines={1} style={{ flex: 1, fontSize: 12, fontWeight: "700", color: palette.ink }}>
                  {att.name}
                </Text>
                <Pressable onPress={() => setAtt(null)}>
                  <Icon name="x" size={15} color={palette.muted} />
                </Pressable>
              </View>
            )}
            <View style={s.composerRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Attach image or document"
                onPress={() => void handleAttach()}
                style={[
                  s.attachBtn,
                  { backgroundColor: palette.card, borderColor: palette.border },
                ]}
              >
                <Icon name="paperclip" size={18} color={palette.ink} />
              </Pressable>
              <TextInput
                value={draft}
                onChangeText={setDraft}
                placeholder="Write a message or send docs…"
                placeholderTextColor={palette.muted}
                multiline
                maxLength={2000}
                style={[
                  s.input,
                  {
                    backgroundColor: isDark ? "#1C1814" : "#FFFDF6",
                    borderColor: palette.border,
                    color: palette.ink,
                  },
                ]}
              />
              <Button
                compact
                title={sending ? "…" : "Send"}
                disabled={sending || (!draft.trim() && !att)}
                onPress={() => void handleSend()}
              />
            </View>
          </View>
        )}
      </SafeAreaView>
    </Modal>
  );
}

const s = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  title: { fontFamily: serif, fontSize: 20, fontWeight: "700" },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyCard: {
    borderWidth: 1,
    borderRadius: 20,
    padding: 24,
    alignItems: "center",
    gap: 8,
    marginTop: 18,
  },
  bubble: {
    maxWidth: "84%",
    borderWidth: 1,
    borderRadius: 16,
    padding: 12,
    gap: 6,
  },
  attImg: {
    width: 210,
    height: 160,
    borderRadius: 12,
    borderWidth: 1,
    resizeMode: "cover",
  },
  attDoc: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  composer: {
    borderTopWidth: 1,
    padding: 12,
    gap: 8,
  },
  attPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  composerRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
  },
  attachBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  input: {
    flex: 1,
    minHeight: 42,
    maxHeight: 110,
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
  },
});
