import { unzip } from 'fflate'

/**
 * In-memory, read-only file system holding the files of one Allure report.
 * Paths are relative to the report root (the folder containing `index.html`,
 * `data/` and `widgets/`), always using forward slashes.
 */
export class ReportFs {
  private readonly files: Map<string, Uint8Array>
  private readonly blobUrls = new Map<string, string>()
  private readonly jsonCache = new Map<string, unknown>()

  constructor(files: Map<string, Uint8Array>) {
    this.files = files
  }

  has(path: string): boolean {
    return this.files.has(path)
  }

  get(path: string): Uint8Array | undefined {
    return this.files.get(path)
  }

  paths(): string[] {
    return [...this.files.keys()]
  }

  text(path: string): string | undefined {
    const data = this.files.get(path)
    return data ? new TextDecoder().decode(data) : undefined
  }

  json<T>(path: string): T | undefined {
    if (this.jsonCache.has(path)) return this.jsonCache.get(path) as T
    const text = this.text(path)
    if (text === undefined) return undefined
    try {
      const value = JSON.parse(text) as T
      this.jsonCache.set(path, value)
      return value
    } catch (e) {
      console.warn(`Could not parse ${path}`, e)
      return undefined
    }
  }

  /** Object URL for a file, created lazily and cached until `dispose()`. */
  blobUrl(path: string, type?: string): string | undefined {
    const cached = this.blobUrls.get(path)
    if (cached) return cached
    const data = this.files.get(path)
    if (!data) return undefined
    const url = URL.createObjectURL(new Blob([data as BlobPart], { type: type || guessMime(path) }))
    this.blobUrls.set(path, url)
    return url
  }

  dispose() {
    for (const url of this.blobUrls.values()) URL.revokeObjectURL(url)
    this.blobUrls.clear()
    this.jsonCache.clear()
  }
}

export class ReportLoadError extends Error {}

function unzipAsync(data: Uint8Array): Promise<Record<string, Uint8Array>> {
  return new Promise((resolve, reject) =>
    unzip(data, (err, result) => (err ? reject(err) : resolve(result))),
  )
}

const isZip = (d: Uint8Array) => d.length > 3 && d[0] === 0x50 && d[1] === 0x4b

/**
 * Locates the Allure report inside an archive. GitHub/GitLab artifact zips
 * usually wrap it in one or more folders (e.g. `allure-report/`), and may
 * contain other folders next to it (e.g. `test-results/`).
 */
function findReportRoots(paths: string[]): string[] {
  const roots = new Set<string>()
  for (const p of paths) {
    const m = /^(.*?)(?:widgets\/summary\.json|data\/suites\.json)$/.exec(p)
    if (m) roots.add(m[1])
  }
  return [...roots].sort((a, b) => a.length - b.length)
}

function fromEntries(entries: Record<string, Uint8Array>, root: string): ReportFs {
  const files = new Map<string, Uint8Array>()
  for (const [path, data] of Object.entries(entries)) {
    if (path.endsWith('/') || !path.startsWith(root)) continue
    files.set(path.slice(root.length), data)
  }
  return new ReportFs(files)
}

const base64ToBytes = (b64: string) => {
  const bin = atob(b64)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

/**
 * A report generated with `allure generate --single-file` embeds every file
 * as `d('data/suites.json','<base64>')` calls inside index.html.
 */
function fromSingleFileHtml(html: string): ReportFs | undefined {
  const files = new Map<string, Uint8Array>()
  const re = /\bd\('([^']+)','([A-Za-z0-9+/=]*)'\)/g
  for (let m = re.exec(html); m; m = re.exec(html)) {
    try {
      files.set(m[1], base64ToBytes(m[2]))
    } catch {
      /* ignore malformed entries */
    }
  }
  if (!files.has('widgets/summary.json') && !files.has('data/suites.json')) return undefined
  files.set('index.html', new TextEncoder().encode(html))
  return new ReportFs(files)
}

export interface LoadedReport {
  fs: ReportFs
  /** Where in the archive the report was found, for display purposes. */
  root: string
  /** Other report roots found in the same archive. */
  otherRoots: string[]
}

export async function loadReportArchive(data: Uint8Array, preferredRoot?: string): Promise<LoadedReport> {
  if (!isZip(data)) {
    const fs = fromSingleFileHtml(new TextDecoder().decode(data))
    if (fs) return { fs, root: '', otherRoots: [] }
    throw new ReportLoadError('This file is neither a zip archive nor a single-file Allure report.')
  }

  let entries: Record<string, Uint8Array>
  try {
    entries = await unzipAsync(data)
  } catch (e) {
    throw new ReportLoadError(`Could not read the zip archive: ${(e as Error).message}`)
  }

  // Normalise Windows-style separators.
  for (const key of Object.keys(entries)) {
    if (key.includes('\\')) {
      entries[key.replace(/\\/g, '/')] = entries[key]
      delete entries[key]
    }
  }

  const paths = Object.keys(entries)

  // An artifact zip may itself contain the report as a zip.
  if (findReportRoots(paths).length === 0) {
    const nested = paths.filter((p) => p.toLowerCase().endsWith('.zip'))
    for (const p of nested) {
      try {
        return await loadReportArchive(entries[p], preferredRoot)
      } catch {
        /* try the next one */
      }
    }
  }

  const roots = findReportRoots(paths)
  if (roots.length === 0) {
    // Maybe the archive contains a single-file report.
    for (const p of paths.filter((p) => p.toLowerCase().endsWith('.html'))) {
      const fs = fromSingleFileHtml(new TextDecoder().decode(entries[p]))
      if (fs) return { fs, root: p, otherRoots: [] }
    }
    const hasRawResults = paths.some((p) => p.endsWith('-result.json'))
    throw new ReportLoadError(
      hasRawResults
        ? 'This archive contains raw allure-results (*-result.json) but no generated report. Run `allure generate` first and upload the generated report folder.'
        : 'No Allure report found in this archive. Expected a folder containing data/suites.json and widgets/summary.json.',
    )
  }

  const root = preferredRoot !== undefined && roots.includes(preferredRoot) ? preferredRoot : roots[0]
  return { fs: fromEntries(entries, root), root, otherRoots: roots.filter((r) => r !== root) }
}

const MIME: Record<string, string> = {
  html: 'text/html',
  htm: 'text/html',
  js: 'text/javascript',
  mjs: 'text/javascript',
  css: 'text/css',
  json: 'application/json',
  txt: 'text/plain',
  log: 'text/plain',
  csv: 'text/csv',
  tsv: 'text/tab-separated-values',
  xml: 'application/xml',
  svg: 'image/svg+xml',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  bmp: 'image/bmp',
  ico: 'image/x-icon',
  mp4: 'video/mp4',
  webm: 'video/webm',
  ogg: 'video/ogg',
  pdf: 'application/pdf',
  zip: 'application/zip',
  woff: 'font/woff',
  woff2: 'font/woff2',
  ttf: 'font/ttf',
  eot: 'application/vnd.ms-fontobject',
  yaml: 'text/yaml',
  yml: 'text/yaml',
  md: 'text/markdown',
}

export function guessMime(path: string): string {
  const ext = path.split('.').pop()?.toLowerCase() ?? ''
  return MIME[ext] ?? 'application/octet-stream'
}
