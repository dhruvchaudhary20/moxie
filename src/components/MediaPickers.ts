import { Platform } from "react-native";
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import { readAsStringAsync } from "expo-file-system/legacy";
import { clearAutoLockSuppression, suppressNextAutoLock } from "./AppLockGate";

export type PickedFile = {
  name: string;
  mime: string;
  dataUrl: string;
};

const MAX_BYTES = 3_500_000;

async function uriToBase64(uri: string, mime: string): Promise<string> {
  if (Platform.OS === "web") {
    const res = await fetch(uri);
    const blob = await res.blob();
    if (blob.size > MAX_BYTES) {
      throw new Error("File is too large (max ~3.5 MB).");
    }
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error("Could not read file."));
      reader.readAsDataURL(blob);
    });
  }
  const b64 = await readAsStringAsync(uri, { encoding: "base64" });
  if (b64.length > 4_800_000) {
    throw new Error("File is too large (max ~3.5 MB). Choose a smaller photo or PDF.");
  }
  return `data:${mime};base64,${b64}`;
}

export async function pickCredentialDocument(): Promise<PickedFile | null> {
  suppressNextAutoLock();
  const result = await DocumentPicker.getDocumentAsync({
    type: ["application/pdf", "image/jpeg", "image/png", "image/webp"],
    copyToCacheDirectory: true,
    multiple: false,
  }).finally(() => {
    setTimeout(clearAutoLockSuppression, 1200);
  });
  if (result.canceled || !result.assets?.[0]) return null;
  const asset = result.assets[0];
  if (asset.size && asset.size > MAX_BYTES) {
    throw new Error("Document is too large (max ~3.5 MB).");
  }
  const mime = asset.mimeType || "application/pdf";
  const dataUrl = await uriToBase64(asset.uri, mime);
  return {
    name: asset.name || "credential",
    mime,
    dataUrl,
  };
}

export async function pickCircleMedia(
  kind: "image" | "video",
): Promise<PickedFile | null> {
  suppressNextAutoLock();
  const res = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: kind === "video" ? ["videos"] : ["images"],
    quality: 0.72,
    allowsEditing: false,
  }).finally(() => {
    setTimeout(clearAutoLockSuppression, 1200);
  });
  if (res.canceled || !res.assets?.[0]) return null;
  const asset = res.assets[0];
  const mime =
    asset.mimeType || (kind === "video" ? "video/mp4" : "image/jpeg");
  const dataUrl = await uriToBase64(asset.uri, mime);
  return {
    name: asset.fileName || (kind === "video" ? "guide-video.mp4" : "guide-photo.jpg"),
    mime,
    dataUrl,
  };
}

export async function pickChatAttachment(): Promise<PickedFile | null> {
  suppressNextAutoLock();
  const result = await DocumentPicker.getDocumentAsync({
    type: [
      "image/jpeg",
      "image/png",
      "image/webp",
      "image/gif",
      "application/pdf",
      "text/plain",
      "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ],
    copyToCacheDirectory: true,
    multiple: false,
  }).finally(() => {
    setTimeout(clearAutoLockSuppression, 1200);
  });
  if (result.canceled || !result.assets?.[0]) return null;
  const asset = result.assets[0];
  if (asset.size && asset.size > MAX_BYTES) {
    throw new Error("Attachment is too large (max ~3.5 MB).");
  }
  const mime = asset.mimeType || "application/octet-stream";
  const dataUrl = await uriToBase64(asset.uri, mime);
  return {
    name: asset.name || "attachment",
    mime,
    dataUrl,
  };
}
