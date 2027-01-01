<p align="center">
  <img src="docs/hero-banner.png" alt="ChiRen (知練) — Your Japanese kana training, written in Blood." width="100%">
</p>

<h1 align="center">ChiRen (知練)</h1>

<p align="center">
  <strong><em>Your Japanese kana training, written in Blood.</em></strong>
</p>

<p align="center">
  <a href="https://github.com/QuintinAdam/chiren/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/QuintinAdam/chiren/actions/workflows/ci.yml/badge.svg"></a>
  <a href="https://github.com/QuintinAdam/chiren/actions/workflows/pages.yml"><img alt="Pages" src="https://github.com/QuintinAdam/chiren/actions/workflows/pages.yml/badge.svg"></a>
  <a href="https://github.com/QuintinAdam/chiren/actions/workflows/codeql.yml"><img alt="CodeQL" src="https://github.com/QuintinAdam/chiren/actions/workflows/codeql.yml/badge.svg"></a>
  <a href="https://securityscorecards.dev/viewer/?uri=github.com/QuintinAdam/chiren"><img alt="OpenSSF Scorecard" src="https://api.securityscorecards.dev/projects/github.com/QuintinAdam/chiren/badge"></a>
  <img alt="MIT License" src="https://img.shields.io/badge/license-MIT-c31c2d?style=flat-square">
  <img alt="Blood v0.0.30 Pre-Alpha" src="https://img.shields.io/badge/Blood-v0.0.30_(pre--alpha)-a81726?style=flat-square">
  <img alt="Zero WASM Imports" src="https://img.shields.io/badge/WASM_imports-0-1a1517?style=flat-square">
</p>

<p align="center">
  Audio-first Japanese Hiragana &amp; Katakana real-word trainer built in <a href="https://github.com/anomalyco/blood"><strong>Blood</strong></a> (<code>v0.0.30</code>, pre-alpha) and Blood UI — compiling from one shared codebase to both an offline, phone-installable WebAssembly PWA (<code>0</code> WASM imports) and a native macOS Metal/CoreText <code>.app</code> bundle.
</p>

<p align="center">
  <a href="https://quintinadam.github.io/chiren/"><strong>Launch Live Web App</strong></a> ·
  <a href="https://quintinadam.github.io/chiren/guide/"><strong>Guide &amp; Download Hub</strong></a> ·
  <a href="docs/wiki/Home.md"><strong>Wiki</strong></a> ·
  <a href="#download--use-no-coding-required">Install</a> ·
  <a href="#how-to-get-the-best-results">Study Guide</a> ·
  <a href="#build-from-source">Build</a>
</p>

> [!WARNING]
> **Pre-Alpha Language Notice:** ChiRen is written in a **pre-alpha version of the [Blood](https://github.com/anomalyco/blood) programming language (`v0.0.30`)**. If you just want to *use* ChiRen, the compiled WebAssembly app runs directly in modern browsers with no Blood toolchain required. If you *build or fork from source*, expect Blood's syntax, standard library, `pkg/ui`, `pkg/verify`, and compiler flags to change before 1.0.

---

## Promo Walkthrough

https://github.com/user-attachments/assets/092ad739-cb70-410d-86f3-b9208e265c81

<p align="center">
  <sub><b>30s Launch Trailer (1080p w/ real VOICEVOX Japanese audio)</b></sub>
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
      <sub><b>Word Bank</b> · FSRS Memory &amp; Phrases</sub>
    </td>
    <td align="center" width="25%">
      <img src="docs/screenshots/home-light.png" alt="ChiRen Home (Bone-Washi Light)" width="220"><br>
      <sub><b>Home (Bone-Washi Light)</b> · Crimson Hanko Theme</sub>
    </td>
    <td align="center" width="25%">
      <img src="docs/screenshots/settings-inspector.png" alt="ChiRen Settings & Engine Inspector" width="220"><br>
      <sub><b>Inspector</b> · Offline Audio &amp; WASM Stats</sub>
    </td>
    <td align="center" width="25%">
      <img src="docs/screenshots/desktop-home.png" alt="ChiRen Desktop Layout" width="220"><br>
      <sub><b>Desktop</b> · PWA &amp; Native macOS</sub>
    </td>
  </tr>
</table>

---

## Who ChiRen Is For

- **Total beginners learning Hiragana** who want to read real words from Lesson 1 instead of memorizing `あいうえお / かきくけこ` chart positions.
- **Learners fixing Katakana & modern loanword combos** — full everyday coverage of `ティ`, `ディ`, `デュ`, `シェ`, `ジェ`, `チェ`, `ウィ`, `ウォ`, `ウェ`, `ファ–フォ`, `ヴァ–ヴォ`, `トゥ`/`ドゥ`, `ツァ–ツォ`, `フュ`, `テュ`, `クァ–クォ`, `グァ`, and `ヴ`.
- **Commuters & travelers** who want zero accounts, zero tracking, and 100% airplane-mode offline audio in one tap.
- **Systems & WebAssembly engineers** curious about a real-world **Blood `v0.0.30`** app compiling to a 0-import WASM32 PWA and native macOS Metal/CoreText binary with `pkg/verify` property tests.

---

## Download & Use (No Coding Required)

| Platform | How to Get Started |
| --- | --- |
| **Any Browser (Instant)** | Open the deployed GitHub Pages URL (no install, no login). Progress saves automatically in `localStorage`. |
| **Android Chrome (PWA)** | Open the web app → **⋮ → Install app** (*Add to Home screen*) → **Settings → Offline Audio → Download Takehiro audio for offline** (~`8.6 MB`, 2,269 clips). |
| **iOS / iPadOS Safari (PWA)** | Open in Safari → **Share → Add to Home Screen** → open from Home Screen → **Settings → Offline Audio → Download**. (Service worker serves `206 Partial Content` for iOS `<audio>` offline playback.) |
| **macOS Apple Silicon (`.app`)** | Build standalone `dist/ChiRen.app` (~`33 MB`, all `4,538` VOICEVOX MP3s bundled locally) with `./scripts/bundle-macos-app.sh`. |
| **Move Progress Between Devices** | **Settings → Export Backup JSON** (`chiren-backup-YYYY-MM-DD.json`) → **Import Backup** on the other device. Strictly validated inside WASM. |

See the full **[Guide & Download Hub](docs/guide/index.html)** and **[Install & Offline Setup Wiki](docs/wiki/Install-and-Offline-Setup.md)** for step-by-step screenshots and troubleshooting.

---

## Why the Name ChiRen (`知練`)?

**`知`** (*chi*, knowledge / understanding) + **`練`** (*ren*, training / practice) literally means **"honing knowledge."** At the same time, the spoken *Chi* (**`ち`**, featured on the app icon) and the crimson-and-obsidian **"Written in Blood"** identity playfully nod to the **[Blood](https://github.com/anomalyco/blood)** programming language the entire app is built in.

---

## Why ChiRen Exists

Most kana apps drill single characters in gojūon row order (`か き く け こ`). Learners quickly memorize chart position instead of recognizing kana inside real words, and guess multi-choice answers from the first character alone.

ChiRen enforces five non-negotiable learning principles — verified automatically by Blood's `pkg/verify` property tests and a 600-state BFS model checker:

1. **Never teach or display kana in gojūon row order** — not in unlock order, drills, word lists, or mastery maps. Your progress is plotted as an **Archimedean spiral Constellation** in exact unlock order.
2. **Never build a single-kana quiz.** A lone kana appears *only* in a brief `KanaMeet` warm-up right after unlocking it, immediately paired with 3 real words showing it in initial, medial, and final positions.
3. **Real words from Lesson 1.** You start with a 5-kana non-gojūon Hiragana seed (`あ・い・か・し・た`) that immediately unlocks **23 real Japanese words**. Every subsequent kana is chosen by **unlock yield** (how many newly readable real words it unlocks, minus row/confusable clashes) across a clean-room **1,975-word** Hiragana (`1,123`) + Katakana (`852`) curriculum spanning **234** kana units and **260** graded 4-rung Ladder phrases & sentences (`192` Hiragana, `25` Katakana, `43` Mixed).
4. **Defeat guessing.** Every multiple-choice distractor is a **real readable word sharing the target's starting kana**, differing in the middle or end. Option order rotates, Japanese fonts rotate across 5 styles (`Noto Sans JP`, `Noto Serif JP`, `Klee One`, `Zen Maru Gothic`, `Yomogi`), and `"None of these"` appears once your readable pool grows.
5. **100% local-first neural audio & active recall loop.** No cloud API keys or backend required:
   - **Pre-generated 2-voice VOICEVOX audio pack (`4,926` clips, `21.35 MiB` total):** every one of the 1,975 words, 234 kana units, and 260 graded Ladder phrases ships as compact `48 kbps` mono `24 kHz` MP3s in two voices (`VOICEVOX:春日部つむぎ` female, `VOICEVOX:玄野武宏` male), cached lazily or downloaded in one tap in Settings.
   - **4-Way Voice Mode & Automatic Fallback:** `Shuffle`, `Tsumugi (F)`, `Takehiro (M)`, or `System TTS` (local `speechSynthesis` `ja-JP` on web; `say -v Kyoko` on macOS).

---

## Core Features

- **Reading-Speed-First Exercise Loop** (~62.5% read-first in Normal mode, ~66.7% in Quiet Mode — listening & tile-building reinforce reading rather than replacing it):
  - **Meet (`KanaMeet`):** Brief, ungraded warm-up when a new kana unlocks (or via `Preview Meet` on the Constellation Rim card), paired with 3 real words.
  - **Flash Read (`FlashPick`):** Flashes a real word for an adaptive `ms_per_mora × mora` window (tightening across `scaffold_level` `0..4`), hides it, then asks you to pick it from real same-start distractors in a different font before revealing native VOICEVOX audio.
  - **Silent Read (`SilentRead`):** Zero-mic read-first drill for both Normal and Quiet modes — read silently and tap *"I read it"* (locking exact read time into `ms_per_mora`), then check meaning/audio and self-grade into **FSRS-6**.
  - **Speak Aloud (`SpeakCheck`) + Voice Recording & Pitch Compare:** Read the written word in a rotated Japanese font → speak aloud → optionally record yourself locally (in RAM only) for **A/B playback (`You → Native`)** and **pitch/waveform comparison** → self-grade **Missed / Almost / Got it** into **FSRS-6**.
  - **Listen (`AudioPick`):** Hear native-like VOICEVOX audio → pick the written word from real same-start distractors. Misses show a unit-by-unit `DiffWord` comparison with `▶ Hear` replay for both words.
  - **Build (`KanaBuild`):** Hear a real word → assemble its kana unit-by-unit from 5–9 scrambled unlocked tiles biased toward your personal confusions and voicing twins (`1`–`9` keyboard shortcuts, `⌫`, `Clear`). Words `7+` mora route cleanly to `FlashPick`/`SilentRead`/`SpeakCheck`.
  - **Offline 4-Rung Sentence Ladder (`LadderRung`):** Once `3+` graded phrases/sentences are readable (unlocking early at `8+` Hiragana or Katakana loanword combos), sessions add `1–3` read-first *"What does it say?"* comprehension items across 4 progressive rungs: **Rung 1** (bunsetsu-spaced + highlighted particles) → **Rung 2** (~6-mora phrase chunks + particles) → **Rung 3** (unspaced + particles) → **Rung 4** (raw wild text), with a 1-tap `"Need spacing?"` step-down helper.
  - **45s Speed Rush Finisher (`SpeedRush`):** Optional rapid-fire sight-reading sprint over up to `20` unlocked words at the end of a session (never penalizes FSRS cards; tracks personal best score and reading pace).
- **Spiral Reinforcement & Progressive Length Scaling:** Newly unlocked kana reserve up to 4 non-review slots combining old + new kana across Start/Middle/End positions, scaling smoothly from `2–3` mora early → `3–5` mora mid → `5–8+` mora compounds and loanwords.
- **Quiet Mode & Audio Repeat:** Switches sessions to `[FlashPick, SilentRead, AudioPick, FlashPick, KanaBuild, SilentRead]` for silent commutes; choose `1×`, `3× Short`, or `3× Long` replay pacing; toggle *Kanji after answering* and *45s Speed Rush Finisher*.
- **Readable Word Bank (`Words` tab):** Filter by `All | Hira | Kata | Weak | Phrases`, sort by FSRS memory (`Weakest | Due | Recent | Mastered` — never gojūon), inspect retrievability bars, and tap any word or phrase to hear VOICEVOX audio.
- **Kana Constellation & Confusion Radar (`Map` tab):** Archimedean spiral showing mastery rings and crimson confusion edges, tappable unlocked example words, `Preview Meet` + `Unlock` on the next Rim kana, and one-tap **Drill Weak Kana (6 words)** targeted sessions.
- **One-Tap Offline Audio Download (`Settings` tab):** Pre-caches your active voice pack (`Takehiro`, `Tsumugi`, or `Both`) into `chiren-audio-v2` with progress bar, retries/backoff, cancel, and clear — or displays **Bundled locally** on macOS Desktop.
- **Portable JSON Backups & Engine Inspector:** Export/import full FSRS history (`chiren-backup-YYYY-MM-DD.json`) and view live compiler version (`Blood v0.0.30`), renderer, WASM size, `0` imports, and audio pack stats.

---

## How to Get the Best Results

1. **Practice 10–15 minutes daily** — keep your Daily Goal at `12` (`8` on busy days) so FSRS-6 catches words right before forgetting.
2. **Always speak aloud before revealing** in `SpeakCheck`, and use **Record → Compare (You → Native)** to check rhythm and long vowels.
3. **Use `Quiet Mode`** on trains or in offices instead of skipping a day.
4. **Clear Confusion Radar pairs immediately** with a 6-word targeted drill when `Map` flags recurring mix-ups.
5. **Turn on Katakana once ~20 Hiragana feel comfortable** — interleaving both scripts builds balanced reading reflexes.
6. **Read the last mora** before tapping — distractors deliberately share the first kana.

Full walkthrough in **[Study Guide: Best Results](docs/wiki/Study-Guide-Best-Results.md)**.

---

## Documentation & Wiki

- **[Guide & Download Hub (`docs/guide/index.html`)](docs/guide/index.html)** — polished visual landing page & install hub (staged onto GitHub Pages at `/docs/guide/` and `/guide/`).
- **[Wiki (`docs/wiki/`)](docs/wiki/Home.md)**:
  - [How ChiRen Works](docs/wiki/How-ChiRen-Works.md)
  - [Study Guide: Best Results](docs/wiki/Study-Guide-Best-Results.md)
  - [Install & Offline Setup](docs/wiki/Install-and-Offline-Setup.md)
  - [Architecture & Blood](docs/wiki/Architecture-and-Blood.md)
  - [Audio, Privacy & Licensing](docs/wiki/Audio-Privacy-and-Licensing.md)

---

## Privacy & Audio Source

- **100% same-origin static audio:** On the web, every MP3 clip (`./audio/{v0,v1}/<fnv1a64>.mp3`) is served from the same host as the app — **zero runtime calls** to any developer machine, `localhost`, VOICEVOX server, or external audio API. On macOS, clips load from `ChiRen.app/Contents/Resources/audio`.
- **No accounts, cookies, analytics, or tracking.**
- **Local-only Pitch Compare recordings:** `web/audio-compare.js` keeps mic recordings strictly in RAM (`Blob` URL); never uploaded or saved. Optional browser `SpeechRecognition` transcript checking uses your browser vendor's speech service only if explicitly enabled.
- **Google Fonts:** loaded on first visit for kana typography and cached offline by the service worker.

Full details: **[Audio, Privacy & Licensing](docs/wiki/Audio-Privacy-and-Licensing.md)** · **[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)**.

---

## Benchmarks (`blood bench -O3`)

Measured with `blood bench --samples 5 --warmup-ms 50 --min-ms 30` (`-O3`, Apple Silicon arm64, Blood `v0.0.30`) on the pure-Blood `chiren_core` engine (`caps: []`, full `1,975`-word / `234`-unit curriculum):

| Benchmark | Median | p95 | Throughput / Scale | Peak RSS |
| --- | ---: | ---: | --- | ---: |
| `chiren_core.bench_fsrs6_review` | **131.5 ns/iter** | 134.7 ns | ~7.60M FSRS-6 reviews/sec (`0` allocs) | 2.3 MiB |
| `chiren_core.bench_distractor_generation` | **5.84 µs/iter** | 6.11 µs | ~171k distractor sets/sec | 3.9 MiB |
| `chiren_core.bench_json_state_roundtrip` | **12.83 µs/iter** | 13.05 µs | **838.0 MB/s** | 4.0 MiB |
| `chiren_core.bench_session_compose` | **211.8 µs/iter** | 213.3 µs | ~4,720 full 12-item sessions/sec | 4.0 MiB |
| `chiren_core.bench_unlock_convergence` | **397.6 ms/iter** | 398.5 ms | Full `1,975`-word / `234`-unit convergence pass | 3.7 MiB |

---

## Architecture

One pure-Blood learning engine and one shared Blood UI drive **two native targets** with zero duplicated UI or pedagogy logic:

```
                   ┌──────────────────────────────────────────┐
                   │   chiren_core  (pure Blood, caps: [])    │
                   │  • 1,975-word clean-room lexicon + 60 ph │
                   │  • FSRS-6 (21-param) + 4 AM TZ rollover  │
                   │  • Yield-based non-gojūon unlock planner │
                   │  • Same-start distractors + KanaBuild    │
                   │  • pkg/verify property + model checks    │
                   └────────────────────┬─────────────────────┘
                                        │
                   ┌────────────────────▼─────────────────────┐
                   │     chiren_ui  (shared Blood pkg/ui)     │
                   │  • Instrument Dark & Light lacquer theme │
                   │  • Practice · Words (+Phrases) · Map · ⚙ │
                   │  • Spiral Constellation + DiffWord       │
                   │  • Headless ui.FakeShell tests           │
                   └──────────┬────────────────────┬──────────┘
                              │                    │
              ┌───────────────▼────────┐  ┌────────▼──────────────┐
              │  chiren_web (WASM32)   │  │ chiren_desktop (arm64)│
              │  • 0-import cdylib     │  │ • AppKit + Metal      │
              │  • WebGPU / Canvas 2D  │  │ • CoreText CJK        │
              │  • SW + offline packs  │  │ • afplay + say fallback│
              │  • local pitch compare │  │ • bundled MP3 pack    │
              └────────────────────────┘  └───────────────────────┘
```

---

## Build From Source

### Prerequisites

- **[Blood `v0.0.30` (pre-alpha)](https://github.com/anomalyco/blood)** on `PATH` (`export PATH="$HOME/.blood/bin:$PATH"`).
- **WebAssembly builds:** on macOS install matching `brew install llvm@22 lld@22` for `--release --opt z` LTO builds (`scripts/build-web.sh` falls back to `--dev` if `lld@22` is absent); on Ubuntu 24.04+ install `clang lld`.
- **macOS native `.app`:** Xcode Command Line Tools (Apple Clang 17+ / upstream Clang 18+) + optional `librsvg` for icon rasterization.

### Check, Lint, Test & Benchmark

```sh
export PATH="$HOME/.blood/bin:$PATH"
blood pkg fetch
blood check                                         # 0 errors
blood lint                                          # 0 findings
blood test                                          # 43/43 passed (unit + verify + FakeShell + std.Log.Sim + desktop)
blood bench --samples 3 --warmup-ms 20 --min-ms 10  # 5/5 core benchmarks (-O3)
```

### Build & Run Locally

```sh
# Web PWA:
./scripts/build-web.sh
python3 scripts/serve-web.py
# Open http://127.0.0.1:4173 (guide at http://127.0.0.1:4173/ -> docs/guide/index.html)

# Native macOS arm64 binary & standalone signed .app (~33 MB, includes 4,538 MP3s):
./scripts/build-desktop.sh
./scripts/bundle-macos-app.sh
open dist/ChiRen.app
```

### Regenerating the VOICEVOX Audio Pack

Pre-generated `48 kbps` mono `24 kHz` MP3 clips live under `web/audio/{v0,v1}/<fnv1a64>.mp3` plus `web/audio/manifest.json`. After editing `core/lexicon.blood`, run against a local [VOICEVOX Engine](https://github.com/VOICEVOX/voicevox_engine) (`http://127.0.0.1:50021`) with `ffmpeg`:

```sh
python3 scripts/gen-audio.py --resume
```

### GitHub Pages Deployment

Enable **Settings → Pages → Source: GitHub Actions**. `.github/workflows/pages.yml` builds `web/surface.wasm`, verifies `0` WASM imports, stages the static PWA + `audio-compare.js` + `favicon.ico` + `web/audio/` + the Guide & Download Hub (`/guide/` and `/docs/guide/`), and deploys automatically on every push to `main`.

---

## Contributing & Community

- **[CONTRIBUTING.md](CONTRIBUTING.md)** — dev setup, non-negotiable pedagogy rules, and PR checklist.
- **[CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)** — Contributor Covenant v2.1.
- **[SECURITY.md](SECURITY.md)** — static WASM security model and vulnerability reporting.
- **[CHANGELOG.md](CHANGELOG.md)** — release notes and milestones.
- **[Issue & PR Templates](.github/ISSUE_TEMPLATE/)** — bug reports, feature requests, and clean-room lexicon suggestions.

## License & Credits

MIT License — see [LICENSE](LICENSE) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

Audio credits: **VOICEVOX:春日部つむぎ** · **VOICEVOX:玄野武宏**
