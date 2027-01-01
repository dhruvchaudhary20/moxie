import React, { useState } from "react";
import {
  Linking,
  Platform,
  Pressable,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useTheme } from "../theme";
import { Button, cardShadow, Icon } from "../ui";
import type { ActivityViewProps } from "./types";

const STARTERS = [
  "Hey, just checking in on you today!",
  "Thinking of you — hope your day has a gentle moment.",
  "Want to catch up or take a quick walk soon?",
];

export function HelloActivity({
  onOpenCommunity,
  onFinish,
}: ActivityViewProps) {
  const { palette } = useTheme();
  const [message, setMessage] = useState(STARTERS[0]);
  const [sentChannel, setSentChannel] = useState<string | null>(null);
  const [notice, setNotice] = useState("");

  const canSend = message.trim().length >= 5;
  const unlocked = canSend && sentChannel !== null;

  async function shareNative() {
    if (!canSend) return;
    try {
      await Share.share({ message: message.trim() });
      setSentChannel("share");
      setNotice("Message shared. Tap Finish activity when ready.");
    } catch {
      setNotice("Sharing was cancelled. Try again whenever you’re ready.");
    }
  }

  async function copyWeb() {
    if (!canSend) return;
    let copied = false;
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(message.trim());
        copied = true;
      } catch {
        copied = false;
      }
    }
    setSentChannel("clipboard");
    setNotice(
      copied
        ? "Copied to clipboard! Paste it into a chat with someone you trust."
        : "Ready to send — select the message above to copy it.",
    );
  }

  async function openExternal(channel: "whatsapp" | "email") {
    if (!canSend) return;
    const encoded = encodeURIComponent(message.trim());
    const url =
      channel === "whatsapp"
        ? `https://wa.me/?text=${encoded}`
        : `mailto:?subject=${encodeURIComponent("A little hello")}&body=${encoded}`;
    setSentChannel(channel);
    setNotice(`Opened ${channel === "whatsapp" ? "WhatsApp" : "Email"} draft.`);
    try {
      await Linking.openURL(url);
    } catch {
      setNotice("Could not launch app — you can copy the text instead.");
    }
  }

  return (
    <View style={{ gap: 14 }}>
      <View
        style={[
          s.card,
          {
            backgroundColor: palette.tints.hello,
            borderColor: palette.border,
          },
        ]}
      >
        <Text style={[s.eyebrow, { color: palette.terracotta }]}>
          SEND A LITTLE HELLO
        </Text>
        <Text style={[s.label, { color: palette.ink }]}>
          Starter prompts (optional)
        </Text>
        <View style={{ gap: 7 }}>
          {STARTERS.map((starter) => (
            <Pressable
              key={starter}
              accessibilityRole="button"
              onPress={() => setMessage(starter)}
              style={[
                s.starter,
                {
                  backgroundColor:
                    message === starter ? palette.terracottaSoft : palette.card,
                  borderColor:
                    message === starter ? palette.terracotta : palette.border,
                },
              ]}
            >
              <Text style={{ fontSize: 12, color: palette.ink }}>{starter}</Text>
            </Pressable>
          ))}
        </View>

        <TextInput
          accessibilityLabel="Hello message"
          multiline
          maxLength={400}
          placeholder="Write a kind note (at least 5 characters)…"
          placeholderTextColor={palette.muted}
          value={message}
          onChangeText={(value) => {
            setMessage(value);
          }}
          style={[
            s.input,
            {
              backgroundColor: palette.surface,
              borderColor: palette.border,
              color: palette.ink,
            },
          ]}
          textAlignVertical="top"
        />

        {Platform.OS === "web" ? (
          <View style={{ gap: 8 }}>
            <Button
              terracotta
              icon="copy"
              title="Send via Share / Copy Message"
              disabled={!canSend}
              onPress={() => void copyWeb()}
            />
            <View style={{ flexDirection: "row", gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Button
                  compact
                  subtle
                  icon="message-circle"
                  title="WhatsApp"
                  disabled={!canSend}
                  onPress={() => void openExternal("whatsapp")}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Button
                  compact
                  subtle
                  icon="mail"
                  title="Email"
                  disabled={!canSend}
                  onPress={() => void openExternal("email")}
                />
              </View>
            </View>
          </View>
        ) : (
          <Button
            terracotta
            icon="send"
            title="Send via Share / Messaging"
            disabled={!canSend}
            onPress={() => void shareNative()}
          />
        )}

        {!!notice && (
          <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
            <Icon name="check-circle" size={14} color={palette.success} />
            <Text style={{ fontSize: 12, color: palette.success, flex: 1 }}>
              {notice}
            </Text>
          </View>
        )}

        {onOpenCommunity && (
          <Button
            secondary
            icon="users"
            title="Message a Moxie Community connection"
            onPress={() => {
              if (canSend) setSentChannel("community");
              onOpenCommunity();
            }}
          />
        )}
      </View>

      <Button
        icon="check"
        title={
          unlocked
            ? "Finish activity"
            : "Write a message & tap Send to unlock"
        }
        disabled={!unlocked}
        onPress={() =>
          onFinish(`Shared a kind note via ${sentChannel}.`, {
            type: "hello",
            timestamp: Date.now(),
            message: message.trim().slice(0, 200),
            channel: sentChannel ?? "share",
          })
        }
      />
    </View>
  );
}

const s = StyleSheet.create({
  card: {
    borderRadius: 26,
    borderWidth: 1,
    padding: 20,
    gap: 13,
    ...cardShadow,
  },
  eyebrow: { fontSize: 10, fontWeight: "700", letterSpacing: 1.6 },
  label: { fontSize: 12, fontWeight: "700" },
  starter: {
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  input: {
    minHeight: 98,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    fontSize: 14,
    lineHeight: 20,
  },
});
