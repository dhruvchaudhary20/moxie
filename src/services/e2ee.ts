import { Platform } from "react-native";
import nacl from "tweetnacl";
import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";

// Pure-JS base64 helpers (no extra native or util deps needed)
const CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

function bytesToBase64(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const triplet = (a << 16) | (b << 8) | c;
    out += CHARS[(triplet >> 18) & 63];
    out += CHARS[(triplet >> 12) & 63];
    out += i + 1 < bytes.length ? CHARS[(triplet >> 6) & 63] : "=";
    out += i + 2 < bytes.length ? CHARS[triplet & 63] : "=";
  }
  return out;
}

function base64ToBytes(b64: string): Uint8Array {
  const clean = b64.replace(/[^A-Za-z0-9+/]/g, "");
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let p = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const a = CHARS.indexOf(clean[i]);
    const b = CHARS.indexOf(clean[i + 1]);
    const c = i + 2 < clean.length ? CHARS.indexOf(clean[i + 2]) : -1;
    const d = i + 3 < clean.length ? CHARS.indexOf(clean[i + 3]) : -1;
    out[p++] = (a << 2) | (b >> 4);
    if (c >= 0 && p < out.length) out[p++] = ((b & 15) << 4) | (c >> 2);
    if (d >= 0 && p < out.length) out[p++] = ((c & 3) << 6) | d;
  }
  return out;
}

function utf8ToBytes(str: string): Uint8Array {
  if (typeof TextEncoder !== "undefined") return new TextEncoder().encode(str);
  const enc = encodeURIComponent(str);
  const arr: number[] = [];
  for (let i = 0; i < enc.length; i++) {
    if (enc[i] === "%") {
      arr.push(parseInt(enc.slice(i + 1, i + 3), 16));
      i += 2;
    } else arr.push(enc.charCodeAt(i));
  }
  return new Uint8Array(arr);
}

function bytesToUtf8(bytes: Uint8Array): string {
  if (typeof TextDecoder !== "undefined") return new TextDecoder().decode(bytes);
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    out += `%${bytes[i].toString(16).padStart(2, "0")}`;
  }
  return decodeURIComponent(out);
}

let prngReady = false;
function ensurePrng() {
  if (prngReady) return;
  nacl.setPRNG((x: Uint8Array, n: number) => {
    const rand = Crypto.getRandomBytes(n);
    for (let i = 0; i < n; i++) x[i] = rand[i];
  });
  prngReady = true;
}

export type KeyPair = { publicKey: string; secretKey: string };
const storageKey = (userId: string) => `moxie.e2ee.v1.${userId}`;

async function readStore(key: string): Promise<string | null> {
  if (Platform.OS === "web") {
    try {
      return typeof localStorage !== "undefined" ? localStorage.getItem(key) : null;
    } catch {
      return null;
    }
  }
  try {
    return await SecureStore.getItemAsync(key);
  } catch {
    return null;
  }
}

async function writeStore(key: string, value: string): Promise<void> {
  if (Platform.OS === "web") {
    try {
      if (typeof localStorage !== "undefined") localStorage.setItem(key, value);
    } catch {
      // Ignore storage quota errors gracefully
    }
    return;
  }
  try {
    await SecureStore.setItemAsync(key, value);
  } catch {
    // Ignore secure store errors gracefully
  }
}

export async function getOrCreateKeyPair(userId: string): Promise<KeyPair> {
  const existing = await readStore(storageKey(userId));
  if (existing) {
    try {
      const parsed = JSON.parse(existing) as KeyPair;
      if (parsed.publicKey && parsed.secretKey) return parsed;
    } catch {
      // Regenerate below
    }
  }
  ensurePrng();
  const kp = nacl.box.keyPair();
  const saved: KeyPair = {
    publicKey: bytesToBase64(kp.publicKey),
    secretKey: bytesToBase64(kp.secretKey),
  };
  await writeStore(storageKey(userId), JSON.stringify(saved));
  return saved;
}

export function encryptPeerMessage(
  plaintext: string,
  peerPublicKeyB64: string,
  mySecretKeyB64: string,
): string {
  ensurePrng();
  const nonce = Crypto.getRandomBytes(nacl.box.nonceLength);
  const cipher = nacl.box(
    utf8ToBytes(plaintext),
    nonce,
    base64ToBytes(peerPublicKeyB64),
    base64ToBytes(mySecretKeyB64),
  );
  return JSON.stringify({
    v: 1,
    alg: "x25519-xsalsa20-poly1305",
    n: bytesToBase64(nonce),
    c: bytesToBase64(cipher),
  });
}

export function decryptPeerMessage(
  body: string,
  peerPublicKeyB64: string | null | undefined,
  mySecretKeyB64: string | null | undefined,
  isEncrypted = false,
): string {
  if (!isEncrypted) return body;
  if (!peerPublicKeyB64 || !mySecretKeyB64) {
    return "Encrypted message (open on the paired device to read)";
  }
  try {
    const parsed = JSON.parse(body) as { n?: string; c?: string };
    if (!parsed.n || !parsed.c) return "Encrypted message";
    const plain = nacl.box.open(
      base64ToBytes(parsed.c),
      base64ToBytes(parsed.n),
      base64ToBytes(peerPublicKeyB64),
      base64ToBytes(mySecretKeyB64),
    );
    if (!plain) return "Encrypted message (keys updated on another device)";
    return bytesToUtf8(plain);
  } catch {
    return "Encrypted message";
  }
}
