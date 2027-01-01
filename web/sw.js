// ChiRen (血練) Offline Service Worker
// Bump CACHE_VERSION whenever surface.wasm, host/*, index.html, or app.js changes.
const CACHE_VERSION = 'chiren-v18'
const AUDIO_CACHE = 'chiren-audio-v2'
const PRECACHE = [
  './',
  './index.html',
  './app.js',
  './audio-compare.js',
  './manifest.json',
  './audio/manifest.json',
  './surface.wasm',
  './og-card.png',
  './host/abi.js',
  './host/editor.js',
  './host/host.js',
  './host/render.js',
  './host/trap.js',
  './host/ui.wgsl',
  './host/window.js',
  './favicon.ico',
  './icons/icon.svg',
  './icons/favicon-32.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
]

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_VERSION)
    // Cache core assets individually so missing optional files during dev never break install.
    await Promise.allSettled(
      PRECACHE.map(async url => {
        try {
          const resp = await fetch(new Request(url, { cache: 'reload' }))
          if (resp.ok) await cache.put(url, resp)
        } catch {}
      }),
    )
    // Do NOT call self.skipWaiting() automatically here so active sessions never
    // tear down mid-drill; app.js prompts the user and sends { type: 'SKIP_WAITING' }.
  })())
})

self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting()
  }
})

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys()
    await Promise.all(
      keys
        .filter(k => k !== CACHE_VERSION && k !== AUDIO_CACHE)
        .map(k => caches.delete(k)),
    )
    await self.clients.claim()
  })())
})

async function serveAudioWithRange(request, response) {
  const rangeHeader = request.headers.get('range')
  if (!rangeHeader) return response
  const buf = await response.arrayBuffer()
  const total = buf.byteLength
  const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim())
  if (!match) return response
  const start = match[1] === '' ? Math.max(0, total - Number(match[2])) : Number(match[1])
  const end = match[2] === '' ? total - 1 : Math.min(total - 1, Number(match[2]))
  if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start < 0 || start >= total) {
    return new Response(null, {
      status: 416,
      headers: { 'Content-Range': `bytes */${total}` },
    })
  }
  const chunk = buf.slice(start, end + 1)
  return new Response(chunk, {
    status: 206,
    statusText: 'Partial Content',
    headers: {
      'Content-Type': response.headers.get('content-type') || 'audio/mpeg',
      'Content-Length': String(chunk.byteLength),
      'Content-Range': `bytes ${start}-${end}/${total}`,
      'Accept-Ranges': 'bytes',
    },
  })
}

self.addEventListener('fetch', event => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)

  // Cache-first runtime caching for pre-generated VOICEVOX MP3 clips.
  // Clips are content-addressed by FNV-1a hash and cached lazily as heard/preloaded
  // (or bulk-downloaded in Settings) so every heard word works offline forever.
  // Synthesize 206 Partial Content for iOS Safari <audio> Range probes.
  if (
    url.origin === self.location.origin &&
    url.pathname.includes('/audio/') &&
    url.pathname.endsWith('.mp3')
  ) {
    event.respondWith((async () => {
      const cache = await caches.open(AUDIO_CACHE)
      const cacheKey = url.href
      const cached = await cache.match(cacheKey)
      if (cached) return serveAudioWithRange(request, cached)
      try {
        const net = await fetch(cacheKey)
        if (net && net.ok && net.status === 200) {
          await cache.put(cacheKey, net.clone())
          return serveAudioWithRange(request, net)
        }
        return net
      } catch {
        return Response.error()
      }
    })())
    return
  }

  // Cache Google Fonts stylesheets/woff2 opportunistically for offline kana typography.
  const isFont = url.origin === 'https://fonts.googleapis.com' || url.origin === 'https://fonts.gstatic.com'
  if (url.origin !== self.location.origin && !isFont) return

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_VERSION)
      try {
        const net = await fetch(request)
        if (net.ok) cache.put('./index.html', net.clone())
        return net
      } catch {
        return (await cache.match('./index.html')) || (await cache.match('./')) || Response.error()
      }
    })())
    return
  }

  // Cache-first with background revalidation for same-origin app assets and fonts.
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_VERSION)
    const cached = await cache.match(request)
    const netPromise = fetch(request).then(resp => {
      if (resp && resp.ok) cache.put(request, resp.clone())
      return resp
    }).catch(() => null)
    if (cached) {
      event.waitUntil(netPromise)
      return cached
    }
    const net = await netPromise
    return net || Response.error()
  })())
})
