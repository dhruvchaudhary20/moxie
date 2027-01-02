import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { InboxNotification } from "../services/api";
import { useTheme } from "../theme";
import { Button, cardShadow, Icon } from "../ui";

const ICON_BY_KIND: Record<string, React.ComponentProps<typeof Icon>["name"]> = {
  circle_join: "users",
  circle_guide: "book-open",
  circle_message: "message-circle",
  room_join: "hash",
  room_message: "message-square",
  peer_invite: "user-plus",
  peer_accepted: "user-check",
  peer_message: "message-square",
  guide_review: "award",
  guide_email: "mail",
  guide_message: "file-text",
  support_reply: "help-circle",
  security: "shield",
};

export function CommunityInboxView({
  notifications,
  unreadCount,
  silent,
  busy,
  onOpenSettings,
  onMarkRead,
  onMarkAllRead,
  onClearAll,
  onOpenNotification,
}: {
  notifications: InboxNotification[];
  unreadCount: number;
  silent: boolean;
  busy: boolean;
  onOpenSettings?: () => void;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onClearAll: () => void;
  onOpenNotification: (item: InboxNotification) => void;
}) {
  const { palette } = useTheme();

  return (
    <View style={{ gap: 14 }}>
      <View
        style={[
          s.card,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        <View style={s.rowBetween}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ fontSize: 16, fontWeight: "700", color: palette.ink }}>
              Inbox {unreadCount > 0 ? `(${unreadCount} unread)` : ""}
            </Text>
            <Text style={{ fontSize: 12, color: palette.muted }}>
              Circle joins, room updates, peer invites, and replies.
            </Text>
          </View>
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={onOpenSettings}
          disabled={!onOpenSettings}
          style={[
            s.silentRow,
            { backgroundColor: palette.card, borderColor: palette.border },
          ]}
        >
          <Icon
            name={silent ? "bell-off" : "bell"}
            size={15}
            color={silent ? palette.muted : palette.accent}
          />
          <Text style={{ flex: 1, fontSize: 12, fontWeight: "600", color: palette.muted }}>
            {silent ? "Alerts muted" : "Alerts active"} · Manage notification sound in Settings
          </Text>
          {onOpenSettings && (
            <Icon name="chevron-right" size={16} color={palette.muted} />
          )}
        </Pressable>

        {notifications.length > 0 && (
          <View style={{ flexDirection: "row", gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Button
                compact
                secondary
                title="Mark all read"
                disabled={busy || unreadCount === 0}
                onPress={onMarkAllRead}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Button
                compact
                subtle
                title="Clear inbox"
                disabled={busy}
                onPress={onClearAll}
              />
            </View>
          </View>
        )}
      </View>

      {notifications.length === 0 ? (
        <View
          style={[
            s.card,
            { backgroundColor: palette.surface, borderColor: palette.border, alignItems: "center", paddingVertical: 28 },
          ]}
        >
          <Icon name="inbox" size={26} color={palette.muted} />
          <Text style={{ fontSize: 14, fontWeight: "600", color: palette.ink }}>
            All caught up
          </Text>
          <Text style={{ fontSize: 12, color: palette.muted, textAlign: "center" }}>
            When someone joins your Circle, room, or sends an invite, it will appear here.
          </Text>
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          {notifications.map((item) => (
            <Pressable
              key={item.id}
              onPress={() => {
                if (!item.isRead) onMarkRead(item.id);
                onOpenNotification(item);
              }}
              style={[
                s.item,
                {
                  backgroundColor: item.isRead ? palette.surface : palette.card,
                  borderColor: item.isRead ? palette.border : palette.accent,
                },
              ]}
            >
              <View
                style={[
                  s.iconOrb,
                  {
                    backgroundColor: item.isRead
                      ? palette.canvas
                      : palette.sageMist,
                  },
                ]}
              >
                <Icon
                  name={ICON_BY_KIND[item.kind] ?? "bell"}
                  size={16}
                  color={item.isRead ? palette.muted : palette.accent}
                />
              </View>
              <View style={{ flex: 1, gap: 3 }}>
                <View style={s.rowBetween}>
                  <Text
                    style={{
                      fontSize: 13.5,
                      fontWeight: item.isRead ? "600" : "800",
                      color: palette.ink,
                      flex: 1,
                    }}
                  >
                    {item.title}
                  </Text>
                  {!item.isRead && (
                    <View
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: 4,
                        backgroundColor: palette.terracotta,
                      }}
                    />
                  )}
                </View>
                <Text style={{ fontSize: 12.5, color: palette.muted, lineHeight: 18 }}>
                  {item.body}
                </Text>
              </View>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: 20,
    padding: 16,
    gap: 12,
    ...cardShadow,
  },
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  silentRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
  },
  item: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    borderWidth: 1,
    borderRadius: 16,
    padding: 13,
    ...cardShadow,
  },
  iconOrb: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
});
