import { useMemo, useState } from 'react'
import { formatDuration, formatTime } from '../lib/format'
import type { Report } from '../lib/report'
import { href } from '../lib/router'
import { Empty } from './common'

type TimelineItem = Report['timeline'][number]

interface Lane {
  group: string
  items: TimelineItem[]
}

/**
 * Gantt-style view of when each test ran. Tests are grouped as in
 * data/timeline.json (host / thread) and packed into lanes so that
 * overlapping tests never share a row.
 */
export function Timeline({ report }: { report: Report }) {
  const [minDuration, setMinDuration] = useState(0)
  const all = useMemo(() => report.timeline, [report])
  const items = useMemo(
    () => all.filter((t) => t.time?.start && t.time?.stop && (t.time.duration ?? 0) >= minDuration),
    [all, minDuration],
  )

  const { lanes, start, stop } = useMemo(() => {
    const start = Math.min(...items.map((t) => t.time.start!))
    const stop = Math.max(...items.map((t) => t.time.stop!))
    const byGroup = new Map<string, TimelineItem[]>()
    for (const t of items) byGroup.set(t.group, [...(byGroup.get(t.group) ?? []), t])
    const lanes: Lane[] = []
    for (const [group, groupItems] of byGroup) {
      const sorted = [...groupItems].sort((a, b) => a.time.start! - b.time.start!)
      const rows: { end: number; items: TimelineItem[] }[] = []
      for (const t of sorted) {
        const row = rows.find((r) => r.end <= t.time.start!)
        if (row) {
          row.items.push(t)
          row.end = t.time.stop!
        } else rows.push({ end: t.time.stop!, items: [t] })
      }
      rows.forEach((r, i) => lanes.push({ group: i === 0 ? group : '', items: r.items }))
    }
    return { lanes, start, stop }
  }, [items])

  if (!all.length) return <Empty>No timing information in this report.</Empty>
  const span = Math.max(1, stop - start)
  const maxDuration = Math.max(...all.map((t) => t.time?.duration ?? 0))
  const ticks = 6

  return (
    <div className="timeline card">
      <div className="timeline-toolbar">
        <span>
          {items.length} tests · {formatTime(start)} – {formatTime(stop)} ({formatDuration(span)})
        </span>
        <label>
          Hide tests shorter than <strong>{formatDuration(minDuration)}</strong>
          <input type="range" min={0} max={maxDuration} step={Math.max(1, Math.round(maxDuration / 100))} value={minDuration} onChange={(e) => setMinDuration(Number(e.target.value))} />
        </label>
      </div>
      <div className="timeline-body">
        <div className="timeline-axis">
          <div className="timeline-label" />
          <div className="timeline-track">
            {Array.from({ length: ticks + 1 }, (_, i) => (
              <span key={i} style={{ left: `${(i / ticks) * 100}%` }}>
                {formatDuration((span * i) / ticks)}
              </span>
            ))}
          </div>
        </div>
        {lanes.map((lane, i) => (
          <div className="timeline-row" key={i}>
            <div className="timeline-label" title={lane.group}>
              {lane.group}
            </div>
            <div className="timeline-track">
              {lane.items.map((t) => (
                <a
                  key={t.uid}
                  href={href('suites', t.uid)}
                  className={`timeline-bar bg-${t.status}`}
                  style={{
                    left: `${((t.time.start! - start) / span) * 100}%`,
                    width: `max(2px, ${((t.time.stop! - t.time.start!) / span) * 100}%)`,
                  }}
                  title={`${t.name}\n${t.status} · ${formatDuration(t.time.duration)}\n${formatTime(t.time.start)} – ${formatTime(t.time.stop)}`}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
