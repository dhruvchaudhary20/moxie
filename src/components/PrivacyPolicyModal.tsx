import React, { useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useTheme } from "../theme";
import { Button, Icon, serif } from "../ui";

export function PrivacyPolicyModal({
  visible,
  onClose,
  userName,
  completedCount,
  savedCount,
  localDataLoaded,
  onResetLocalData,
}: {
  visible: boolean;
  onClose: () => void;
  userName: string | null;
  completedCount: number;
  savedCount: number;
  localDataLoaded: boolean;
  onResetLocalData: () => void;
}) {
  const { palette } = useTheme();
  const [confirmClear, setConfirmClear] = useState(false);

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
              Privacy Policy &amp; Data
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close privacy policy"
              onPress={() => {
                setConfirmClear(false);
                onClose();
              }}
              style={{ padding: 6 }}
            >
              <Icon name="x" size={20} color={palette.ink} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={{ gap: 14 }} showsVerticalScrollIndicator={false}>
            {[
              {
                icon: "camera" as const,
                title: "On-device camera & ML",
                body: "Your selfie expression scan runs locally on your phone or browser. Photos are never uploaded, stored on our server, or used for identity tracking.",
              },
              {
                icon: "lock" as const,
                title: "End-to-end encrypted peer chats",
                body: "1-on-1 peer-to-peer messages are encrypted on your device using X25519 + XSalsa20-Poly1305 before leaving the app. Only encrypted message envelopes are stored on the server.",
              },
              {
                icon: "database" as const,
                title: "Security & data separation",
                body: "Passwords are hashed with scrypt + random salt and checked in constant time. Sessions use SHA-256 hashed tokens. Local check-ins, journals, streaks, and bookmarks are scoped separately per signed-in account.",
              },
              {
                icon: "shield" as const,
                title: "Guide verification & community safety",
                body: "Specialist Guides submit certification/degree documents for manual review before hosting Circles. Documents are accessible only to authenticated server admins for verification.",
              },
            ].map((item) => (
              <View
                key={item.title}
                style={[
                  s.block,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <Icon name={item.icon} size={15} color={palette.accent} />
                  <Text style={{ fontSize: 13, fontWeight: "700", color: palette.ink }}>
                    {item.title}
                  </Text>
                </View>
                <Text style={{ fontSize: 12, color: palette.muted, lineHeight: 18 }}>
                  {item.body}
                </Text>
              </View>
            ))}

            {/* Moved Local Device Data Controls */}
            <View
              style={[
                s.block,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              <Text style={{ fontSize: 13, fontWeight: "700", color: palette.ink }}>
                Local device data
              </Text>
              <Text style={{ fontSize: 12, color: palette.muted, lineHeight: 18 }}>
                {completedCount} completed {completedCount === 1 ? "moment" : "moments"} ·{" "}
                {savedCount} saved {savedCount === 1 ? "activity" : "activities"} stored for{" "}
                {userName || "this guest profile"}.
              </Text>
              {!confirmClear ? (
                <Button
                  subtle
                  compact
                  title="Reset local check-ins, journal & saved data"
                  disabled={!localDataLoaded}
                  onPress={() => setConfirmClear(true)}
                />
              ) : (
                <View style={{ gap: 8 }}>
                  <Text style={{ fontSize: 12, color: palette.error }}>
                    This permanently clears local bookmarks, history, journals, and streaks on this device.
                  </Text>
                  <Button
                    danger
                    compact
                    title="Yes, reset my local data"
                    onPress={() => {
                      onResetLocalData();
                      setConfirmClear(false);
                      onClose();
                    }}
                  />
                  <Button
                    subtle
                    compact
                    title="Cancel"
                    onPress={() => setConfirmClear(false)}
                  />
                </View>
              )}
            </View>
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
    maxHeight: "88%",
    maxWidth: 520,
    width: "100%",
    alignSelf: "center",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  title: { fontFamily: serif, fontSize: 22, fontWeight: "700" },
  block: { borderWidth: 1, borderRadius: 16, padding: 14, gap: 8 },
});
