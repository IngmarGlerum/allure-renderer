import { useMemo, useState } from 'react'
import { formatDateTime, formatDuration, percent } from '../lib/format'
import type { Report } from '../lib/report'
import { href } from '../lib/router'
import { STATUS_LABEL, type Attachment, type Label, type Parameter, type Step, type TestCase } from '../lib/types'
import { AttachmentView } from './AttachmentView'
import { Chevron, Empty, StatusBar, StatusIcon } from './common'

/** Very small allow-list sanitizer for `descriptionHtml`. */
function sanitizeHtml(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  doc.querySelectorAll('script,style,iframe,object,embed,link,meta,form,base').forEach((el) => el.remove())
  doc.querySelectorAll('*').forEach((el) => {
    for (const attr of [...el.attributes]) {
      const name = attr.name.toLowerCase()
      const value = attr.value.trim().toLowerCase()
      if (name.startsWith('on') || ((name === 'href' || name === 'src' || name === 'xlink:href') && value.startsWith('javascript:'))) {
        el.removeAttribute(attr.name)
      }
    }
    if (el.tagName === 'A') {
      el.setAttribute('target', '_blank')
      el.setAttribute('rel', 'noreferrer')
    }
  })
  return doc.body.innerHTML
}

function StatusDetails({ message, trace, status }: { message?: string; trace?: string; status?: string }) {
  const [showTrace, setShowTrace] = useState(false)
  if (!message && !trace) return null
  return (
    <div className={`status-details border-${status ?? 'unknown'}`}>
      {message && <pre className="status-message">{message}</pre>}
      {trace && (
        <>
          <button className="link-btn" onClick={() => setShowTrace(!showTrace)}>
            {showTrace ? 'Hide' : 'Show'} stack trace
          </button>
          {showTrace && <pre className="code trace">{trace}</pre>}
        </>
      )}
    </div>
  )
}

function Params({ params }: { params?: Parameter[] }) {
  if (!params?.length) return null
  return (
    <table className="kv params">
      <tbody>
        {params.map((p, i) => (
          <tr key={i}>
            <th>{p.name}</th>
            <td>{p.value}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

const hasContent = (s: Step) =>
  !!(s.steps?.length || s.attachments?.length || s.parameters?.length || s.statusMessage || s.statusTrace)

function StepView({ report, step, depth }: { report: Report; step: Step; depth: number }) {
  const expandable = hasContent(step)
  const [open, setOpen] = useState(step.status !== 'passed' && step.status !== 'skipped' && expandable)

  // Allure renders steps consisting of a single attachment as the attachment itself.
  if (step.attachmentStep && step.attachments?.length === 1 && !step.steps?.length) {
    return <AttachmentView report={report} attachment={step.attachments[0]} />
  }

  return (
    <div className="step">
      <div
        className={`step-header ${expandable ? 'expandable' : ''}`}
        onClick={() => expandable && setOpen(!open)}
        role={expandable ? 'button' : undefined}
        aria-expanded={expandable ? open : undefined}
      >
        <span className="chevron-slot">{expandable && <Chevron open={open} />}</span>
        <StatusIcon status={step.status} size={14} />
        <span className="step-name">{step.name}</span>
        {!!step.attachments?.length && !open && <span className="badge">📎 {step.attachments.length}</span>}
        <span className="step-duration">{formatDuration(step.time?.duration)}</span>
      </div>
      {open && (
        <div className="step-body">
          <Params params={step.parameters} />
          {(step.statusMessage || step.statusTrace) && step.status !== 'passed' && (
            <StatusDetails message={step.statusMessage} trace={step.statusTrace} status={step.status} />
          )}
          {step.steps?.map((s, i) => <StepView key={i} report={report} step={s} depth={depth + 1} />)}
          {step.attachments?.map((a) => <AttachmentView key={a.uid ?? a.source} report={report} attachment={a} />)}
        </div>
      )}
    </div>
  )
}

function Stage({ report, title, stages, duration: total }: { report: Report; title: string; stages?: Step[]; duration?: number }) {
  const [open, setOpen] = useState(title === 'Test body')
  if (!stages?.length) return null
  const items: Step[] = stages.flatMap((s) => (title === 'Test body' ? [...(s.steps ?? [])] : [s]))
  const attachments: Attachment[] = title === 'Test body' ? stages.flatMap((s) => s.attachments ?? []) : []
  const params = title === 'Test body' ? stages.flatMap((s) => s.parameters ?? []) : []
  if (!items.length && !attachments.length) return null
  const duration = stages.reduce((a, s) => a + (s.time?.duration ?? 0), 0) || total
  return (
    <div className="stage">
      <button className="stage-header" onClick={() => setOpen(!open)} aria-expanded={open}>
        <Chevron open={open} />
        <span>{title}</span>
        {title !== 'Test body' && <span className="muted small">{stages.length}</span>}
        <span className="step-duration">{formatDuration(duration)}</span>
      </button>
      {open && (
        <div className="stage-body">
          <Params params={params} />
          {items.map((s, i) => (
            <StepView key={i} report={report} step={s} depth={0} />
          ))}
          {attachments.map((a) => (
            <AttachmentView key={a.uid ?? a.source} report={report} attachment={a} />
          ))}
        </div>
      )}
    </div>
  )
}

const BEHAVIOR_LABELS = ['epic', 'feature', 'story']
const HIDDEN_LABELS = new Set(['resultFormat', 'suite', 'parentSuite', 'subSuite', 'package', 'testClass', 'testMethod', 'severity', 'owner', 'tag', ...BEHAVIOR_LABELS])

function groupLabels(labels: Label[] = []) {
  const map = new Map<string, string[]>()
  for (const l of labels) map.set(l.name, [...(map.get(l.name) ?? []), l.value])
  return map
}

function OverviewTab({ report, tc }: { report: Report; tc: TestCase }) {
  const labels = groupLabels(tc.labels)
  const description = useMemo(() => (tc.descriptionHtml ? sanitizeHtml(tc.descriptionHtml) : undefined), [tc.descriptionHtml])
  const severity = tc.extra?.severity ?? labels.get('severity')?.[0]
  const owner = tc.extra?.owner ?? labels.get('owner')?.[0]
  const tags = tc.extra?.tags ?? labels.get('tag') ?? []
  const otherLabels = [...labels.entries()].filter(([k]) => !HIDDEN_LABELS.has(k))
  const categories = tc.extra?.categories ?? []

  return (
    <div className="tc-overview">
      {(tc.statusMessage || tc.statusTrace) && <StatusDetails message={tc.statusMessage} trace={tc.statusTrace} status={tc.status} />}

      <div className="meta">
        {severity && (
          <span className="meta-item">
            <span className="muted">Severity</span> <span className={`severity sev-${severity}`}>{severity}</span>
          </span>
        )}
        {owner && (
          <span className="meta-item">
            <span className="muted">Owner</span> {owner}
          </span>
        )}
        <span className="meta-item">
          <span className="muted">Duration</span> {formatDuration(tc.time?.duration)}
        </span>
        <span className="meta-item">
          <span className="muted">Started</span> {formatDateTime(tc.time?.start)}
        </span>
      </div>

      {(tags.length > 0 || categories.length > 0) && (
        <div className="tags">
          {categories.map((c) => (
            <span key={c.name} className="tag category">
              {c.name}
            </span>
          ))}
          {tags.map((t) => (
            <span key={t} className="tag">
              {t}
            </span>
          ))}
        </div>
      )}

      {tc.description || description ? (
        <section>
          <h3>Description</h3>
          {description ? <div className="description" dangerouslySetInnerHTML={{ __html: description }} /> : <div className="description pre">{tc.description}</div>}
        </section>
      ) : null}

      {!!tc.parameters?.length && (
        <section>
          <h3>Parameters</h3>
          <Params params={tc.parameters} />
        </section>
      )}

      {BEHAVIOR_LABELS.some((b) => labels.has(b)) && (
        <section>
          <h3>Behaviors</h3>
          <table className="kv">
            <tbody>
              {BEHAVIOR_LABELS.filter((b) => labels.has(b)).map((b) => (
                <tr key={b}>
                  <th>{b[0].toUpperCase() + b.slice(1)}</th>
                  <td>{labels.get(b)!.join(', ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {!!tc.links?.length && (
        <section>
          <h3>Links</h3>
          <ul className="links">
            {tc.links.map((l, i) => (
              <li key={i}>
                {l.type && <span className="tag">{l.type}</span>}{' '}
                <a href={l.url} target="_blank" rel="noreferrer">
                  {l.name || l.url}
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <h3>Execution</h3>
        <Stage report={report} title="Set up" stages={tc.beforeStages} />
        <Stage report={report} title="Test body" stages={tc.testStage ? [tc.testStage] : []} duration={tc.time?.duration} />
        <Stage report={report} title="Tear down" stages={tc.afterStages} />
        {!tc.beforeStages?.length && !tc.afterStages?.length && !tc.testStage?.steps?.length && !tc.testStage?.attachments?.length && (
          <Empty>No steps recorded.</Empty>
        )}
      </section>

      {otherLabels.length > 0 && (
        <section>
          <h3>Labels</h3>
          <table className="kv">
            <tbody>
              {otherLabels.map(([k, v]) => (
                <tr key={k}>
                  <th>{k}</th>
                  <td>{v.join(', ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  )
}

function HistoryTab({ tc }: { tc: TestCase }) {
  const history = tc.extra?.history
  const items = history?.items ?? []
  if (!items.length) return <Empty>No history for this test. History appears when the previous report's history folder was included before generating.</Empty>
  const st = history?.statistic
  return (
    <div>
      {st && (
        <div className="history-summary">
          <strong>{percent(st.passed, st.total)}%</strong> success rate over {st.total} runs
          <StatusBar statistic={st} />
        </div>
      )}
      <ul className="history-list">
        {items.map((h) => (
          <li key={h.uid}>
            <StatusIcon status={h.status} size={14} />
            <span className="muted">{formatDateTime(h.time?.start)}</span>
            <span className="history-details">{h.statusDetails}</span>
            {h.reportUrl && (
              <a href={h.reportUrl} target="_blank" rel="noreferrer">
                report
              </a>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}

function RetriesTab({ report, tc }: { report: Report; tc: TestCase }) {
  const retries = tc.extra?.retries ?? []
  if (!retries.length) return <Empty>This test was not retried.</Empty>
  return (
    <ul className="history-list">
      {retries.map((r) => (
        <li key={r.uid}>
          <StatusIcon status={r.status} size={14} />
          <span className="muted">{formatDateTime(r.time?.start)}</span>
          <span className="muted">{formatDuration(r.time?.duration)}</span>
          <span className="history-details">{r.statusDetails}</span>
          {report.hasTestCase(r.uid) && <a href={href('retry', r.uid)}>details</a>}
        </li>
      ))}
    </ul>
  )
}

type Tab = 'overview' | 'history' | 'retries'

export function TestCaseView({ report, uid, backHref }: { report: Report; uid: string; backHref?: string }) {
  const tc = report.testCase(uid)
  const [tab, setTab] = useState<Tab>('overview')
  if (!tc) return <Empty>Test case {uid} not found in this report.</Empty>

  const historyCount = tc.extra?.history?.items?.length ?? 0
  const retriesCount = tc.extra?.retries?.length ?? 0

  return (
    <article className="testcase">
      <header className={`tc-header border-${tc.status}`}>
        {backHref && (
          <a href={backHref} className="back-link">
            ← Back
          </a>
        )}
        <div className="tc-title">
          <StatusIcon status={tc.status} size={22} />
          <h1>{tc.name}</h1>
        </div>
        {tc.fullName && tc.fullName !== tc.name && <div className="muted small mono">{tc.fullName}</div>}
        <div className="tc-badges">
          <span className={`badge bg-${tc.status}`}>{STATUS_LABEL[tc.status] ?? tc.status}</span>
          {tc.flaky && <span className="badge flaky">Flaky</span>}
          {tc.newFailed && <span className="badge">New failed</span>}
          {tc.newBroken && <span className="badge">New broken</span>}
          {tc.newPassed && <span className="badge">New passed</span>}
          {tc.retriesStatusChange && <span className="badge">Retries status change</span>}
          {tc.retry && <span className="badge">Retry</span>}
        </div>
        <nav className="tabs">
          <button className={tab === 'overview' ? 'active' : ''} onClick={() => setTab('overview')}>
            Overview
          </button>
          <button className={tab === 'history' ? 'active' : ''} onClick={() => setTab('history')}>
            History {historyCount > 0 && <span className="tab-count">{historyCount}</span>}
          </button>
          <button className={tab === 'retries' ? 'active' : ''} onClick={() => setTab('retries')}>
            Retries {retriesCount > 0 && <span className="tab-count">{retriesCount}</span>}
          </button>
        </nav>
      </header>
      <div className="tc-content">
        {tab === 'overview' && <OverviewTab report={report} tc={tc} />}
        {tab === 'history' && <HistoryTab tc={tc} />}
        {tab === 'retries' && <RetriesTab report={report} tc={tc} />}
      </div>
    </article>
  )
}
