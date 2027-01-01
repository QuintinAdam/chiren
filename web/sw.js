// ChiRen (血練) Offline Service Worker
// Bump CACHE_VERSION whenever surface.wasm, host/*, index.html, or app.js changes.
const CACHE_VERSION = 'chiren-v14'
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

self.addEventListener('fetch', event => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)

  // Cache-first runtime caching for pre-generated VOICEVOX MP3 clips.
  // Clips are content-addressed by FNV-1a hash and cached lazily as heard/preloaded
  // so first-load stays tiny while every heard word works offline forever.
  if (
    url.origin === self.location.origin &&
    url.pathname.includes('/audio/') &&
    url.pathname.endsWith('.mp3')
  ) {
    event.respondWith((async () => {
      const cache = await caches.open(AUDIO_CACHE)
      const cacheKey = url.href
      const cached = await cache.match(cacheKey)
      if (cached) return cached
      try {
        const net = await fetch(cacheKey)
        if (net && net.ok && net.status === 200) {
          await cache.put(cacheKey, net.clone())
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
