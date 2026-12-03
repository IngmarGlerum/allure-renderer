import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { formatDuration } from '../lib/format'
import { filterTree, nodeStatistic, sortTree, type Report, type SortKey, type TreeKind } from '../lib/report'
import { href } from '../lib/router'
import { STATUSES, isGroup, type Status, type TreeGroup, type TreeNode, STATUS_LABEL } from '../lib/types'
import { Chevron, Empty, StatusCounts, StatusIcon } from './common'
import { TestCaseView } from './TestCaseView'

const STORAGE_KEY = 'allure-renderer:statuses'

function initialStatuses(): Set<Status> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) return new Set(JSON.parse(raw) as Status[])
  } catch {
    /* ignore */
  }
  return new Set(STATUSES)
}

/** uids of the groups on the path to the given leaf. */
function pathTo(node: TreeGroup, uid: string): string[] | undefined {
  for (const c of node.children) {
    if (isGroup(c)) {
      const p = pathTo(c, uid)
      if (p) return [c.uid, ...p]
    } else if (c.uid === uid) return []
  }
  return undefined
}

function allGroupUids(node: TreeGroup, out: string[] = []): string[] {
  for (const c of node.children)
    if (isGroup(c)) {
      out.push(c.uid)
      allGroupUids(c, out)
    }
  return out
}

interface NodeProps {
  node: TreeNode
  kind: TreeKind
  depth: number
  expanded: Set<string>
  toggle: (uid: string) => void
  selected?: string
}

const TreeNodeView = memo(function TreeNodeView({ node, kind, depth, expanded, toggle, selected }: NodeProps) {
  const pad = { paddingLeft: 8 + depth * 16 }
  if (!isGroup(node)) {
    const active = node.uid === selected
    return (
      <a
        href={href(kind, node.uid)}
        className={`tree-leaf ${active ? 'active' : ''}`}
        style={pad}
        data-uid={node.uid}
      >
        <StatusIcon status={node.status} size={14} />
        <span className="tree-name">
          {node.name}
          {node.parameters && node.parameters.length > 0 && <span className="tree-params"> [{node.parameters.join(', ')}]</span>}
        </span>
        {node.flaky && <span className="badge flaky" title="Flaky">flaky</span>}
        {node.retriesCount ? <span className="badge" title="Retries">↻{node.retriesCount}</span> : null}
        <span className="tree-duration">{formatDuration(node.time?.duration)}</span>
      </a>
    )
  }
  const open = expanded.has(node.uid)
  const st = nodeStatistic(node)
  return (
    <div className="tree-group">
      <button className="tree-group-header" style={pad} onClick={() => toggle(node.uid)} aria-expanded={open}>
        <Chevron open={open} />
        <span className="tree-name">{node.name}</span>
        <StatusCounts statistic={st} />
      </button>
      {open &&
        node.children.map((c) => (
          <TreeNodeView
            key={c.uid + (isGroup(c) ? 'g' : 'l')}
            node={c}
            kind={kind}
            depth={depth + 1}
            expanded={expanded}
            toggle={toggle}
            selected={selected}
          />
        ))}
    </div>
  )
})

export function TreePage({ report, kind, selected }: { report: Report; kind: TreeKind; selected?: string }) {
  const tree = report.tree(kind)
  const [statuses, setStatuses] = useState<Set<Status>>(initialStatuses)
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<SortKey>('order')
  const [asc, setAsc] = useState(true)
  // Small reports start fully expanded; large ones only show the first level.
  const [expanded, setExpanded] = useState<Set<string>>(() =>
    !tree ? new Set() : report.leaves.size <= 200 ? new Set(allGroupUids(tree)) : new Set(tree.children.filter(isGroup).map((g) => g.uid)),
  )
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify([...statuses]))
    } catch {
      /* ignore */
    }
  }, [statuses])

  const visible = useMemo(() => {
    if (!tree) return undefined
    return sortTree(filterTree(tree, { statuses, query }), sort, asc)
  }, [tree, statuses, query, sort, asc])

  // Reveal the selected test (e.g. when arriving through a deep link).
  // Adjusting state during render when a prop changes, as recommended by React.
  const [revealed, setRevealed] = useState<string>()
  if (selected !== revealed) {
    setRevealed(selected)
    const path = selected && tree ? pathTo(tree, selected) : undefined
    if (path?.length && !path.every((u) => expanded.has(u))) setExpanded(new Set([...expanded, ...path]))
  }

  // Expand everything while searching.
  const effectiveExpanded = useMemo(() => {
    if (!visible || !query.trim()) return expanded
    return new Set([...expanded, ...allGroupUids(visible)])
  }, [expanded, visible, query])

  useEffect(() => {
    if (!selected) return
    const el = listRef.current?.querySelector(`[data-uid="${CSS.escape(selected)}"]`)
    el?.scrollIntoView({ block: 'nearest' })
  }, [selected])

  if (!tree || !visible) return <Empty>This report does not contain {kind} data.</Empty>

  const toggle = (uid: string) =>
    setExpanded((prev) => {
      const next = new Set(prev)
      if (effectiveExpanded.has(uid)) next.delete(uid)
      else next.add(uid)
      return next
    })

  const total = nodeStatistic(tree)
  const shown = nodeStatistic(visible)
  const toggleStatus = (s: Status) =>
    setStatuses((prev) => {
      const next = new Set(prev)
      if (next.has(s)) next.delete(s)
      else next.add(s)
      return next
    })

  return (
    <div className={`split ${selected ? 'has-selection' : ''}`}>
      <div className="split-left">
        <div className="tree-toolbar">
          <input
            type="search"
            placeholder="Filter by name, parameter or tag…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="search"
          />
          <div className="toolbar-row">
            <div className="status-toggles">
              {STATUSES.filter((s) => total[s]).map((s) => (
                <button
                  key={s}
                  className={`status-toggle ${statuses.has(s) ? `bg-${s} on` : ''}`}
                  onClick={() => toggleStatus(s)}
                  title={`${statuses.has(s) ? 'Hide' : 'Show'} ${STATUS_LABEL[s].toLowerCase()} tests`}
                >
                  {total[s]}
                </button>
              ))}
            </div>
            <div className="toolbar-actions">
              <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)} title="Sort">
                <option value="order">Report order</option>
                <option value="name">Name</option>
                <option value="duration">Duration</option>
                <option value="status">Status</option>
              </select>
              {sort !== 'order' && (
                <button className="icon-btn" onClick={() => setAsc(!asc)} title={asc ? 'Ascending' : 'Descending'}>
                  {asc ? '↑' : '↓'}
                </button>
              )}
              <button className="icon-btn" title="Expand all" onClick={() => setExpanded(new Set(allGroupUids(tree)))}>
                ⊞
              </button>
              <button className="icon-btn" title="Collapse all" onClick={() => setExpanded(new Set())}>
                ⊟
              </button>
            </div>
          </div>
          <div className="muted small">
            Showing {shown.total} of {total.total} tests
          </div>
        </div>
        <div className="tree" ref={listRef}>
          {visible.children.length === 0 ? (
            <Empty>No tests match the current filter.</Empty>
          ) : (
            visible.children.map((c) => (
                <TreeNodeView
                  key={c.uid + (isGroup(c) ? 'g' : 'l')}
                  node={c}
                  kind={kind}
                  depth={0}
                  expanded={effectiveExpanded}
                  toggle={toggle}
                  selected={selected}
                />
              ))
          )}
        </div>
      </div>
      <div className="split-right">
        {selected ? (
          <TestCaseView key={selected} report={report} uid={selected} backHref={href(kind)} />
        ) : (
          <Empty>Select a test case on the left to see its details.</Empty>
        )}
      </div>
    </div>
  )
}
