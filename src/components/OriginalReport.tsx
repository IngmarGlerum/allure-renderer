import { useEffect, useState } from 'react'
import { originalViewSupported, publishOriginalReport } from '../lib/originalView'
import type { ReportFs } from '../lib/reportFs'
import { Empty } from './common'

/**
 * Runs the report's own index.html (the official Allure UI) inside an iframe.
 * Files are served from memory by a service worker (public/sw.js).
 */
export function OriginalReport({ fs, id }: { fs: ReportFs; id: string }) {
  const [url, setUrl] = useState<string>()
  const [progress, setProgress] = useState<[number, number]>([0, 0])
  const [error, setError] = useState<string>()
  const supported = originalViewSupported()
  const hasIndex = fs.has('index.html')

  useEffect(() => {
    if (!supported || !hasIndex) return
    let cancelled = false
    publishOriginalReport(fs, id, (d, t) => !cancelled && setProgress([d, t]))
      .then((u) => !cancelled && setUrl(u))
      .catch((e: Error) => !cancelled && setError(e.message))
    return () => {
      cancelled = true
    }
  }, [fs, id, supported, hasIndex])

  if (!hasIndex) return <Empty>This archive has no index.html, so the original Allure UI is not available.</Empty>
  if (!supported)
    return <Empty>The original view needs service workers, which are only available over HTTPS or on localhost.</Empty>
  if (error) return <Empty>Could not start the original report: {error}</Empty>
  if (!url)
    return (
      <Empty>
        Preparing original report… {progress[1] ? `${progress[0]} / ${progress[1]} files` : ''}
      </Empty>
    )

  return (
    <div className="original">
      <div className="original-toolbar">
        <span className="muted small">This is the report's own Allure UI, served from the uploaded zip.</span>
        <a href={url} target="_blank" rel="noreferrer">
          Open in new tab ↗
        </a>
      </div>
      <iframe src={url} title="Allure report" className="original-frame" />
    </div>
  )
}
