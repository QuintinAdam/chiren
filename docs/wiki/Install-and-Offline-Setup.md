# Install & Offline Setup

ChiRen runs with **zero accounts, zero cloud servers, and zero subscription fees**. Choose the setup that matches your device.

---

## Option 1: Instant Web App (Desktop or Mobile)

Open your ChiRen GitHub Pages URL (or local server `http://127.0.0.1:4173`) in any modern browser (Chrome, Safari, Edge, Firefox).

- Progress persists automatically in `localStorage` (`chiren.state.v1`).
- Audio streams lazily from the same origin and caches automatically into Cache Storage (`chiren-audio-v2`) as you hear words.

---

## Option 2: Android Chrome (Recommended Mobile PWA)

1. Open ChiRen in **Android Chrome**.
2. Tap **⋮ → Install app** (or *Add to Home screen*).
3. Launch ChiRen from your Home Screen.
4. Open **Settings → Offline Audio** and tap **Download Takehiro audio for offline** (2,269 clips, ~**8.6 MB**).
   - Switch Voice Mode to **Shuffle** first if you want both voices cached (`4,538` clips, ~**18.5 MB**).
   - Switch to **Tsumugi (F)** if you want only `v0` (`2,269` clips, ~**9.8 MB**).
5. When a new version ships, a non-intrusive **"Update ready · Reload"** pill appears after your session — active drills are never interrupted.

---

## Option 3: iPhone / iPad (iOS Safari PWA)

1. Open ChiRen in **Safari** (required on iOS for Home Screen PWA install).
2. Tap **Share → Add to Home Screen**.
3. Open ChiRen from your Home Screen (note: installed PWAs get much better offline storage persistence than ordinary Safari tabs, which iOS can evict after 7 days).
4. Open **Settings → Offline Audio** and tap **Download**.
   - ChiRen's Service Worker (`web/sw.js`) synthesizes `206 Partial Content` responses for cached MP3s so iOS `<audio>` range requests play cleanly offline.

---

## Option 4: Native macOS Desktop `.app` (Apple Silicon)

Requires **Blood `v0.0.30` (pre-alpha)** and Xcode Command Line Tools (Apple Clang 17+ / upstream Clang 18+), plus optional `librsvg` (`brew install librsvg`) for SVG icon rasterization.

```sh
export PATH="$HOME/.blood/bin:$PATH"
git clone https://github.com/QuintinAdam/chiren.git
cd chiren
blood pkg fetch --frozen

# Build standalone signed macOS app bundle (~33 MB; bundles all 4,538 VOICEVOX MP3s):
./scripts/bundle-macos-app.sh
open dist/ChiRen.app
```

- All 4,538 VOICEVOX MP3s live inside `ChiRen.app/Contents/Resources/audio` (override with `CHIREN_AUDIO_DIR`).
- Progress persists at `~/.local/share/chiren/state.json`.
- Backups export/import at `~/.local/share/chiren/chiren-backup.json`.
- Settings → Offline Audio displays **"Bundled locally · all VOICEVOX MP3 clips ready offline"**.

---

## Option 5: Self-Host / Run Locally From Source

```sh
export PATH="$HOME/.blood/bin:$PATH"
blood pkg fetch --frozen
./scripts/build-web.sh
python3 scripts/serve-web.py
# Open http://127.0.0.1:4173
```

Override the port with `PORT=8080 python3 scripts/serve-web.py`.

---

## Moving Progress Between Devices (JSON Backups)

1. On device A: **Settings → Export Backup JSON** (`chiren-backup-YYYY-MM-DD.json`).
2. Transfer the file (AirDrop, email, Drive, USB).
3. On device B: **Settings → Import Backup** and pick the JSON file.

Imports are capped at **5 MiB**, validated inside 0-import Blood WASM (`core/codec.blood`), support legacy v1/v2/v3 schemas automatically, and leave your live state untouched if a file is malformed or corrupted.
