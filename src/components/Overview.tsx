import { formatDateTime, formatDuration } from '../lib/format'
import { nodeStatistic, type Report } from '../lib/report'
import { href } from '../lib/router'
import { STATUSES, isGroup, type TreeGroup, STATUS_LABEL } from '../lib/types'
import { Card, Donut, Empty, StatusBar, StatusCounts } from './common'
import { TrendChart } from './Charts'

function TopGroups({ tree, kind, limit = 12 }: { tree?: TreeGroup; kind: string; limit?: number }) {
  if (!tree) return <Empty>Not available in this report.</Empty>
  const groups = tree.children.filter(isGroup)
  if (!groups.length) return <Empty>No data.</Empty>
  return (
    <ul className="group-list">
      {groups.slice(0, limit).map((g) => {
        const st = nodeStatistic(g)
        return (
          <li key={g.uid}>
            <a href={href(kind)} className="group-row">
              <span className="group-name" title={g.name}>
                {g.name}
              </span>
              <StatusCounts statistic={st} />
            </a>
            <StatusBar statistic={st} height={5} />
          </li>
        )
      })}
      {groups.length > limit && <li className="muted">and {groups.length - limit} more…</li>}
    </ul>
  )
}

export function Overview({ report }: { report: Report }) {
  const { statistic, time } = report.summary
  const env = report.environment
  const executors = report.executors
  const history = report.trend('history')
  const categories = report.tree('categories')

  return (
    <div className="overview">
      <Card className="summary-card">
        <div className="summary">
          <Donut statistic={statistic} />
          <div className="summary-text">
            <h1>{report.name}</h1>
            <p className="muted">
              {formatDateTime(time.start)}
              {time.stop ? ` — ${formatDateTime(time.stop)}` : ''}
            </p>
            <div className="summary-total">
              <strong>{statistic.total}</strong> test cases · {formatDuration(time.duration)}
            </div>
            <div className="summary-stats">
              {STATUSES.map((s) => (
                <a key={s} href={href('suites')} className={`stat stat-${s}`}>
                  <span className="stat-value">{statistic[s] ?? 0}</span>
                  <span className="stat-label">{STATUS_LABEL[s]}</span>
                </a>
              ))}
            </div>
          </div>
        </div>
      </Card>

      <div className="grid">
        <Card title="Suites">
          <TopGroups tree={report.tree('suites')} kind="suites" />
        </Card>

        <Card title="Features by stories">
          <TopGroups tree={report.tree('behaviors')} kind="behaviors" />
        </Card>

        <Card title="Categories">
          {categories && categories.children.length ? (
            <TopGroups tree={categories} kind="categories" />
          ) : (
            <Empty>No failures were categorised.</Empty>
          )}
        </Card>

        {history.length > 1 && (
          <Card title="Trend">
            <TrendChart items={history} kind="status" />
          </Card>
        )}

        <Card title="Environment">
          {env.length ? (
            <table className="kv">
              <tbody>
                {env.map((e) => (
                  <tr key={e.name}>
                    <th>{e.name}</th>
                    <td>{e.values.join(', ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <Empty>No environment information.</Empty>
          )}
        </Card>

        <Card title="Executors">
          {executors.length ? (
            <ul className="executors">
              {executors.map((e, i) => (
                <li key={i}>
                  <strong>{e.name || e.type || 'Executor'}</strong>
                  {e.buildName && (
                    <div>
                      {e.buildUrl ? (
                        <a href={e.buildUrl} target="_blank" rel="noreferrer">
                          {e.buildName}
                        </a>
                      ) : (
                        e.buildName
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <Empty>No executor information.</Empty>
          )}
        </Card>
      </div>
    </div>
  )
}
