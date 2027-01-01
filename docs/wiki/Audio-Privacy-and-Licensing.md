# Audio, Privacy & Licensing

---

## Where ChiRen's Audio Comes From

ChiRen makes **zero runtime calls** to any developer machine, `localhost`, VOICEVOX server, or external audio API.

| Platform | Runtime Audio Source | Fallback |
| --- | --- | --- |
| **Web / PWA (GitHub Pages or self-hosted)** | Same-origin static files `./audio/{v0,v1}/<fnv1a64>.mp3` + `./audio/manifest.json` | Local browser `window.speechSynthesis` (`ja-JP`) |
| **Offline Download Button (Settings)** | Same-origin `fetch()` of uncached `./audio/{v0,v1}/<hash>.mp3` into Cache Storage `chiren-audio-v2` (with retries + backoff) | Plays already-cached clips / browser TTS |
| **Pitch / Waveform Compare** | Same-origin MP3 fetched into RAM (`AudioContext`) | Falls back to A/B playback without overlap |
| **macOS Native `.app`** | Local filesystem (`ChiRen.app/Contents/Resources/audio`, `./web/audio`, or `CHIREN_AUDIO_DIR`) via `/usr/bin/afplay` | `/usr/bin/say -v Kyoko` |

`http://127.0.0.1:50021` is referenced **only** in the offline maintainer script `scripts/gen-audio.py` used to regenerate MP3s before committing them.

---

## Privacy Summary

- **No accounts, no backend, no analytics, no cookies, no ads.**
- **Progress storage:** stored strictly locally (`localStorage` on web; `~/.local/share/chiren/state.json` on macOS).
- **Voice Recording & Pitch Compare (`web/audio-compare.js`):** your microphone recording stays **strictly in memory** (RAM `Blob` URL). It is never uploaded or persisted to disk.
- **Optional SpeechRecognition transcript check:** if you explicitly enable browser speech-to-text checking inside `SpeakCheck`, your browser vendor (e.g., Google Chrome or Apple Safari) processes that audio using its built-in speech service.
- **Google Fonts (`web/index.html`):** on first load, the browser requests 8 open-source font families from `fonts.googleapis.com` / `fonts.gstatic.com` (exposing standard request headers such as IP/User-Agent to Google), then caches them offline via the service worker. No cookies or analytics are set by ChiRen.

---

## Security Model

- **Zero-import WebAssembly (`caps: []`):** the learning engine and UI layout run inside sandboxed WASM with zero host imports.
- **No DOM HTML sinks:** zero uses of `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `eval`, or `new Function` in `web/` or `web/host/`.
- **Safe backup imports:** capped at **5 MiB**, validated inside WASM by `core/codec.blood`, rejecting invalid JSON or wrong schema versions without mutating live progress.

---

## Licensing & Attribution

- **ChiRen source code & clean-room vocabulary (`1,975` words + `60` bridging phrases):** [MIT License](../../LICENSE). No Kanjium, JMdict, or third-party dictionary databases are bundled.
- **Pre-generated neural audio (48 kbps mono 24 kHz MP3, `4,538` clips):** synthesized offline with [VOICEVOX](https://voicevox.hiroshiba.jp/). Any fork, deployment, or redistribution that includes `web/audio/` **must retain these speaker credits** and follow each speaker's terms:
  - **VOICEVOX:春日部つむぎ** (`web/audio/v0/`, speaker ID `8`)
  - **VOICEVOX:玄野武宏** (`web/audio/v1/`, speaker ID `11`)
- **Typography:** Inter, IBM Plex Mono, Instrument Serif, Noto Sans JP, Noto Serif JP, Klee One, Zen Maru Gothic, and Yomogi (all **SIL OFL-1.1**).
- **Scheduling reference:** FSRS-6 21-parameter memory model (`open-spaced-repetition/fsrs4anki`).

See [THIRD_PARTY_NOTICES.md](../../THIRD_PARTY_NOTICES.md) for full upstream links and license details.
