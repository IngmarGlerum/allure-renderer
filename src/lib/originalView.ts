import { guessMime, type ReportFs } from './reportFs'

// Must match public/sw.js
const CACHE = 'allure-original-report'
const MARKER = '__allure_report__'

export function originalViewSupported(): boolean {
  return 'serviceWorker' in navigator && 'caches' in window && window.isSecureContext
}

async function ensureServiceWorker(): Promise<void> {
  const swUrl = new URL('sw.js', document.baseURI)
  const scope = new URL('./', document.baseURI)
  await navigator.serviceWorker.register(swUrl, { scope: scope.pathname })
  await navigator.serviceWorker.ready
}

/** Removes third-party analytics that Allure injects into index.html. */
function sanitizeIndexHtml(html: string): string {
  return html
    .replace(/<script[^>]*googletagmanager[^>]*><\/script>/gi, '')
    .replace(/<script>\s*window\.dataLayer[\s\S]*?<\/script>/gi, '')
}

/**
 * Publishes the report files through the service worker and returns the URL
 * of the report's own index.html.
 */
export async function publishOriginalReport(
  fs: ReportFs,
  id: string,
  onProgress?: (done: number, total: number) => void,
): Promise<string> {
  await ensureServiceWorker()
  await caches.delete(CACHE)
  const cache = await caches.open(CACHE)
  const base = new URL(`${MARKER}/${id}/`, document.baseURI)
  const paths = fs.paths()
  let done = 0
  const BATCH = 50
  for (let i = 0; i < paths.length; i += BATCH) {
    await Promise.all(
      paths.slice(i, i + BATCH).map(async (path) => {
        let body: BlobPart = fs.get(path)! as BlobPart
        if (path === 'index.html') body = sanitizeIndexHtml(fs.text(path) ?? '')
        const url = new URL(path.split('/').map(encodeURIComponent).join('/'), base)
        await cache.put(
          url.href,
          new Response(new Blob([body]), { headers: { 'Content-Type': guessMime(path) } }),
        )
        done++
      }),
    )
    onProgress?.(done, paths.length)
  }
  return new URL('index.html', base).href
}
