# ChiRen (血練)

**Audio-first Japanese Hiragana & Katakana real-word trainer built in [Blood](https://github.com/anomalyco/blood) (`v0.0.28`) and Blood UI — compiling from one shared codebase to both an offline, phone-installable WebAssembly PWA and a native macOS Metal/CoreText desktop app.**

---

## Why ChiRen Exists

Most kana apps drill single characters in gojūon row order (`か き く け こ`). Learners quickly memorize chart position instead of recognizing kana inside real words, and guess multi-choice answers from the first character alone.

ChiRen enforces five non-negotiable learning principles — verified automatically by Blood's `pkg/verify` property tests and state-machine model checker:

1. **Never teach or display kana in gojūon row order** — not in unlock order, drills, lists, or mastery maps. Your mastery progress is plotted as an **Archimedean spiral Constellation** in exact unlock order.
2. **Never build a single-kana quiz.** A lone kana appears *only* in a brief `KanaMeet` warm-up right after unlocking it, immediately paired with 3 real words showing it in initial, medial, and final positions.
3. **Real words from Lesson 1.** You start with a 5-kana non-gojūon Hiragana seed (`あ・い・か・し・た`) that immediately unlocks **23 real Japanese words**. Every subsequent kana is chosen by **unlock yield** (how many newly readable real words it unlocks, minus row/confusable clashes) across a clean-room **916-word** Hiragana (643) + Katakana (273) curriculum.
4. **Defeat guessing.** Every multiple-choice distractor is a **real readable word sharing the target's starting kana**, differing in the middle or end. Option order rotates, Japanese fonts rotate across 5 styles (`Noto Sans JP`, `Noto Serif JP`, `Klee One`, `Zen Maru Gothic`, `Yomogi`) so prompt and options use different typefaces, and `"None of these"` appears once your readable pool grows.
5. **100% local-first audio & speaking loop.** No cloud API keys or backend required:
   - **Listen (`AudioPick`)**: Hear local Japanese TTS → pick the written word.
   - **Read & Meaning (`ReadingPick`, `MeaningPick`)**: Read real words in rotated kana fonts.
   - **Speak Aloud (`SpeakCheck`)**: Read the word aloud → tap **"I spoke it — Check audio"** (or optional browser mic) → hear local Japanese TTS → self-grade **Missed / Almost / Got it**, feeding directly into **FSRS-6**.

---

## Architecture

One pure-Blood learning engine and one shared Blood UI drive **two native targets** with zero duplicated UI or pedagogy logic:

```
                   ┌──────────────────────────────────────────┐
                   │   chiren_core  (pure Blood, caps: [])    │
                   │  • 916-word clean-room Hira+Kata lexicon │
                   │  • FSRS-6 (21-param) + daily review cap  │
                   │  • Yield-based non-gojūon unlock planner │
                   │  • Same-start real-word distractors      │
                   │  • pkg/verify property + model checks    │
                   └────────────────────┬─────────────────────┘
                                        │
                   ┌────────────────────▼─────────────────────┐
                   │   chiren_ui  (shared Blood `pkg/ui`)     │
                   │  • Instrument Light & Dark themes        │
                   │  • Home, KanaMeet, Drills, SpeakCheck    │
                   │  • Calm unit-by-unit DiffWord miss UI    │
                   │  • Archimedean spiral Constellation      │
                   │  • Headless `ui.FakeShell` UI tests      │
                   └──────────┬────────────────────┬──────────┘
                              │                    │
         ┌────────────────────▼────┐      ┌────────▼────────────────────┐
         │  chiren_web (`ui.web`)  │      │ chiren_desktop (`ui.app`)   │
         │  • 0-import WASM32      │      │ • Native macOS arm64 binary │
         │    (~397 KB gzipped)    │      │   (AppKit/Metal/CoreText)   │
         │  • WebGPU / Canvas 2D   │      │ • Native macOS `say` TTS    │
         │  • Web Speech ja-JP TTS │      │ • Local JSON state file     │
         │  • Web Audio SFX        │      └─────────────────────────────┘
         │  • Offline PWA + SW     │
         └─────────────────────────┘
```

### Workspace Layout

```text
chiren/
├── workspace.blood          # Blood workspace: core, ui, desktop, web
├── core/                    # chiren_core (pure Blood engine + verify tests)
├── ui/                      # chiren_ui (shared Blood UI + FakeShell tests)
├── desktop/                 # chiren_desktop (native macOS Metal/CoreText app)
├── web/                     # chiren_web (ui.web WASM cdylib + offline PWA)
│   ├── package.blood        # WASM cdylib manifest (0 imports)
│   ├── frame.blood          # ui.web.Surface + host action/state exports
│   ├── index.html           # Mobile-first PWA shell
│   ├── app.js               # Local ja-JP TTS, Web Audio SFX, localStorage
│   ├── manifest.json        # Android/Chrome standalone PWA manifest
│   ├── sw.js                # Cache-first offline Service Worker
│   ├── host/                # Vendored & CJK-enhanced Blood ui.web JS host
│   └── icons/               # Vermilion hanko seal SVG + PNG (192/512/maskable)
└── scripts/
    ├── build-web.sh         # Builds web/surface.wasm (auto release LTO / dev)
    ├── build-desktop.sh     # Builds dist/chiren (macOS arm64)
    └── serve-web.py         # Local static server (127.0.0.1:4173)
```

---

## Quick Start

### Prerequisites

- **[Blood `v0.0.28`](https://github.com/anomalyco/blood)** on `PATH` (`export PATH="$HOME/.blood/bin:$PATH"`).
- **For WebAssembly builds** on macOS: Homebrew `llvm@22` + `lld@22` for compact `--release --opt z` LTO builds (`brew install llvm@22 lld@22`). If `lld@22` is not installed, `scripts/build-web.sh` falls back automatically to `wasm-ld` in `--dev` mode.
- **For macOS native desktop builds**: Xcode Command Line Tools (`clang` 16+).

### 1. Check, Lint & Run Tests (Unit + Property + Model Checking + Headless UI)

```sh
export PATH="$HOME/.blood/bin:$PATH"
blood pkg lock
blood check
blood lint
blood test
```

### 2. Build & Run the Offline PWA Locally

```sh
./scripts/build-web.sh
python3 scripts/serve-web.py
# Open http://127.0.0.1:4173
```

Override the port with `PORT=8080 python3 scripts/serve-web.py`.

### 3. Install on an Android Phone (Pixel / Chrome PWA)

Because ChiRen is a **100% static, zero-backend PWA**:
- Serve `web/` over **HTTPS** (e.g., **GitHub Pages**, Cloudflare Pages, or Tailscale Serve on your local network).
- Open it in **Android Chrome** (e.g., Pixel 10 Pro XL) and tap **Install** (or Chrome's *Add to Home screen*).
- ChiRen caches `surface.wasm`, JS host modules, and icons via `web/sw.js` and runs **fully offline** using your phone's local Google `ja-JP` text-to-speech engine and `localStorage` persistence.

### 4. Deploy to GitHub Pages

Build `web/surface.wasm` via `./scripts/build-web.sh` and publish the `web/` directory directly to GitHub Pages (every path in `index.html`, `manifest.json`, and `sw.js` is relative `./`, so subpath deploys like `https://<user>.github.io/chiren/` work out of the box).

### 5. Build & Run the Native macOS Desktop App

```sh
./scripts/build-desktop.sh
./dist/chiren
```

Progress is persisted locally at `~/.local/share/chiren/state.json`, and spoken audio uses macOS's built-in `say -v Kyoko` voice.

---

## What Worked & What's Experimental in Blood `v0.0.28`

Notes for engineers exploring Blood:

- **Single-codebase Blood UI really works across macOS Metal + WebAssembly.** The exact same `chiren_ui.draw` / `chiren_ui.on` compiles cleanly into both a `2.3 MB` native arm64 macOS binary (`AppKit` + `Metal` + `CoreText`) and a **0-import** `wasm32-unknown-unknown` cdylib (`~971 KB` raw / `~397 KB` gzipped with `--release --opt z`, including the full 916-word lexicon, FSRS-6 engine, and retained-mode UI layout engine).
- **`pkg/verify` property tests & state-machine model checking are a standout.** Writing randomized properties for FSRS-6 monotonicity, daily review caps, distractor non-guessability, and unlock-graph convergence right beside the engine code caught subtle edge cases immediately and runs fast via `blood test`.
- **Zero-import WASM + synchronous host action draining keeps mobile audio clean.** Rather than fighting custom WASM host imports, `web/frame.blood` exports `take_host_actions`, `hydrate_state`, and `push_host_event` alongside `ui.web.Surface`. Draining actions synchronously inside `host.js`'s `send()` keeps `speechSynthesis.speak()` and Web Audio `AudioContext` inside Android Chrome's user-gesture call stack.
- **Release WASM LTO needs matching LLVM & LLD major versions.** Blood `v0.0.28` requires LTO (`--lto thin|full`) for `--release` WebAssembly builds. On macOS with Homebrew `llvm@22`, installing matching `brew install lld@22` unlocks compact `--release --opt z` LTO (~397 KB gzipped vs ~718 KB gzipped in `--dev`).
- **`ui.web` CJK measurement caveat & fix.** `ui.web.Surface` currently lays out text using `ui.OutlineText`, which approximates every Unicode scalar at ~0.54 em (good for Latin, narrow for full-width Japanese Kana at ~1.0 em). ChiRen's vendored `web/host/render.js` detects wide CJK/Kana runs, expands the Canvas 2D clip box to measured glyph ink width (clamped to container bounds), and maps `ui.FACE_USER + 0..6` to Instrument Serif + 5 rotating Japanese fonts.
- **Native Android (`pkg/ui/android`) is promising but heavy to package today.** Blood ships a full C23 Vulkan + `BloodView.java` + JNI Android host, but it requires Android SDK/NDK (API 28+), Gradle, and copying 6 C host sources into the app package. For instant, zero-store Android installation, the `ui.web` offline PWA is far lighter and works today on any phone.
- **Pre-alpha caveat.** Blood `v0.0.28` is pre-alpha with no backward-compatibility guarantees before 1.0.

---

## License & Data Provenance

- **Code & Curriculum**: [MIT License](./LICENSE).
- **Clean-room Lexicon**: All 916 Hiragana & Katakana words and English glosses in `core/lexicon.blood` are original, standard everyday Japanese vocabulary created specifically for ChiRen with zero proprietary dictionary data.
- **Vendored Web Host**: `web/host/*` is adapted from [`anomalyco/blood`](https://github.com/anomalyco/blood) (`v0.0.28`, `pkg/ui/web/js/`, MIT License) with CJK rendering, high-DPR mobile support, touch scrolling, and host-bridge extensions.
