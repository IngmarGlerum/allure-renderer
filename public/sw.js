// Serves the files of an uploaded Allure report from Cache Storage, so the
// report's own index.html (and its JS app) can run unmodified inside an iframe.
// The page writes the files into the cache; this worker only reads them.
const CACHE = 'allure-original-report'
const MARKER = '/__allure_report__/'

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url)
  if (url.origin !== self.location.origin || !url.pathname.includes(MARKER)) return
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE)
      let path = url.origin + url.pathname
      if (path.endsWith('/')) path += 'index.html'
      const hit = await cache.match(path)
      return hit || new Response('Not found in uploaded report: ' + url.pathname, { status: 404 })
    })(),
  )
})
