# ChiRen (知練) Wiki

> [!WARNING]
> **Pre-Alpha Language Notice:** ChiRen is built with a **pre-alpha version of the [Blood](https://github.com/anomalyco/blood) programming language (`v0.0.30`)**. The compiled WebAssembly web app runs reliably in modern browsers with no toolchain required, but Blood's language syntax, standard library, `pkg/ui`, and build flags are actively changing before 1.0.

Welcome to the **ChiRen (知練)** documentation — your guide to learning Japanese Hiragana & Katakana through real words, audio-first drills, FSRS-6 scheduling, and zero-backend offline software.

---

## Pages

- **[How ChiRen Works](How-ChiRen-Works)** — The 5 non-negotiable pedagogy rules, yield-based non-gojūon unlocking, empirical Bayes fluency, spiral reinforcement, progressive word-length scaling, bridging phrases, distractors, and FSRS-6.
- **[Study Guide: Best Results](Study-Guide-Best-Results)** — Daily study cadence, how to use every drill mode (`KanaMeet`, `AudioPick`, `KanaBuild`, `SpeakCheck`, `PhraseBridge`, Voice Recording & Pitch Compare), `Quiet Mode`, `Confusion Radar`, and common mistakes to avoid.
- **[Install & Offline Setup](Install-and-Offline-Setup)** — Web PWA, Android Chrome, iOS Safari, one-tap Offline Audio download, macOS native `.app` bundle, and cross-device JSON backup/restore.
- **[Architecture & Blood](Architecture-and-Blood)** — Single-codebase Blood `v0.0.30` workspace, 0-import WASM32 + host bridge, `pkg/verify` property tests & model check, benchmarks, and pre-alpha Blood stability notes.
- **[Audio, Privacy & Licensing](Audio-Privacy-and-Licensing)** — Same-origin static audio verification, local RAM-only mic recording vs optional `SpeechRecognition`, Google Fonts disclosure, clean-room vocabulary policy, and VOICEVOX attribution.

---

## Who ChiRen Is For

1. **Beginners learning Hiragana from scratch** who want to read real words from Lesson 1 instead of memorizing `あいうえお` chart positions.
2. **Learners brushing up on Katakana & modern loanword combos** (`ティ`, `ディ`, `デュ`, `シェ`, `ジェ`, `チェ`, `ウィ`, `ウォ`, `ファ–フォ`, `ヴァ–ヴォ`, etc.).
3. **Commuters and travelers** who want fast, 100% airplane-mode offline drills with zero accounts, ads, or subscriptions.
4. **Engineers exploring Blood and WebAssembly** who want a real-world zero-import WASM32 + native macOS Metal/CoreText reference app backed by formal property tests.

---

## At a Glance

| Metric | Value |
| --- | --- |
| Clean-room vocabulary | **1,975** real words (`1,123` Hiragana + `852` Katakana) |
| Kana & combo units | **234** (base, dakuten, handakuten, sokuon, chōonpu, yōon, modern Katakana combos) |
| Bridging phrases | **60** natural 2–3 word phrases (`45` Hiragana + `15` mixed Hira+Kata) |
| Offline neural audio | **4,538** 48 kbps VOICEVOX MP3 clips (`2` voices, `18.5 MiB` total) |
| WASM imports | **0** (pure-Blood `caps: []` engine + shared `pkg/ui`) |
| License | **MIT** |
