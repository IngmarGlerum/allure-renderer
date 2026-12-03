import type { ReportFs } from './reportFs'
import {
  isGroup,
  type EnvironmentItem,
  type Executor,
  type SeverityItem,
  type Statistic,
  type Status,
  type Summary,
  type TestCase,
  type TreeGroup,
  type TreeLeaf,
  type TreeNode,
  type TrendItem,
} from './types'

export type TreeKind = 'suites' | 'behaviors' | 'packages' | 'categories'

export const TREE_KINDS: { kind: TreeKind; label: string }[] = [
  { kind: 'suites', label: 'Suites' },
  { kind: 'behaviors', label: 'Behaviors' },
  { kind: 'packages', label: 'Packages' },
  { kind: 'categories', label: 'Categories' },
]

const emptyStatistic = (): Statistic => ({ failed: 0, broken: 0, skipped: 0, passed: 0, unknown: 0, total: 0 })

/**
 * High level, read-only view on a generated Allure 2 report.
 * All data is read lazily from the in-memory file system.
 */
export class Report {
  readonly fs: ReportFs
  readonly summary: Summary
  readonly leaves = new Map<string, TreeLeaf>()

  constructor(fs: ReportFs) {
    this.fs = fs
    const trees = TREE_KINDS.map((t) => this.tree(t.kind))
    for (const tree of trees) if (tree) collectLeaves(tree, this.leaves)
    this.summary = fs.json<Summary>('widgets/summary.json') ?? this.computeSummary()
  }

  get name(): string {
    return this.summary.reportName || 'Allure Report'
  }

  tree(kind: TreeKind): TreeGroup | undefined {
    return this.fs.json<TreeGroup>(`data/${kind}.json`)
  }

  testCase(uid: string): TestCase | undefined {
    return this.fs.json<TestCase>(`data/test-cases/${uid}.json`)
  }

  hasTestCase(uid: string): boolean {
    return this.fs.has(`data/test-cases/${uid}.json`)
  }

  attachmentUrl(source: string, type?: string): string | undefined {
    return this.fs.blobUrl(`data/attachments/${source}`, type)
  }

  attachmentText(source: string): string | undefined {
    return this.fs.text(`data/attachments/${source}`)
  }

  hasAttachment(source: string): boolean {
    return this.fs.has(`data/attachments/${source}`)
  }

  get environment(): EnvironmentItem[] {
    return this.fs.json<EnvironmentItem[]>('widgets/environment.json') ?? []
  }

  get executors(): Executor[] {
    return this.fs.json<Executor[]>('widgets/executors.json') ?? []
  }

  trend(name: 'history' | 'duration' | 'retry' | 'categories'): TrendItem[] {
    return (
      this.fs.json<TrendItem[]>(`widgets/${name}-trend.json`) ??
      this.fs.json<TrendItem[]>(`history/${name}-trend.json`) ??
      []
    )
  }

  get severity(): SeverityItem[] {
    return this.fs.json<SeverityItem[]>('widgets/severity.json') ?? []
  }

  /** All tests with time information, flattened from data/timeline.json. */
  get timeline(): (TreeLeaf & { group: string })[] {
    const root = this.fs.json<TreeGroup>('data/timeline.json')
    if (!root) return [...this.leaves.values()].map((l) => ({ ...l, group: '' }))
    const out: (TreeLeaf & { group: string })[] = []
    const walk = (node: TreeNode, path: string[]) => {
      if (isGroup(node)) node.children.forEach((c) => walk(c, node === root ? path : [...path, node.name]))
      else out.push({ ...node, group: path.join(' / ') })
    }
    walk(root, [])
    return out
  }

  private computeSummary(): Summary {
    const statistic = emptyStatistic()
    let start = Infinity
    let stop = -Infinity
    for (const leaf of this.leaves.values()) {
      statistic[leaf.status] = (statistic[leaf.status] ?? 0) + 1
      statistic.total++
      if (leaf.time?.start) start = Math.min(start, leaf.time.start)
      if (leaf.time?.stop) stop = Math.max(stop, leaf.time.stop)
    }
    const time = isFinite(start) && isFinite(stop) ? { start, stop, duration: stop - start } : {}
    return { statistic, time }
  }
}

function collectLeaves(node: TreeNode, into: Map<string, TreeLeaf>) {
  if (isGroup(node)) node.children.forEach((c) => collectLeaves(c, into))
  else if (!into.has(node.uid)) into.set(node.uid, node)
}

/** Status counts of all leaves below a node. */
export function nodeStatistic(node: TreeNode): Statistic {
  const s = emptyStatistic()
  const walk = (n: TreeNode) => {
    if (isGroup(n)) n.children.forEach(walk)
    else {
      s[n.status] = (s[n.status] ?? 0) + 1
      s.total++
    }
  }
  walk(node)
  return s
}

export interface TreeFilter {
  statuses: Set<Status>
  query: string
}

/** Returns a pruned copy of the tree containing only matching leaves. */
export function filterTree(node: TreeGroup, filter: TreeFilter): TreeGroup {
  const q = filter.query.trim().toLowerCase()
  const matches = (leaf: TreeLeaf, path: string) =>
    filter.statuses.has(leaf.status) &&
    (!q ||
      leaf.name.toLowerCase().includes(q) ||
      path.includes(q) ||
      leaf.parameters?.some((p) => String(p).toLowerCase().includes(q)) ||
      leaf.tags?.some((t) => t.toLowerCase().includes(q)))

  const walk = (g: TreeGroup, path: string): TreeGroup => {
    const children: TreeNode[] = []
    for (const c of g.children) {
      if (isGroup(c)) {
        const f = walk(c, `${path} ${c.name.toLowerCase()}`)
        if (f.children.length) children.push(f)
      } else if (matches(c, path)) children.push(c)
    }
    return { ...g, children }
  }
  return walk(node, '')
}

export type SortKey = 'order' | 'name' | 'duration' | 'status'

const STATUS_ORDER: Record<string, number> = { failed: 0, broken: 1, unknown: 2, skipped: 3, passed: 4 }

export function sortTree(node: TreeGroup, key: SortKey, asc: boolean): TreeGroup {
  if (key === 'order') return node
  const dir = asc ? 1 : -1
  const duration = (n: TreeNode): number =>
    isGroup(n) ? n.children.reduce((a, c) => a + duration(c), 0) : (n.time?.duration ?? 0)
  const worst = (n: TreeNode): number =>
    isGroup(n) ? Math.min(...n.children.map(worst), 9) : (STATUS_ORDER[n.status] ?? 9)
  const cmp = (a: TreeNode, b: TreeNode) => {
    switch (key) {
      case 'name':
        return a.name.localeCompare(b.name, undefined, { numeric: true }) * dir
      case 'duration':
        return (duration(a) - duration(b)) * dir
      case 'status':
        return (worst(a) - worst(b)) * dir
    }
  }
  const walk = (g: TreeGroup): TreeGroup => ({
    ...g,
    children: g.children.map((c) => (isGroup(c) ? walk(c) : c)).sort(cmp),
  })
  return walk(node)
}
