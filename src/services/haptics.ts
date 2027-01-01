import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

const HAPTICS_KEY = "moxie.haptics.v1";
let hapticsEnabled = true;

void AsyncStorage.getItem(HAPTICS_KEY)
  .then((val) => {
    if (val === "0") hapticsEnabled = false;
  })
  .catch(() => {});

export function isHapticsEnabled() {
  return hapticsEnabled;
}

export async function setHapticsEnabled(next: boolean) {
  hapticsEnabled = next;
  await AsyncStorage.setItem(HAPTICS_KEY, next ? "1" : "0").catch(() => {});
}

async function getMod() {
  if (Platform.OS === "web") return null;
  try {
    return await import("expo-haptics");
  } catch {
    return null;
  }
}

export async function triggerHaptic(
  kind: "light" | "medium" | "success" | "error" | "selection" = "light",
) {
  if (!hapticsEnabled) return;
  const H = await getMod();
  if (!H) return;
  try {
    if (kind === "selection") await H.selectionAsync();
    else if (kind === "success")
      await H.notificationAsync(H.NotificationFeedbackType.Success);
    else if (kind === "error")
      await H.notificationAsync(H.NotificationFeedbackType.Error);
    else if (kind === "medium")
      await H.impactAsync(H.ImpactFeedbackStyle.Medium);
    else await H.impactAsync(H.ImpactFeedbackStyle.Light);
  } catch {
    // Non-fatal on devices without haptics motor
  }
}
