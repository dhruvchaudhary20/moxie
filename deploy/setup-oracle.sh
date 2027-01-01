#!/usr/bin/env bash
set -euo pipefail

# One-shot setup for Moxie backend (Node 24 + SQLite + systemd + Caddy HTTPS)
# on Ubuntu 22.04/24.04 (Oracle Cloud Always Free or Google Cloud e2-micro).
#
# Usage:
#   sudo bash deploy/setup-oracle.sh your-subdomain.duckdns.org

DOMAIN="${1:-}"
if [[ -z "$DOMAIN" ]]; then
  echo "Usage: sudo bash deploy/setup-oracle.sh <your-domain>"
  echo "Example: sudo bash deploy/setup-oracle.sh moxie-app.duckdns.org"
  exit 1
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_SRC="$(cd "$SCRIPT_DIR/.." && pwd)"
APP_DIR="/opt/moxie"

if [[ $EUID -ne 0 ]]; then
  echo "Please run with sudo."
  exit 1
fi

echo "==> 1/6 Installing prerequisites and Node.js 24 LTS..."
apt-get update -y
apt-get install -y curl ca-certificates gnupg debian-keyring debian-archive-keyring apt-transport-https ufw

if ! command -v node >/dev/null 2>&1 || [[ "$(node -p 'Number(process.versions.node.split(".")[0])')" -lt 22 ]]; then
  curl -fsSL https://deb.nodesource.com/setup_24.x | bash -
  apt-get install -y nodejs
fi
echo "Node version: $(node -v)"

echo "==> 2/6 Installing Caddy (automatic HTTPS reverse proxy)..."
if ! command -v caddy >/dev/null 2>&1; then
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -y
  apt-get install -y caddy
fi

echo "==> 3/6 Creating moxie service user and installing files into $APP_DIR..."
id -u moxie >/dev/null 2>&1 || useradd --system --home "$APP_DIR" --shell /usr/sbin/nologin moxie
mkdir -p "$APP_DIR/data" "$APP_DIR/backups"
rm -rf "$APP_DIR/server" "$APP_DIR/shared"
cp -r "$APP_SRC/server" "$APP_DIR/server"
cp -r "$APP_SRC/shared" "$APP_DIR/shared"
cp "$APP_SRC/package.json" "$APP_DIR/package.json"
rm -rf "$APP_DIR/server/data"

if [[ ! -f "$APP_DIR/.env" ]]; then
  sed "s|__DOMAIN__|$DOMAIN|g" "$SCRIPT_DIR/.env.production.example" > "$APP_DIR/.env"
  chmod 600 "$APP_DIR/.env"
fi

chown -R moxie:moxie "$APP_DIR"

echo "==> 4/6 Installing systemd service and nightly SQLite backup..."
cp "$SCRIPT_DIR/moxie-api.service" /etc/systemd/system/moxie-api.service
systemctl daemon-reload
systemctl enable --now moxie-api

cat >/etc/cron.d/moxie-backup <<'EOF'
15 3 * * * moxie /usr/bin/node --input-type=module -e 'import { existsSync, unlinkSync } from "node:fs"; import { DatabaseSync } from "node:sqlite"; const day = new Date().toISOString().slice(0,10); const out = `/opt/moxie/backups/moxie-${day}.sqlite`; if (existsSync(out)) unlinkSync(out); const db = new DatabaseSync("/opt/moxie/data/moxie.sqlite"); db.exec(`VACUUM INTO '\''${out}'\''`); db.close();' && find /opt/moxie/backups -name 'moxie-*.sqlite' -mtime +7 -delete
EOF
chmod 644 /etc/cron.d/moxie-backup

echo "==> 5/6 Configuring Caddy HTTPS for $DOMAIN..."
sed "s|__DOMAIN__|$DOMAIN|g" "$SCRIPT_DIR/Caddyfile" > /etc/caddy/Caddyfile
systemctl enable --now caddy
systemctl reload caddy || systemctl restart caddy

echo "==> 6/6 Allowing HTTP/HTTPS through host firewall..."
if command -v iptables >/dev/null 2>&1; then
  # Oracle Cloud Ubuntu images sometimes block 80/443 via iptables by default.
  iptables -C INPUT -p tcp --dport 80 -j ACCEPT 2>/dev/null || iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT || true
  iptables -C INPUT -p tcp --dport 443 -j ACCEPT 2>/dev/null || iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT || true
  if command -v netfilter-persistent >/dev/null 2>&1; then
    netfilter-persistent save || true
  fi
fi

echo ""
echo "Done! Checking local health endpoint..."
sleep 2
curl -fsS http://127.0.0.1:8082/api/health && echo ""
echo ""
echo "Next:"
echo "  1. Ensure ports 80 and 443 are open in your Cloud VCN Security List / Firewall."
echo "  2. Visit https://$DOMAIN/api/health — you should see: {\"ok\":true,\"app\":\"moxie\"}"
echo "  3. Build your standalone Android APK using: build-android-apk.bat"
echo "     and enter: https://$DOMAIN"
