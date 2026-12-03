import { useCallback, useEffect, useMemo, useState } from 'react'
import { Graphs } from './components/Charts'
import { OriginalReport } from './components/OriginalReport'
import { Overview } from './components/Overview'
import { Timeline } from './components/Timeline'
import { TestCaseView } from './components/TestCaseView'
import { TreePage } from './components/TreePage'
import { DropZone } from './components/DropZone'
import { Empty } from './components/common'
import { Report, TREE_KINDS, type TreeKind } from './lib/report'
import { loadReportArchive, type ReportFs } from './lib/reportFs'
import { href, useHashRoute } from './lib/router'
import { clearLastArchive, loadLastArchive, saveLastArchive } from './lib/storage'
import { formatBytes } from './lib/format'

interface Loaded {
  report: Report
  fs: ReportFs
  fileName: string
  fileSize: number
  root: string
  otherRoots: string[]
  id: string
  data: Uint8Array
}

type State = { phase: 'restoring' } | { phase: 'empty'; error?: string } | { phase: 'loading'; fileName: string } | ({ phase: 'ready' } & Loaded)

const NAV: { route: string; label: string; icon: string }[] = [
  { route: '', label: 'Overview', icon: '◉' },
  ...TREE_KINDS.map((t) => ({ route: t.kind, label: t.label, icon: { suites: '☰', behaviors: '◈', packages: '▤', categories: '⚑' }[t.kind] })),
  { route: 'graphs', label: 'Graphs', icon: '▦' },
  { route: 'timeline', label: 'Timeline', icon: '⏱' },
  { route: 'original', label: 'Original report', icon: '⧉' },
]

export default function App() {
  const [state, setState] = useState<State>({ phase: 'restoring' })
  const route = useHashRoute()

  const open = useCallback(async (data: Uint8Array, fileName: string, persist: boolean, root?: string) => {
    setState({ phase: 'loading', fileName })
    try {
      const loaded = await loadReportArchive(data, root)
      const report = new Report(loaded.fs)
      setState((prev) => {
        if (prev.phase === 'ready') prev.fs.dispose()
        return {
          phase: 'ready',
          report,
          fs: loaded.fs,
          fileName,
          fileSize: data.byteLength,
          root: loaded.root,
          otherRoots: loaded.otherRoots,
          id: Math.random().toString(36).slice(2, 10),
          data,
        }
      })
      if (persist) void saveLastArchive({ name: fileName, size: data.byteLength, savedAt: Date.now(), data: new Blob([data as BlobPart]) })
    } catch (e) {
      setState({ phase: 'empty', error: (e as Error).message })
    }
  }, [])

  // Re-open the last archive after a page reload.
  useEffect(() => {
    let cancelled = false
    loadLastArchive().then(async (stored) => {
      if (cancelled) return
      if (!stored) return setState({ phase: 'empty' })
      const data = new Uint8Array(await stored.data.arrayBuffer())
      if (!cancelled) void open(data, stored.name, false)
    })
    return () => {
      cancelled = true
    }
  }, [open])

  const openFile = useCallback(
    async (file: File) => {
      const data = new Uint8Array(await file.arrayBuffer())
      if (window.location.hash) window.location.hash = ''
      void open(data, file.name, true)
    },
    [open],
  )

  const close = () => {
    if (state.phase === 'ready') state.fs.dispose()
    void clearLastArchive()
    window.location.hash = ''
    setState({ phase: 'empty' })
  }

  useEffect(() => {
    document.title = state.phase === 'ready' ? `${state.report.name} · Allure Report Viewer` : 'Allure Report Viewer'
  }, [state])

  // Allow dropping a new file anywhere, also when a report is open.
  useEffect(() => {
    const over = (e: DragEvent) => e.preventDefault()
    const drop = (e: DragEvent) => {
      e.preventDefault()
      const file = e.dataTransfer?.files?.[0]
      if (file) void openFile(file)
    }
    window.addEventListener('dragover', over)
    window.addEventListener('drop', drop)
    return () => {
      window.removeEventListener('dragover', over)
      window.removeEventListener('drop', drop)
    }
  }, [openFile])

  const content = useMemo(() => {
    if (state.phase !== 'ready') return null
    const [page, uid] = route
    const { report } = state
    if (!page) return <Overview report={report} />
    if (TREE_KINDS.some((t) => t.kind === page)) return <TreePage key={page} report={report} kind={page as TreeKind} selected={uid} />
    if (page === 'graphs') return <Graphs report={report} />
    if (page === 'timeline') return <Timeline report={report} />
    if (page === 'original') return <OriginalReport key={state.id} fs={state.fs} id={state.id} />
    if ((page === 'retry' || page === 'testcase') && uid)
      return (
        <div className="single-testcase card">
          <TestCaseView key={uid} report={report} uid={uid} backHref={href('suites')} />
        </div>
      )
    return <Empty>Page not found.</Empty>
  }, [state, route])

  if (state.phase === 'restoring') return null
  if (state.phase === 'empty' || state.phase === 'loading')
    return (
      <DropZone
        onFile={openFile}
        loading={state.phase === 'loading' ? state.fileName : undefined}
        error={state.phase === 'empty' ? state.error : undefined}
      />
    )

  const current = route[0] ?? ''
  return (
    <div className="app">
      <aside className="sidebar">
        <a className="brand" href="#/">
          <img src="./favicon.svg" alt="" width={24} height={24} />
          <span>Allure Viewer</span>
        </a>
        <nav>
          {NAV.map((n) => (
            <a key={n.route} href={href(...(n.route ? [n.route] : []))} className={current === n.route || (n.route === 'suites' && current === 'retry') ? 'active' : ''}>
              <span className="nav-icon" aria-hidden>
                {n.icon}
              </span>
              <span className="nav-label">{n.label}</span>
            </a>
          ))}
        </nav>
      </aside>
      <div className="main">
        <header className="topbar">
          <div className="topbar-title">
            <strong>{state.report.name}</strong>
            <span className="muted small" title={state.root ? `Report folder: ${state.root}` : undefined}>
              {state.fileName} · {formatBytes(state.fileSize)}
              {state.root ? ` · ${state.root.replace(/\/$/, '')}` : ''}
            </span>
          </div>
          <div className="topbar-actions">
            {state.otherRoots.length > 0 && (
              <select
                value={state.root}
                onChange={(e) => void open(state.data, state.fileName, false, e.target.value)}
                title="This archive contains multiple reports"
              >
                {[state.root, ...state.otherRoots].sort().map((r) => (
                  <option key={r} value={r}>
                    {r || '/'}
                  </option>
                ))}
              </select>
            )}
            <label className="btn">
              Open other zip
              <input type="file" accept=".zip,.html,application/zip" hidden onChange={(e) => e.target.files?.[0] && void openFile(e.target.files[0])} />
            </label>
            <button className="btn secondary" onClick={close}>
              Close
            </button>
          </div>
        </header>
        <main className={`content page-${current || 'overview'}`}>{content}</main>
      </div>
    </div>
  )
}
