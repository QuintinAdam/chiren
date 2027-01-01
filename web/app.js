// ChiRen (血練) — Local-First PWA Host Bridge for Blood `ui.web`
//
// Wires Blood's zero-import WebAssembly UI (`surface.wasm`) to:
//   - Pre-generated 2-voice VOICEVOX neural MP3 audio pack (`./audio/{v0,v1}/<fnv1a64>.mp3`)
//     with voice mode selection, low-priority clip preloading, /0.95 speed normalization,
//     and seamless Web Speech API (`ja-JP`) fallback
//   - Synthesized Instrument-style Web Audio tactile SFX (zero external SFX files)
//   - `localStorage` state persistence (`chiren.state.v1`) + JSON backup export/import
//   - Optional progressive SpeechRecognition (`listen_start` / `listen_stop`)
//   - Live runtime telemetry (`WebGPU` vs `Canvas 2D`, WASM size & 0 imports, audio engine)
//   - Dynamic `<meta name="theme-color">` syncing (`theme:light` / `theme:dark`)
//   - Offline PWA Service Worker with graceful "Update ready · Reload" toast
//
// Host Action Protocol (newline-delimited lines from `take_host_actions` WASM export):
//   speak:<rate_tenths>:<kana>    e.g. "speak:9:あめ" (rate 0.9) or "speak:あめ" (rate 0.95)
//   speak_stop
//   voice_mode:<0|1|2|3>          0=Shuffle v0/v1, 1=Tsumugi (v0), 2=Takehiro (v1), 3=Browser TTS
//   preload:<kana1>\t<kana2>...   Prefetch upcoming drill MP3 URLs silently into cache
//   audio_pack_download           Download uncached MP3s for active voice scope into chiren-audio-v2
//   audio_pack_cancel             Abort active offline audio pack download
//   audio_pack_clear              Abort download and delete chiren-audio-v2 cache
//   audio_pack_status             Report cached/total/bytes status for active voice scope
//   sfx:<tap|ok|miss|unlock|complete>
//   save:<single-line-json>
//   export_state:<json>           Trigger browser download `chiren-backup-YYYY-MM-DD.json`
//   import_state                  Open file picker and push `import_json:<single-line-json>`
//   theme:<light|dark>
//   listen_start
//   listen_stop
//   rec_start
//   rec_stop
//   rec_clear
//   rec_play_you
//   rec_play_ab:<rate_tenths>:<kana>
//   rec_play_overlap:<rate_tenths>:<kana>
//   set_voice:<voice_uri>
//   copy:<text>
//
// Host Event Protocol (delivered via `push_host_event` WASM export):
//   tz:<offset_secs>              Local timezone offset east of UTC (`-getTimezoneOffset() * 60`)
//   clock_ms:<unix_ms>            Millisecond wall clock (`Date.now()`)
//   clock:<unix_secs>             Legacy second wall clock (compat)
//   telemetry:web|<renderer>|<wasm_kb>|<wasm_imports>|<audio_label>
//   audio_state:<playing|idle>
//   audio_pack:<state>|<done>|<total>|<bytes>|<scope>
//   rec_cap:<0|1>
//   rec_state:<idle|recording|ready|playing_you|playing_ab|playing_overlap>
//   rec_err:<code>
//   rec_meta:<duration_ms>|<pitch_user_csv>|<pitch_native_csv>|<wave_user_csv>|<wave_native_csv>
//   import_json:<single-line-json>
//   heard:<transcript>
//   listen_err:<code>
//   shortcut:<session|constellation>

import { start } from './host/host.js'
import { EV } from './host/abi.js'
import { createAudioCompare } from './audio-compare.js'

const STATE_KEY = 'chiren.state.v1'
const VOICE_KEY = 'chiren.voice.v1'
const VOICE_MODE_KEY = 'chiren.voice_mode.v1'
const AUDIO_REPEAT_KEY = 'chiren.audio_repeat.v1'
const THEME_KEY = 'chiren.theme.v1'
const VOICEVOX_BASE_SPEED = 0.95
const AUDIO_CACHE = 'chiren-audio-v2'
const AUDIO_PACK_CONCURRENCY = 6
const AUDIO_PACK_HEADER_CONCURRENCY = 12
const AUDIO_PACK_PROGRESS_CLIPS = 20
const AUDIO_PACK_PROGRESS_MS = 180
const MAX_IMPORT_BYTES = 5 * 1024 * 1024
const MANIFEST_BOOT_TIMEOUT_MS = 1500
const MANIFEST_FETCH_TIMEOUT_MS = 4000
const AUDIO_TOAST_DURATION_MS = 2800
const AUDIO_TOAST_FADE_MS = 180
const THEME_COLORS = {
  light: '#f6efe5',
  dark: '#0e0c0d',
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

function clampVoiceMode(mode) {
  const n = Number(mode)
  if (!Number.isFinite(n)) return 2
  const i = Math.trunc(n)
  return i >= 0 && i <= 3 ? i : 2
}

function clampAudioRepeatMode(mode) {
  const n = Number(mode)
  if (!Number.isFinite(n)) return 0
  const i = Math.trunc(n)
  return i >= 0 && i <= 2 ? i : 0
}

class JapaneseTts {
  constructor() {
    this.voices = []
    this.selectedUri = safeGetStorage(VOICE_KEY) || ''
    this.voiceMode = clampVoiceMode(safeGetStorage(VOICE_MODE_KEY) ?? 2)
    this.audioRepeatMode = clampAudioRepeatMode(safeGetStorage(AUDIO_REPEAT_KEY) ?? 0)
    this.warnedMissing = false
    this.clipSet = new Set()
    this.packVoices = ['v0', 'v1']
    this.packExt = 'mp3'
    this.packReady = false
    this.manifestSettled = false
    this.voiceCursor = Math.floor(Math.random() * 2)
    this.currentAudio = null
    this.repeatTimer = null
    this.toastHideTimer = null
    this.toastUnmountTimer = null
    this.playSeq = 0
    this.playing = false
    this.preloadedUrls = new Set()
    this.onStateChange = null
    this.onPackLoaded = null
    this.onManifestSettled = null

    this.manifestPromise = this.loadAudioManifest()
    this.refreshVoices()
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.addEventListener?.('voiceschanged', () => this.refreshVoices())
    }
  }

  setPlaying(next) {
    const val = !!next
    if (this.playing === val) return
    this.playing = val
    try {
      this.onStateChange?.(val)
    } catch {}
  }

  async loadAudioManifest() {
    if (typeof fetch !== 'function') {
      this.manifestSettled = true
      return false
    }
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null
    let timer = null
    let timedOut = false
    const timeoutPromise = new Promise(resolve => {
      timer = setTimeout(() => {
        timedOut = true
        try { controller?.abort() } catch {}
        resolve(false)
      }, MANIFEST_FETCH_TIMEOUT_MS)
    })
    const fetchPromise = (async () => {
      try {
        const resp = await fetch('./audio/manifest.json', controller ? { signal: controller.signal } : undefined)
        if (!resp.ok) return false
        const data = await resp.json()
        if (timedOut) return false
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
        return this.packReady
      } catch {
        // Manifest absent, timed out, or offline before first cache — fall back to Web Speech API.
        return false
      }
    })()
    try {
      const ready = await Promise.race([fetchPromise, timeoutPromise])
      this.manifestSettled = true
      if (ready) {
        try { this.onPackLoaded?.() } catch {}
      }
      try { this.onManifestSettled?.(ready) } catch {}
      return ready
    } finally {
      if (timer !== null) clearTimeout(timer)
      this.manifestSettled = true
    }
  }

  audioEngineLabel() {
    if (this.voiceMode === 3) return 'Web Speech API (forced)'
    if (!this.packReady) return 'Web Speech fallback'
    const totalClips = this.clipSet.size * this.packVoices.length
    if (this.voiceMode === 1) return `VOICEVOX Tsumugi (${this.clipSet.size} clips)`
    if (this.voiceMode === 2) return `VOICEVOX Takehiro (${this.clipSet.size} clips)`
    return `VOICEVOX 2-voice MP3 (${totalClips} clips)`
  }

  setVoiceMode(mode) {
    this.voiceMode = clampVoiceMode(mode)
    safeSetStorage(VOICE_MODE_KEY, String(this.voiceMode))
  }

  setAudioRepeatMode(mode) {
    this.audioRepeatMode = clampAudioRepeatMode(mode)
    safeSetStorage(AUDIO_REPEAT_KEY, String(this.audioRepeatMode))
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
    if (this.voiceMode === 1 && list.includes('v0')) return 'v0'
    if (this.voiceMode === 2 && list.includes('v1')) return 'v1'
    const idx = this.voiceCursor % list.length
    this.voiceCursor = (this.voiceCursor + 1) % list.length
    return list[idx]
  }

  preloadKanaList(rawList) {
    if (this.voiceMode === 3 || typeof fetch !== 'function') return
    if (!this.manifestSettled) {
      this.manifestPromise?.then(() => {
        if (this.manifestSettled && this.packReady && this.voiceMode !== 3) {
          this.preloadKanaList(rawList)
        }
      })
      return
    }
    if (!this.packReady) return
    const items = Array.isArray(rawList) ? rawList : String(rawList || '').split('\t')
    const voices = this.voiceMode === 1
      ? ['v0']
      : this.voiceMode === 2
        ? ['v1']
        : (this.packVoices.length ? this.packVoices : ['v0', 'v1'])

    for (const raw of items) {
      const kana = String(raw || '').trim()
      if (!kana) continue
      const hash = fnv1a64Hex(kana)
      if (!this.clipSet.has(hash)) continue
      for (const vid of voices) {
        const url = `./audio/${vid}/${hash}.${this.packExt}`
        if (this.preloadedUrls.has(url)) continue
        this.preloadedUrls.add(url)
        try {
          fetch(url, { priority: 'low', cache: 'default' }).catch(() => {
            this.preloadedUrls.delete(url)
          })
        } catch {
          fetch(url).catch(() => {
            this.preloadedUrls.delete(url)
          })
        }
      }
    }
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

  clearRepeatTimer() {
    if (this.repeatTimer !== null) {
      clearTimeout(this.repeatTimer)
      this.repeatTimer = null
    }
  }

  stop() {
    this.playSeq += 1
    this.clearRepeatTimer()
    this.stopAudioElement()
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try { window.speechSynthesis.cancel() } catch {}
    }
    this.setPlaying(false)
  }

  speakSystemTts(text, clampedRate, seq, onFinished = null) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      this.showMissingVoiceNotice()
      sfx.play('tts_fallback')
      if (seq === this.playSeq) {
        this.setPlaying(false)
        onFinished?.()
      }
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
      utt.onstart = () => {
        if (seq === this.playSeq) this.setPlaying(true)
      }
      utt.onend = () => {
        if (seq !== this.playSeq) return
        if (onFinished) onFinished()
        else this.setPlaying(false)
      }
      utt.onerror = () => {
        if (seq !== this.playSeq) return
        this.setPlaying(false)
        onFinished?.()
      }
      this.setPlaying(true)
      window.speechSynthesis.speak(utt)
      return true
    } catch {
      sfx.play('tts_fallback')
      if (seq === this.playSeq) {
        this.setPlaying(false)
        onFinished?.()
      }
      return false
    }
  }

  speak(kana, rate = 0.95, options = null) {
    const text = String(kana || '').trim()
    if (!text) return false
    const singlePass = !!options?.singlePass
    const onFinished = typeof options?.onFinished === 'function' ? options.onFinished : null
    const onVoiceSelected = typeof options?.onVoiceSelected === 'function' ? options.onVoiceSelected : null
    sfx.ensure()
    const clampedRate = Math.min(1.5, Math.max(0.5, Number.isFinite(rate) ? rate : 0.95))
    const hash = fnv1a64Hex(text)
    const seq = ++this.playSeq
    this.clearRepeatTimer()
    this.stopAudioElement()
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try { window.speechSynthesis.cancel() } catch {}
    }

    let fallbackNotified = false
    const notifyFallback = (reason, err = null) => {
      if (fallbackNotified) return
      fallbackNotified = true
      console.warn('[chiren-audio] fallback to speechSynthesis:', {
        reason,
        text,
        hash,
        voiceMode: this.voiceMode,
        err: err?.name || err?.message || err || null,
      })
      this.showAudioToast(`Fallback TTS · ${reason}`, 'fallback')
    }

    const startPlayback = () => {
      if (seq !== this.playSeq) return false

      const voiceMode = this.voiceMode
      const repeatMode = singlePass ? 0 : this.audioRepeatMode
      const packExt = this.packExt
      const hasClip = this.clipSet.has(hash)
      const hasAudioCtor = typeof Audio !== 'undefined'
      const totalPlays = repeatMode === 0 ? 1 : 3
      const pauseMs = repeatMode === 1 ? 350 : (repeatMode === 2 ? 1000 : 0)
      const usePack = voiceMode !== 3 && this.packReady && hasClip && hasAudioCtor
      const voiceId = usePack ? this.pickPackVoice() : null

      if (usePack && voiceId && onVoiceSelected) {
        try { onVoiceSelected(voiceId, text) } catch {}
      }

      let fallbackReason = null
      if (voiceMode !== 3 && !usePack) {
        if (!this.packReady) fallbackReason = 'pack unavailable'
        else if (!hasClip) fallbackReason = 'clip missing'
        else fallbackReason = 'playback failed'
      }

      const scheduleNextOrDone = (pass, useFallbackTts) => {
        if (seq !== this.playSeq) return
        if (pass < totalPlays) {
          this.repeatTimer = setTimeout(() => {
            this.repeatTimer = null
            if (seq !== this.playSeq) return
            playPass(pass + 1, useFallbackTts)
          }, pauseMs)
        } else {
          this.setPlaying(false)
          onFinished?.()
        }
      }

      const playPass = (pass, forceFallbackTts = false) => {
        if (seq !== this.playSeq) return false
        if (!forceFallbackTts && usePack && voiceId) {
          // VOICEVOX MP3 clips were pre-synthesized at speedScale=0.95; normalize playbackRate
          // by / 0.95 so 0.95x plays at crisp natural 1.00x instead of double-slowing to 0.9025x.
          const mp3Rate = Math.min(1.5, Math.max(0.5, clampedRate / VOICEVOX_BASE_SPEED))
          this.stopAudioElement()
          if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
            try { window.speechSynthesis.cancel() } catch {}
          }

          const src = `./audio/${voiceId}/${hash}.${packExt}`
          const audio = new Audio(src)
          audio.preload = 'auto'
          audio.playbackRate = mp3Rate
          audio.preservesPitch = true
          if ('mozPreservesPitch' in audio) audio.mozPreservesPitch = true
          if ('webkitPreservesPitch' in audio) audio.webkitPreservesPitch = true
          this.currentAudio = audio

          const cleanupAudio = () => {
            audio.onerror = null
            audio.onended = null
            audio.onloadedmetadata = null
            try { audio.pause() } catch {}
            if (this.currentAudio === audio) this.currentAudio = null
          }

          let fellBack = false
          const triggerFallback = (reason, err = null) => {
            if (fellBack || seq !== this.playSeq) return
            fellBack = true
            cleanupAudio()
            notifyFallback(reason, err)
            this.speakSystemTts(text, clampedRate, seq, () => scheduleNextOrDone(pass, true))
          }

          const handlePlayError = err => {
            if (fellBack || seq !== this.playSeq) return
            const errName = err?.name || ''
            if (errName === 'AbortError') {
              fellBack = true
              cleanupAudio()
              if (seq === this.playSeq) {
                this.setPlaying(false)
                onFinished?.()
              }
              return
            }
            if (errName === 'NotAllowedError') {
              fellBack = true
              cleanupAudio()
              if (seq === this.playSeq) {
                this.setPlaying(false)
                onFinished?.()
              }
              console.warn('[chiren-audio] playback blocked by autoplay policy:', {
                text,
                hash,
                voiceMode: this.voiceMode,
                err: errName,
              })
              this.showAudioToast('Tap play to enable audio', 'hint')
              return
            }
            triggerFallback('playback failed', err)
          }

          audio.onloadedmetadata = () => {
            if (seq !== this.playSeq || this.currentAudio !== audio) return
            try { audio.playbackRate = mp3Rate } catch {}
          }
          audio.onerror = e => triggerFallback('clip error', audio.error || e?.type || null)
          audio.onended = () => {
            if (seq !== this.playSeq || this.currentAudio !== audio) return
            this.currentAudio = null
            scheduleNextOrDone(pass, false)
          }

          this.setPlaying(true)
          try {
            const playPromise = audio.play()
            if (playPromise && typeof playPromise.catch === 'function') {
              playPromise.catch(handlePlayError)
            }
            return true
          } catch (err) {
            handlePlayError(err)
            return false
          }
        }

        this.stopAudioElement()
        if (fallbackReason) notifyFallback(fallbackReason, null)
        return this.speakSystemTts(text, clampedRate, seq, () => scheduleNextOrDone(pass, true))
      }

      return playPass(1, false)
    }

    if (this.manifestSettled || this.voiceMode === 3) {
      return startPlayback()
    }

    this.setPlaying(false)
    this.manifestPromise.then(() => {
      if (seq !== this.playSeq) return
      startPlayback()
    })
    return true
  }

  showAudioToast(message, tone = 'fallback') {
    if (typeof document === 'undefined') return
    const toast = document.getElementById('audio-toast')
    const textEl = document.getElementById('audio-toast-text')
    if (!toast || !textEl) return

    if (this.toastHideTimer !== null) {
      clearTimeout(this.toastHideTimer)
      this.toastHideTimer = null
    }
    if (this.toastUnmountTimer !== null) {
      clearTimeout(this.toastUnmountTimer)
      this.toastUnmountTimer = null
    }

    textEl.textContent = message
    toast.dataset.tone = tone
    const reducedMotion = typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches

    const wasHidden = toast.hidden
    toast.hidden = false
    if (wasHidden && !reducedMotion) {
      toast.classList.remove('visible')
      // Force layout so opacity transition runs from 0 -> 1 cleanly.
      void toast.offsetWidth
    }
    toast.classList.add('visible')

    this.toastHideTimer = setTimeout(() => {
      this.toastHideTimer = null
      toast.classList.remove('visible')
      if (reducedMotion) {
        toast.hidden = true
        return
      }
      this.toastUnmountTimer = setTimeout(() => {
        this.toastUnmountTimer = null
        if (!toast.classList.contains('visible')) {
          toast.hidden = true
        }
      }, AUDIO_TOAST_FADE_MS)
    }, AUDIO_TOAST_DURATION_MS)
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
// 2b. Offline Audio Pack Download Manager (`chiren-audio-v2` cache)
// ---------------------------------------------------------------------------

function resolveAudioPackScope(voiceMode) {
  const mode = clampVoiceMode(voiceMode)
  if (mode === 1) return { scope: 'v0', requestedVoices: ['v0'] }
  if (mode === 0 || mode === 3) return { scope: 'all', requestedVoices: ['v0', 'v1'] }
  return { scope: 'v1', requestedVoices: ['v1'] }
}

function formatAudioPackEvent(state, done, total, bytes, scope) {
  const safeDone = Math.max(0, Math.trunc(Number.isFinite(done) ? done : 0))
  const safeTotal = Math.max(0, Math.trunc(Number.isFinite(total) ? total : 0))
  const safeBytes = Math.max(0, Math.trunc(Number.isFinite(bytes) ? bytes : 0))
  const safeScope = (scope === 'v0' || scope === 'v1' || scope === 'all') ? scope : 'v1'
  return `audio_pack:${state}|${safeDone}|${safeTotal}|${safeBytes}|${safeScope}`
}

function nowMs() {
  return (typeof performance !== 'undefined' && typeof performance.now === 'function')
    ? performance.now()
    : Date.now()
}

class AudioPackManager {
  constructor(ttsInstance, onEvent) {
    this.tts = ttsInstance
    this.onEvent = onEvent
    this.activeJob = null
    this.statusSeq = 0
    this.clipBytes = new Map()
  }

  emit(state, done, total, bytes, scope) {
    this.onEvent?.(formatAudioPackEvent(state, done, total, bytes, scope))
  }

  buildPlan() {
    const { scope, requestedVoices } = resolveAudioPackScope(this.tts.voiceMode)
    const availableVoices = new Set(this.tts.packVoices)
    const voices = requestedVoices.filter(v => availableVoices.has(v))
    const canUseCache = typeof caches !== 'undefined' && typeof fetch === 'function'
    if (!canUseCache || !this.tts.packReady || this.tts.clipSet.size === 0 || voices.length === 0) {
      return { available: false, scope, voices: [], urls: [] }
    }
    const urls = []
    for (const vid of voices) {
      for (const hash of this.tts.clipSet) {
        // Match the exact cache key format used by `web/sw.js` (`url.href`).
        urls.push(new URL(`./audio/${vid}/${hash}.${this.tts.packExt}`, location.href).href)
      }
    }
    return { available: true, scope, voices, urls }
  }

  sumKnownBytes(urls) {
    let total = 0
    const missing = []
    for (const url of urls) {
      const sz = this.clipBytes.get(url)
      if (sz && sz > 0) total += sz
      else missing.push(url)
    }
    return { bytes: total, missing }
  }

  async openAudioCache() {
    if (typeof caches === 'undefined') {
      throw new Error('Cache API unavailable')
    }
    return caches.open(AUDIO_CACHE)
  }

  async hydrateHeaderBytes(cache, urls, seq) {
    let cursor = 0
    let added = 0
    const workerCount = Math.min(AUDIO_PACK_HEADER_CONCURRENCY, urls.length)
    const runWorker = async () => {
      while (cursor < urls.length && seq === this.statusSeq && !this.activeJob) {
        const url = urls[cursor++]
        try {
          const resp = await cache.match(url)
          if (!resp) continue
          const len = Number(resp.headers.get('content-length'))
          if (Number.isFinite(len) && len > 0) {
            const bytes = Math.trunc(len)
            this.clipBytes.set(url, bytes)
            added += bytes
          }
        } catch {
          // Header measurement is best-effort; skip failing entries without reading blobs.
        }
      }
    }
    await Promise.all(Array.from({ length: workerCount }, () => runWorker()))
    return added
  }

  async emitStatus() {
    if (this.activeJob) {
      const job = this.activeJob
      this.emit('downloading', job.done, job.total, job.bytes, job.scope)
      return
    }
    const seq = ++this.statusSeq
    if (!this.tts.manifestSettled) {
      await this.tts.manifestPromise
      if (seq !== this.statusSeq || this.activeJob) return
    }
    const plan = this.buildPlan()
    if (!plan.available) {
      this.emit('unavailable', 0, 0, 0, plan.scope)
      return
    }
    let cache
    let keys
    try {
      cache = await this.openAudioCache()
      keys = await cache.keys()
    } catch (err) {
      console.warn('[chiren-audio-pack] failed reading cache status:', err)
      if (seq === this.statusSeq && !this.activeJob) {
        this.emit('unavailable', 0, 0, 0, plan.scope)
      }
      return
    }
    if (seq !== this.statusSeq || this.activeJob) return

    const keySet = new Set(keys.map(req => req.url))
    const cachedUrls = []
    for (const url of plan.urls) {
      if (keySet.has(url)) cachedUrls.push(url)
    }
    const done = cachedUrls.length
    const total = plan.urls.length
    const state = (done >= total && total > 0) ? 'ready' : 'idle'
    const { bytes, missing } = this.sumKnownBytes(cachedUrls)
    this.emit(state, done, total, bytes, plan.scope)

    if (missing.length > 0 && seq === this.statusSeq && !this.activeJob) {
      const added = await this.hydrateHeaderBytes(cache, missing, seq)
      if (added > 0 && seq === this.statusSeq && !this.activeJob) {
        const updated = this.sumKnownBytes(cachedUrls).bytes
        this.emit(state, done, total, updated, plan.scope)
      }
    }
  }

  async fetchAndCacheClip(cache, cacheKey, signal) {
    const retryDelays = [250, 750]
    let lastErr = null
    for (let attempt = 0; attempt <= retryDelays.length; attempt++) {
      try {
        const resp = await fetch(cacheKey, { signal })
        if (!resp || !resp.ok || resp.status !== 200) {
          const status = resp ? resp.status : 0
          const err = new Error(`HTTP ${status || 'error'} for ${cacheKey}`)
          // Fail immediately on non-transient client errors (except 429 rate limit).
          if (status >= 400 && status < 500 && status !== 429) {
            err.nonRetryable = true
            throw err
          }
          throw err
        }
        const rawLength = Number(resp.headers.get('content-length'))
        let clipSize = (Number.isFinite(rawLength) && rawLength > 0) ? Math.trunc(rawLength) : 0
        const existing = await cache.match(cacheKey)
        if (!existing) {
          if (clipSize > 0) {
            await cache.put(cacheKey, resp)
          } else {
            const clone = resp.clone()
            const [blob] = await Promise.all([resp.blob(), cache.put(cacheKey, clone)])
            clipSize = blob.size
          }
        } else if (clipSize === 0) {
          const blob = await resp.blob()
          clipSize = blob.size
        }
        return clipSize
      } catch (err) {
        if (
          signal?.aborted ||
          err?.name === 'AbortError' ||
          err?.name === 'QuotaExceededError' ||
          err?.nonRetryable
        ) {
          throw err
        }
        lastErr = err
        if (attempt < retryDelays.length) {
          await new Promise((resolve, reject) => {
            const timer = setTimeout(resolve, retryDelays[attempt])
            if (signal) {
              signal.addEventListener('abort', () => {
                clearTimeout(timer)
                reject(Object.assign(new Error('Aborted'), { name: 'AbortError' }))
              }, { once: true })
            }
          })
        }
      }
    }
    throw lastErr || new Error(`Failed downloading ${cacheKey}`)
  }

  async download() {
    if (this.activeJob) return
    const controller = new AbortController()
    const { scope } = resolveAudioPackScope(this.tts.voiceMode)
    const job = {
      controller,
      scope,
      done: 0,
      total: 0,
      bytes: 0,
      cancelled: false,
    }
    this.activeJob = job
    this.statusSeq += 1

    if (!this.tts.manifestSettled) {
      await this.tts.manifestPromise
      if (job.cancelled) return
    }

    const plan = this.buildPlan()
    job.scope = plan.scope
    if (!plan.available) {
      if (this.activeJob === job) this.activeJob = null
      this.emit('unavailable', 0, 0, 0, plan.scope)
      return
    }

    let cache
    let keys
    try {
      cache = await this.openAudioCache()
      keys = await cache.keys()
    } catch (err) {
      console.warn('[chiren-audio-pack] failed opening cache for download:', err)
      if (job.cancelled) return
      if (this.activeJob === job) this.activeJob = null
      this.emit('unavailable', 0, 0, 0, plan.scope)
      return
    }
    if (job.cancelled) return

    const keySet = new Set(keys.map(req => req.url))
    const cachedUrls = []
    const uncachedUrls = []
    for (const url of plan.urls) {
      if (keySet.has(url)) cachedUrls.push(url)
      else uncachedUrls.push(url)
    }

    job.total = plan.urls.length
    job.done = cachedUrls.length
    const { bytes: cachedBytes, missing: missingCached } = this.sumKnownBytes(cachedUrls)
    job.bytes = cachedBytes

    if (uncachedUrls.length === 0) {
      if (this.activeJob === job) this.activeJob = null
      this.emit('ready', job.total, job.total, job.bytes, job.scope)
      if (missingCached.length > 0) {
        const seq = this.statusSeq
        const added = await this.hydrateHeaderBytes(cache, missingCached, seq)
        if (added > 0 && seq === this.statusSeq && !this.activeJob) {
          this.emit('ready', job.total, job.total, this.sumKnownBytes(cachedUrls).bytes, job.scope)
        }
      }
      return
    }

    let lastEmitDone = job.done
    let lastEmitAt = nowMs()
    this.emit('downloading', job.done, job.total, job.bytes, job.scope)

    const { signal } = controller
    let cursor = 0
    let failures = 0
    let firstError = null
    let quotaExceeded = false
    const workerCount = Math.min(AUDIO_PACK_CONCURRENCY, uncachedUrls.length)

    const runWorker = async () => {
      while (cursor < uncachedUrls.length && !job.cancelled && !signal.aborted && !quotaExceeded) {
        const cacheKey = uncachedUrls[cursor++]
        try {
          const clipSize = await this.fetchAndCacheClip(cache, cacheKey, signal)
          if (job.cancelled || signal.aborted) return
          if (clipSize > 0) this.clipBytes.set(cacheKey, clipSize)
          job.done += 1
          job.bytes += clipSize
          const now = nowMs()
          if (
            (job.done - lastEmitDone) >= AUDIO_PACK_PROGRESS_CLIPS ||
            (now - lastEmitAt) >= AUDIO_PACK_PROGRESS_MS
          ) {
            lastEmitDone = job.done
            lastEmitAt = now
            this.emit('downloading', job.done, job.total, job.bytes, job.scope)
          }
        } catch (err) {
          if (job.cancelled || signal.aborted || err?.name === 'AbortError') return
          failures += 1
          if (!firstError) firstError = err
          if (err?.name === 'QuotaExceededError') {
            quotaExceeded = true
            controller.abort()
            return
          }
        }
      }
    }

    await Promise.all(Array.from({ length: workerCount }, () => runWorker()))
    if (job.cancelled) return
    if (this.activeJob === job) this.activeJob = null

    if (failures > 0) {
      console.warn('[chiren-audio-pack] download completed with failures:', {
        scope: job.scope,
        done: job.done,
        total: job.total,
        failures,
        quotaExceeded,
        firstError: firstError?.message || firstError?.name || String(firstError || ''),
      })
      this.emit('error', job.done, job.total, job.bytes, job.scope)
    } else {
      this.emit('ready', job.total, job.total, job.bytes, job.scope)
    }
  }

  cancel() {
    if (this.activeJob) {
      const job = this.activeJob
      job.cancelled = true
      this.activeJob = null
      try { job.controller.abort() } catch {}
    }
    this.emitStatus()
  }

  async clear() {
    if (this.activeJob) {
      const job = this.activeJob
      job.cancelled = true
      this.activeJob = null
      try { job.controller.abort() } catch {}
    }
    const seq = ++this.statusSeq
    this.clipBytes.clear()
    this.tts.preloadedUrls?.clear?.()

    const { scope } = resolveAudioPackScope(this.tts.voiceMode)
    if (typeof caches === 'undefined') {
      this.emit('unavailable', 0, 0, 0, scope)
      return
    }
    try {
      await caches.delete(AUDIO_CACHE)
    } catch (err) {
      console.warn('[chiren-audio-pack] failed deleting cache:', err)
      if (seq === this.statusSeq) {
        const plan = this.buildPlan()
        this.emit('error', 0, plan.available ? plan.urls.length : 0, 0, plan.scope)
      }
      return
    }
    if (seq !== this.statusSeq) return
    const plan = this.buildPlan()
    const total = plan.available ? plan.urls.length : 0
    this.emit('idle', 0, total, 0, plan.scope)
  }
}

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
// 4. Storage, Backup Export/Import, Telemetry & Host Action Dispatcher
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

function localDateStamp() {
  const d = new Date()
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function downloadStateBackup(jsonText) {
  const payload = String(jsonText || '').trim()
  if (!payload) return
  try {
    const blob = new Blob([payload + '\n'], { type: 'application/json;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `chiren-backup-${localDateStamp()}.json`
    a.rel = 'noopener'
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  } catch (err) {
    console.warn('[ChiRen export_state failed]', err)
  }
}

function formatWasmSize(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return 'unknown'
  return `${Math.round(bytes / 1024)} KB`
}

let activeBridge = null
let runtimeInfo = { kind: 'Canvas 2D', wasmBytes: 0, wasmImports: 0 }

function buildTelemetryEvent(info = runtimeInfo) {
  const renderer = info?.kind || 'Canvas 2D'
  const wasmKb = formatWasmSize(info?.wasmBytes || 0)
  const wasmImports = Number.isFinite(info?.wasmImports) ? info.wasmImports : 0
  const audioLabel = tts.audioEngineLabel()
  return `telemetry:web|${renderer}|${wasmKb}|${wasmImports}|${audioLabel}`
}

function deliverHostEvent(evtStr) {
  if (!activeBridge || !activeBridge.ui || activeBridge.ui.dead) return
  if (activeBridge.ui.pushHostEvent(evtStr)) {
    activeBridge.send(EV.tick)
  }
}

const audioPack = new AudioPackManager(tts, deliverHostEvent)
let pendingSpeakSeq = 0

const audioCompare = createAudioCompare({
  tts,
  fnv1a64Hex,
  onEvent: deliverHostEvent,
  onBeforeRecord: () => {
    pendingSpeakSeq += 1
    recognizer.stop()
    tts.stop()
  },
  onBeforePlay: () => {
    pendingSpeakSeq += 1
    recognizer.stop()
    tts.stop()
  },
})

function triggerSpeak(kana, rate) {
  const token = ++pendingSpeakSeq
  audioCompare.stopPlayback()
  const run = () => {
    if (token !== pendingSpeakSeq) return
    tts.speak(kana, rate, {
      onVoiceSelected: (voiceId, selectedKana) => {
        if (audioCompare.isSupported()) {
          audioCompare.prepareNative(selectedKana, voiceId)
        }
      },
    })
  }
  if (audioCompare.isStopping()) {
    audioCompare.waitForStop(250).then(run)
  } else {
    run()
  }
}

tts.onStateChange = playing => {
  deliverHostEvent(playing ? 'audio_state:playing' : 'audio_state:idle')
}

tts.onPackLoaded = () => {
  if (activeBridge) deliverHostEvent(buildTelemetryEvent(runtimeInfo))
}

tts.onManifestSettled = () => {
  if (activeBridge) audioPack.emitStatus()
}

function setupImportPicker() {
  const input = document.getElementById('import-state-input')
  if (!input) return
  input.addEventListener('change', async () => {
    const file = input.files?.[0]
    input.value = ''
    if (!file) return
    if (file.size === 0 || file.size > MAX_IMPORT_BYTES) {
      deliverHostEvent('import_json:')
      return
    }
    try {
      const raw = (await file.text()).trim()
      if (!raw) {
        deliverHostEvent('import_json:')
        return
      }
      let singleLine = raw
      try {
        singleLine = JSON.stringify(JSON.parse(raw))
      } catch {
        singleLine = raw.replace(/[\r\n]+/g, ' ')
      }
      deliverHostEvent(`import_json:${singleLine}`)
    } catch {
      deliverHostEvent('import_json:')
    }
  })
}

function openImportPicker() {
  const input = document.getElementById('import-state-input')
  if (!input) return
  input.value = ''
  input.click()
}

function dispatchHostActions(raw) {
  if (!raw) return
  const lines = raw.split('\n')
  for (const line of lines) {
    if (!line) continue
    if (line.startsWith('speak:')) {
      const { rate, kana } = parseSpeakPayload(line.slice(6))
      triggerSpeak(kana, rate)
    } else if (line === 'speak_stop') {
      pendingSpeakSeq += 1
      tts.stop()
      audioCompare.stopPlayback()
    } else if (line.startsWith('voice_mode:')) {
      tts.setVoiceMode(line.slice(11).trim())
      audioCompare.clearNativeCache()
      if (activeBridge) {
        deliverHostEvent(buildTelemetryEvent(runtimeInfo))
        audioPack.emitStatus()
      }
    } else if (line.startsWith('audio_repeat:')) {
      tts.setAudioRepeatMode(line.slice(13).trim())
    } else if (line.startsWith('preload:')) {
      tts.preloadKanaList(line.slice(8))
    } else if (line === 'audio_pack_download') {
      audioPack.download()
    } else if (line === 'audio_pack_cancel') {
      audioPack.cancel()
    } else if (line === 'audio_pack_clear') {
      audioPack.clear()
    } else if (line === 'audio_pack_status') {
      audioPack.emitStatus()
    } else if (line.startsWith('sfx:')) {
      sfx.play(line.slice(4).trim())
    } else if (line.startsWith('save:')) {
      safeSetStorage(STATE_KEY, line.slice(5))
    } else if (line.startsWith('export_state:')) {
      downloadStateBackup(line.slice(13))
    } else if (line === 'import_state') {
      openImportPicker()
    } else if (line.startsWith('theme:')) {
      applyTheme(line.slice(6).trim())
    } else if (line === 'listen_start') {
      pendingSpeakSeq += 1
      tts.stop()
      audioCompare.stopRecording()
      audioCompare.stopPlayback()
      recognizer.start(deliverHostEvent)
    } else if (line === 'listen_stop') {
      recognizer.stop()
    } else if (line === 'rec_start') {
      audioCompare.startRecording()
    } else if (line === 'rec_stop') {
      audioCompare.stopRecording()
    } else if (line === 'rec_clear') {
      audioCompare.clear()
    } else if (line === 'rec_play_you') {
      audioCompare.playYou()
    } else if (line.startsWith('rec_play_ab:')) {
      const { rate, kana } = parseSpeakPayload(line.slice(12))
      audioCompare.playCompareAB(kana, rate)
    } else if (line.startsWith('rec_play_overlap:')) {
      const { rate, kana } = parseSpeakPayload(line.slice(17))
      audioCompare.playOverlap(kana, rate)
    } else if (line.startsWith('set_voice:')) {
      tts.setVoice(line.slice(10).trim())
    } else if (line.startsWith('copy:')) {
      navigator.clipboard?.writeText(line.slice(5)).catch(() => {})
    }
  }
}

// ---------------------------------------------------------------------------
// 5. PWA Install Prompt, Voice Notice, Backup Picker & Graceful SW Updates
// ---------------------------------------------------------------------------

function setupServiceWorkerUpdates() {
  if (!('serviceWorker' in navigator)) return
  const secure = location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1'
  if (!secure) return

  const toast = document.getElementById('update-toast')
  const reloadBtn = document.getElementById('update-reload-btn')
  const dismissBtn = document.getElementById('update-dismiss-btn')
  let waitingWorker = null
  let reloading = false

  const showUpdateToast = worker => {
    if (!worker || !toast) return
    waitingWorker = worker
    toast.hidden = false
  }

  reloadBtn?.addEventListener('click', () => {
    if (!waitingWorker) return
    if (toast) toast.hidden = true
    try {
      waitingWorker.postMessage({ type: 'SKIP_WAITING' })
    } catch {
      location.reload()
    }
  })

  dismissBtn?.addEventListener('click', () => {
    if (toast) toast.hidden = true
  })

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading) return
    reloading = true
    location.reload()
  })

  navigator.serviceWorker.register('./sw.js').then(reg => {
    if (reg.waiting && navigator.serviceWorker.controller) {
      showUpdateToast(reg.waiting)
    }
    reg.addEventListener('updatefound', () => {
      const installing = reg.installing
      if (!installing) return
      installing.addEventListener('statechange', () => {
        if (installing.state === 'installed' && navigator.serviceWorker.controller) {
          showUpdateToast(reg.waiting || installing)
        }
      })
    })
  }).catch(() => {})
}

function setupPwaChrome() {
  setupImportPicker()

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

  // Always release microphone tracks, active audio nodes, and recognizers on hide/unload.
  window.addEventListener('pagehide', () => {
    pendingSpeakSeq += 1
    recognizer.stop()
    tts.stop()
    audioCompare.cleanup({ suspend: false })
  })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      pendingSpeakSeq += 1
      recognizer.stop()
      tts.stop()
      audioCompare.cleanup({ suspend: true })
    }
  })

  setupServiceWorkerUpdates()
}

function readBootShortcutAction() {
  try {
    const action = new URLSearchParams(location.search).get('action')
    if (action === 'session' || action === 'constellation') return action
  } catch {}
  return null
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

  // Await audio manifest before booting the UI (bounded by a 1.5s safety timeout)
  // so the very first tap plays VOICEVOX MP3 immediately without racing manifest fetch.
  await Promise.race([
    tts.manifestPromise,
    new Promise(resolve => setTimeout(resolve, MANIFEST_BOOT_TIMEOUT_MS)),
  ])

  try {
    const teardown = await start({
      wasmUrl: './surface.wasm',
      captureScroll: true,
      onWindowOpen(ui, info) {
        runtimeInfo = info || runtimeInfo
        const nowMs = Date.now()
        const tzOffsetSecs = -new Date().getTimezoneOffset() * 60
        try { ui.pushHostEvent(`tz:${tzOffsetSecs}`) } catch {}
        try { ui.pushHostEvent(`clock_ms:${nowMs}`) } catch {}
        try { ui.pushHostEvent(`clock:${Math.floor(nowMs / 1000)}`) } catch {}
        try { ui.pushHostEvent(buildTelemetryEvent(runtimeInfo)) } catch {}
        try { ui.pushHostEvent(`rec_cap:${audioCompare.isSupported() ? 1 : 0}`) } catch {}
        const saved = safeGetStorage(STATE_KEY)
        if (saved) {
          try { ui.hydrateState(saved) } catch {}
        }
        const shortcut = readBootShortcutAction()
        if (shortcut) {
          try { ui.pushHostEvent(`shortcut:${shortcut}`) } catch {}
        }
      },
      onAfterStep(ui) {
        const actions = ui.takeHostActions()
        if (actions) dispatchHostActions(actions)
      },
      onReady(bridge) {
        activeBridge = bridge
        runtimeInfo = {
          kind: bridge.kind,
          wasmBytes: bridge.wasmBytes,
          wasmImports: bridge.wasmImports,
        }
        // Drain any startup actions emitted during initial frame/hydration (e.g. saved theme).
        const actions = bridge.ui.takeHostActions()
        if (actions) dispatchHostActions(actions)
        const dispatchedAudioPack = !!actions && actions.split('\n').some(line =>
          line.startsWith('voice_mode:') ||
          line === 'audio_pack_status' ||
          line === 'audio_pack_download' ||
          line === 'audio_pack_cancel' ||
          line === 'audio_pack_clear'
        )
        if (tts.manifestSettled && !dispatchedAudioPack) {
          audioPack.emitStatus()
        }
        if (overlay) overlay.classList.add('ready')
        window.__chiren = {
          rendererKind: bridge.kind,
          wasmBytes: bridge.wasmBytes,
          wasmImports: bridge.wasmImports,
          ui: bridge.ui,
          voices: () => tts.refreshVoices().map(v => ({ name: v.name, lang: v.lang, uri: v.voiceURI, local: v.localService })),
          audioPack: () => ({
            ready: tts.packReady,
            clips: tts.clipSet.size,
            voices: [...tts.packVoices],
            ext: tts.packExt,
            voiceMode: tts.voiceMode,
            audioRepeatMode: tts.audioRepeatMode,
            label: tts.audioEngineLabel(),
          }),
          fnv1a64Hex,
          speak: (kana, rate = 0.95) => tts.speak(kana, rate),
          audioCompare,
          preload: list => tts.preloadKanaList(list),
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
