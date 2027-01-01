// ChiRen (知練) — Local In-Memory Voice Recording, A/B & Overlap Playback,
// Silence Trimming, and Speaker-Independent Pitch Contour / Waveform Compare.
//
// Zero external dependencies; audio stays strictly in RAM and is never uploaded
// or written to disk.

const MIME_CANDIDATES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/mp4',
  'audio/ogg;codecs=opus',
]

const MIN_TRIMMED_MS = 80
const AB_PAUSE_MS = 250
const DEFAULT_BINS = 48
const OVERLAP_GAIN = 0.72
const VOICEVOX_BASE_SPEED = 0.95
const PITCH_MIN_HZ = 70
const PITCH_MAX_HZ = 500
const PITCH_HALF_RANGE_SEMITONES = 8
const STOP_WAIT_FALLBACK_MS = 250

/**
 * Downmixes an AudioBuffer into a single mono Float32Array.
 */
export function mixToMono(audioBuffer) {
  if (!audioBuffer || audioBuffer.length === 0) return new Float32Array(0)
  const channels = audioBuffer.numberOfChannels || 1
  if (channels === 1) {
    return new Float32Array(audioBuffer.getChannelData(0))
  }
  const len = audioBuffer.length
  const out = new Float32Array(len)
  const scale = 1 / channels
  for (let ch = 0; ch < channels; ch++) {
    const data = audioBuffer.getChannelData(ch)
    for (let i = 0; i < len; i++) {
      out[i] += data[i] * scale
    }
  }
  return out
}

/**
 * Trims leading and trailing silence using a short-window RMS gate plus a
 * ~30 ms pad on each side so playback starts immediately without clipping
 * initial or final consonants.
 */
export function trimSilence(samples, sampleRate, opts = {}) {
  const src = samples instanceof Float32Array ? samples : new Float32Array(samples || 0)
  const sr = Number.isFinite(sampleRate) && sampleRate > 0 ? sampleRate : 48000
  const len = src.length
  if (len === 0) {
    return { start: 0, end: 0, samples: new Float32Array(0), hasVoice: false, durationMs: 0 }
  }

  const winSize = Math.max(64, Math.round(sr * (opts.windowMs ?? 10) / 1000))
  const hopSize = Math.max(32, Math.round(sr * (opts.hopMs ?? 5) / 1000))
  const padSamples = Math.max(0, Math.round(sr * (opts.padMs ?? 30) / 1000))
  const minAbsFloor = opts.minThreshold ?? 0.006
  const maxAbsFloor = opts.maxThreshold ?? 0.04
  const relRatio = opts.peakRatio ?? 0.08

  const frameRms = []
  let peakRms = 0
  for (let pos = 0; pos < len; pos += hopSize) {
    const stop = Math.min(len, pos + winSize)
    const count = stop - pos
    if (count <= 0) break
    let sumSq = 0
    for (let i = pos; i < stop; i++) {
      const s = src[i]
      sumSq += s * s
    }
    const rms = Math.sqrt(sumSq / count)
    frameRms.push({ pos, stop, rms })
    if (rms > peakRms) peakRms = rms
  }

  if (peakRms < (opts.silenceFloor ?? 0.004)) {
    return { start: 0, end: 0, samples: new Float32Array(0), hasVoice: false, durationMs: 0 }
  }

  const threshold = Math.max(minAbsFloor, Math.min(maxAbsFloor, peakRms * relRatio))
  let firstIdx = -1
  let lastIdx = -1
  for (let i = 0; i < frameRms.length; i++) {
    if (frameRms[i].rms >= threshold) {
      if (firstIdx < 0) firstIdx = i
      lastIdx = i
    }
  }

  if (firstIdx < 0 || lastIdx < 0) {
    return { start: 0, end: 0, samples: new Float32Array(0), hasVoice: false, durationMs: 0 }
  }

  const start = Math.max(0, frameRms[firstIdx].pos - padSamples)
  const end = Math.min(len, frameRms[lastIdx].stop + padSamples)
  const sliced = src.subarray(start, end)
  return {
    start,
    end,
    samples: sliced,
    hasVoice: sliced.length > 0,
    durationMs: Math.round((sliced.length / sr) * 1000),
  }
}

function lowpassZeroPhase(samples, sampleRate, cutoffHz = 950) {
  const n = samples.length
  if (n < 2) return samples
  const rc = 1 / (2 * Math.PI * cutoffHz)
  const dt = 1 / sampleRate
  const alpha = dt / (rc + dt)
  const out = new Float32Array(n)
  out[0] = samples[0]
  for (let i = 1; i < n; i++) {
    out[i] = out[i - 1] + alpha * (samples[i] - out[i - 1])
  }
  for (let i = n - 2; i >= 0; i--) {
    out[i] = out[i + 1] + alpha * (out[i] - out[i + 1])
  }
  return out
}

function estimateFramePitchHz(signal, center, winLen, sampleRate, minLag, maxLag, corr) {
  const totalLen = signal.length
  if (totalLen <= winLen + minLag + 2) return -1

  const effectiveMaxLag = Math.min(maxLag, totalLen - winLen - 1)
  if (effectiveMaxLag <= minLag + 2) return -1

  const corrLen = effectiveMaxLag - minLag + 1
  let maxCorr = -1

  for (let lag = minLag; lag <= effectiveMaxLag; lag++) {
    // Center the (winLen + lag) pair around the bin midpoint so short vowels do not drift off-frame.
    const s0 = Math.max(0, Math.min(totalLen - winLen - lag, center - Math.floor((winLen + lag) / 2)))
    let num = 0
    let e0 = 0
    let e1 = 0
    for (let i = 0; i < winLen; i++) {
      const a = signal[s0 + i]
      const b = signal[s0 + i + lag]
      num += a * b
      e0 += a * a
      e1 += b * b
    }
    const denom = Math.sqrt(e0 * e1)
    const r = denom > 1e-10 ? num / denom : 0
    corr[lag - minLag] = r
    if (r > maxCorr) maxCorr = r
  }

  if (maxCorr < 0.52) return -1

  // Pick the first local peak reaching 85% of maxCorr to avoid octave-down halving errors.
  const target = Math.max(0.52, maxCorr * 0.85)
  let chosen = -1
  for (let i = 1; i < corrLen - 1; i++) {
    const v = corr[i]
    if (v >= target && v >= corr[i - 1] && v >= corr[i + 1]) {
      chosen = i
      break
    }
  }
  if (chosen < 0) {
    for (let i = 0; i < corrLen; i++) {
      if (corr[i] === maxCorr) {
        chosen = i
        break
      }
    }
  }
  if (chosen < 0) return -1

  let lag = minLag + chosen
  if (chosen > 0 && chosen < corrLen - 1) {
    const y0 = corr[chosen - 1]
    const y1 = corr[chosen]
    const y2 = corr[chosen + 1]
    const denom = y0 - 2 * y1 + y2
    if (Math.abs(denom) > 1e-9) {
      const delta = Math.max(-0.5, Math.min(0.5, (0.5 * (y0 - y2)) / denom))
      lag += delta
    }
  }
  if (lag <= 0) return -1
  const hz = sampleRate / lag
  return (hz >= PITCH_MIN_HZ && hz <= PITCH_MAX_HZ) ? hz : -1
}

function median3(a, b, c) {
  if (a <= b) {
    if (b <= c) return b
    return a <= c ? c : a
  }
  if (a <= c) return a
  return b <= c ? c : b
}

function smoothPitchTrack(rawHz) {
  const n = rawHz.length
  const out = new Array(n).fill(-1)
  for (let i = 0; i < n; i++) {
    const vals = []
    if (i > 0 && rawHz[i - 1] > 0) vals.push(rawHz[i - 1])
    if (rawHz[i] > 0) vals.push(rawHz[i])
    if (i + 1 < n && rawHz[i + 1] > 0) vals.push(rawHz[i + 1])
    if (vals.length === 3) {
      out[i] = median3(vals[0], vals[1], vals[2])
    } else if (vals.length === 2 && rawHz[i] > 0) {
      out[i] = (vals[0] + vals[1]) * 0.5
    } else if (vals.length === 1 && rawHz[i] > 0) {
      out[i] = vals[0]
    }
  }
  return out
}

/**
 * Extracts a compact pitch contour and peak amplitude envelope across `bins`.
 *
 * Pitch estimation runs a 20 ms symmetric normalized autocorrelation on a
 * zero-phase low-pass (950 Hz) copy so lower male voices with rapid F0 glide
 * stay phase-locked while unvoiced sibilants (し/す) stay gated out.
 *
 * Pitch normalization uses a relative speaker-independent semitone axis:
 * each speaker's voiced F0 is centered around their own median F0
 * (±8 semitones -> 0..100, clipped). This aligns a higher or lower learner
 * voice directly against Tsumugi/Takehiro's High/Low pitch-accent shape
 * instead of separating them by vocal register.
 */
export function extractContourAndEnvelope(samples, sampleRate, bins = DEFAULT_BINS) {
  const src = samples instanceof Float32Array ? samples : new Float32Array(samples || 0)
  const sr = Number.isFinite(sampleRate) && sampleRate > 0 ? sampleRate : 48000
  const nBins = Math.max(8, Math.min(64, Math.trunc(bins) || DEFAULT_BINS))
  const emptyPitch = new Array(nBins).fill(-1)
  const emptyWave = new Array(nBins).fill(0)
  if (src.length === 0) return { pitch: emptyPitch, wave: emptyWave }

  // Peak amplitude envelope per bin (computed on unfiltered signal).
  const rawPeak = new Float32Array(nBins)
  let maxPeak = 0
  for (let b = 0; b < nBins; b++) {
    const start = Math.floor((b * src.length) / nBins)
    const end = Math.max(start + 1, Math.floor(((b + 1) * src.length) / nBins))
    let peak = 0
    for (let i = start; i < end && i < src.length; i++) {
      const a = Math.abs(src[i])
      if (a > peak) peak = a
    }
    rawPeak[b] = peak
    if (peak > maxPeak) maxPeak = peak
  }
  const wave = new Array(nBins)
  for (let b = 0; b < nBins; b++) {
    wave[b] = maxPeak > 1e-6 ? Math.max(0, Math.min(100, Math.round((rawPeak[b] / maxPeak) * 100))) : 0
  }

  // Zero-phase low-pass filter focuses correlation on the voiced fundamental band (< 950 Hz).
  const lp = lowpassZeroPhase(src, sr, 950)
  let globalLpSq = 0
  for (let i = 0; i < lp.length; i++) globalLpSq += lp[i] * lp[i]
  const globalLpRms = Math.sqrt(globalLpSq / lp.length)
  const rmsGate = Math.max(0.006, globalLpRms * 0.22)

  const minLag = Math.max(2, Math.floor(sr / PITCH_MAX_HZ))
  const maxLag = Math.ceil(sr / PITCH_MIN_HZ)
  const winLen = Math.max(64, Math.min(Math.round(sr * 0.020), Math.floor(lp.length * 0.5)))
  const halfWin = Math.floor(winLen / 2)
  const corr = new Float32Array(Math.max(1, maxLag - minLag + 1))

  const rawHz = new Array(nBins).fill(-1)
  for (let b = 0; b < nBins; b++) {
    const center = Math.floor(((b + 0.5) * lp.length) / nBins)
    const gateStart = Math.max(0, Math.min(lp.length - winLen, center - halfWin))
    let lpSq = 0
    let rawSq = 0
    for (let i = 0; i < winLen; i++) {
      const l = lp[gateStart + i]
      const u = src[gateStart + i]
      lpSq += l * l
      rawSq += u * u
    }
    const lpRms = Math.sqrt(lpSq / winLen)
    const rawRms = Math.sqrt(rawSq / winLen)
    // Skip silent regions and high-frequency fricative hiss where voiced-band energy is negligible.
    if (lpRms < rmsGate || rawRms < 1e-6 || (lpRms / rawRms) < 0.20) continue
    rawHz[b] = estimateFramePitchHz(lp, center, winLen, sr, minLag, maxLag, corr)
  }

  const smoothed = smoothPitchTrack(rawHz)
  const voiced = smoothed.filter(v => v > 0).sort((a, b) => a - b)
  if (voiced.length === 0) {
    return { pitch: emptyPitch, wave }
  }
  const mid = Math.floor(voiced.length / 2)
  const f0Med = voiced.length % 2 === 1 ? voiced[mid] : 0.5 * (voiced[mid - 1] + voiced[mid])

  const span = PITCH_HALF_RANGE_SEMITONES * 2
  const pitch = smoothed.map(hz => {
    if (hz <= 0) return -1
    const semi = 12 * Math.log2(hz / f0Med)
    const norm = ((semi + PITCH_HALF_RANGE_SEMITONES) / span) * 100
    return Math.max(0, Math.min(100, Math.round(norm)))
  })

  return { pitch, wave }
}

function negotiateMimeType() {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return ''
  }
  for (const mime of MIME_CANDIDATES) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) return mime
    } catch {}
  }
  return ''
}

function mapMicErrorCode(err) {
  const name = err?.name || ''
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') return 'denied'
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') return 'no_mic'
  if (name === 'SecurityError') return 'insecure'
  if (name === 'NotSupportedError' || name === 'TypeError') return 'unsupported'
  return 'no_mic'
}

function formatMetaEvent(durationMs, pitchUser, pitchNative, waveUser, waveNative) {
  const dur = Math.max(0, Math.trunc(Number.isFinite(durationMs) ? durationMs : 0))
  const pu = Array.isArray(pitchUser) ? pitchUser.join(',') : ''
  const pn = Array.isArray(pitchNative) ? pitchNative.join(',') : ''
  const wu = Array.isArray(waveUser) ? waveUser.join(',') : ''
  const wn = Array.isArray(waveNative) ? waveNative.join(',') : ''
  return `rec_meta:${dur}|${pu}|${pn}|${wu}|${wn}`
}

function createTrimmedBuffer(ctx, samples, sampleRate) {
  const buf = ctx.createBuffer(1, samples.length, sampleRate)
  buf.getChannelData(0).set(samples)
  return buf
}

export function createAudioCompare({ tts, fnv1a64Hex, onEvent, onBeforeRecord, onBeforePlay }) {
  let audioCtx = null
  let recorder = null
  let stream = null
  let chunks = []
  let recording = false
  let stopping = false
  let stopResolvers = []
  let startSeq = 0
  let clipSeq = 0
  let playSeq = 0
  let activeTimer = null
  let activeSources = []
  let activeAudioEl = null

  let userBlobUrl = null
  let userBuffer = null
  let userDurationMs = 0
  let userPitch = null
  let userWave = null
  let hasUserClipFlag = false

  let currentNativeKana = ''
  let currentNativeVoiceId = ''
  let currentNativePitch = null
  let currentNativeWave = null
  const nativeVoiceByKana = new Map()
  const nativeCache = new Map()

  function isSupported() {
    return typeof window !== 'undefined' &&
      typeof navigator !== 'undefined' &&
      !!(navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function') &&
      typeof window.MediaRecorder !== 'undefined'
  }

  function ensureAudioContext() {
    const AudioCtx = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext)
    if (!AudioCtx) return null
    if (!audioCtx) audioCtx = new AudioCtx()
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {})
    }
    return audioCtx
  }

  function emit(ev) {
    try { onEvent?.(ev) } catch {}
  }

  function emitIdleOrReady() {
    emit(hasUserClipFlag ? 'rec_state:ready' : 'rec_state:idle')
  }

  function resolveStopWaiters() {
    if (stopResolvers.length === 0) return
    const list = stopResolvers
    stopResolvers = []
    for (const r of list) {
      try { r() } catch {}
    }
  }

  function stopStream() {
    if (!stream) return
    const tracks = stream.getTracks?.() || []
    for (const track of tracks) {
      try { track.stop() } catch {}
    }
    stream = null
  }

  function revokeUserBlobUrl() {
    if (userBlobUrl) {
      try { URL.revokeObjectURL(userBlobUrl) } catch {}
      userBlobUrl = null
    }
  }

  function clearActiveTimer() {
    if (activeTimer !== null) {
      clearTimeout(activeTimer)
      activeTimer = null
    }
  }

  function stopPlayback({ emitState = true } = {}) {
    const hadActive = activeTimer !== null || activeSources.length > 0 || activeAudioEl !== null
    playSeq += 1
    clearActiveTimer()
    if (activeAudioEl) {
      const el = activeAudioEl
      activeAudioEl = null
      el.onended = null
      el.onerror = null
      try {
        el.pause()
        el.currentTime = 0
      } catch {}
    }
    if (activeSources.length > 0) {
      const list = activeSources
      activeSources = []
      for (const src of list) {
        src.onended = null
        try { src.stop() } catch {}
        try { src.disconnect() } catch {}
      }
    }
    if (emitState && hadActive && !recording && !stopping) {
      emitIdleOrReady()
    }
  }

  function abortRecording({ emitState = false } = {}) {
    startSeq += 1
    const rec = recorder
    recorder = null
    recording = false
    stopping = false
    chunks = []
    if (rec) {
      rec.ondataavailable = null
      rec.onstop = null
      rec.onerror = null
      try {
        if (rec.state !== 'inactive') rec.stop()
      } catch {}
    }
    stopStream()
    resolveStopWaiters()
    if (emitState) emitIdleOrReady()
  }

  async function decodeNativeClip(kana, preferredVoiceId = '') {
    const text = String(kana || '').trim()
    if (!text || !tts || tts.voiceMode === 3 || !tts.packReady) return null
    const hash = fnv1a64Hex(text)
    if (!tts.clipSet.has(hash)) return null

    const voiceId = preferredVoiceId ||
      nativeVoiceByKana.get(text) ||
      tts.pickPackVoice()
    if (!voiceId) return null

    const url = `./audio/${voiceId}/${hash}.${tts.packExt}`
    const cached = nativeCache.get(url)
    if (cached) {
      nativeVoiceByKana.set(text, voiceId)
      return cached
    }

    if (typeof fetch !== 'function') return null
    const ctx = ensureAudioContext()
    if (!ctx) return null

    let arr
    try {
      const resp = await fetch(url)
      if (!resp || !resp.ok) return null
      arr = await resp.arrayBuffer()
    } catch {
      return null
    }

    let decoded
    try {
      decoded = await ctx.decodeAudioData(arr)
    } catch {
      return null
    }

    const mono = mixToMono(decoded)
    const trimmed = trimSilence(mono, decoded.sampleRate)
    const useSamples = trimmed.hasVoice ? trimmed.samples : mono
    if (useSamples.length === 0) return null

    const buffer = createTrimmedBuffer(ctx, useSamples, decoded.sampleRate)
    const { pitch, wave } = extractContourAndEnvelope(useSamples, decoded.sampleRate, DEFAULT_BINS)
    const entry = {
      url,
      voiceId,
      kana: text,
      buffer,
      durationMs: Math.round((useSamples.length / decoded.sampleRate) * 1000),
      pitch,
      wave,
    }
    // Keep cache bounded in memory.
    if (nativeCache.size >= 40) {
      const firstKey = nativeCache.keys().next().value
      if (firstKey !== undefined) nativeCache.delete(firstKey)
    }
    nativeCache.set(url, entry)
    nativeVoiceByKana.set(text, voiceId)
    return entry
  }

  function emitCurrentMeta() {
    if (!userPitch && !currentNativePitch && !userWave && !currentNativeWave) return
    emit(formatMetaEvent(
      userDurationMs,
      userPitch,
      currentNativePitch,
      userWave,
      currentNativeWave,
    ))
  }

  async function prepareNative(kana, voiceId = '') {
    const text = String(kana || '').trim()
    if (!text) return null
    if (voiceId) nativeVoiceByKana.set(text, voiceId)
    const myClipSeq = clipSeq
    const entry = await decodeNativeClip(text, voiceId)
    if (!entry || myClipSeq !== clipSeq) return null
    currentNativeKana = entry.kana
    currentNativeVoiceId = entry.voiceId
    currentNativePitch = entry.pitch
    currentNativeWave = entry.wave
    emit(formatMetaEvent(
      userDurationMs,
      userPitch,
      currentNativePitch,
      userWave,
      currentNativeWave,
    ))
    return entry
  }

  async function handleRecordedBlob(blob, myClipSeq) {
    if (!blob || blob.size === 0) {
      if (myClipSeq === clipSeq) {
        emit('rec_err:too_short')
        emitIdleOrReady()
      }
      return
    }

    const ctx = ensureAudioContext()
    let decoded = null
    if (ctx) {
      try {
        const arr = await blob.arrayBuffer()
        if (myClipSeq !== clipSeq) return
        decoded = await ctx.decodeAudioData(arr)
      } catch {
        decoded = null
      }
    }
    if (myClipSeq !== clipSeq) return

    if (!decoded) {
      // Safe codec fallback: keep raw Blob URL playable, skip trim & visual contour.
      revokeUserBlobUrl()
      userBlobUrl = URL.createObjectURL(blob)
      userBuffer = null
      userPitch = null
      userWave = null
      userDurationMs = 0
      hasUserClipFlag = true
      emit('rec_err:decode_fail')
      emit('rec_state:ready')
      return
    }

    const mono = mixToMono(decoded)
    const trimmed = trimSilence(mono, decoded.sampleRate)
    if (!trimmed.hasVoice || trimmed.durationMs < MIN_TRIMMED_MS) {
      emit('rec_err:too_short')
      emitIdleOrReady()
      return
    }

    const { pitch, wave } = extractContourAndEnvelope(trimmed.samples, decoded.sampleRate, DEFAULT_BINS)
    revokeUserBlobUrl()
    userBlobUrl = URL.createObjectURL(blob)
    userBuffer = createTrimmedBuffer(ctx, trimmed.samples, decoded.sampleRate)
    userDurationMs = trimmed.durationMs
    userPitch = pitch
    userWave = wave
    hasUserClipFlag = true
    emit('rec_state:ready')
    emitCurrentMeta()

    if (currentNativeKana && !currentNativePitch) {
      prepareNative(currentNativeKana, currentNativeVoiceId)
    }
  }

  async function startRecording() {
    if (!isSupported()) {
      emit('rec_err:unsupported')
      emitIdleOrReady()
      return false
    }
    if (typeof window !== 'undefined' && window.isSecureContext === false) {
      emit('rec_err:insecure')
      emitIdleOrReady()
      return false
    }

    try { onBeforeRecord?.() } catch {}
    stopPlayback({ emitState: false })
    abortRecording({ emitState: false })

    const myStartSeq = startSeq
    const myClipSeq = clipSeq
    ensureAudioContext()

    let micStream
    try {
      micStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      })
    } catch (err) {
      if (myStartSeq !== startSeq) return false
      emit(`rec_err:${mapMicErrorCode(err)}`)
      emitIdleOrReady()
      return false
    }

    if (myStartSeq !== startSeq) {
      for (const t of micStream.getTracks?.() || []) {
        try { t.stop() } catch {}
      }
      return false
    }

    const mimeType = negotiateMimeType()
    let rec
    try {
      rec = mimeType ? new MediaRecorder(micStream, { mimeType }) : new MediaRecorder(micStream)
    } catch {
      try {
        rec = new MediaRecorder(micStream)
      } catch {
        for (const t of micStream.getTracks?.() || []) {
          try { t.stop() } catch {}
        }
        emit('rec_err:unsupported')
        emitIdleOrReady()
        return false
      }
    }

    stream = micStream
    recorder = rec
    chunks = []
    recording = true
    stopping = false

    rec.ondataavailable = e => {
      if (e.data && e.data.size > 0) chunks.push(e.data)
    }
    rec.onerror = () => {
      if (recorder !== rec) return
      recorder = null
      recording = false
      stopping = false
      chunks = []
      stopStream()
      resolveStopWaiters()
      emit('rec_err:play_fail')
      emitIdleOrReady()
    }
    rec.onstop = () => {
      const captured = chunks
      const finalType = rec.mimeType || mimeType || 'audio/webm'
      chunks = []
      if (recorder === rec) recorder = null
      recording = false
      stopping = false
      stopStream()
      resolveStopWaiters()
      if (myClipSeq !== clipSeq) return
      const blob = new Blob(captured, { type: finalType })
      handleRecordedBlob(blob, myClipSeq)
    }

    try {
      rec.start()
      emit('rec_state:recording')
      return true
    } catch {
      recorder = null
      recording = false
      stopping = false
      chunks = []
      stopStream()
      emit('rec_err:unsupported')
      emitIdleOrReady()
      return false
    }
  }

  function stopRecording() {
    if (!recorder && !recording) {
      // Cancel any pending getUserMedia request if user stopped before permission resolved.
      if (stream) stopStream()
      startSeq += 1
      return false
    }
    const rec = recorder
    recording = false
    stopping = true
    try {
      if (rec && rec.state !== 'inactive') {
        rec.stop()
        return true
      }
    } catch {}
    recorder = null
    stopping = false
    stopStream()
    resolveStopWaiters()
    emitIdleOrReady()
    return false
  }

  function waitForStop(maxMs = STOP_WAIT_FALLBACK_MS) {
    if (!stopping && !recording) return Promise.resolve()
    return new Promise(resolve => {
      let done = false
      const finish = () => {
        if (done) return
        done = true
        resolve()
      }
      stopResolvers.push(finish)
      setTimeout(finish, maxMs)
    })
  }

  function playUserInternal(myPlaySeq, onDone, onError) {
    if (userBuffer) {
      const ctx = ensureAudioContext()
      if (!ctx) {
        onError()
        return
      }
      try {
        const src = ctx.createBufferSource()
        const gain = ctx.createGain()
        gain.gain.value = 1.0
        src.buffer = userBuffer
        src.connect(gain)
        gain.connect(ctx.destination)
        activeSources = [src]
        src.onended = () => {
          activeSources = activeSources.filter(s => s !== src)
          if (myPlaySeq !== playSeq) return
          onDone()
        }
        src.start(0)
        return
      } catch {
        onError()
        return
      }
    }

    if (userBlobUrl && typeof Audio !== 'undefined') {
      const el = new Audio(userBlobUrl)
      activeAudioEl = el
      el.onended = () => {
        if (activeAudioEl === el) activeAudioEl = null
        if (myPlaySeq !== playSeq) return
        onDone()
      }
      el.onerror = () => {
        if (activeAudioEl === el) activeAudioEl = null
        if (myPlaySeq !== playSeq) return
        onError()
      }
      try {
        const p = el.play()
        if (p && typeof p.catch === 'function') {
          p.catch(() => {
            if (activeAudioEl === el) activeAudioEl = null
            if (myPlaySeq !== playSeq) return
            onError()
          })
        }
        return
      } catch {
        if (activeAudioEl === el) activeAudioEl = null
        onError()
        return
      }
    }

    onError()
  }

  function playYou() {
    try { onBeforePlay?.() } catch {}
    stopPlayback({ emitState: false })
    if (!hasUserClipFlag) {
      emit('rec_err:play_fail')
      emit('rec_state:idle')
      return false
    }
    const myPlaySeq = playSeq
    emit('rec_state:playing_you')
    playUserInternal(
      myPlaySeq,
      () => emitIdleOrReady(),
      () => {
        emit('rec_err:play_fail')
        emitIdleOrReady()
      },
    )
    return true
  }

  function playCompareAB(kana, rate = 0.95) {
    const text = String(kana || '').trim()
    try { onBeforePlay?.() } catch {}
    stopPlayback({ emitState: false })
    if (!hasUserClipFlag || !text) {
      emit('rec_err:play_fail')
      emitIdleOrReady()
      return false
    }
    const myPlaySeq = playSeq
    emit('rec_state:playing_ab')

    const playNativeStep = () => {
      if (myPlaySeq !== playSeq) return
      const ok = tts.speak(text, rate, {
        singlePass: true,
        suppressStopCompare: true,
        onVoiceSelected: (voiceId, selectedKana) => {
          prepareNative(selectedKana, voiceId)
        },
        onFinished: () => {
          if (myPlaySeq !== playSeq) return
          emitIdleOrReady()
        },
      })
      if (!ok && myPlaySeq === playSeq) {
        emitIdleOrReady()
      }
    }

    playUserInternal(
      myPlaySeq,
      () => {
        if (myPlaySeq !== playSeq) return
        activeTimer = setTimeout(() => {
          activeTimer = null
          playNativeStep()
        }, AB_PAUSE_MS)
      },
      () => {
        emit('rec_err:play_fail')
        emitIdleOrReady()
      },
    )
    return true
  }

  async function playOverlap(kana, rate = 0.95) {
    const text = String(kana || '').trim()
    try { onBeforePlay?.() } catch {}
    stopPlayback({ emitState: false })
    if (!hasUserClipFlag || !text) {
      emit('rec_err:play_fail')
      emitIdleOrReady()
      return false
    }
    if (!userBuffer) {
      emit('rec_err:decode_fail')
      emitIdleOrReady()
      return false
    }

    const myPlaySeq = playSeq
    const entry = await decodeNativeClip(text, nativeVoiceByKana.get(text) || '')
    if (myPlaySeq !== playSeq) return false
    if (!entry || !entry.buffer) {
      emit('rec_err:no_native_pcm')
      emitIdleOrReady()
      return false
    }

    currentNativeKana = entry.kana
    currentNativeVoiceId = entry.voiceId
    currentNativePitch = entry.pitch
    currentNativeWave = entry.wave
    emitCurrentMeta()

    const ctx = ensureAudioContext()
    if (!ctx) {
      emit('rec_err:play_fail')
      emitIdleOrReady()
      return false
    }

    try {
      const clampedRate = Math.min(1.5, Math.max(0.5, Number.isFinite(rate) ? rate : 0.95))
      const nativeRate = Math.min(1.5, Math.max(0.5, clampedRate / VOICEVOX_BASE_SPEED))

      const userSrc = ctx.createBufferSource()
      const userGain = ctx.createGain()
      userGain.gain.value = OVERLAP_GAIN
      userSrc.buffer = userBuffer
      userSrc.connect(userGain)
      userGain.connect(ctx.destination)

      const nativeSrc = ctx.createBufferSource()
      const nativeGain = ctx.createGain()
      nativeGain.gain.value = OVERLAP_GAIN
      nativeSrc.buffer = entry.buffer
      nativeSrc.playbackRate.value = nativeRate
      nativeSrc.connect(nativeGain)
      nativeGain.connect(ctx.destination)

      activeSources = [userSrc, nativeSrc]
      let remaining = 2
      const onOneEnd = src => {
        activeSources = activeSources.filter(s => s !== src)
        remaining -= 1
        if (myPlaySeq !== playSeq) return
        if (remaining <= 0) emitIdleOrReady()
      }
      userSrc.onended = () => onOneEnd(userSrc)
      nativeSrc.onended = () => onOneEnd(nativeSrc)

      emit('rec_state:playing_overlap')
      const startAt = ctx.currentTime + 0.02
      userSrc.start(startAt, 0)
      nativeSrc.start(startAt, 0)
      return true
    } catch {
      stopPlayback({ emitState: false })
      emit('rec_err:play_fail')
      emitIdleOrReady()
      return false
    }
  }

  function clear() {
    clipSeq += 1
    stopPlayback({ emitState: false })
    abortRecording({ emitState: false })
    revokeUserBlobUrl()
    userBuffer = null
    userDurationMs = 0
    userPitch = null
    userWave = null
    hasUserClipFlag = false
    currentNativeKana = ''
    currentNativeVoiceId = ''
    currentNativePitch = null
    currentNativeWave = null
    emit('rec_state:idle')
  }

  function clearNativeCache() {
    nativeCache.clear()
    nativeVoiceByKana.clear()
    currentNativePitch = null
    currentNativeWave = null
    currentNativeVoiceId = ''
  }

  function cleanup({ suspend = false } = {}) {
    stopPlayback({ emitState: false })
    abortRecording({ emitState: false })
    if (suspend) {
      if (audioCtx && audioCtx.state === 'running') {
        audioCtx.suspend?.().catch(() => {})
      }
      emitIdleOrReady()
    } else {
      revokeUserBlobUrl()
      hasUserClipFlag = !!userBuffer
      emitIdleOrReady()
    }
  }

  return {
    isSupported,
    isRecording: () => recording,
    isStopping: () => stopping,
    hasUserClip: () => hasUserClipFlag,
    waitForStop,
    startRecording,
    stopRecording,
    stopPlayback,
    playYou,
    playCompareAB,
    playOverlap,
    prepareNative,
    clear,
    clearNativeCache,
    cleanup,
  }
}
