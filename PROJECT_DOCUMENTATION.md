# Moxie — Complete Project Documentation

> **Steady steps. A little more moxie.**
>
> Moxie is a privacy-first, cross-platform (iOS, Android, and Web) Expo / React Native wellness app combining **on-device facial expression analysis**, **self-confirmed mood check-ins**, **short guided micro-activities** (with an animated breathing visualizer and private micro-journal), **local 7-day mood streaks**, **Spotify music suggestions**, **self-hosted auth with role onboarding**, **Expert-Led Circles**, **Multi-User Mood Rooms**, and **1-on-1 Peer Connections**.

---

## Table of Contents

1. [Project Overview & Design Philosophy](#1-project-overview--design-philosophy)
2. [Feature Summary](#2-feature-summary)
3. [Tech Stack & Key Dependencies](#3-tech-stack--key-dependencies)
4. [Repository Structure](#4-repository-structure)
5. [System Architecture](#5-system-architecture)
6. [Navigation, Screens & UI Design System](#6-navigation-screens--ui-design-system)
7. [Domain Model, Mood Interpretation & Streaks](#7-domain-model-mood-interpretation--streaks)
8. [On-Device ML & Two-Crop Consistency Pipeline](#8-on-device-ml--two-crop-consistency-pipeline)
9. [Model Evaluation & Vendored Assets](#9-model-evaluation--vendored-assets)
10. [Music & Spotify Integration](#10-music--spotify-integration)
11. [Backend API & Database Reference](#11-backend-api--database-reference)
12. [Client-Side Persistence & Session Management](#12-client-side-persistence--session-management)
13. [Configuration, How to Run & Build Profiles](#13-configuration-how-to-run--build-profiles)
14. [NPM Scripts & Testing Strategy](#14-npm-scripts--testing-strategy)
15. [Privacy, Security & Known Limitations](#15-privacy-security--known-limitations)
16. [Licenses & Attribution](#16-licenses--attribution)

---

## 1. Project Overview & Design Philosophy

Moxie (version `1.0.0`, package identifier `com.moxie.app`, URL scheme `moxie`) is a minimal, grounded everyday wellness app — not a clinical, diagnostic, or crisis service.

Core design principles enforced in code:

- **Visible expressions do not reliably reveal emotions.** A selfie scan only produces a visible-expression label and an optional suggested mood. A `neutral` expression **never** maps to `calm`.
- **Two-crop agreement before suggesting.** On-device inference classifies both a standard face crop and an 8%-padded crop, averages the probability vectors, and sets `consistent = top1 === top2` to avoid overconfident single-crop predictions.
- **The user always chooses.** Activities, music directions, and peer sharing follow the mood explicitly tapped by the user. Manual check-in never requires camera access.
- **Selfies and journals stay on the device.** Facial detection and expression classification run inside an isolated sandbox with `connect-src 'none'`. Selfies, expression scores, 7-day check-in history, and micro-journal notes are never uploaded.
- **Zero external database/auth dependencies.** Community accounts, Circles, Rooms, and peer chats run strictly on the self-hosted Node.js + `node:sqlite` backend (`server/app.mjs`).
- **Opt-in Community.** Browsing activities, selfie scans, bookmarks, streaks, micro-journals, and static Spotify search links all work without signing in.

---

## 2. Feature Summary

| Feature | Requires Camera | Requires Account | Notes |
| --- | :---: | :---: | --- |
| **Today home screen** | No | No | `MoxieMark`, streak pill, check-in hero card, shortlist, music & Community prompts |
| **On-device selfie expression check** | Yes | No | Bundled `tiny_face_detector` + `EmotiEffNet-B2` (`enet_b2_7`), 2-crop consistency check |
| **Manual mood check-in** | No | No | 5 moods: Happy, Calm, Low, Tense, Restless |
| **Curated micro-activities (8 total)** | No | No | Filterable by `All`, `Move`, `Unwind`, `Create`, `Connect` |
| **Breathing Visualizer (`breathe`)** | No | No | Animated `4s Inhale → 4s Hold → 4s Exhale` circle synced to timer |
| **Private Micro-Journal (`write`)** | No | No | Saved locally in `AsyncStorage` alongside today's check-in entry |
| **7-Day Mood Strip & Streak (`You`)** | No | No | Local check-in history, consecutive-day streak, journal indicator dots |
| **Support Card (`You`)** | No | No | Quick links to Tele-MANAS (`14416`) & Campus Counseling Center |
| **Spotify links + optional live search** | No | No | 3 curated directions per mood; optional live search by `queryIndex` (`0 \| 1 \| 2`) |
| **Self-made auth & role onboarding** | No | Yes | Email/password (`scryptSync`), roles: Student, Working Professional, General, Specialist (`Guide` badge) |
| **Expert-Led Circles** | No | Yes | Specialists host Circles & pin reusable Guidance Cards; members read/discuss/leave anytime |
| **Multi-User Mood Rooms** | No | Yes | Auto-match by mood + up to 2 tags, custom public/private rooms, 6-char codes, 24 h TTL, auto-cleanup |
| **1-on-1 Peers** | No | Yes | One-use friend invites, 24 h similar-mood discovery, chat (3s polling), remove, block & report |

---

## 3. Tech Stack & Key Dependencies

### Runtime Requirements
- **Node.js `>= 22.17`** (uses `node:sqlite` `DatabaseSync`, `node:crypto` `scryptSync` / `timingSafeEqual`, and `--env-file-if-exists`).
- **npm** (lockfile: [package-lock.json](package-lock.json)).
- **Python 3 + Pillow** (optional, for regenerating icons with [scripts/create-icons.py](scripts/create-icons.py) and serving `dist/` during Playwright E2E).
- **Google Chrome** (used by Playwright via `channel: "chrome"`).
- **Expo Go** compatible with **Expo SDK 58** for phone testing over Wi-Fi.

### Core Packages ([package.json](package.json))

| Layer | Package | Version | Purpose |
| --- | --- | --- | --- |
| Framework | `expo` | `~58.0.26` | Cross-platform React Native runtime & bundler |
| UI Runtime | `react` / `react-dom` | `19.3.0` | React renderer (native & web) |
| Native Runtime | `react-native` | `0.88.1` | Core mobile UI primitives & `Animated` API |
| Web Runtime | `react-native-web` | `^0.21.4` | Web target rendering |
| Routing | `expo-router` | `~58.0.32` | Entry point (`expo-router/entry`) & URL query state |
| Icons & UI | `@expo/vector-icons` (`Feather`), `expo-font`, `expo-status-bar`, `react-native-safe-area-context`, `react-native-screens` | SDK 58 | Flat UI chrome, icons, safe areas |
| Camera & Imaging | `expo-camera`, `expo-image-manipulator`, `expo-file-system` | SDK 58 | Front camera capture, resize/JPEG base64, native temp cleanup |
| Assets & Links | `expo-asset`, `expo-constants`, `expo-linking` | SDK 58 | Bundled `.bin` model loading & outbound Spotify/helpline links |
| Inference Sandbox | `react-native-webview` | `14.0.1` | Offscreen WebView host on iOS/Android |
| Local Persistence | `@react-native-async-storage/async-storage` | `2.2.0` | Bookmarks, completed count, 7-day check-ins & micro-journal |
| Secure Session | `expo-secure-store` | `~58.0.3` | Native encrypted bearer token storage |
| ML Runtime (bundled) | `onnxruntime-web` (devDep) | `1.31.1` | Bundled into `src/generated/detector.ts` + `assets/models/runtime.bin` |
| Backend | Built-in `node:http`, `node:sqlite`, `node:crypto` | Node.js stdlib | Zero-dependency REST API & SQLite persistence |
| Quality & Tests | `typescript` (`~6.0.3`), `eslint` (`^9.39.5`), `eslint-config-expo` (`~58.0.4`), `prettier` (`^3.10.1`), `tsx` (`^4.23.15`), `esbuild` (`0.28.2`), `@playwright/test` (`^1.65.1`) | — | Strict TS, ESLint flat config, formatting, unit tests, detector build, E2E |

---

## 4. Repository Structure

```text
moxie/
├── .env.example                 # Template env vars (client API URL, Spotify secrets, CORS origins)
├── .env.local                   # Local dev config (gitignored; created for localhost:8081)
├── .gitignore                   # Ignores node_modules, dist, .env*.local, server/data, artifacts, etc.
├── App.tsx                      # App shell, 5 tabs, check-in flow, 7-day strip & support card
├── LICENSE                      # MIT License (Copyright (c) 2026 Moxie team)
├── PROJECT_DOCUMENTATION.md     # This complete reference document
├── README.md                    # Concise quick-start instructions
├── app.json                     # Expo config (Moxie, moxie scheme, com.moxie.app, #F5EECD icon bg)
├── eas.json                     # EAS Build profiles (preview APK, production autoIncrement)
├── eslint.config.js             # ESLint flat config (ignores generated/vendor/data/bridge)
├── metro.config.js              # Registers .bin asset extension & proxies /api/* -> 127.0.0.1:8082
├── package.json                 # Dependencies, scripts, minimatch override
├── package-lock.json            # Locked npm dependency tree
├── playwright.config.ts         # E2E config (dist/ on :4173, :memory: API on :8083)
├── tsconfig.json                # Strict TypeScript configuration
│
├── assets/
│   ├── adaptive-icon.png        # Android adaptive foreground (MoxieMark)
│   ├── android-icon-background.png
│   ├── android-icon-foreground.png
│   ├── android-icon-monochrome.png
│   ├── favicon.png              # 64×64 web favicon
│   ├── icon.png                 # 1024×1024 app icon (#F5EECD bg)
│   ├── splash-icon.png          # Splash screen graphic
│   └── models/
│       ├── emotion.bin          # 30,774,088 B — EmotiEffNet-B2 ONNX model (enet_b2_7.onnx)
│       └── runtime.bin          # 14,848,852 B — onnxruntime-web SIMD threaded WASM
│
├── evaluation/
│   └── comparison-summary.json  # Deterministic 100-image sanity check: baseline vs enet_b2_7
│
├── scripts/
│   ├── compare-expression-models.mjs    # Headless Chrome comparison benchmark
│   ├── create-icons.py                  # Pillow script generating Moxie geometric/organic icons
│   ├── fetch-expression-evaluation.mjs  # Fetches 100 FER2013-enhanced test crops + baseline ONNX
│   └── prepare-models.mjs               # Builds src/generated/detector.ts & vendor manifests
│
├── server/
│   ├── app.mjs                  # HTTP API factory (createApi), SQLite schema, auth, Circles, Rooms, Peers
│   ├── index.mjs                # Loopback server entrypoint (127.0.0.1:${API_PORT || 8082})
│   └── spotify.mjs              # Optional Spotify client-credentials search (queryIndex 0|1|2, cache)
│
├── shared/
│   ├── community.mjs            # Roles, specialistSuggestions, roomTags, supportResources
│   ├── community.d.mts          # TypeScript declarations for shared/community.mjs
│   ├── music.mjs                # Curated music directions per mood + spotifySearch()
│   └── music.d.mts              # TypeScript declarations for shared/music.mjs
│
├── src/
│   ├── ActivityScreen.tsx       # Steps, timer, 4-4-4 BreathingVisualizer & local Micro-Journal
│   ├── CameraScreen.tsx         # Camera permission, preview, capture/resize, detector host
│   ├── CommunityScreen.tsx      # Auth/role onboarding, Circles, Mood Rooms & 1-on-1 Peers
│   ├── ExpressionSummary.tsx    # Post-scan summary, crop-agreement note & top-3 score inspector
│   ├── MusicSuggestions.tsx     # Interactive direction cards (queryIndex) + Spotify fallback links
│   ├── domain.ts                # Moods, activities, expression interpretation, localDateKey, streaks
│   ├── ui.tsx                   # Moxie palette, FadeSlideIn, Button, MoxieMark, GuideBadge
│   ├── usePreferences.ts        # AsyncStorage hook for bookmarks, count, checkIns & todayJournal
│   ├── app/
│   │   ├── _layout.tsx          # Expo Router root Slot
│   │   └── index.tsx            # Re-exports default App from ../../App
│   ├── generated/
│   │   └── detector.ts          # Generated (~987 KB) self-contained isolated detector HTML
│   ├── inference/
│   │   ├── Detector.tsx         # Native react-native-webview host (moxie-detector channel)
│   │   ├── Detector.web.tsx     # Web sandboxed iframe host (moxie-detector channel)
│   │   ├── bridge.js            # TF.js CPU face detector + 2-crop EmotiEffNet-B2 ONNX WASM
│   │   ├── modelAssets.ts       # Static require() refs for .bin assets & 192 KiB chunk size
│   │   ├── readModelChunk.ts    # Native chunk reader via expo-file-system/legacy
│   │   ├── readModelChunk.web.ts# Web chunk reader via fetch + Uint8Array base64 encoding
│   │   └── types.ts             # DetectorMessage, DetectorHandle, DetectorProps
│   └── services/
│       ├── api.ts               # Fetch wrapper reading EXPO_PUBLIC_API_URL + shared TS types
│       ├── session.ts           # Native token storage via expo-secure-store (moxie.session.v1)
│       └── session.web.ts       # Web token storage via window.sessionStorage (moxie.session.v1)
│
├── tests/
│   ├── app.spec.ts              # E2E: camera/no-face, check-in, timer, bookmarks, routing, 320px layout
│   ├── bootDetector.ts          # Injects detector.ts into a sandboxed iframe for offline tests
│   ├── detector.spec.ts         # E2E (offline): real EmotiEffNet-B2 inference on face.jpg & smile.png
│   ├── domain.test.ts           # Unit tests: interpretExpression, recommendations, 7-day strip, streak
│   ├── server.test.mjs          # Integration tests: auth, Circles, Rooms, Peers, music queryIndex
│   ├── social.spec.ts           # E2E: music links & 2-user register/invite/chat/report/delete
│   ├── spotify.test.mjs         # Unit tests: Spotify queryIndex, caching, 401 refresh, 429 backoff
│   └── fixtures/
│       ├── SOURCE.txt           # Fixture provenance (not bundled in the app)
│       ├── face.jpg             # OpenCV 4.10.0 Lena sample (91,814 B)
│       └── smile.png            # scikit-image NASA Eileen Collins portrait (791,555 B)
│
└── vendor/
    ├── LICENSE                  # face-api.js MIT license
    ├── LICENSE-EmotiEffLib      # EmotiEffLib Apache 2.0 license
    ├── LICENSE-ONNXRuntime      # ONNX Runtime MIT license
    ├── enhanced-model-sources.json
    ├── sources.json
    ├── face-api.min.js          # Bundled into detector.ts
    ├── tiny_face_detector_model-weights_manifest.json
    ├── tiny_face_detector_model-shard1              # Bundled into detector.ts
    ├── face_expression_model-weights_manifest.json  # Kept for scripts/compare-expression-models.mjs
    └── face_expression_model-shard1                 # Not bundled into detector.ts
```

> Legacy files removed during the upgrade: `index.ts`, `src/PeersScreen.tsx`, `vendor/face_landmark_68*`, and unused `qrcode` devDependency.

---

## 5. System Architecture

```mermaid
flowchart LR
    subgraph Device["User Device (iOS / Android / Web)"]
        UI["Expo / React Native UI<br/>(App.tsx & src/*.tsx)"]
        Store["Local Persistence<br/>AsyncStorage: moxie.preferences.v1<br/>SecureStore / sessionStorage: moxie.session.v1"]
        Cam["expo-camera +<br/>expo-image-manipulator"]
        Assets["Bundled Binary Assets<br/>runtime.bin (14.8 MB)<br/>emotion.bin (30.8 MB)"]
        subgraph Sandbox["Isolated 2x2 Sandbox (connect-src 'none')"]
            Det["WebView (native) / iframe (web)<br/>TinyFaceDetector (CPU)<br/>2-crop EmotiEffNet-B2 (ONNX WASM)"]
        end
    end

    subgraph DevProxy["Dev Proxy (Metro :8081)"]
        Metro["metro.config.js<br/>Proxies /api/* -> :8082<br/>Sets x-moxie-client-ip"]
    end

    subgraph Backend["Node.js Backend (127.0.0.1:8082)"]
        API["server/app.mjs<br/>Auth + Circles + Rooms + Peers + Music"]
        DB[("SQLite (node:sqlite)<br/>WAL + Foreign Keys<br/>server/data/moxie.sqlite")]
        SpClient["server/spotify.mjs<br/>Client Credentials + 5m Cache"]
    end

    subgraph External["External Services (Optional / Outbound Links)"]
        SpotifyAPI["Spotify Web API"]
        SpotifyApp["Spotify App / Web (open.spotify.com)"]
        Helpline["Tele-MANAS (14416)"]
    end

    UI <--> Store
    UI --> Cam
    Cam -- "Resized JPEG data URI<br/>(max 960px, q=0.95)" --> Det
    Assets -- "192 KiB Base64 chunks" --> Det
    Det -- "Averaged 7 scores + consistent flag<br/>(never leaves device)" --> UI
    UI -- "HTTP(S) /api/*" --> Metro
    Metro --> API
    API <--> DB
    API --> SpClient
    SpClient -- "Mood direction query only" --> SpotifyAPI
    UI -. "Linking.openURL" .-> SpotifyApp
    UI -. "tel:14416 / web" .-> Helpline
```

---

## 6. Navigation, Screens & UI Design System

### Routing ([src/app/](src/app/), [App.tsx](App.tsx))
- Entry point: `expo-router/entry` → [src/app/_layout.tsx](src/app/_layout.tsx) → [src/app/index.tsx](src/app/index.tsx).
- Query-param navigation on a single route (`useLocalSearchParams` / `router.setParams`):
  - `tab`: `"Today" | "Discover" | "Saved" | "Community" | "You"`
  - `view`: `"main" | "camera" | "confirm" | "activity"`
  - `invite`: optional prefilled 1-on-1 friend invite code (`/?tab=Community&invite=CODE`)
  - `room`: optional prefilled 6-char room code (`/?tab=Community&room=CODE`)
- Centered container (`maxWidth: 480`) over warm stone backdrop (`#E8E1BF`). Android `BackHandler` steps back from sub-views to `main`, and from non-`Today` tabs to `Today`.

### Color Palette & Visual System ([src/ui.tsx](src/ui.tsx))
| Token | Hex | Usage |
| --- | --- | --- |
| `colors.ink` | `#654D3E` | Primary Ink / Deep Earth text & icon strokes |
| `colors.accent` | `#8D9059` | Primary Accent / Sage Green CTAs, active chips, Guide badge |
| `colors.sage` | `#C5C598` | Secondary Surface / Muted Sage buttons, bubbles, breathing orb |
| `colors.cream` | `#F5EECD` | App Canvas / Warm Cream background & adaptive icon bg |
| `colors.card` | `#FAF6E6` | Elevated flat card surface |
| `colors.border` | `#D9D4B8` | Subtle 1 px flat borders |
| `colors.muted` | `#7D6D5E` | Secondary / helper text |
| `colors.white` | `#FFFFFF` | Activity cards, journal input, contrast cards |
| `colors.error` | `#8E4234` | Earthy terracotta error text & danger accents |
| `colors.success` | `#5E7242` | Moss green success / Spotify links |

- **Typography**: System sans-serif for controls/body; `Georgia` (iOS/web) / `serif` (Android) for display greetings and hero title.
- **Brand mark**: `MoxieMark` (minimal overlapping sage-green organic leaves around a warm cream orb and deep-earth center dot, matching [scripts/create-icons.py](scripts/create-icons.py)).
- **Micro-animations**: `FadeSlideIn` (280 ms fade + slide-up on screen transitions) and spring press-scale (`0.985`) on `Button`, using React Native `Animated` with `useNativeDriver: true` and React-19-safe `useState(() => new Animated.Value(...))`.

### Tabs & Views
1. **`Today`**: Brand header (`MoxieMark` + `moxie.`), hero card with streak badge, `Check in with a selfie`, manual check-in link, shortlisted activities, music card / `<MusicSuggestions />`, and Community CTA.
2. **`Discover`**: Category filter chips (`All`, `Move`, `Unwind`, `Create`, `Connect`) over all 8 activities.
3. **`Saved`**: Bookmarked activities from `AsyncStorage`.
4. **`Community`** ([src/CommunityScreen.tsx](src/CommunityScreen.tsx)):
   - Signed out: **Create account** (`Student`, `Working Professional`, `General`, `Specialist` + specialty/bio/Guide badge + storage consent) or **Sign in**.
   - Signed in: Profile header with role / `<GuideBadge />`, refresh & sign-out controls, and 3 sub-tabs:
     - **Circles**: Mood filters, Specialist Circle creation, Join/Open/Leave, pinned-first **Guidance Library** (with Pin/Unpin/Delete for creator), and 3s-polling group Q&A feed.
     - **Rooms**: Auto-match by mood + up to 2 tags, custom public/private room creation (6-char code with copy/share), join via code, active rooms list, 3s-polling room chat, and Leave room (auto-deletes when empty).
     - **Peers**: 1-on-1 friend invites, opt-in 24 h similar-mood discovery, Accept/Decline/Cancel, **Remove connection** (with confirmation), 3s-polling chat, Block, and Report + auto-block.
   - Two-step **Delete my Moxie account** (`DELETE /api/me`).
5. **`You`**: Completed moments & streak tiles, **7-Day Mood Strip** (mood tint, icon, journal indicator dot), **"Need someone to talk to?"** support card (Tele-MANAS `14416` call/web links + Campus Counseling reminder), privacy disclosures, two-step local data reset, and version/license credits.
6. **`camera` view**: Permission handling, live front camera preview, oval guide, hidden `<Detector />`, `"Loading on-device expression model…"`, capture/retake, and manual mood fallback.
7. **`confirm` view**: `<ExpressionSummary />` (shows whether two on-device crops agreed + expandable top-3 averaged probabilities), 5-mood radio grid, immediate activity & music suggestions, and `Find my moment`.
8. **`activity` view**: Deadline-driven countdown timer, numbered steps, **Breathing Visualizer** (`breathe`), **Private Micro-Journal** (`write`), completion screen.

---

## 7. Domain Model, Mood Interpretation & Streaks

Defined in [src/domain.ts](src/domain.ts).

### The 5 Moods
| `id` | Label | Icon | Tint | Description |
| --- | --- | :---: | --- | --- |
| `happy` | Happy | `☀` | `#F3E2A9` | Make room for the good stuff. |
| `calm` | Calm | `◡` | `#DCE3C3` | Enjoy a little space to yourself. |
| `low` | Low | `☁` | `#E3DFC8` | Small steps count, too. |
| `tense` | Tense | `≈` | `#ECDBCA` | Give yourself a little breathing room. |
| `restless` | Restless | `✧` | `#E2E0BE` | Put a little energy into something new. |

### The 8 Activities
| `id` | Title | Min | Category | Matched Moods | Extra Feature |
| --- | --- | :---: | --- | --- | --- |
| `walk` | Take the scenic route | 10 | `Move` | `happy`, `low`, `restless` | — |
| `breathe` | Find a softer pace | 2 | `Unwind` | `tense`, `calm`, `low` | Animated 4-4-4 Breathing Visualizer |
| `doodle` | Let your pen wander | 5 | `Create` | `restless`, `happy`, `tense` | — |
| `music` | One song, all yours | 4 | `Unwind` | `low`, `happy`, `calm` | — |
| `stretch` | Unfold your day | 3 | `Move` | `tense`, `restless`, `calm` | — |
| `hello` | Send a little hello | 5 | `Connect` | `happy`, `low` | — |
| `notice` | Collect tiny details | 3 | `Unwind` | `tense`, `calm`, `restless` | — |
| `write` | A page without rules | 5 | `Create` | `low`, `calm`, `tense` | Local Micro-Journal (`AsyncStorage`) |

### Expression Interpretation Rules
`interpretExpression(scores, consistent = true)` requires:
1. `consistent === true` (top predicted label agreed across both on-device face crops)
2. All 7 labels present with finite values in `[0, 1]`
3. Top score `>= 0.55`
4. Margin over second score `>= 0.15`

Mapping: `happy → happy`, `neutral → null` (never implies `calm`), `sad → low`, `angry / fearful / disgusted → tense`, `surprised → restless`.

### Local Date & Streak Helpers
- `localDateKey(date)` → local `YYYY-MM-DD` string.
- `lastSevenDays(checkIns, today)` → 7 chronological day objects `{ date, weekday, mood, hasJournal, activityId }`.
- `computeStreak(checkIns, today)` → consecutive days with a confirmed `mood` ending at `today` (or yesterday if not yet checked in today). Journal-only days without a confirmed mood do not falsely increment the mood streak.

---

## 8. On-Device ML & Two-Crop Consistency Pipeline

Runs inside an isolated `2×2` pixel WebView (native, `baseUrl: "about:blank"`, `originWhitelist={["about:*"]}`) or iframe (web, `sandbox="allow-scripts"`, `srcDoc`), channel **`moxie-detector`**, with CSP:
```text
default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval'; img-src data:; style-src 'unsafe-inline'; connect-src 'none'
```

- **Build command**: `node scripts/prepare-models.mjs` (`npm run models`) compiles `src/generated/detector.ts` (`987 KB`) from `vendor/face-api.min.js`, base64 `tiny_face_detector` weights, minified `onnxruntime-web` IIFE, and [src/inference/bridge.js](src/inference/bridge.js).
- **Chunked loading**: Streams bundled `runtime.bin` (~14.8 MB) and `emotion.bin` (~30.8 MB) in `192 KiB` Base64 slices via `readModelChunk.ts` (native `expo-file-system/legacy`) or `readModelChunk.web.ts` (web `fetch` into `Uint8Array`).
- **Inference & consistency check**:
  1. `TinyFaceDetector` on TF.js CPU (`inputSize: 416`, fallback `608`, `scoreThreshold: 0.5`).
  2. Rejects `0` faces (`no-face`), `> 1` face (`many-faces`), or `min(w, h) < 80 px` (`small-face`).
  3. Extracts two crops: standard `faceapi.extractFaces(img, [results[0]])` and an 8%-padded crop clamped to image bounds.
  4. Runs `EmotiEffNet-B2` (`260×260` RGB NCHW, ImageNet mean `[0.485, 0.456, 0.406]`, std `[0.229, 0.224, 0.225]`) on both crops, applies softmax, averages the 7 scores, sets `consistent = topLabel(first) === topLabel(second)`, and disposes all tensors and canvases.
- **Native temp file cleanup**: Deletes raw & resized JPEG files in `finally` via `deleteAsync(..., { idempotent: true })`.

---

## 9. Model Evaluation & Vendored Assets

From [evaluation/comparison-summary.json](evaluation/comparison-summary.json) (first 25 unfiltered test rows per class from `abhilash88/fer2013-enhanced`, 48×48 grayscale crops):

| Class | Total | Baseline (`faceExpressionNet`) | Candidate (`enet_b2_7`) | Delta |
| --- | :---: | :---: | :---: | :---: |
| `angry` | 25 | 10 (40%) | 15 (60%) | +5 |
| `sad` | 25 | 11 (44%) | 12 (48%) | +1 |
| `neutral` | 25 | 16 (64%) | 18 (72%) | +2 |
| `happy` | 25 | 20 (80%) | 20 (80%) | 0 |
| **Total** | **100** | **57 (57%)** | **65 (65%)** | **+8** |

*Caveat*: Small deterministic sanity check on 48×48 public crops, not a phone-camera benchmark; potential training overlap was not audited.

SHA-256 checksums (`vendor/sources.json`, `vendor/enhanced-model-sources.json`):
- `assets/models/emotion.bin`: `7863032d8c0c0bc259aa0dd7b8ebf6b607af454e7a0ea82be2b37767914ecd0f` (`30,774,088 B`)
- `assets/models/runtime.bin`: `4b884c203b0fa48d057be3332c65513ff85aa3c5bddd6946acc0fab7ecda001d` (`14,848,852 B`)
- `vendor/face-api.min.js`: `5d66ec95338d7fcc365ce15481b8599baf4b6e22c9a624b76d4ca821a669a659`
- `vendor/tiny_face_detector_model-shard1`: `b7503ce7df31039b1c43316a9b865cab6a70dd748cc602d3fa28b551503c3871`

---

## 10. Music & Spotify Integration

[shared/music.mjs](shared/music.mjs) defines 3 curated Spotify search directions per mood (15 total), accessible directly via `https://open.spotify.com/search/...` without credentials.

[server/spotify.mjs](server/spotify.mjs) adds optional server-side live track search via OAuth Client Credentials:
- Accepts `(mood, queryIndex = 0)` where `queryIndex` is `0 | 1 | 2`.
- Caches results per `${mood}:${queryIndex}` for **5 minutes**.
- Deduplicates concurrent token requests, refreshes token 60 s before expiry, retries once on HTTP `401`, honors HTTP `429` `Retry-After` (default 30 s), and validates 22-char alphanumeric track IDs.
- Returns `{ source: "suggestions", tracks: [], queryIndex, reason: "not_configured" | "rate_limited" | "unavailable" }` on missing credentials or errors without leaking provider details.

---

## 11. Backend API & Database Reference

### Runtime Defaults ([server/index.mjs](server/index.mjs), [server/app.mjs](server/app.mjs))
- Loopback bind: `127.0.0.1:${API_PORT || 8082}`
- Default SQLite path: `server/data/moxie.sqlite` (`PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL;`)
- Proxy client IP header: `x-moxie-client-ip`
- Max JSON body: `8192` bytes; `requestTimeout: 15s`, `headersTimeout: 10s`
- Passwords hashed with `scryptSync` + random 16-byte salt; verified with `timingSafeEqual`
- Bearer tokens (64-char hex) stored as SHA-256 `token_hash` in `sessions` (90-day expiry, multi-device safe)

### SQLite Tables (14 tables + 3 indexes)
`users`, `sessions`, `invites`, `connections`, `messages`, `blocks`, `reports`, `circles`, `circle_members`, `circle_guides`, `circle_messages`, `rooms`, `room_members`, `room_messages`.

### REST Endpoints
| Group | Method & Path | Auth | Behavior |
| --- | --- | :---: | --- |
| System | `GET /api/health` | No | `{ ok: true, app: "moxie" }` |
| Music | `GET /api/music?mood=&queryIndex=` | No | Optional `queryIndex` (`0 \| 1 \| 2`, default `0`) |
| Auth | `POST /api/auth/register` | No | Registers account (`email`, `password` 8+, `name`, `role`, `specialty?`, `bio?`, `consent: true`); Specialists get `isVerifiedGuide: true` |
| Auth | `POST /api/auth/login` | No | Returns `{ token, user }` |
| Auth | `POST /api/auth/logout` | Yes | Revokes current session token only |
| Profile | `GET / PATCH / DELETE /api/me` | Yes | Read, update (`name`, `specialty`, `bio`, `discoverable`, `mood`), or cascade-delete account & prune empty rooms |
| Invites | `POST /api/invites`, `POST /api/invites/redeem` | Yes | One-use 16-hex-char code (24 h TTL) |
| Peers | `GET /api/peers`, `POST /api/connections`, `GET /api/connections` | Yes | Opt-in 24 h similar-mood discovery & connection list |
| 1-on-1 Chat | `POST /api/connections/:id/accept`, `DELETE /api/connections/:id`, `GET/POST /api/connections/:id/messages` | Yes | Accept, remove/decline/cancel, latest 100 messages |
| Safety | `POST /api/blocks`, `POST /api/reports` | Yes | Block hides connection & filters group messages; report also blocks |
| Circles | `GET / POST /api/circles`, `GET /api/circles/:id` | Yes | Browse (`?mood=`), Specialist-only create, detail w/ guides & messages (members) |
| Circle Membership | `POST /api/circles/:id/join`, `DELETE /api/circles/:id/leave` | Yes | Join/leave anytime |
| Guidance Library | `GET / POST /api/circles/:id/guides`, `PATCH / DELETE /api/circles/:id/guides/:guideId` | Yes | Reusable Guidance Cards; creator Specialist posts/pins/deletes |
| Circle Feed | `GET / POST /api/circles/:id/messages` | Yes | Members-only Q&A, excludes blocked senders |
| Mood Rooms | `GET / POST /api/rooms`, `POST /api/rooms/match`, `POST /api/rooms/join` | Yes | User's rooms, custom 6-char code room (public/private, max 2–12 default 8), mood+tag auto-match, code join |
| Room Actions | `GET /api/rooms/:id`, `DELETE /api/rooms/:id/leave`, `GET / POST /api/rooms/:id/messages` | Yes | Leave anytime (deletes room if last member), latest 100 messages |

---

## 12. Client-Side Persistence & Session Management

| Data | Storage | Key | Scope |
| --- | --- | --- | --- |
| Bookmarks, completed count, 90-day check-in history & micro-journal | `AsyncStorage` ([src/usePreferences.ts](src/usePreferences.ts)) | `moxie.preferences.v1` | On-device only (serialized write queue) |
| Session bearer token (iOS / Android) | `expo-secure-store` ([src/services/session.ts](src/services/session.ts)) | `moxie.session.v1` | OS secure keystore |
| Session bearer token (Web) | `window.sessionStorage` ([src/services/session.web.ts](src/services/session.web.ts)) | `moxie.session.v1` | Current browser tab/session |

---

## 13. Configuration, How to Run & Build Profiles

### Environment Variables ([.env.example](.env.example))
| Variable | Scope | Default | Description |
| --- | --- | --- | --- |
| `EXPO_PUBLIC_API_URL` | Client | `""` | Base API URL (`http://localhost:8081` for local web with Metro proxy) |
| `SPOTIFY_CLIENT_ID` | Server | `""` | Optional Spotify Client ID (never prefix with `EXPO_PUBLIC_`) |
| `SPOTIFY_CLIENT_SECRET` | Server | `""` | Optional Spotify Client Secret |
| `ALLOWED_ORIGINS` | Server | `http://localhost:8081,http://127.0.0.1:8081,http://127.0.0.1:4173` | CORS origin allowlist |
| `API_PORT` | Server | `8082` | Loopback listen port |
| `DATABASE_PATH` | Server | `server/data/moxie.sqlite` | SQLite file path (or `:memory:`) |

### Running Locally (Web)
> On Windows PowerShell where `npm.ps1` is blocked by execution policy, use `npm.cmd` instead of `npm`.

1. Ensure `.env.local` contains `EXPO_PUBLIC_API_URL=http://localhost:8081` (already created in this repo).
2. Terminal 1 (Backend API on `127.0.0.1:8082`):
   ```powershell
   npm.cmd run server
   ```
3. Terminal 2 (Expo Web on `http://localhost:8081`, proxying `/api/*` → `:8082`):
   ```powershell
   npm.cmd run web
   ```
4. Open `http://localhost:8081` in your browser.

### Running on Phone (Expo Go)
1. Replace `localhost` in `.env.local` with your PC's Wi-Fi IPv4 address (e.g., `EXPO_PUBLIC_API_URL=http://192.168.1.x:8081`).
2. Keep `npm.cmd run server` running in Terminal 1.
3. Run `npm.cmd start` in Terminal 2 and scan the QR code with Expo Go (SDK 58 compatible).

### EAS Build Profiles ([eas.json](eas.json))
- `preview`: internal distribution, Android `apk`.
- `production`: `autoIncrement: true`.

---

## 14. NPM Scripts & Testing Strategy

| Script | Purpose | Latest Result |
| --- | --- | --- |
| `npm run server` | Start Node.js + SQLite API (`server/index.mjs`) | — |
| `npm run web` | Start Expo web dev server on `:8081` | — |
| `npm start` | Start Metro for Expo Go / simulators | — |
| `npm run models` | Rebuild `src/generated/detector.ts` from `bridge.js` & vendor assets | Pass (`987 KB`) |
| `npm run typecheck` | Strict `tsc --noEmit` | Pass |
| `npm run lint` | `expo lint` | Pass (0 errors, 0 warnings) |
| `npm test` | `tsx --test tests/domain.test.ts` | Pass (11/11) |
| `npm run test:server` | `node --test tests/server.test.mjs tests/spotify.test.mjs` | Pass (8/8) |
| `npm run format` | Prettier across TS/TSX/MJS/JSON sources | — |
| `npm run export` | `expo export --platform all` (writes `dist/`) | — |
| `npm run test:e2e` | Playwright E2E suite (`dist/` + `:memory:` API) | Run after `export` |

---

## 15. Privacy, Security & Known Limitations

- **Chats are not end-to-end encrypted.** Messages across 1-on-1 chats, Circles, and Mood Rooms are stored in plaintext in SQLite (disclosed during signup and in `You`).
- **Demo Guide verification.** Specialist accounts receive `is_verified_guide = 1` automatically during registration for prototype demoing — production requires manual credential verification.
- **No password recovery.** Forgotten passwords cannot be reset yet; losing a web tab clears `sessionStorage` (requiring sign-in again with email/password).
- **In-memory rate limits & Spotify cache.** Reset on server restart; not shared across multiple server instances.
- **No live moderation or crisis response.** Reports are stored in SQLite for operator review only.
- **Reverse proxy required in production.** `server/index.mjs` binds to `127.0.0.1` and expects a TLS-terminating proxy to overwrite `x-moxie-client-ip`.

---

## 16. Licenses & Attribution

| Component | License | File |
| --- | --- | --- |
| Moxie | MIT License (`Copyright (c) 2026 Moxie team`) | [LICENSE](LICENSE) |
| EmotiEffNet-B2 (`enet_b2_7.onnx`) | Apache License 2.0 | [vendor/LICENSE-EmotiEffLib](vendor/LICENSE-EmotiEffLib) |
| face-api.js & `tiny_face_detector` | MIT License | [vendor/LICENSE](vendor/LICENSE) |
| ONNX Runtime Web (`1.31.1`) | MIT License | [vendor/LICENSE-ONNXRuntime](vendor/LICENSE-ONNXRuntime) |
| Test fixtures (not bundled) | OpenCV sample / NASA public domain | [tests/fixtures/SOURCE.txt](tests/fixtures/SOURCE.txt) |
