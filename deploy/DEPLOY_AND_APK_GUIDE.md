# Moxie Cloud Backend (NO Credit Card!) + Standalone Android APK Guide

Everything needed to run Moxie's **Node.js + SQLite backend 24/7 with ZERO credit card / payment method** using **Render + Turso**, plus build your **standalone Android `.apk` locally** (no Expo Go), is ready in this repo.

---

## Method 1 (Recommended — NO Credit Card): Render + Turso

- **Database:** [Turso](https://turso.tech/) Free Tier — cloud SQLite (`libSQL`), **no card required**, never expires, never wiped on restarts.
- **Backend:** [Render](https://render.com/) Free Web Service — permanent `https://...onrender.com` URL, **no card required**.
  - *Trade-off:* Render Free sleeps after 15 min idle (~30–50s wake-up on the first request), then runs fast again. Because data lives on Turso, **zero accounts, rooms, or messages are ever lost**.

### Step 1: Create your free Turso database (2 minutes)
1. Go to [turso.tech](https://turso.tech/) and sign in with GitHub or email (**no card required**).
2. Click **Create Database** → name it `moxie` → pick the closest region.
3. Copy these two values:
   - **`TURSO_DATABASE_URL`** (starts with `libsql://...`)
   - **`TURSO_AUTH_TOKEN`** (click **Create Token** → copy it)

### Step 2: Push your repo to GitHub
Push this project folder to a GitHub repository (private or public). Make sure `.env.local` and `server/data/` stay ignored (already in `.gitignore`).

### Step 3: Deploy the backend on Render (2 minutes)
1. Go to [render.com](https://render.com/) and sign in with GitHub (**no card required**).
2. Click **New + → Blueprint** (uses [render.yaml](../render.yaml) automatically!) and select your GitHub repo.
   *(Or **New + → Web Service**: Runtime `Node`, Build Command `echo ready`, Start Command `node server/index.mjs`, Plan `Free`, Health Check Path `/api/health`.)*
3. Fill in the environment variables:
   - `NODE_VERSION` = `24`
   - `HOST` = `0.0.0.0`
   - `TURSO_DATABASE_URL` = *(your `libsql://...` URL from Step 1)*
   - `TURSO_AUTH_TOKEN` = *(your token from Step 1)*
   - `ALLOWED_ORIGINS` = `http://localhost:8081,http://127.0.0.1:8081` *(add any hosted web URL later if needed; Android/iOS apps need no origin)*
   - *(Optional)* `SPOTIFY_CLIENT_ID` & `SPOTIFY_CLIENT_SECRET`
4. Click **Apply / Create Web Service** — deploys in ~15 seconds because our backend has **zero npm dependencies** (uses built-in Node 24 `fetch` to talk to Turso's `/v2/pipeline` API).
5. Open **`https://<your-service>.onrender.com/api/health`** — you should see:
   ```json
   {"ok":true,"app":"moxie","storage":"turso"}
   ```

---

## Part 2: Build Your Standalone Android APK Locally (Option B)

1. Install **[Android Studio](https://developer.android.com/studio)** on your PC (supplies both the Android SDK and a compatible JDK 17/21 for Gradle). Open it once so the SDK finishes installing.
2. Double-click **[build-android-apk.bat](../build-android-apk.bat)**.
3. When prompted for your backend URL, enter:
   ```text
   https://<your-service>.onrender.com
   ```
   *(Or press Enter to build an offline-only APK where all wellness, camera ML, 8 activities, playlists, and noises still work permanently.)*
4. When Gradle finishes, your standalone APK is at:
   ```text
   android\app\build\outputs\apk\release\app-release.apk
   ```
5. Publish it on **GitHub Releases** (not raw `git push` — bundled ML models + stretch videos exceed GitHub's 100 MB commit limit). You already have `gh` installed, so you can publish in one command:
   ```powershell
   gh release create v1.0.0 android\app\build\outputs\apk\release\app-release.apk --title "Moxie v1.0.0" --notes "Standalone Android release"
   ```

---

## Method 2 (Optional — Zero Sleep, Card Required): Oracle Cloud Always Free
If you ever want zero 15-minute sleep with a full Linux VPS later, this folder keeps [setup-oracle.sh](setup-oracle.sh), [moxie-api.service](moxie-api.service), [Caddyfile](Caddyfile), [Dockerfile](Dockerfile), and [docker-compose.yml](docker-compose.yml) ready to go.
