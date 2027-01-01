import { Platform } from "react-native";

let configured = false;

async function loadNotifications() {
  if (Platform.OS === "web") return null;
  try {
    const mod = await import("expo-notifications");
    if (!configured) {
      configured = true;
      mod.setNotificationHandler({
        handleNotification: async () => ({
          shouldShowBanner: true,
          shouldShowList: true,
          shouldPlaySound: true,
          shouldSetBadge: false,
        }),
      });
    }
    return mod;
  } catch {
    return null;
  }
}

export async function requestNotificationPermission(): Promise<boolean> {
  const Notifications = await loadNotifications();
  if (!Notifications) return false;
  try {
    const current = await Notifications.getPermissionsAsync();
    if (current.granted) return true;
    const req = await Notifications.requestPermissionsAsync();
    return Boolean(req.granted);
  } catch {
    return false;
  }
}

export async function showLocalCommunityNotification(
  title: string,
  body: string,
  silent: boolean,
): Promise<void> {
  if (silent) return;
  const Notifications = await loadNotifications();
  if (!Notifications) return;
  try {
    const perms = await Notifications.getPermissionsAsync();
    if (!perms.granted) return;
    await Notifications.scheduleNotificationAsync({
      content: { title, body, sound: silent ? undefined : "default" },
      trigger: null,
    });
  } catch {
    // Non-fatal on devices without notification support
  }
}
