# Third-Party Notices & Attributions

ChiRen (知練) is released under the [MIT License](./LICENSE). It incorporates or builds upon the following third-party software, voice libraries, and typefaces:

---

## 1. Blood Compiler, Standard Library & Web UI Host

- **Project**: [Blood (`anomalyco/blood`)](https://github.com/anomalyco/blood) (`v0.0.30`)
- **License**: MIT License
- **Usage**:
  - ChiRen's core engine, shared UI, macOS desktop binary, and WebAssembly cdylib are built with the Blood compiler, standard library, and packages (`ui`, `ui.app`, `ui.desktop`, `ui.web`, `ui.tokens`, `abi`, `color`, `gpu`, `motion`, `verify`).
  - `web/host/` (`abi.js`, `editor.js`, `host.js`, `render.js`, `trap.js`, `ui.wgsl`, `window.js`) is adapted from `anomalyco/blood` (`v0.0.28`, `pkg/ui/web/js/`; the 6 JS host files are unchanged in `v0.0.30`) with CJK typography, high-DPR mobile support, touch scrolling, and host-bridge extensions.
- **Notice**: Copyright (c) Blood Contributors. Licensed under the MIT License. See <https://github.com/anomalyco/blood/blob/v0.0.30/LICENSE> and <https://github.com/anomalyco/blood/blob/v0.0.30/THIRD-PARTY-NOTICES.md>.

---

## 2. VOICEVOX Pre-Generated Japanese Audio Pack

- **Project**: [VOICEVOX](https://voicevox.hiroshiba.jp/) / [VOICEVOX Engine](https://github.com/VOICEVOX/voicevox_engine)
- **Required Speaker Credits**:
  - **VOICEVOX:春日部つむぎ** (`web/audio/v0/`, speaker ID `8`)
  - **VOICEVOX:玄野武宏** (`web/audio/v1/`, speaker ID `11`)
- **Terms of Use**:
  - VOICEVOX general terms: <https://voicevox.hiroshiba.jp/term/>
  - 春日部つむぎ (Kasukabe Tsumugi) character & voice terms: <https://tsukushinyoki10.wixsite.com/ktsumugiofficial/利用規約>
  - 玄野武宏 (Kurono Takehiro) character & voice terms: <https://virvoxproject.wixsite.com/official/voicevoxの利用規約>
- **Usage**: The pre-generated 48 kbps mono 24 kHz MP3 clips under `web/audio/{v0,v1}/` were synthesized offline with VOICEVOX for Japanese kana, word, and phrase pronunciation drills. Any redistribution, fork, or deployment that includes these audio clips **must retain the speaker credits** (`VOICEVOX:春日部つむぎ` and `VOICEVOX:玄野武宏`) and comply with each speaker's published terms of use.

---

## 3. Typography (Google Fonts — SIL Open Font License 1.1)

ChiRen's PWA (`web/index.html`) loads the following open-source font families from Google Fonts, each licensed under the **SIL Open Font License 1.1 (OFL-1.1)**:

- **Inter** — Rasmus Andersson (<https://fonts.google.com/specimen/Inter>)
- **IBM Plex Mono** — Mike Abbink, Bold Monday / IBM (<https://fonts.google.com/specimen/IBM+Plex+Mono>)
- **Instrument Serif** — Rodrigo Fuenzalida, Jordan Egstad (<https://fonts.google.com/specimen/Instrument+Serif>)
- **Noto Sans JP** — Google (<https://fonts.google.com/specimen/Noto+Sans+JP>)
- **Noto Serif JP** — Google (<https://fonts.google.com/specimen/Noto+Serif+JP>)
- **Klee One** — Fontworks Inc. (<https://fonts.google.com/specimen/Klee+One>)
- **Zen Maru Gothic** — Yoshimichi Ohira (<https://fonts.google.com/specimen/Zen+Maru+Gothic>)
- **Yomogi** — Satsuyako (<https://fonts.google.com/specimen/Yomogi>)

Full SIL Open Font License 1.1 text: <https://openfontlicense.org/open-font-license-official-text/>

---

## 4. Spaced Repetition Algorithm Reference

- **FSRS-6 (Free Spaced Repetition Scheduler)**: ChiRen's clean-room Blood implementation in `core/srs.blood` implements the published open-source FSRS-6 21-parameter memory model (<https://github.com/open-spaced-repetition/fsrs4anki>).

---

## 5. Clean-Room Vocabulary

All 1,975 Japanese Hiragana & Katakana words, 60 bridging phrases, and English glosses in `core/lexicon.blood` are original, standard everyday vocabulary written specifically for ChiRen. No third-party dictionary databases or proprietary pitch-accent corpora are bundled.
