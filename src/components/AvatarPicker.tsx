import React from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { readAsStringAsync } from "expo-file-system/legacy";
import { clearAutoLockSuppression, suppressNextAutoLock } from "./AppLockGate";
import { useTheme } from "../theme";
import { Icon } from "../ui";
import { AVATAR_PRESETS, AvatarView } from "./AvatarView";

async function cropSquareOnWeb(uri: string): Promise<string> {
  return await new Promise<string>((resolve, reject) => {
    const img = new window.Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const side = Math.min(img.width, img.height);
      const sx = (img.width - side) / 2;
      const sy = (img.height - side) / 2;
      const canvas = document.createElement("canvas");
      canvas.width = 256;
      canvas.height = 256;
      const ctx = canvas.getContext("2d");
      if (!ctx) return reject(new Error("Canvas unavailable."));
      ctx.drawImage(img, sx, sy, side, side, 0, 0, 256, 256);
      resolve(canvas.toDataURL("image/jpeg", 0.82));
    };
    img.onerror = () => reject(new Error("Could not process image."));
    img.src = uri;
  });
}

export async function pickCroppedAvatar(): Promise<string | null> {
  suppressNextAutoLock();
  const res = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    allowsEditing: true,
    aspect: [1, 1],
    quality: 0.72,
  }).finally(() => {
    setTimeout(clearAutoLockSuppression, 1200);
  });
  if (res.canceled || !res.assets?.[0]) return null;
  const asset = res.assets[0];
  if (Platform.OS === "web") {
    return await cropSquareOnWeb(asset.uri);
  }
  const b64 = await readAsStringAsync(asset.uri, { encoding: "base64" });
  const mime = asset.mimeType || "image/jpeg";
  return `data:${mime};base64,${b64}`;
}

export function AvatarPicker({
  name,
  value,
  onChange,
  onError,
}: {
  name: string;
  value: string | null;
  onChange: (next: string | null) => void;
  onError?: (msg: string) => void;
}) {
  const { palette } = useTheme();

  return (
    <View style={{ gap: 10 }}>
      <Text style={{ fontSize: 12, fontWeight: "700", color: palette.ink }}>
        Profile picture
      </Text>
      <View style={s.topRow}>
        <AvatarView name={name} avatarUrl={value} size={58} />
        <View style={{ flex: 1, gap: 6 }}>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              void pickCroppedAvatar()
                .then((url) => {
                  if (url) onChange(url);
                })
                .catch((err) =>
                  onError?.(err instanceof Error ? err.message : "Could not crop image."),
                );
            }}
            style={[
              s.uploadBtn,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <Icon name="upload" size={14} color={palette.ink} />
            <Text style={{ fontSize: 12.5, fontWeight: "700", color: palette.ink }}>
              Upload image
            </Text>
          </Pressable>
          <Pressable onPress={() => onChange(null)}>
            <Text style={{ fontSize: 11.5, fontWeight: "600", color: palette.muted }}>
              Use default
            </Text>
          </Pressable>
        </View>
      </View>

      <View style={s.presetRow}>
        {AVATAR_PRESETS.map((p) => {
          const active = value === p.id;
          return (
            <Pressable
              key={p.id}
              accessibilityLabel={`Preset avatar ${p.label}`}
              onPress={() => onChange(p.id)}
              style={[
                s.presetBtn,
                { borderColor: active ? palette.terracotta : "transparent" },
              ]}
            >
              <AvatarView name={name} avatarUrl={p.id} size={36} />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  topRow: { flexDirection: "row", alignItems: "center", gap: 14 },
  uploadBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    alignSelf: "flex-start",
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 13,
    paddingVertical: 8,
  },
  presetRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  presetBtn: {
    borderWidth: 2,
    borderRadius: 999,
    padding: 2,
  },
});
