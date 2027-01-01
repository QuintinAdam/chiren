<p align="center">
  <img src="docs/hero-banner.png" alt="ChiRen (血練) — Your Japanese kana training, written in Blood." width="100%">
</p>

<h1 align="center">ChiRen (血練)</h1>

<p align="center">
  <strong><em>Your Japanese kana training, written in Blood.</em></strong>
</p>

<p align="center">
  Audio-first Japanese Hiragana &amp; Katakana real-word trainer built in <a href="https://github.com/anomalyco/blood"><strong>Blood</strong></a> (<code>v0.0.28</code>) and Blood UI — compiling from one shared codebase to both an offline, phone-installable WebAssembly PWA (<code>0</code> WASM imports) and a native macOS Metal/CoreText <code>.app</code> bundle.
</p>

<p align="center">
  <a href="#promo-walkthrough">Promo Video</a> ·
  <a href="#why-chiren-exists">Why ChiRen</a> ·
  <a href="#core-features">Features</a> ·
  <a href="#benchmarks-blood-bench--o3">Benchmarks</a> ·
  <a href="#quick-start">Quick Start</a>
</p>

---

## Promo Walkthrough

<p align="center">
  <a href="docs/promo/chiren-promo.mp4">
    <img src="docs/promo/chiren-preview.gif" alt="ChiRen (血練) Promo Walkthrough — AudioPick, KanaBuild, SpeakCheck, Constellation, and Blood Inspector" width="760">
  </a>
  <br>
  <sub><b>30s Launch Trailer (1080p w/ real VOICEVOX Japanese audio)</b> · <a href="docs/promo/chiren-promo.mp4">Watch full <code>chiren-promo.mp4</code> (6.7 MB)</a></sub>
</p>

## Interface Gallery

<table>
  <tr>
    <td align="center" width="25%">
      <img src="docs/screenshots/home-dark.png" alt="ChiRen Home (Obsidian Dark)" width="220"><br>
      <sub><b>Home (Obsidian Dark)</b> · Daily Goal &amp; Confusion Radar</sub>
    </td>
    <td align="center" width="25%">
      <img src="docs/screenshots/drill-audio-diff.png" alt="ChiRen AudioPick Drill with DiffWord" width="220"><br>
      <sub><b>Listen Drill</b> · Unit-by-Unit Diff</sub>
    </td>
    <td align="center" width="25%">
      <img src="docs/screenshots/drill-build.png" alt="ChiRen KanaBuild Tile Word-Builder" width="220"><br>
      <sub><b>KanaBuild</b> · Tactile Tile Builder</sub>
    </td>
    <td align="center" width="25%">
      <img src="docs/screenshots/constellation.png" alt="ChiRen Non-Gojūon Kana Constellation" width="220"><br>
      <sub><b>Constellation</b> · Unlock Spiral &amp; Links</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="25%">
      <img src="docs/screenshots/words.png" alt="ChiRen Readable Word Bank" width="220"><br>
      <sub><b>Word Bank</b> · FSRS Memory Strength</sub>
    </td>
    <td align="center" width="25%">
      <img src="docs/screenshots/home-light.png" alt="ChiRen Home (Bone-Washi Light)" width="220"><br>
      <sub><b>Home (Bone-Washi Light)</b> · Crimson Hanko Theme</sub>
    </td>
    <td align="center" width="25%">
      <img src="docs/screenshots/settings-inspector.png" alt="ChiRen Settings & Engine Inspector" width="220"><br>
      <sub><b>Inspector</b> · Live WebGPU / WASM Stats</sub>
    </td>
    <td align="center" width="25%">
      <img src="docs/screenshots/desktop-home.png" alt="ChiRen Desktop Layout" width="220"><br>
      <sub><b>Desktop</b> · PWA &amp; Native macOS</sub>
    </td>
  </tr>
</table>

---

## Why ChiRen Exists

Most kana apps drill single characters in gojūon row order (`か き く け こ`). Learners quickly memorize chart position instead of recognizing kana inside real words, and guess multi-choice answers from the first character alone.

ChiRen enforces five non-negotiable learning principles — verified automatically by Blood's `pkg/verify` property tests and a 600-state BFS model checker:

1. **Never teach or display kana in gojūon row order** — not in unlock order, drills, word lists, or mastery maps. Your progress is plotted as an **Archimedean spiral Constellation** in exact unlock order.
2. **Never build a single-kana quiz.** A lone kana appears *only* in a brief `KanaMeet` warm-up right after unlocking it, immediately paired with 3 real words showing it in initial, medial, and final positions.
3. **Real words from Lesson 1.** You start with a 5-kana non-gojūon Hiragana seed (`あ・い・か・し・た`) that immediately unlocks **23 real Japanese words**. Every subsequent kana is chosen by **unlock yield** (how many newly readable real words it unlocks, minus row/confusable clashes) across a clean-room **1,975-word** Hiragana (1,123) + Katakana (852) curriculum spanning **234** kana units and **60** short bridging phrases.
4. **Defeat guessing.** Every multiple-choice distractor is a **real readable word sharing the target's starting kana**, differing in the middle or end. Option order rotates, Japanese fonts rotate across 5 styles (`Noto Sans JP`, `Noto Serif JP`, `Klee One`, `Zen Maru Gothic`, `Yomogi`), and `"None of these"` appears once your readable pool grows.
5. **100% local-first neural audio & active recall loop.** No cloud API keys or backend required:
   - **Pre-generated 2-voice VOICEVOX audio pack (4,538 clips, ~18.5 MiB total)**: Every one of the 1,975 words, 234 kana units, and 60 bridging phrases ships with compact 48 kbps neural MP3 clips in **two distinct voices** (`VOICEVOX:春日部つむぎ` female, 9.8 MiB; `VOICEVOX:玄野武宏` male, 8.7 MiB), with lazy caching plus a **one-tap offline download** button in Settings for airplane-mode use.
   - **4-Way Voice Mode & Automatic Fallback**: Choose `Shuffle`, `Tsumugi (F)`, `Takehiro (M)`, or `System TTS`. If a clip is unavailable, the PWA falls back seamlessly to the browser's local Web Speech API (`ja-JP`), and the macOS app falls back to built-in `say -v Kyoko`.

---

## Core Features

- **Four-Exercise Kana Drill Loop** (no English-meaning quizzes; English glosses appear only as non-tested context after answering or in `KanaMeet` examples):
  - **Meet (`KanaMeet`)**: Brief, ungraded warm-up when a new kana unlocks (or via `Preview Meet` on the Constellation Rim card), paired with 3 real words.
  - **Listen (`AudioPick`)**: Hear native-like VOICEVOX audio → pick the written word from real same-start distractors. Misses show a compact, above-the-fold unit-by-unit `DiffWord` comparison with `▶ Hear` replay for both words.
  - **Build (`KanaBuild`)**: Hear a real word → assemble its kana unit-by-unit from 5–9 scrambled unlocked tiles biased toward your personal confusions and voicing twins (`1`–`9` keyboard shortcuts, tap-to-pop, `⌫`, `Clear`), graded with `DiffWord` feedback.
  - **Speak Aloud (`SpeakCheck`)**: Read the written word in a rotated Japanese font → speak aloud → tap **"I spoke it — Check audio ▶"** (or optional browser mic) → hear VOICEVOX audio and self-grade **Missed / Almost / Got it** into **FSRS-6**.
- **Quiet Mode**: One toggle in Settings switches sessions to `[AudioPick, KanaBuild]` only (skipping speaking prompts for trains, offices, or late-night study).
- **Readable Word Bank (`Words` tab)**: Browse only your currently unlocked real words, filter by `All | Hira | Kata | Weak | Phrases`, sort by FSRS memory (`Weakest | Due | Recent | Mastered` — never gojūon), inspect live retrievability bars and due status, and tap any word or bridging phrase to hear VOICEVOX audio.
- **Kana Constellation & Confusion Radar (`Map` tab)**: Responsive Archimedean spiral showing mastery rings and crimson confusion edges, tappable unlocked example words on every node, `Preview Meet` + `Unlock` on the next Rim kana, and a live **Confusion Radar** (`a ↔ b`) with one-tap **Drill Weak Kana (6 words)** targeted sessions.
- **Daily Review Goal & Local-Timezone Rollover**: Set `8`, `12`, or `20` daily reviews with a 4:00 AM local-time rollover and Home progress bar.
- **Portable JSON Backup (Export / Import)**: Export your full FSRS history and settings to `chiren-backup-YYYY-MM-DD.json` and restore safely via strict validation (`try_decode_state` handles legacy v1 schemas and rejects corrupt files without touching live progress).
- **Engine & Blood Inspector**: Live diagnostic card in Settings showing the compiler version (`Blood v0.0.28`, `caps: []`), active renderer (`WebGPU` / `Canvas 2D` / `Metal + CoreText`), WASM binary size (`1233 KB`, `0 imports`), active audio engine (`4538 clips`), and live FSRS card/attempt counts.

---

## Benchmarks (`blood bench -O3`)

Measured with `blood bench --samples 5 --warmup-ms 50 --min-ms 30` (`-O3`, Apple Silicon arm64) on the pure-Blood `chiren_core` engine (`caps: []`):

| Benchmark | Median | p95 | Throughput / Scale | Peak RSS |
| --- | ---: | ---: | --- | ---: |
| `chiren_core.bench_fsrs6_review` | **121.1 ns/iter** | 125.0 ns | ~8.26M FSRS-6 reviews/sec (`0` allocs) | 2.3 MiB |
| `chiren_core.bench_distractor_generation` | **5.12 µs/iter** | 5.26 µs | ~195k distractor sets/sec (~300-word pool) | 3.3 MiB |
| `chiren_core.bench_json_state_roundtrip` | **12.06 µs/iter** | 12.15 µs | **883 MB/s** (10.6 KB realistic state JSON) | 3.3 MiB |
| `chiren_core.bench_session_compose` | **143.4 µs/iter** | 144.4 µs | ~7,000 full 12-item sessions/sec | 3.4 MiB |
| `chiren_core.bench_unlock_convergence_916` | **131.6 ms/iter** | 132.5 ms | Full 916-word / 185-unit curriculum pass | 3.3 MiB |

---

## Architecture & Build Artifacts

One pure-Blood learning engine and one shared Blood UI drive **two native targets** with zero duplicated UI or pedagogy logic:

```
                   ┌──────────────────────────────────────────┐
                   │   chiren_core  (pure Blood, caps: [])    │
                   │  • 1,975-word clean-room lexicon + 60 phrases │
                   │  • FSRS-6 (21-param) + 4 AM TZ rollover  │
                   │  • Yield-based non-gojūon unlock planner │
                   │  • Same-start distractors + KanaBuild    │
                   │  • pkg/verify property + model checks    │
                   └────────────────────┬─────────────────────┘
                                        │
                   ┌────────────────────▼─────────────────────┐
                   │   chiren_ui  (shared Blood `pkg/ui`)     │
                   │  • Obsidian Crimson & Bone-Washi themes  │
                   │  • Practice, Words, Map, Settings (4-tab)│
                   │  • AudioPick, KanaBuild, SpeakCheck      │
                   │  • Confusion Radar & Blood Inspector     │
                   │  • Headless `ui.FakeShell` UI tests      │
                   └──────────┬────────────────────┬──────────┘
                              │                    │
         ┌────────────────────▼────┐      ┌────────▼────────────────────┐
         │  chiren_web (`ui.web`)  │      │ chiren_desktop (`ui.app`)   │
         │  • 0-import WASM32      │      │ • Native macOS arm64 binary │
         │    1,144,242 B raw      │      │   `dist/chiren` (2.6 MB)    │
         │    458,904 B (~448 KB)  │      │ • Signed `dist/ChiRen.app`  │
         │    gzipped (24 exports) │      │   bundle (13 MB w/ audio)   │
         │  • WebGPU / Canvas 2D   │      │ • AppKit / Metal / CoreText │
         │  • VOICEVOX 2-voice MP3 │      │ • VOICEVOX (`afplay`) +     │
         │    + Web Speech fallback│      │   macOS `say` fallback      │
         │  • Web Audio SFX + SW   │      │ • Local JSON state + backup │
         └─────────────────────────┘      └─────────────────────────────┘
```

### Workspace Layout

```text
chiren/
├── .github/workflows/
│   ├── ci.yml               # Linux CI: Blood check, lint, test, bench, 0-import WASM
│   └── pages.yml            # Automated GitHub Pages static PWA deployment
├── workspace.blood          # Blood workspace: core, ui, desktop, web
├── core/                    # chiren_core (pure Blood engine, verify tests, benchmarks)
├── ui/                      # chiren_ui (shared Blood UI, Words, Constellation, FakeShell tests)
├── desktop/                 # chiren_desktop (native macOS Metal/CoreText app)
├── web/                     # chiren_web (ui.web WASM cdylib + offline PWA)
│   ├── package.blood        # WASM cdylib manifest (0 imports)
│   ├── frame.blood          # ui.web.Surface + host action/state exports
│   ├── index.html           # No-flash dark-default PWA shell + OG/Twitter metadata
│   ├── app.js               # VOICEVOX MP3 player, SFX, backup import/export, SW update toast
│   ├── audio/               # Pre-generated 2-voice VOICEVOX MP3 pack (4,538 clips + manifest)
│   ├── manifest.json        # Standalone PWA manifest (shortcuts + narrow/wide screenshots)
│   ├── sw.js                # Cache-first offline Service Worker + graceful reload update
│   ├── host/                # Vendored & CJK-enhanced Blood ui.web JS host
│   ├── icons/               # Arterial crimson hanko seal PNG/SVG + 180×180 apple-touch-icon
│   ├── favicon.ico          # Multi-resolution browser favicon
│   ├── og-card.png          # 1200×630 Open Graph social card
│   └── screenshots/         # PWA manifest rich-install screenshots
├── docs/
│   ├── hero-banner.png      # GitHub README crimson lacquer hero banner
│   ├── promo/               # 1080p launch promo video (chiren-promo.mp4) & preview GIF
│   └── screenshots/         # High-DPI showcase screenshots embedded in this README
└── scripts/
    ├── build-web.sh         # Builds web/surface.wasm (auto release LTO / dev)
    ├── build-desktop.sh     # Builds dist/chiren (macOS arm64)
    ├── bundle-macos-app.sh  # Builds & ad-hoc signs dist/ChiRen.app with icon + audio pack
    ├── gen-audio.py         # Regenerates 2-voice VOICEVOX MP3 audio pack via local engine
    └── serve-web.py         # Local static server (127.0.0.1:4173)
```

---

## Quick Start

### Prerequisites

- **[Blood `v0.0.28`](https://github.com/anomalyco/blood)** on `PATH` (`export PATH="$HOME/.blood/bin:$PATH"`).
- **For WebAssembly builds** on macOS: Homebrew `llvm@22` + `lld@22` for compact `--release --opt z` LTO builds (`brew install llvm@22 lld@22`). If `lld@22` is not installed, `scripts/build-web.sh` falls back automatically to `wasm-ld` in `--dev` mode.
- **For macOS native desktop & `.app` builds**: Xcode Command Line Tools (`clang` 16+); `librsvg` (`rsvg-convert`) for generating `ChiRen.icns` in `bundle-macos-app.sh`.

### 1. Check, Lint, Test & Benchmark

```sh
export PATH="$HOME/.blood/bin:$PATH"
blood pkg lock
blood check                                         # 0 errors
blood lint                                          # 0 lint findings
blood test                                          # 40/40 passed (unit + verify + FakeShell + desktop)
blood bench --samples 3 --warmup-ms 20 --min-ms 10  # 5/5 core benchmarks (-O3)
```

### 2. Build & Run the Offline PWA Locally

```sh
./scripts/build-web.sh
python3 scripts/serve-web.py
# Open http://127.0.0.1:4173
```

Override the port with `PORT=8080 python3 scripts/serve-web.py`.

### 3. Install on an Android Phone or Deploy to GitHub Pages

- **GitHub Pages (automated)**: Enable Pages (source: *GitHub Actions*) on your repository; `.github/workflows/pages.yml` builds `web/surface.wasm`, asserts `0` WASM imports, stages the static PWA into `_site/` (excluding `.blood` sources), and deploys automatically on every push to `main`. Every asset path is relative `./`, so subpath deploys (`https://<user>.github.io/chiren/`) work out of the box.
- **Android / Chrome PWA**: Open your HTTPS deployment in Android Chrome and tap **Install** (*Add to Home screen*). `web/sw.js` precaches `surface.wasm`, JS host modules, `audio/manifest.json`, and icons upfront, caches VOICEVOX MP3 clips into `chiren-audio-v2` lazily on playback or all at once via Settings' **Download audio for offline** button, and shows a non-intrusive **"Update ready · Reload"** toast when a new version is available.

### 4. Build & Run the Native macOS Desktop App or `.app` Bundle

```sh
# Raw native arm64 binary (2.7 MB):
./scripts/build-desktop.sh
./dist/chiren

# Standalone signed macOS app bundle (33 MB, includes ChiRen.icns + 4,538 VOICEVOX MP3s):
./scripts/bundle-macos-app.sh
open dist/ChiRen.app
```

Progress is persisted locally at `~/.local/share/chiren/state.json` (and JSON backups export to `~/.local/share/chiren/chiren-backup.json`). Spoken audio plays the bundled VOICEVOX MP3 pack via macOS `afplay` with tracked PID playback (override location with `CHIREN_AUDIO_DIR`), automatically falling back to macOS's built-in `say -v Kyoko` if needed.

### 5. Regenerating the Pre-Generated VOICEVOX Audio Pack

The repository ships with pre-generated 48 kbps mono 24 kHz MP3 clips under `web/audio/{v0,v1}/<fnv1a64>.mp3` plus `web/audio/manifest.json`, indexed by 64-bit FNV-1a hex over UTF-8 kana bytes.

To regenerate or extend the pack after editing `core/lexicon.blood` (requires a local [VOICEVOX Engine](https://github.com/VOICEVOX/voicevox_engine) on `http://127.0.0.1:50021` and `ffmpeg`):

```sh
python3 scripts/gen-audio.py --resume
```

---

## What Worked & What's Experimental in Blood `v0.0.28`

Notes for engineers exploring Blood:

- **Single-codebase Blood UI works across macOS Metal + WebAssembly.** The exact same `chiren_ui.draw` / `chiren_ui.on` compiles cleanly into both a `2.7 MB` native arm64 macOS binary (`AppKit` + `Metal` + `CoreText`) and a **0-import** `wasm32-unknown-unknown` cdylib (`1,262,421 bytes` raw / `504,621 bytes` (~`493 KB`) gzipped with `--release --opt z`, including the full 1,975-word lexicon, 60 bridging phrases, FSRS-6 engine, and retained-mode UI layout engine).
- **`pkg/verify` property tests, model checking, and `blood bench` are standouts.** Writing randomized properties for FSRS-6 monotonicity, local-TZ daily review caps, distractor non-guessability, and unlock-graph convergence right beside the engine code caught subtle edge cases immediately and runs fast via `blood test`.
- **Zero-import WASM + synchronous host action draining keeps mobile audio clean.** Rather than fighting custom WASM host imports, `web/frame.blood` exports `take_host_actions`, `hydrate_state`, and `push_host_event` alongside `ui.web.Surface` (joining `FrameKind.Rebuild` on async host events so `import_json:`, `audio_state:`, and `telemetry:` repaint immediately on the next `EV.tick`). Draining actions synchronously inside `host.js`'s `send()` keeps `Audio.play()`, `speechSynthesis.speak()`, and Web Audio `AudioContext` inside Android Chrome's user-gesture call stack.
- **Release WASM LTO needs matching LLVM & LLD major versions.** Blood `v0.0.28` requires LTO (`--lto thin|full`) for `--release` WebAssembly builds. On macOS with Homebrew `llvm@22`, installing matching `brew install lld@22` unlocks compact `--release --opt z` LTO (~`446 KB` gzipped).
- **`ui.web` CJK measurement caveat & fix.** `ui.web.Surface` currently lays out text using `ui.OutlineText`, which approximates every Unicode scalar at ~0.54 em (good for Latin, narrow for full-width Japanese Kana at ~1.0 em). ChiRen's vendored `web/host/render.js` detects wide CJK/Kana runs, expands the Canvas 2D clip box to measured glyph ink width (clamped to container bounds), and maps `ui.FACE_USER + 0..6` to Instrument Serif + 5 rotating Japanese fonts.
- **Pre-alpha caveat.** Blood `v0.0.28` is pre-alpha with no backward-compatibility guarantees before 1.0.

---

## Contributing, License & Notices

- **Contributing**: See [CONTRIBUTING.md](./CONTRIBUTING.md) for local setup, verification gates, and pedagogy non-negotiables.
- **Code & Curriculum**: [MIT License](./LICENSE).
- **Third-Party Notices & Credits**: See [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md) for complete attribution of Blood (`v0.0.28`, MIT), **VOICEVOX:春日部つむぎ** (`v0`, speaker 8), **VOICEVOX:玄野武宏** (`v1`, speaker 11), Google Fonts (OFL-1.1), and clean-room lexicon provenance.
