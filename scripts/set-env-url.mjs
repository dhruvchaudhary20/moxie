import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { networkInterfaces } from "node:os";

const mode = process.argv[2] || "web";
const envPath = new URL("../.env.local", import.meta.url);

function findLanIp() {
  const nets = networkInterfaces();
  const candidates = [];
  for (const [name, addrs] of Object.entries(nets)) {
    for (const addr of addrs ?? []) {
      if (addr.family !== "IPv4" || addr.internal) continue;
      if (addr.address.startsWith("169.254.")) continue;
      const virtual = /vEthernet|VirtualBox|VMware|WSL|Hyper-V|Loopback|Bluetooth|Docker/i.test(
        name,
      );
      const wifi = /wi-?fi|wlan|wireless/i.test(name);
      candidates.push({ name, address: addr.address, virtual, wifi });
    }
  }
  candidates.sort(
    (a, b) =>
      Number(a.virtual) - Number(b.virtual) ||
      Number(b.wifi) - Number(a.wifi),
  );
  return candidates[0]?.address ?? null;
}

if (mode === "print-ip") {
  console.log(findLanIp() ?? "");
  process.exit(0);
}

let url;
if (mode === "phone") {
  const ip = findLanIp();
  if (!ip) {
    console.error("Could not find a local Wi-Fi/LAN IPv4 address.");
    process.exit(1);
  }
  url = `http://${ip}:8081`;
} else {
  url = "http://localhost:8081";
}

const existing = existsSync(envPath) ? readFileSync(envPath, "utf8") : "";
const lines = existing ? existing.split(/\r?\n/) : [];
let hasApiUrl = false;
let hasOrigins = false;
const defaultOrigins = [
  "http://localhost:8081",
  "http://127.0.0.1:8081",
  "http://127.0.0.1:4173",
];

const next = lines.map((line) => {
  if (/^EXPO_PUBLIC_API_URL=/.test(line)) {
    hasApiUrl = true;
    return `EXPO_PUBLIC_API_URL=${url}`;
  }
  if (/^ALLOWED_ORIGINS=/.test(line)) {
    hasOrigins = true;
    const origins = line
      .slice("ALLOWED_ORIGINS=".length)
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    for (const origin of [...defaultOrigins, url]) {
      if (!origins.includes(origin)) origins.push(origin);
    }
    return `ALLOWED_ORIGINS=${origins.join(",")}`;
  }
  return line;
});

if (!hasApiUrl) next.unshift(`EXPO_PUBLIC_API_URL=${url}`);
if (!hasOrigins) {
  const origins = [...defaultOrigins];
  if (!origins.includes(url)) origins.push(url);
  next.push(`ALLOWED_ORIGINS=${origins.join(",")}`);
}

writeFileSync(envPath, next.filter((l, i, a) => l !== "" || i < a.length - 1).join("\n") + "\n");
console.log(`Configured EXPO_PUBLIC_API_URL=${url}`);
