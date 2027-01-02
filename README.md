# Moxie

Grounded everyday wellness with private, on-device expression checks, guided micro-activities, local check-in streaks & micro-journaling, Spotify suggestions, Expert-Led Circles, and Multi-User Mood Rooms.

## Download for Android (v1.6.2)

- **Latest release page:** https://github.com/dhruvchaudhary20/moxie/releases/latest
- **Direct User App APK (`v1.6.2`, Android 7.0+):** https://github.com/dhruvchaudhary20/moxie/releases/download/v1.6.2/Moxie-v1.6.2.apk
- **Direct Admin Console APK (`v1.2.0`, Android 7.0+):** https://github.com/dhruvchaudhary20/moxie/releases/download/v1.6.2/Moxie-Admin-v1.2.0.apk

## Three Connected Surfaces

1. **Android / iOS App (`Moxie v1.6.2`):** On-device expression scan, 8 interactive activities (including color-wheel painting with eraser, brush/eraser sizes & clamped border-safe drawing, unlimited micro-journal, and 3-2-1 grounding), realistic multi-layer unsynced flame streak calendar, Day/Month/Year DOB dropdowns, preset + 1:1 cropped profile avatars, Spotify-first music suggestions, Guide Circles (text/video/image/FAQ + smart search), Guide Verification Chat (image & document attachments), context-aware Moxie Companion assistant, Settings Hub (Theme, 15 languages, Notifications, Haptics, Fingerprint App Lock w/ crisp icon & auto-lock timer), global alerts, E2EE 1-on-1 peer chat, and email-only accounts with Brevo OTP verification.
2. **Standalone Website (`moxie-web`):** Static export built with `npm run build:web` (`dist/`) and configured in `render.yaml` as a separate Render Static Site talking to `https://moxie-api-otep.onrender.com`.
3. **Server Admin Dashboard (`/admin` & `Moxie Admin v1.2.0`):** Served at `https://moxie-api-otep.onrender.com/admin` — steel-blue console with matching logo, smooth sliding & auto-centering pill nav, live Admin Notification bell & native Android alerts, full Admin Profile (DOB, gender, preset/1:1 cropped avatar, email verification, password change, App Lock PIN & fingerprint on Android), Guide direct Email & Verification Chat with image/PDF/document attachments, WebView file uploads, first-time setup retiring default credentials, multi-admin management, user & database explorer, E2EE-aware chat monitoring & clearing, support tickets, and audit logs.

### Required Server Env Vars (Render `moxie-api`)
- `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` (already configured)
- Email OTP provider: **`BREVO_API_KEY`** + `EMAIL_FROM` (free tier: 300 emails/day, already configured) or `RESEND_API_KEY` + `EMAIL_FROM`

### Install notes
- Allow **Install unknown apps** once if prompted by Android.
- On your first Walk activity, allow **Physical activity** so on-device step tracking activates right away.
- All selfie expression checks, journals, and activity logs stay strictly on your device.
- Optional Community features (Circles, Mood Rooms, and 1-on-1 Peers) connect to the live Moxie backend (`https://moxie-api-otep.onrender.com`). Because it runs on a free tier, the very first request after idle time can take ~30–50 seconds to wake up.

## Local Development

Use Node.js 22.17 or later with npm.

1. Run `npm ci` (or `npm install` after updating dependencies).
2. Create `.env.local` with this line for the laptop browser:
   `EXPO_PUBLIC_API_URL=http://localhost:8081`
3. Run `npm run server` and leave it running.
4. Open another terminal in the same folder and run `npm run web`. Open `http://localhost:8081` and allow camera access.

For Expo Go on the same Wi-Fi, replace `localhost` in `.env.local` with your computer's LAN IPv4 address, then run `npm start` and scan the QR code. Use an Expo Go version compatible with SDK 58.

The on-device expression model and runtime are bundled locally. Browsing activities, selfie scans, bookmarks, streaks, micro-journals, and Spotify search links work without logging in. Optional Community features (Expert-Led Circles, Mood Rooms, and 1-on-1 Peers) use the self-hosted Node.js + SQLite backend (`server/data/moxie.sqlite`, created on first launch). Optional live Spotify track search requires server-only credentials as shown in `.env.example`.

Run `npm test`, `npm run test:server`, `npm run typecheck`, and `npm run lint` to verify.
