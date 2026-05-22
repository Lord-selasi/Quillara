import { useQuery } from '@tanstack/react-query'
import { adminApi } from '@/api/admin'
import type { MetricsSnapshot } from '@/types/admin'

function formatUptime(seconds: number): string {
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = Math.floor(seconds % 60)
  if (h > 0) return `${h}h ${m}m`
  if (m > 0) return `${m}m ${s}s`
  return `${s}s`
}

function statusBadge(code: number): string {
  if (code >= 500) return 'bg-red-900/30 text-red-400 border border-red-800/50'
  if (code >= 400) return 'bg-yellow-900/30 text-yellow-400 border border-yellow-800/50'
  return 'bg-emerald-900/30 text-emerald-400 border border-emerald-800/50'
}

interface StatCardProps {
  label: string
  value: string | number
  sub?: string
  highlight?: boolean
}

function StatCard({ label, value, sub, highlight }: StatCardProps) {
  return (
    <div className={`rounded-xl border p-5 ${highlight ? 'border-red-800/60 bg-red-900/20' : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900'}`}>
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
      <p className={`mt-1 text-3xl font-bold ${highlight ? 'text-red-400' : 'text-slate-800 dark:text-slate-100'}`}>
        {value}
      </p>
      {sub && <p className="mt-1 text-xs text-slate-500">{sub}</p>}
    </div>
  )
}

function StatusCodeBreakdown({ codes }: { codes: Record<string, number> }) {
  const sorted = Object.entries(codes).sort((a, b) => Number(a[0]) - Number(b[0]))
  if (sorted.length === 0) return <p className="text-sm text-slate-500">No data yet</p>
  return (
    <div className="flex flex-wrap gap-2">
      {sorted.map(([code, count]) => (
        <span
          key={code}
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-medium ${statusBadge(Number(code))}`}
        >
          {code}
          <span className="font-bold">{count}</span>
        </span>
      ))}
    </div>
  )
}

export default function Admin() {
  const { data, isLoading, isError, dataUpdatedAt, refetch, isFetching } =
    useQuery<MetricsSnapshot>({
      queryKey: ['admin-metrics'],
      queryFn: adminApi.getMetrics,
      refetchInterval: 30_000,
    })

  const lastUpdated = dataUpdatedAt
    ? new Date(dataUpdatedAt).toLocaleTimeString()
    : '—'

  return (
    <div>
      {/* Header */}
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-800 dark:text-slate-100">Monitor</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Last updated: {lastUpdated} · auto-refresh every 30s
          </p>
        </div>
        <button
          onClick={() => refetch()}
          disabled={isFetching}
          className="inline-flex items-center gap-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 px-3 py-1.5 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-50 transition"
        >
          {isFetching ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>

      {isLoading && (
        <p className="text-sm text-slate-500">Loading metrics…</p>
      )}

      {isError && (
        <div className="rounded-md border border-red-800/60 bg-red-900/20 px-4 py-3 text-sm text-red-400">
          Failed to load metrics.
        </div>
      )}

      {data && (
        <div className="space-y-6">
          {/* Stat cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Total Requests"
              value={data.total_requests.toLocaleString()}
            />
            <StatCard
              label="Error Rate"
              value={`${data.error_rate}%`}
              highlight={data.error_rate > 5}
            />
            <StatCard
              label="Uptime"
              value={formatUptime(data.uptime_seconds)}
            />
            <StatCard
              label="Rate Limit Hits"
              value={data.rate_limit_hits}
              highlight={data.rate_limit_hits > 0}
            />
          </div>

          {/* Status codes */}
          <div className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-5">
            <h2 className="mb-3 font-semibold text-slate-800 dark:text-slate-100">Status Codes</h2>
            <StatusCodeBreakdown codes={data.status_codes} />
          </div>

          {/* Endpoint table */}
          <div className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-5">
            <h2 className="mb-3 font-semibold text-slate-800 dark:text-slate-100">Endpoints</h2>
            {data.endpoints.length === 0 ? (
              <p className="text-sm text-slate-500">No requests recorded yet</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-xs uppercase tracking-wide text-slate-500">
                      <th className="pb-2 pr-4 font-medium">Endpoint</th>
                      <th className="pb-2 pr-4 font-medium text-right">Requests</th>
                      <th className="pb-2 pr-4 font-medium text-right">Errors</th>
                      <th className="pb-2 font-medium text-right">Avg Time</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.endpoints.map((ep) => (
                      <tr key={ep.endpoint} className="border-b border-slate-200 dark:border-slate-800 last:border-0">
                        <td className="py-2 pr-4 font-mono text-slate-500 dark:text-slate-400">{ep.endpoint}</td>
                        <td className="py-2 pr-4 text-right text-slate-700 dark:text-slate-200">{ep.request_count}</td>
                        <td className="py-2 pr-4 text-right">
                          {ep.error_count > 0 ? (
                            <span className="font-medium text-red-400">{ep.error_count}</span>
                          ) : (
                            <span className="text-slate-400 dark:text-slate-600">0</span>
                          )}
                        </td>
                        <td className="py-2 text-right text-slate-500 dark:text-slate-400">
                          {ep.avg_response_time_ms}ms
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Recent errors */}
          <div className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-5">
            <h2 className="mb-3 font-semibold text-slate-800 dark:text-slate-100">
              Recent Errors{' '}
              <span className="ml-1 text-sm font-normal text-slate-500">(last 50)</span>
            </h2>
            {data.recent_errors.length === 0 ? (
              <p className="text-sm text-slate-500">No errors recorded</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-xs uppercase tracking-wide text-slate-500">
                      <th className="pb-2 pr-4 font-medium">Time</th>
                      <th className="pb-2 pr-4 font-medium">Method</th>
                      <th className="pb-2 pr-4 font-medium">Path</th>
                      <th className="pb-2 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...data.recent_errors].reverse().map((err, i) => (
                      <tr key={i} className="border-b border-slate-200 dark:border-slate-800 last:border-0">
                        <td className="py-2 pr-4 font-mono text-xs text-slate-500">
                          {new Date(err.timestamp).toLocaleTimeString()}
                        </td>
                        <td className="py-2 pr-4 font-mono text-slate-500 dark:text-slate-400">{err.method}</td>
                        <td className="py-2 pr-4 font-mono text-slate-500 dark:text-slate-400">{err.path}</td>
                        <td className="py-2">
                          <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${statusBadge(err.status_code)}`}>
                            {err.status_code}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
