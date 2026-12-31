// ChiRen (血練) — Local-First PWA Host Bridge for Blood `ui.web`
//
// Wires Blood's zero-import WebAssembly UI (`surface.wasm`) to:
//   - Pre-generated 2-voice VOICEVOX neural MP3 audio pack (`./audio/{v0,v1}/<fnv1a64>.mp3`)
//     with automatic voice shuffling and seamless Web Speech API (`ja-JP`) fallback
//   - Synthesized Instrument-style Web Audio tactile SFX (zero external SFX files)
//   - `localStorage` state persistence (`chiren.state.v1`)
//   - Optional progressive SpeechRecognition (`listen_start` / `listen_stop`)
//   - Dynamic `<meta name="theme-color">` syncing (`theme:light` / `theme:dark`)
//   - Offline PWA Service Worker + `beforeinstallprompt` install button
//
// Host Action Protocol (newline-delimited lines from `take_host_actions` WASM export):
//   speak:<rate_tenths>:<kana>   e.g. "speak:9:あめ" (rate 0.9) or "speak:あめ" (rate 0.95)
//   speak_stop
//   sfx:<tap|ok|miss|unlock|complete>
//   save:<single-line-json>
//   theme:<light|dark>
//   listen_start
//   listen_stop
//   set_voice:<voice_uri>
//   copy:<text>

import { start } from './host/host.js'
import { EV } from './host/abi.js'

const STATE_KEY = 'chiren.state.v1'
const VOICE_KEY = 'chiren.voice.v1'
const THEME_KEY = 'chiren.theme.v1'
const THEME_COLORS = {
  light: '#f5f2eb',
  dark: '#141311',
}

// ---------------------------------------------------------------------------
// 1. Web Audio API — Instrument Tactile SFX (zero external audio files)
// ---------------------------------------------------------------------------

class InstrumentSfx {
  constructor() {
    this.ctx = null
  }

  ensure() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext
    if (!AudioCtx) return null
    if (!this.ctx) this.ctx = new AudioCtx()
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {})
    }
    return this.ctx
  }

  tone(freq, startOffset, dur, gainPeak, type = 'sine', endFreq = null) {
    const ctx = this.ensure()
    if (!ctx) return
    const now = ctx.currentTime + startOffset
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq, now)
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + dur)
    }
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.008)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(now)
    osc.stop(now + dur + 0.02)
  }

  play(kind) {
    switch (kind) {
      case 'tap':
        // Soft wooden click
        this.tone(420, 0, 0.045, 0.06, 'triangle', 260)
        break
      case 'ok':
        // Warm ascending Japanese fifth (D5 -> A5)
        this.tone(587.33, 0, 0.14, 0.09, 'sine')
        this.tone(880.0, 0.075, 0.22, 0.10, 'sine')
        break
      case 'miss':
        // Calm low wooden double-tap (never a harsh buzzer)
        this.tone(240, 0, 0.11, 0.07, 'triangle', 196)
        this.tone(196, 0.08, 0.16, 0.06, 'triangle', 174)
        break
      case 'unlock':
        // Bright koto-inspired Yo-scale triad (D5 -> G5 -> A5 -> D6)
        this.tone(587.33, 0.00, 0.18, 0.09, 'triangle')
        this.tone(783.99, 0.07, 0.20, 0.09, 'triangle')
        this.tone(880.00, 0.14, 0.24, 0.10, 'sine')
        this.tone(1174.66, 0.22, 0.36, 0.10, 'sine')
        break
      case 'complete':
        // Serene session-complete cadence
        this.tone(523.25, 0.00, 0.24, 0.08, 'sine')
        this.tone(659.25, 0.10, 0.26, 0.08, 'sine')
        this.tone(783.99, 0.20, 0.30, 0.09, 'sine')
        this.tone(1046.50, 0.32, 0.48, 0.09, 'sine')
        break
      case 'tts_fallback':
        // Subtle soft pulse when no ja-JP speech voice is installed
        this.tone(440, 0, 0.09, 0.05, 'sine', 523.25)
        break
      default:
        this.tone(380, 0, 0.04, 0.05, 'triangle')
        break
    }
  }
}

const sfx = new InstrumentSfx()

// ---------------------------------------------------------------------------
// 2. Pre-Generated VOICEVOX Audio Pack + Local Web Speech API Fallback
// ---------------------------------------------------------------------------

const FNV1A_64_OFFSET = 0xcbf29ce484222325n
const FNV1A_64_PRIME = 0x100000001b3n
const FNV1A_64_MASK = 0xffffffffffffffffn
const utf8Encoder = new TextEncoder()

function fnv1a64Hex(str) {
  const bytes = utf8Encoder.encode(String(str))
  let h = FNV1A_64_OFFSET
  for (let i = 0; i < bytes.length; i++) {
    h ^= BigInt(bytes[i])
    h = (h * FNV1A_64_PRIME) & FNV1A_64_MASK
  }
  return h.toString(16).padStart(16, '0')
}

class JapaneseTts {
  constructor() {
    this.voices = []
    this.selectedUri = safeGetStorage(VOICE_KEY) || ''
    this.warnedMissing = false
    this.clipSet = new Set()
    this.packVoices = ['v0', 'v1']
    this.packExt = 'mp3'
    this.packReady = false
    this.voiceCursor = Math.floor(Math.random() * 2)
    this.currentAudio = null
    this.playSeq = 0

    this.loadAudioManifest()
    this.refreshVoices()
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.addEventListener?.('voiceschanged', () => this.refreshVoices())
    }
  }

  async loadAudioManifest() {
    if (typeof fetch !== 'function') return
    try {
      const resp = await fetch('./audio/manifest.json')
      if (!resp.ok) return
      const data = await resp.json()
      if (Array.isArray(data?.clips)) {
        this.clipSet = new Set(data.clips)
      }
      if (Array.isArray(data?.voices) && data.voices.length > 0) {
        this.packVoices = data.voices.map(v => v.id).filter(Boolean)
        if (!this.packVoices.length) this.packVoices = ['v0', 'v1']
      }
      if (typeof data?.ext === 'string' && data.ext) {
        this.packExt = data.ext
      }
      this.packReady = this.clipSet.size > 0
    } catch {
      // Manifest absent or offline before first cache — fall back silently to Web Speech API.
    }
  }

  refreshVoices() {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      this.voices = []
      return this.voices
    }
    const all = window.speechSynthesis.getVoices() || []
    this.voices = all.filter(v => /^ja([-_]|$)/i.test(v.lang || ''))
    return this.voices
  }

  pickVoice() {
    const list = this.voices.length ? this.voices : this.refreshVoices()
    if (!list.length) return null
    if (this.selectedUri) {
      const saved = list.find(v => v.voiceURI === this.selectedUri || v.name === this.selectedUri)
      if (saved) return saved
    }
    // Prefer high-quality local/Google Japanese voices on Android Pixel & macOS/iOS.
    const scored = list.map(v => {
      const name = `${v.name} ${v.voiceURI}`.toLowerCase()
      let score = 0
      if (v.localService) score += 20
      if (name.includes('google') && (name.includes('日本') || name.includes('ja'))) score += 35
      if (name.includes('kyoko') || name.includes('o-ren') || name.includes('hattori')) score += 30
      if (name.includes('enhanced') || name.includes('premium') || name.includes('neural') || name.includes('natural')) score += 25
      if (name.includes('nanami') || name.includes('keita') || name.includes('haruka')) score += 18
      if (/^ja[-_]jp$/i.test(v.lang || '')) score += 10
      if (v.default) score += 5
      return { v, score }
    }).sort((a, b) => b.score - a.score)
    return scored[0]?.v || list[0]
  }

  pickPackVoice() {
    const list = this.packVoices.length ? this.packVoices : ['v0', 'v1']
    const idx = this.voiceCursor % list.length
    this.voiceCursor = (this.voiceCursor + 1) % list.length
    return list[idx]
  }

  setVoice(uri) {
    this.selectedUri = uri || ''
    safeSetStorage(VOICE_KEY, this.selectedUri)
  }

  stopAudioElement() {
    if (!this.currentAudio) return
    const prev = this.currentAudio
    this.currentAudio = null
    prev.onerror = null
    prev.onended = null
    prev.onloadedmetadata = null
    try {
      prev.pause()
      prev.currentTime = 0
    } catch {}
  }

  stop() {
    this.playSeq += 1
    this.stopAudioElement()
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try { window.speechSynthesis.cancel() } catch {}
    }
  }

  speakSystemTts(text, clampedRate) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      this.showMissingVoiceNotice()
      sfx.play('tts_fallback')
      return false
    }
    const voice = this.pickVoice()
    try {
      window.speechSynthesis.cancel()
      const utt = new SpeechSynthesisUtterance(text)
      utt.lang = 'ja-JP'
      utt.rate = clampedRate
      utt.pitch = 1.0
      if (voice) {
        utt.voice = voice
      } else if (!this.warnedMissing) {
        // Still attempt `lang = 'ja-JP'` (Android WebView/Chrome sometimes resolves voices lazily),
        // and show a gentle notice only if voices remain empty after a short check.
        setTimeout(() => {
          if (!this.refreshVoices().length) this.showMissingVoiceNotice()
        }, 600)
      }
      window.speechSynthesis.speak(utt)
      return true
    } catch {
      sfx.play('tts_fallback')
      return false
    }
  }

  speak(kana, rate = 0.95) {
    const text = String(kana || '').trim()
    if (!text) return false
    sfx.ensure()
    const clampedRate = Math.min(1.5, Math.max(0.5, Number.isFinite(rate) ? rate : 0.95))
    const hash = fnv1a64Hex(text)

    if (this.clipSet.has(hash) && typeof Audio !== 'undefined') {
      const seq = ++this.playSeq
      this.stopAudioElement()
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try { window.speechSynthesis.cancel() } catch {}
      }

      const voiceId = this.pickPackVoice()
      const src = `./audio/${voiceId}/${hash}.${this.packExt}`
      const audio = new Audio(src)
      audio.preload = 'auto'
      audio.playbackRate = clampedRate
      audio.preservesPitch = true
      if ('mozPreservesPitch' in audio) audio.mozPreservesPitch = true
      if ('webkitPreservesPitch' in audio) audio.webkitPreservesPitch = true
      this.currentAudio = audio

      let fellBack = false
      const triggerFallback = () => {
        if (fellBack || seq !== this.playSeq) return
        fellBack = true
        if (this.currentAudio === audio) this.currentAudio = null
        this.speakSystemTts(text, clampedRate)
      }

      audio.onloadedmetadata = () => {
        if (seq !== this.playSeq) return
        try { audio.playbackRate = clampedRate } catch {}
      }
      audio.onerror = triggerFallback
      audio.onended = () => {
        if (this.currentAudio === audio) this.currentAudio = null
      }

      try {
        const playPromise = audio.play()
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch(triggerFallback)
        }
        return true
      } catch {
        triggerFallback()
        return false
      }
    }

    this.playSeq += 1
    this.stopAudioElement()
    return this.speakSystemTts(text, clampedRate)
  }

  showMissingVoiceNotice() {
    if (this.warnedMissing) return
    this.warnedMissing = true
    const notice = document.getElementById('voice-notice')
    if (notice) notice.hidden = false
  }
}

const tts = new JapaneseTts()

// ---------------------------------------------------------------------------
// 3. Optional Progressive SpeechRecognition (Mic Self-Check Enhancement)
// ---------------------------------------------------------------------------

class OptionalRecognizer {
  constructor() {
    this.rec = null
    this.active = false
  }

  isSupported() {
    return typeof window !== 'undefined' &&
      !!(window.SpeechRecognition || window.webkitSpeechRecognition)
  }

  start(onEvent) {
    const Ctor = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!Ctor) {
      onEvent('listen_err:unsupported')
      return false
    }
    this.stop()
    try {
      const rec = new Ctor()
      rec.lang = 'ja-JP'
      rec.interimResults = false
      rec.maxAlternatives = 3
      rec.onresult = e => {
        const res = e.results?.[0]
        const transcript = res?.[0]?.transcript || ''
        this.active = false
        onEvent(`heard:${transcript}`)
      }
      rec.onerror = e => {
        this.active = false
        onEvent(`listen_err:${e.error || 'error'}`)
      }
      rec.onend = () => {
        this.active = false
      }
      this.rec = rec
      this.active = true
      rec.start()
      return true
    } catch {
      this.active = false
      onEvent('listen_err:failed')
      return false
    }
  }

  stop() {
    if (this.rec) {
      try { this.rec.stop() } catch {}
      this.rec = null
    }
    this.active = false
  }
}

const recognizer = new OptionalRecognizer()

// ---------------------------------------------------------------------------
// 4. Storage, Theme & Host Action Dispatcher
// ---------------------------------------------------------------------------

function safeGetStorage(key) {
  try { return localStorage.getItem(key) } catch { return null }
}

function safeSetStorage(key, val) {
  try { localStorage.setItem(key, val) } catch {}
}

function applyTheme(mode) {
  const next = mode === 'dark' ? 'dark' : 'light'
  document.documentElement.dataset.theme = next
  safeSetStorage(THEME_KEY, next)
  const color = THEME_COLORS[next]
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', color)
}

function parseSpeakPayload(rest) {
  // Supports both `speak:<rate_tenths>:<kana>` (e.g. `speak:9:あめ`) and `speak:<kana>`
  const sep = rest.indexOf(':')
  if (sep > 0 && sep <= 3) {
    const maybeTenths = Number(rest.slice(0, sep))
    if (Number.isFinite(maybeTenths) && maybeTenths >= 4 && maybeTenths <= 20) {
      return { rate: maybeTenths / 10, kana: rest.slice(sep + 1) }
    }
  }
  return { rate: 0.95, kana: rest }
}

let activeBridge = null

function deliverHostEvent(evtStr) {
  if (!activeBridge || !activeBridge.ui || activeBridge.ui.dead) return
  if (activeBridge.ui.pushHostEvent(evtStr)) {
    activeBridge.send(EV.tick)
  }
}

function dispatchHostActions(raw) {
  if (!raw) return
  const lines = raw.split('\n')
  for (const line of lines) {
    if (!line) continue
    if (line.startsWith('speak:')) {
      const { rate, kana } = parseSpeakPayload(line.slice(6))
      tts.speak(kana, rate)
    } else if (line === 'speak_stop') {
      tts.stop()
    } else if (line.startsWith('sfx:')) {
      sfx.play(line.slice(4).trim())
    } else if (line.startsWith('save:')) {
      safeSetStorage(STATE_KEY, line.slice(5))
    } else if (line.startsWith('theme:')) {
      applyTheme(line.slice(6).trim())
    } else if (line === 'listen_start') {
      recognizer.start(deliverHostEvent)
    } else if (line === 'listen_stop') {
      recognizer.stop()
    } else if (line.startsWith('set_voice:')) {
      tts.setVoice(line.slice(10).trim())
    } else if (line.startsWith('copy:')) {
      navigator.clipboard?.writeText(line.slice(5)).catch(() => {})
    }
  }
}

// ---------------------------------------------------------------------------
// 5. PWA Install Prompt, Voice Notice & Service Worker
// ---------------------------------------------------------------------------

function setupPwaChrome() {
  const dismissBtn = document.getElementById('voice-notice-dismiss')
  dismissBtn?.addEventListener('click', () => {
    const notice = document.getElementById('voice-notice')
    if (notice) notice.hidden = true
  })

  const installBtn = document.getElementById('install-btn')
  let deferredPrompt = null
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault()
    deferredPrompt = e
    if (installBtn) installBtn.hidden = false
  })
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null
    if (installBtn) installBtn.hidden = true
  })
  installBtn?.addEventListener('click', async () => {
    if (!deferredPrompt) return
    deferredPrompt.prompt()
    try { await deferredPrompt.userChoice } catch {}
    deferredPrompt = null
    installBtn.hidden = true
  })

  // Unlock Web Audio on first user interaction anywhere in the app.
  const unlock = () => { sfx.ensure() }
  window.addEventListener('pointerdown', unlock, { once: true, passive: true })
  window.addEventListener('keydown', unlock, { once: true, passive: true })

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {})
  }
}

// ---------------------------------------------------------------------------
// 6. Boot Blood `ui.web` Surface
// ---------------------------------------------------------------------------

async function boot() {
  applyTheme(safeGetStorage(THEME_KEY) || 'dark')
  setupPwaChrome()
  const overlay = document.getElementById('loading-overlay')
  const errBanner = document.getElementById('error-banner')
  const errText = document.getElementById('error')

  try {
    const teardown = await start({
      wasmUrl: './surface.wasm',
      captureScroll: true,
      onWindowOpen(ui) {
        const unixTs = Math.floor(Date.now() / 1000)
        try { ui.pushHostEvent(`clock:${unixTs}`) } catch {}
        const saved = safeGetStorage(STATE_KEY)
        if (saved) {
          try { ui.hydrateState(saved) } catch {}
        }
      },
      onAfterStep(ui) {
        const actions = ui.takeHostActions()
        if (actions) dispatchHostActions(actions)
      },
      onReady(bridge) {
        activeBridge = bridge
        // Drain any startup actions emitted during initial frame/hydration (e.g. saved theme).
        const actions = bridge.ui.takeHostActions()
        if (actions) dispatchHostActions(actions)
        if (overlay) overlay.classList.add('ready')
        window.__chiren = {
          rendererKind: bridge.kind,
          ui: bridge.ui,
          voices: () => tts.refreshVoices().map(v => ({ name: v.name, lang: v.lang, uri: v.voiceURI, local: v.localService })),
          audioPack: () => ({ ready: tts.packReady, clips: tts.clipSet.size, voices: [...tts.packVoices], ext: tts.packExt }),
          fnv1a64Hex,
          speak: (kana, rate = 0.95) => tts.speak(kana, rate),
          sfx: kind => sfx.play(kind),
          state: () => safeGetStorage(STATE_KEY),
          clearState: () => { try { localStorage.removeItem(STATE_KEY) } catch {} },
          dispatchHostActions,
        }
      },
    })
    return teardown
  } catch (err) {
    if (overlay) overlay.classList.add('ready')
    if (errText) errText.textContent = err?.message || String(err)
    if (errBanner) errBanner.hidden = false
    console.error('[ChiRen boot error]', err)
  }
}

boot()
