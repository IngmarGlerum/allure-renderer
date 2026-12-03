import type { ReactNode } from 'react'
import { percent } from '../lib/format'
import { STATUSES, STATUS_LABEL, type Statistic, type Status } from '../lib/types'

const ICON_PATH: Record<Status, string> = {
  passed: 'M4.5 8.5l2.5 2.5 5-6',
  failed: 'M5 5l6 6M11 5l-6 6',
  broken: 'M8 4.5v4.5M8 11.2v.3',
  skipped: 'M5 8h6',
  unknown: 'M6.3 6.2a1.8 1.8 0 1 1 2.4 1.7c-.5.2-.7.6-.7 1.1v.3M8 11.3v.2',
}

export function StatusIcon({ status, size = 16 }: { status?: Status; size?: number }) {
  const s: Status = status && STATUSES.includes(status) ? status : 'unknown'
  return (
    <svg className={`status-icon status-${s}`} width={size} height={size} viewBox="0 0 16 16" aria-label={STATUS_LABEL[s]}>
      <title>{STATUS_LABEL[s]}</title>
      <circle cx="8" cy="8" r="7.5" fill="currentColor" />
      <path d={ICON_PATH[s]} stroke="var(--status-icon-fg)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </svg>
  )
}

/** Thin horizontal stacked bar showing the status distribution. */
export function StatusBar({ statistic, height = 8 }: { statistic: Statistic; height?: number }) {
  const total = statistic.total || STATUSES.reduce((a, s) => a + (statistic[s] ?? 0), 0)
  if (!total) return <div className="status-bar empty" style={{ height }} />
  return (
    <div className="status-bar" style={{ height }}>
      {STATUSES.filter((s) => statistic[s]).map((s) => (
        <div
          key={s}
          className={`bg-${s}`}
          style={{ width: `${(statistic[s] / total) * 100}%` }}
          title={`${STATUS_LABEL[s]}: ${statistic[s]} (${percent(statistic[s], total)}%)`}
        />
      ))}
    </div>
  )
}

export function StatusCounts({ statistic }: { statistic: Statistic }) {
  return (
    <span className="status-counts">
      {STATUSES.filter((s) => statistic[s]).map((s) => (
        <span key={s} className={`count-pill bg-${s}`} title={STATUS_LABEL[s]}>
          {statistic[s]}
        </span>
      ))}
    </span>
  )
}

export function Donut({ statistic, size = 180 }: { statistic: Statistic; size?: number }) {
  const total = STATUSES.reduce((a, s) => a + (statistic[s] ?? 0), 0)
  const r = 40
  const c = 2 * Math.PI * r
  const segments = STATUSES.filter((s) => statistic[s]).map((s) => ({ s, len: total ? (statistic[s] / total) * c : 0 }))
  const offsets = segments.map((_, i) => segments.slice(0, i).reduce((a, x) => a + x.len, 0))
  // Same as Allure: skipped tests do not count towards the success rate.
  const passRate = percent(statistic.passed, total - (statistic.skipped ?? 0))
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" className="donut" role="img" aria-label={`${passRate}% passed`}>
      <circle cx="50" cy="50" r={r} fill="none" stroke="var(--border)" strokeWidth="12" />
      {total > 0 &&
        segments.map(({ s, len }, i) => (
            <circle
              key={s}
              cx="50"
              cy="50"
              r={r}
              fill="none"
              className={`stroke-${s}`}
              strokeWidth="12"
              strokeDasharray={`${len} ${c - len}`}
              strokeDashoffset={-offsets[i]}
              transform="rotate(-90 50 50)"
            >
              <title>{`${STATUS_LABEL[s]}: ${statistic[s]}`}</title>
            </circle>
        ))}
      <text x="50" y="49" textAnchor="middle" className="donut-value">
        {passRate}%
      </text>
      <text x="50" y="62" textAnchor="middle" className="donut-label">
        passed
      </text>
    </svg>
  )
}

export function Card({ title, children, actions, className }: { title?: ReactNode; children: ReactNode; actions?: ReactNode; className?: string }) {
  return (
    <section className={`card ${className ?? ''}`}>
      {(title || actions) && (
        <header className="card-header">
          <h2>{title}</h2>
          {actions}
        </header>
      )}
      <div className="card-body">{children}</div>
    </section>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>
}

export function Chevron({ open }: { open: boolean }) {
  return (
    <svg className={`chevron ${open ? 'open' : ''}`} width="12" height="12" viewBox="0 0 12 12" aria-hidden>
      <path d="M4 2.5L7.5 6 4 9.5" stroke="currentColor" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
