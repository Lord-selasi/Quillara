export interface EndpointStat {
  endpoint: string
  request_count: number
  error_count: number
  avg_response_time_ms: number
}

export interface RecentError {
  timestamp: string
  method: string
  path: string
  status_code: number
}

export interface MetricsSnapshot {
  uptime_seconds: number
  total_requests: number
  error_rate: number
  status_codes: Record<string, number>
  endpoints: EndpointStat[]
  recent_errors: RecentError[]
  rate_limit_hits: number
}
