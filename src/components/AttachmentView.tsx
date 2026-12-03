import { useMemo, useState } from 'react'
import { formatBytes } from '../lib/format'
import type { Report } from '../lib/report'
import type { Attachment } from '../lib/types'
import { Chevron } from './common'

const TEXT_TYPES = /^(text\/|application\/(json|xml|x-yaml|yaml|javascript|x-sh)|image\/svg\+xml$)/

function kindOf(a: Attachment): 'image' | 'video' | 'html' | 'json' | 'csv' | 'uri' | 'text' | 'diff' | 'pdf' | 'binary' {
  const type = (a.type ?? '').toLowerCase()
  const ext = a.source.split('.').pop()?.toLowerCase() ?? ''
  if (type === 'application/vnd.allure.image.diff') return 'diff'
  if (type === 'image/svg+xml' || ext === 'svg') return 'image'
  if (type.startsWith('image/') || ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp'].includes(ext)) return 'image'
  if (type.startsWith('video/') || ['mp4', 'webm'].includes(ext)) return 'video'
  if (type === 'text/html' || ext === 'html' || ext === 'htm') return 'html'
  if (type === 'application/json' || ext === 'json') return 'json'
  if (type === 'text/csv' || type === 'text/tab-separated-values' || ext === 'csv' || ext === 'tsv') return 'csv'
  if (type === 'text/uri-list' || ext === 'uri') return 'uri'
  if (type === 'application/pdf' || ext === 'pdf') return 'pdf'
  if (TEXT_TYPES.test(type) || ['txt', 'log', 'xml', 'yaml', 'yml', 'md'].includes(ext)) return 'text'
  return 'binary'
}

function parseCsv(text: string, sep: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"'
        i++
      } else if (ch === '"') quoted = false
      else cell += ch
    } else if (ch === '"') quoted = true
    else if (ch === sep) {
      row.push(cell)
      cell = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
    } else cell += ch
  }
  if (cell || row.length) {
    row.push(cell)
    rows.push(row)
  }
  return rows
}

function AttachmentContent({ report, attachment }: { report: Report; attachment: Attachment }) {
  const kind = kindOf(attachment)
  const url = report.attachmentUrl(attachment.source, attachment.type)
  const text = useMemo(
    () => (['json', 'csv', 'uri', 'text', 'diff'].includes(kind) ? report.attachmentText(attachment.source) : undefined),
    [kind, report, attachment.source],
  )
  if (!url) return <div className="muted">Attachment file not found in archive ({attachment.source}).</div>

  switch (kind) {
    case 'image':
      return <img src={url} alt={attachment.name} className="attachment-image" />
    case 'video':
      return <video src={url} controls className="attachment-video" />
    case 'html':
      return <iframe src={url} sandbox="" className="attachment-frame" title={attachment.name} />
    case 'pdf':
      return <iframe src={url} className="attachment-frame tall" title={attachment.name} />
    case 'json': {
      let pretty = text ?? ''
      try {
        pretty = JSON.stringify(JSON.parse(pretty), null, 2)
      } catch {
        /* show raw */
      }
      return <pre className="code">{pretty}</pre>
    }
    case 'csv': {
      const rows = parseCsv(text ?? '', attachment.source.endsWith('.tsv') || attachment.type?.includes('tab') ? '\t' : ',')
      const [head, ...body] = rows
      return (
        <div className="table-wrap">
          <table className="data-table">
            {head && (
              <thead>
                <tr>
                  {head.map((c, i) => (
                    <th key={i}>{c}</th>
                  ))}
                </tr>
              </thead>
            )}
            <tbody>
              {body.map((r, i) => (
                <tr key={i}>
                  {r.map((c, j) => (
                    <td key={j}>{c}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )
    }
    case 'uri':
      return (
        <ul>
          {(text ?? '')
            .split(/\r?\n/)
            .filter((l) => l && !l.startsWith('#'))
            .map((l, i) => (
              <li key={i}>
                <a href={l} target="_blank" rel="noreferrer">
                  {l}
                </a>
              </li>
            ))}
        </ul>
      )
    case 'diff': {
      let d: { expected?: string; actual?: string; diff?: string } | undefined
      try {
        d = JSON.parse(text ?? '{}')
      } catch {
        /* fall through */
      }
      if (!d) return <pre className="code">{text}</pre>
      {
        return (
          <div className="image-diff">
            {(['expected', 'actual', 'diff'] as const).map((k) =>
              d![k] ? (
                <figure key={k}>
                  <figcaption>{k}</figcaption>
                  <img src={d![k]} alt={k} />
                </figure>
              ) : null,
            )}
          </div>
        )
      }
    }
    case 'text':
      return <pre className="code">{text}</pre>
    default:
      return (
        <div className="muted">
          Binary attachment ({attachment.type || 'unknown type'}).{' '}
          {attachment.source.endsWith('.zip') && attachment.name.toLowerCase().includes('trace') && (
            <>
              Download it and drop it on{' '}
              <a href="https://trace.playwright.dev" target="_blank" rel="noreferrer">
                trace.playwright.dev
              </a>{' '}
              to view the Playwright trace.
            </>
          )}
        </div>
      )
  }
}

export function AttachmentView({ report, attachment, defaultOpen = false }: { report: Report; attachment: Attachment; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen)
  const url = report.hasAttachment(attachment.source) ? report.attachmentUrl(attachment.source, attachment.type) : undefined
  const ext = attachment.source.split('.').pop()
  const downloadName = attachment.name.includes('.') ? attachment.name : `${attachment.name}.${ext}`
  // HTML/SVG opened directly in a tab could run scripts on this origin; those
  // are only shown inside a sandboxed frame (or as <img>) and can be downloaded.
  const kind = kindOf(attachment)
  const canOpen = kind !== 'html' && !(attachment.type === 'image/svg+xml' || ext === 'svg')
  return (
    <div className="attachment">
      <div className="attachment-header">
        <button className="attachment-toggle" onClick={() => setOpen(!open)} aria-expanded={open}>
          <Chevron open={open} />
          <span className="attachment-icon">📎</span>
          <span className="attachment-name">{attachment.name}</span>
        </button>
        <span className="muted small">
          {attachment.type} {formatBytes(attachment.size)}
        </span>
        {url && (
          <>
            {canOpen && (
              <a className="icon-btn" href={url} target="_blank" rel="noreferrer" title="Open in new tab">
                ↗
              </a>
            )}
            <a className="icon-btn" href={url} download={downloadName} title="Download">
              ⤓
            </a>
          </>
        )}
      </div>
      {open && (
        <div className="attachment-body">
          <AttachmentContent report={report} attachment={attachment} />
        </div>
      )}
    </div>
  )
}
