// ChiRen (血練) Offline Service Worker
// Bump CACHE_VERSION whenever surface.wasm, host/*, or app.js changes.
const CACHE_VERSION = 'chiren-v4'
const CORE_ASSETS = [
  './',
  './index.html',
  './app.js',
  './manifest.json',
  './surface.wasm',
  './host/abi.js',
  './host/editor.js',
  './host/host.js',
  './host/render.js',
  './host/trap.js',
  './host/ui.wgsl',
  './host/window.js',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
]

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_VERSION)
    // Cache core assets individually so missing optional files during early dev don't break install.
    await Promise.allSettled(
      CORE_ASSETS.map(async url => {
        try {
          const resp = await fetch(new Request(url, { cache: 'reload' }))
          if (resp.ok) await cache.put(url, resp)
        } catch {}
      }),
    )
    await self.skipWaiting()
  })())
})

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys()
    await Promise.all(keys.filter(k => k !== CACHE_VERSION).map(k => caches.delete(k)))
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', event => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)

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
