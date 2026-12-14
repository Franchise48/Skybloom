# Skybloom Chronicles — Install on Android (Phone-Only, Zero Gradle)

This package is a modular, offline-capable Android WebAPK (Progressive Web App) project. Once hosted on a free HTTPS URL, Android Chrome installs it as a real standalone app with its own home screen icon, splash screen, fullscreen landscape lock, and offline caching—for both your phone and your wife's phone.

## Project Structure

- `index.html` — Android app shell, Title Screen, and Save Backup modal
- `manifest.webmanifest` — Android WebAPK metadata (fullscreen, landscape, icons)
- `sw.js` — Offline Service Worker (caches the entire game after first launch)
- `css/game.css` — HD-2D HUD, mobile touch controls, and title screen styles
- `js/audio.js` — Synth RPG audio engine & Android haptics
- `js/sprites.js` — Pixel-art HD-2D character, NPC, enemy & foliage matrices
- `js/world.js` — Three.js 7-island archipelago, bridges, farms, ore, chests & Waystones
- `js/systems.js` — Quests, bounties, NPCs, shop, forge, combat & touch controls
- `js/engine.js` — Physics, coyote-time jumping, AI, camera & auto-save loop
- `js/app-shell.js` — Fullscreen, landscape lock, Wake Lock, install prompt & save export/import
- `icons/` — 192px, 512px, and Android adaptive maskable icons

## Method 1: Fastest Setup from Your Phone (Netlify Drop — ~2 Minutes)

1. Unzip `skybloom-chronicles-android-app.zip` using your Android **Files** app (tap the `.zip` → **Extract**).
2. Open Chrome on your phone and go to `https://app.netlify.com/drop` (enable **Desktop site** in Chrome's `⋮` menu if the folder picker needs it, or sign in with a free GitHub/Google account).
3. Upload the extracted `skybloom-chronicles-android` folder.
4. Netlify gives you an instant `https://...netlify.app` link. Open that link in Chrome on your phone (and send it to your wife's phone).
5. Tap **Install App to Android Home Screen** on the Title Screen (or Chrome `⋮` → **Add to Home screen** → **Install**).
6. Launch **Skybloom** from your Android home screen—it opens fullscreen in landscape and works completely offline after first load.

## Method 2: Permanent Free Hosting + Easy Updates (GitHub Pages from Phone)

1. Sign in to `https://github.com` in Chrome on your phone and tap **+ → New repository** (e.g., `skybloom-chronicles`, Public).
2. Tap **uploading an existing file** and upload the extracted files (keeping `css/`, `js/`, and `icons/` folders intact—or use the **Spck Editor** / **Acode** Android app to push the whole folder in one tap).
3. Go to **Settings → Pages → Source: Deploy from a branch (`main` / `root`) → Save**.
4. Open `https://<your-username>.github.io/skybloom-chronicles/` in Chrome on both phones and tap **Install App to Android Home Screen**.
