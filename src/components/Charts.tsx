import { formatDuration } from '../lib/format'
import type { Report } from '../lib/report'
import { navigate } from '../lib/router'
import { STATUSES, type Status, type TrendItem, STATUS_LABEL } from '../lib/types'
import { Card, Donut, Empty } from './common'

interface Segment {
  key: string
  value: number
  className?: string
  color?: string
}

interface Column {
  label: string
  title?: string
  segments: Segment[]
  onClick?: () => void
}

const PALETTE = ['#5b8def', '#e86f9f', '#3fb6a8', '#f2a541', '#8e6bd8', '#7aa95c', '#d9644a', '#4bb0d6']

/** Simple responsive stacked bar chart drawn with SVG. */
export function StackedBars({ columns, formatValue = String, height = 180 }: { columns: Column[]; formatValue?: (n: number) => string; height?: number }) {
  if (!columns.length) return <Empty>No data.</Empty>
  const max = Math.max(1, ...columns.map((c) => c.segments.reduce((a, s) => a + s.value, 0)))
  const W = 100
  const gap = columns.length > 30 ? 0.3 : 1.5
  const bw = (W - gap * (columns.length - 1)) / columns.length
  const chartH = 100
  return (
    <div className="chart">
      <div className="chart-y">
        <span>{formatValue(max)}</span>
        <span>{formatValue(0)}</span>
      </div>
      <div className="chart-main">
        <svg viewBox={`0 0 ${W} ${chartH}`} preserveAspectRatio="none" style={{ height }} className="chart-svg">
          {columns.map((col, i) => {
            let y = chartH
            const x = i * (bw + gap)
            const total = col.segments.reduce((a, s) => a + s.value, 0)
            return (
              <g key={i} onClick={col.onClick} className={col.onClick ? 'clickable' : undefined}>
                <title>
                  {(col.title ?? col.label) +
                    '\n' +
                    col.segments
                      .filter((s) => s.value)
                      .map((s) => `${s.key}: ${formatValue(s.value)}`)
                      .join('\n') +
                    (col.segments.length > 1 ? `\nTotal: ${formatValue(total)}` : '')}
                </title>
                <rect x={x} y={0} width={bw} height={chartH} fill="transparent" />
                {col.segments.map((s) => {
                  const h = (s.value / max) * chartH
                  y -= h
                  return h > 0 ? <rect key={s.key} x={x} y={y} width={bw} height={h} className={s.className} fill={s.color} /> : null
                })}
              </g>
            )
          })}
        </svg>
        {columns.length <= 24 && (
          <div className="chart-x">
            {columns.map((c, i) => (
              <span key={i} title={c.title ?? c.label}>
                {c.label}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

function Legend({ items }: { items: { label: string; className?: string; color?: string }[] }) {
  return (
    <div className="legend">
      {items.map((i) => (
        <span key={i.label}>
          <i className={i.className} style={i.color ? { background: i.color } : undefined} /> {i.label}
        </span>
      ))}
    </div>
  )
}

const statusLegend = STATUSES.map((s) => ({ label: STATUS_LABEL[s], className: `bg-${s}` }))

/** Trend charts based on `widgets/*-trend.json` (newest build first). */
export function TrendChart({ items, kind }: { items: TrendItem[]; kind: 'status' | 'duration' | 'retry' | 'categories' }) {
  const ordered = [...items].reverse()
  const label = (t: TrendItem, i: number) => (t.buildOrder ? `#${t.buildOrder}` : String(i + 1))
  const open = (t: TrendItem) => (t.reportUrl ? () => window.open(t.reportUrl, '_blank', 'noopener') : undefined)

  if (kind === 'status') {
    return (
      <>
        <StackedBars
          columns={ordered.map((t, i) => ({
            label: label(t, i),
            title: t.reportName,
            onClick: open(t),
            segments: STATUSES.map((s) => ({ key: STATUS_LABEL[s], value: t.data[s] ?? 0, className: `fill-${s}` })),
          }))}
        />
        <Legend items={statusLegend} />
      </>
    )
  }
  if (kind === 'duration') {
    return (
      <StackedBars
        formatValue={formatDuration}
        columns={ordered.map((t, i) => ({
          label: label(t, i),
          onClick: open(t),
          segments: [{ key: 'Duration', value: t.data.duration ?? 0, className: 'fill-accent' }],
        }))}
      />
    )
  }
  if (kind === 'retry') {
    return (
      <>
        <StackedBars
          columns={ordered.map((t, i) => ({
            label: label(t, i),
            onClick: open(t),
            segments: [
              { key: 'Run', value: (t.data.run ?? 0) - (t.data.retry ?? 0), className: 'fill-accent' },
              { key: 'Retry', value: t.data.retry ?? 0, className: 'fill-broken' },
            ],
          }))}
        />
        <Legend items={[{ label: 'Run', className: 'bg-accent' }, { label: 'Retry', className: 'bg-broken' }]} />
      </>
    )
  }
  const names = [...new Set(ordered.flatMap((t) => Object.keys(t.data)))]
  return (
    <>
      <StackedBars
        columns={ordered.map((t, i) => ({
          label: label(t, i),
          onClick: open(t),
          segments: names.map((n, j) => ({ key: n, value: t.data[n] ?? 0, color: PALETTE[j % PALETTE.length] })),
        }))}
      />
      <Legend items={names.map((n, j) => ({ label: n, color: PALETTE[j % PALETTE.length] }))} />
    </>
  )
}

const SEVERITIES = ['blocker', 'critical', 'normal', 'minor', 'trivial']

export function Graphs({ report }: { report: Report }) {
  const { statistic } = report.summary
  const leaves = report.severity.length ? report.severity : [...report.leaves.values()].map((l) => ({ ...l, severity: 'normal' }))

  // Severity: stacked by status.
  const severities = [...new Set([...SEVERITIES, ...leaves.map((l) => l.severity)])].filter((s) => leaves.some((l) => l.severity === s))
  const severityColumns: Column[] = severities.map((sev) => ({
    label: sev,
    segments: STATUSES.map((s) => ({
      key: STATUS_LABEL[s],
      value: leaves.filter((l) => l.severity === sev && l.status === s).length,
      className: `fill-${s}`,
    })),
  }))

  // Duration histogram.
  const durations = leaves.map((l) => l.time?.duration ?? 0)
  const maxD = Math.max(0, ...durations)
  const buckets = Math.min(20, Math.max(1, leaves.length))
  const size = maxD / buckets || 1
  const durationColumns: Column[] = Array.from({ length: buckets }, (_, b) => {
    const from = b * size
    const to = (b + 1) * size
    const inBucket = leaves.filter((l) => {
      const d = l.time?.duration ?? 0
      return d >= from && (b === buckets - 1 ? d <= to : d < to)
    })
    return {
      label: formatDuration(to),
      title: `${formatDuration(from)} – ${formatDuration(to)}`,
      segments: STATUSES.map((s) => ({
        key: STATUS_LABEL[s],
        value: inBucket.filter((l) => l.status === s).length,
        className: `fill-${s}`,
      })),
    }
  })

  // Slowest tests.
  const slowest = [...leaves].sort((a, b) => (b.time?.duration ?? 0) - (a.time?.duration ?? 0)).slice(0, 10)

  const trends: { kind: 'status' | 'duration' | 'retry' | 'categories'; name: 'history' | 'duration' | 'retry' | 'categories'; title: string }[] = [
    { kind: 'status', name: 'history', title: 'Status trend' },
    { kind: 'duration', name: 'duration', title: 'Duration trend' },
    { kind: 'retry', name: 'retry', title: 'Retries trend' },
    { kind: 'categories', name: 'categories', title: 'Categories trend' },
  ]

  return (
    <div className="grid graphs">
      <Card title="Status">
        <div className="center">
          <Donut statistic={statistic} size={200} />
        </div>
        <Legend items={statusLegend.filter((_, i) => statistic[STATUSES[i] as Status])} />
      </Card>
      <Card title="Severity">
        <StackedBars columns={severityColumns} />
        <Legend items={statusLegend} />
      </Card>
      <Card title="Duration">
        <StackedBars columns={durationColumns} />
      </Card>
      <Card title="Slowest tests">
        <ol className="slowest">
          {slowest.map((l) => (
            <li key={l.uid} onClick={() => navigate('suites', l.uid)}>
              <span className={`dot bg-${l.status}`} />
              <span className="slowest-name">{l.name}</span>
              <span className="muted">{formatDuration(l.time?.duration)}</span>
            </li>
          ))}
        </ol>
      </Card>
      {trends.map((t) => {
        const items = report.trend(t.name)
        return items.length > 0 ? (
          <Card key={t.name} title={t.title}>
            {items.length > 1 ? <TrendChart items={items} kind={t.kind} /> : <Empty>Only one run in history — trends appear after multiple runs.</Empty>}
          </Card>
        ) : null
      })}
    </div>
  )
}
