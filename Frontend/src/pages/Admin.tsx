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
  if (code >= 500) return 'bg-red-100 text-red-700'
  if (code >= 400) return 'bg-yellow-100 text-yellow-700'
  return 'bg-green-100 text-green-700'
}

interface StatCardProps {
  label: string
  value: string | number
  sub?: string
  highlight?: boolean
}

function StatCard({ label, value, sub, highlight }: StatCardProps) {
  return (
    <div className={`rounded-xl border p-5 ${highlight ? 'border-red-200 bg-red-50' : 'border-gray-200 bg-white'}`}>
      <p className="text-xs font-medium uppercase tracking-wide text-gray-400">{label}</p>
      <p className={`mt-1 text-3xl font-bold ${highlight ? 'text-red-600' : 'text-gray-900'}`}>
        {value}
      </p>
      {sub && <p className="mt-1 text-xs text-gray-400">{sub}</p>}
    </div>
  )
}

function StatusCodeBreakdown({ codes }: { codes: Record<string, number> }) {
  const sorted = Object.entries(codes).sort((a, b) => Number(a[0]) - Number(b[0]))
  if (sorted.length === 0) return <p className="text-sm text-gray-400">No data yet</p>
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
          <h1 className="text-2xl font-bold text-gray-900">Monitor</h1>
          <p className="mt-0.5 text-sm text-gray-400">
            Last updated: {lastUpdated} · auto-refresh every 30s
          </p>
        </div>
        <button
          onClick={() => refetch()}
          disabled={isFetching}
          className="inline-flex items-center gap-2 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-600 shadow-sm hover:bg-gray-50 disabled:opacity-50"
        >
          {isFetching ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>

      {isLoading && (
        <p className="text-sm text-gray-400">Loading metrics…</p>
      )}

      {isError && (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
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
          <div className="rounded-xl border border-gray-200 bg-white p-5">
            <h2 className="mb-3 font-semibold text-gray-900">Status Codes</h2>
            <StatusCodeBreakdown codes={data.status_codes} />
          </div>

          {/* Endpoint table */}
          <div className="rounded-xl border border-gray-200 bg-white p-5">
            <h2 className="mb-3 font-semibold text-gray-900">Endpoints</h2>
            {data.endpoints.length === 0 ? (
              <p className="text-sm text-gray-400">No requests recorded yet</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-gray-100 text-xs uppercase tracking-wide text-gray-400">
                      <th className="pb-2 pr-4 font-medium">Endpoint</th>
                      <th className="pb-2 pr-4 font-medium text-right">Requests</th>
                      <th className="pb-2 pr-4 font-medium text-right">Errors</th>
                      <th className="pb-2 font-medium text-right">Avg Time</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.endpoints.map((ep) => (
                      <tr key={ep.endpoint} className="border-b border-gray-50 last:border-0">
                        <td className="py-2 pr-4 font-mono text-gray-700">{ep.endpoint}</td>
                        <td className="py-2 pr-4 text-right text-gray-900">{ep.request_count}</td>
                        <td className="py-2 pr-4 text-right">
                          {ep.error_count > 0 ? (
                            <span className="font-medium text-red-600">{ep.error_count}</span>
                          ) : (
                            <span className="text-gray-400">0</span>
                          )}
                        </td>
                        <td className="py-2 text-right text-gray-600">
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
          <div className="rounded-xl border border-gray-200 bg-white p-5">
            <h2 className="mb-3 font-semibold text-gray-900">
              Recent Errors{' '}
              <span className="ml-1 text-sm font-normal text-gray-400">(last 50)</span>
            </h2>
            {data.recent_errors.length === 0 ? (
              <p className="text-sm text-gray-400">No errors recorded</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-gray-100 text-xs uppercase tracking-wide text-gray-400">
                      <th className="pb-2 pr-4 font-medium">Time</th>
                      <th className="pb-2 pr-4 font-medium">Method</th>
                      <th className="pb-2 pr-4 font-medium">Path</th>
                      <th className="pb-2 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...data.recent_errors].reverse().map((err, i) => (
                      <tr key={i} className="border-b border-gray-50 last:border-0">
                        <td className="py-2 pr-4 font-mono text-xs text-gray-500">
                          {new Date(err.timestamp).toLocaleTimeString()}
                        </td>
                        <td className="py-2 pr-4 font-mono text-gray-700">{err.method}</td>
                        <td className="py-2 pr-4 font-mono text-gray-700">{err.path}</td>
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
