# Moxie

Grounded everyday wellness with private, on-device expression checks, guided micro-activities, local check-in streaks & micro-journaling, Spotify suggestions, Expert-Led Circles, and Multi-User Mood Rooms.

Use Node.js 22.17 or later with npm.

1. Run `npm ci` (or `npm install` after updating dependencies).
2. Create `.env.local` with this line for the laptop browser:
   `EXPO_PUBLIC_API_URL=http://localhost:8081`
3. Run `npm run server` and leave it running.
4. Open another terminal in the same folder and run `npm run web`. Open `http://localhost:8081` and allow camera access.

For Expo Go on the same Wi-Fi, replace `localhost` in `.env.local` with your computer's LAN IPv4 address, then run `npm start` and scan the QR code. Use an Expo Go version compatible with SDK 58.

The on-device expression model and runtime are bundled locally. Browsing activities, selfie scans, bookmarks, streaks, micro-journals, and Spotify search links work without logging in. Optional Community features (Expert-Led Circles, Mood Rooms, and 1-on-1 Peers) use the self-hosted Node.js + SQLite backend (`server/data/moxie.sqlite`, created on first launch). Optional live Spotify track search requires server-only credentials as shown in `.env.example`.

Run `npm test`, `npm run test:server`, `npm run typecheck`, and `npm run lint` to verify.
