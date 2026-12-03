// Types describing the JSON files produced by an Allure 2 report
// (`allure generate`), i.e. the `data/`, `widgets/` and `history/` folders.

export type Status = 'failed' | 'broken' | 'passed' | 'skipped' | 'unknown'

export const STATUSES: Status[] = ['failed', 'broken', 'passed', 'skipped', 'unknown']

export const STATUS_LABEL: Record<Status, string> = {
  failed: 'Failed',
  broken: 'Broken',
  passed: 'Passed',
  skipped: 'Skipped',
  unknown: 'Unknown',
}

export interface Time {
  start?: number
  stop?: number
  duration?: number
}

export interface Statistic {
  failed: number
  broken: number
  skipped: number
  passed: number
  unknown: number
  total: number
}

export interface Summary {
  reportName?: string
  testRuns?: unknown[]
  statistic: Statistic
  time: Time & { minDuration?: number; maxDuration?: number; sumDuration?: number }
}

export interface EnvironmentItem {
  name: string
  values: string[]
}

export interface Executor {
  name?: string
  type?: string
  url?: string
  buildOrder?: number
  buildName?: string
  buildUrl?: string
  reportName?: string
  reportUrl?: string
}

export interface TreeLeaf {
  name: string
  uid: string
  parentUid?: string
  status: Status
  time: Time
  flaky?: boolean
  newFailed?: boolean
  newBroken?: boolean
  newPassed?: boolean
  retriesCount?: number
  retriesStatusChange?: boolean
  parameters?: string[]
  tags?: string[]
}

export interface TreeGroup {
  name: string
  uid: string
  children: TreeNode[]
}

export type TreeNode = TreeGroup | TreeLeaf

export const isGroup = (n: TreeNode): n is TreeGroup =>
  Array.isArray((n as TreeGroup).children)

export interface Parameter {
  name: string
  value: string
}

export interface Label {
  name: string
  value: string
}

export interface Link {
  name?: string
  url: string
  type?: string
}

export interface Attachment {
  uid: string
  name: string
  source: string
  type?: string
  size?: number
}

export interface Step {
  name: string
  time?: Time
  status?: Status
  statusMessage?: string
  statusTrace?: string
  steps?: Step[]
  attachments?: Attachment[]
  parameters?: Parameter[]
  shouldDisplayMessage?: boolean
  attachmentStep?: boolean
}

export interface StageResult extends Step {
  // A before/after fixture or the test body.
}

export interface HistoryItem {
  uid: string
  reportUrl?: string
  status: Status
  statusDetails?: string
  time?: Time
}

export interface RetryItem {
  uid: string
  status: Status
  statusDetails?: string
  time?: Time
}

export interface TestCase {
  uid: string
  name: string
  fullName?: string
  historyId?: string
  time: Time
  description?: string
  descriptionHtml?: string
  status: Status
  statusMessage?: string
  statusTrace?: string
  flaky?: boolean
  newFailed?: boolean
  newBroken?: boolean
  newPassed?: boolean
  retriesCount?: number
  retriesStatusChange?: boolean
  beforeStages?: StageResult[]
  testStage?: StageResult
  afterStages?: StageResult[]
  labels?: Label[]
  parameters?: Parameter[]
  links?: Link[]
  hidden?: boolean
  retry?: boolean
  extra?: {
    severity?: string
    owner?: string
    retries?: RetryItem[]
    categories?: { name: string }[]
    tags?: string[]
    history?: {
      statistic?: Statistic
      items?: HistoryItem[]
    }
  }
}

export interface TrendItem {
  buildOrder?: number
  reportUrl?: string
  reportName?: string
  data: Record<string, number>
}

export interface SeverityItem {
  uid: string
  name: string
  time: Time
  status: Status
  severity: string
}
