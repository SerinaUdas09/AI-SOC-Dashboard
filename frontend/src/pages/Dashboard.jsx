import { useState, useEffect, useCallback } from 'react'
import {
  AlertTriangle,
  Shield,
  Activity,
  Users,
  Network,
  FileText,
  TrendingUp,
  TrendingDown,
  RefreshCw,
  Loader2,
  ChevronDown,
  ChevronUp
} from 'lucide-react'
import {
  LineChart,
  Line,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  RadialBarChart,
  RadialBar
} from 'recharts'
import { dashboardApi, alertsApi, incidentsApi } from '../utils/api'
import { clsx } from 'clsx'

const SEVERITY_COLORS = {
  critical: '#dc2626',
  high: '#ea580c',
  medium: '#d97706',
  low: '#65a30d',
  info: '#3b82f6',
}

const STAT_CARDS = [
  { key: 'total_events_24h', label: 'Total Events (24h)', icon: Activity, color: 'text-cyber-400', bg: 'bg-cyber-600/20' },
  { key: 'total_alerts_24h', label: 'Total Alerts (24h)', icon: AlertTriangle, color: 'text-alert-high', bg: 'bg-alert-high/20' },
  { key: 'critical_alerts_24h', label: 'Critical Alerts', icon: Shield, color: 'text-alert-critical', bg: 'bg-alert-critical/20' },
  { key: 'high_alerts_24h', label: 'High Alerts', icon: AlertTriangle, color: 'text-alert-high', bg: 'bg-alert-high/20' },
  { key: 'unique_source_ips_24h', label: 'Unique Source IPs', icon: Network, color: 'text-cyber-400', bg: 'bg-cyber-600/20' },
  { key: 'failed_logins_24h', label: 'Failed Logins', icon: Users, color: 'text-alert-medium', bg: 'bg-alert-medium/20' },
]

export default function Dashboard() {
  const [stats, setStats] = useState(null)
  const [eventsByHour, setEventsByHour] = useState([])
  const [eventsByType, setEventsByType] = useState([])
  const [alertsBySeverity, setAlertsBySeverity] = useState([])
  const [topSourceIps, setTopSourceIps] = useState([])
  const [topAlertRules, setTopAlertRules] = useState([])
  const [alertTimeline, setAlertTimeline] = useState([])
  const [recentAlerts, setRecentAlerts] = useState([])
  const [openIncidents, setOpenIncidents] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [timeRange, setTimeRange] = useState(168)
  const [refreshing, setRefreshing] = useState(false)

  const fetchData = useCallback(async () => {
    try {
      setError(null)
      const [
        statsData,
        eventsHourData,
        eventsTypeData,
        alertsSeverityData,
        topIpsData,
        topRulesData,
        timelineData,
        recentAlertsData,
        openIncidentsData,
      ] = await Promise.all([
        dashboardApi.getStats(timeRange),
        dashboardApi.getEventsByHour(timeRange),
        dashboardApi.getEventsByType(timeRange),
        dashboardApi.getAlertsBySeverity(timeRange),
        dashboardApi.getTopSourceIps(timeRange, 10),
        dashboardApi.getTopAlertRules(timeRange, 10),
        dashboardApi.getAlertTimeline(timeRange),
        dashboardApi.getRecentAlerts(10),
        dashboardApi.getOpenIncidents(10),
      ])

      setStats(statsData)
      setEventsByHour(eventsHourData)
      setEventsByType(eventsTypeData)
      setAlertsBySeverity(alertsSeverityData)
      setTopSourceIps(topIpsData)
      setTopAlertRules(topRulesData)
      setAlertTimeline(timelineData)
      setRecentAlerts(recentAlertsData)
      setOpenIncidents(openIncidentsData)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [timeRange])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  const handleRefresh = () => {
    setRefreshing(true)
    fetchData()
  }

  const formatNumber = (num) => {
    if (num >= 1000000) return (num / 1000000).toFixed(1) + 'M'
    if (num >= 1000) return (num / 1000).toFixed(1) + 'K'
    return num.toString()
  }

  if (loading && !stats) {
    return (
      <div className="flex items-center justify-center h-[60vh]">
        <div className="text-center">
          <Loader2 className="spinner mx-auto mb-4" />
          <p className="text-dark-500">Loading dashboard...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-dark-100">Security Operations Dashboard</h1>
          <p className="text-dark-500 mt-1">Real-time monitoring and threat detection overview</p>
        </div>
        <div className="flex items-center gap-3">
          <select
            value={timeRange}
            onChange={(e) => setTimeRange(Number(e.target.value))}
            className="input-field text-sm py-2 px-3 min-w-[180px]"
            aria-label="Time range"
          >
            <option value={1}>Last Hour</option>
            <option value={6}>Last 6 Hours</option>
            <option value={24}>Last 24 Hours</option>
            <option value={168}>Last 7 Days</option>
          </select>
          <button
            onClick={handleRefresh}
            disabled={refreshing}
            className="btn-secondary flex items-center gap-2"
          >
            <RefreshCw className={clsx('w-4 h-4', refreshing && 'animate-spin')} />
            Refresh
          </button>
        </div>
      </div>

      {/* Error Banner */}
      {error && (
        <div className="bg-alert-critical/10 border border-alert-critical/30 text-alert-critical rounded-lg p-4 flex items-center justify-between">
          <span>Error loading data: {error}</span>
          <button onClick={handleRefresh} className="btn-secondary text-sm">Retry</button>
        </div>
      )}

      {/* Stat Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        {STAT_CARDS.map((stat) => {
          const Icon = stat.icon
          const value = stats?.[stat.key] ?? 0
          return (
            <div key={stat.key} className="stat-card card-hover">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-sm font-medium text-dark-400">{stat.label}</p>
                  <p className="text-2xl md:text-3xl font-bold text-dark-100 mt-1 tabular-nums">{formatNumber(value)}</p>
                </div>
                <div className={clsx('p-3 rounded-xl', stat.bg, stat.color)}>
                  <Icon className="w-6 h-6" />
                </div>
              </div>
            </div>
          )
        })}
      </div>

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Events Over Time */}
        <div className="chart-container">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-dark-100">Events Over Time</h3>
            <span className="text-xs text-dark-500">Last {timeRange} hours</span>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={eventsByHour} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorEvents" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#22c55e" stopOpacity={0.3}/>
                    <stop offset="95%" stopColor="#22c55e" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} />
                <XAxis
                  dataKey="hour"
                  stroke="#64748b"
                  fontSize={11}
                  tickFormatter={(value) => new Date(value).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false })}
                  interval="preserveStartEnd"
                />
                <YAxis
                  stroke="#64748b"
                  fontSize={11}
                  tickFormatter={(value) => value >= 1000 ? (value/1000).toFixed(1)+'k' : value}
                />
                <Tooltip
                  contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #334155', borderRadius: '8px' }}
                  labelFormatter={(value) => new Date(value).toLocaleString()}
                  formatter={(value) => [value.toLocaleString(), 'Events']}
                />
                <Area
                  type="monotone"
                  dataKey="count"
                  stroke="#22c55e"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#colorEvents)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Events by Type */}
        <div className="chart-container">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-dark-100">Events by Type</h3>
            <span className="text-xs text-dark-500">Distribution</span>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={eventsByType}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={100}
                  paddingAngle={2}
                  dataKey="count"
                  nameKey="type"
                  label={({ type, count, percent }) => `${type}: ${count} (${(percent * 100).toFixed(1)}%)`}
                  labelLine={false}
                >
                  {eventsByType.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={Object.values(SEVERITY_COLORS)[index % Object.values(SEVERITY_COLORS).length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #334155', borderRadius: '8px' }}
                  formatter={(value) => [value.toLocaleString(), 'Events']}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Charts Row 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Alerts by Severity */}
        <div className="chart-container lg:col-span-1">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-dark-100">Alerts by Severity</h3>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={alertsBySeverity} layout="vertical" margin={{ top: 10, right: 10, left: 10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" horizontal={false} />
                <XAxis type="number" stroke="#64748b" fontSize={11} />
                <YAxis
                  type="category"
                  dataKey="severity"
                  stroke="#64748b"
                  fontSize={11}
                  width={80}
                />
                <Tooltip
                  contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #334155', borderRadius: '8px' }}
                  formatter={(value) => [value.toLocaleString(), 'Alerts']}
                />
                <Bar
                  dataKey="count"
                  radius={[0, 4, 4, 0]}
                >
                  {alertsBySeverity.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={SEVERITY_COLORS[entry.severity] || '#64748b'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Top Source IPs */}
        <div className="chart-container lg:col-span-1">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-dark-100">Top Source IPs</h3>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={topSourceIps.slice(0, 8).reverse()} layout="vertical" margin={{ top: 10, right: 10, left: 10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" horizontal={false} />
                <XAxis type="number" stroke="#64748b" fontSize={11} />
                <YAxis
                  type="category"
                  dataKey="ip"
                  stroke="#64748b"
                  fontSize={11}
                  width={120}
                  tick={{ fill: '#94a3b8' }}
                />
                <Tooltip
                  contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #334155', borderRadius: '8px' }}
                  formatter={(value) => [value.toLocaleString(), 'Events']}
                />
                <Bar
                  dataKey="count"
                  radius={[4, 0, 0, 4]}
                  fill="#22c55e"
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Top Alert Rules */}
        <div className="chart-container lg:col-span-1">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-dark-100">Top Detection Rules</h3>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={topAlertRules.slice(0, 8).reverse()} layout="vertical" margin={{ top: 10, right: 10, left: 10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" horizontal={false} />
                <XAxis type="number" stroke="#64748b" fontSize={11} />
                <YAxis
                  type="category"
                  dataKey="rule"
                  stroke="#64748b"
                  fontSize={10}
                  width={140}
                  tick={{ fill: '#94a3b8' }}
                />
                <Tooltip
                  contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #334155', borderRadius: '8px' }}
                  formatter={(value) => [value.toLocaleString(), 'Triggers']}
                />
                <Bar
                  dataKey="count"
                  radius={[4, 0, 0, 4]}
                  fill="#ea580c"
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Alert Timeline & Recent Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Alert Timeline */}
        <div className="chart-container">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-dark-100">Alert Timeline</h3>
            <span className="text-xs text-dark-500">By severity per hour</span>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={alertTimeline} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} />
                <XAxis
                  dataKey="hour"
                  stroke="#64748b"
                  fontSize={11}
                  tickFormatter={(value) => new Date(value).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false })}
                  interval="preserveStartEnd"
                />
                <YAxis stroke="#64748b" fontSize={11} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #334155', borderRadius: '8px' }}
                  labelFormatter={(value) => new Date(value).toLocaleString()}
                />
                <Legend
                  wrapperStyle={{ paddingTop: '20px' }}
                  formatter={(value) => (
                    <span style={{ color: SEVERITY_COLORS[value] || '#64748b' }}>{value}</span>
                  )}
                />
                {['critical', 'high', 'medium', 'low', 'info'].map((severity) => (
                  <Line
                    key={severity}
                    type="monotone"
                    dataKey={severity}
                    stroke={SEVERITY_COLORS[severity]}
                    strokeWidth={2}
                    dot={false}
                    activeDot={{ r: 6, strokeWidth: 2 }}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Recent Alerts */}
        <div className="chart-container">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-dark-100">Recent Alerts</h3>
          </div>
          <div className="space-y-3 max-h-[350px] overflow-y-auto">
            {recentAlerts.length === 0 ? (
              <div className="empty-state py-8">
                <AlertTriangle className="empty-state-icon" />
                <p className="empty-state-text">No recent alerts</p>
              </div>
            ) : (
              recentAlerts.map((alert) => (
                <div
                  key={alert.id}
                  className={clsx(
                    'alert-row p-3 rounded-r-lg',
                    `alert-row-${alert.severity}`
                  )}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className={clsx('px-2 py-0.5 text-xs font-medium rounded uppercase', `badge-${alert.severity}`)}>
                          {alert.severity}
                        </span>
                        <span className="px-2 py-0.5 text-xs font-medium rounded bg-dark-700 text-dark-300">
                          {alert.rule_name}
                        </span>
                      </div>
                      <p className="text-sm font-medium text-dark-100 truncate">{alert.title}</p>
                      <div className="flex flex-wrap gap-3 mt-1 text-xs text-dark-500">
                        {alert.source_ip && <span className="font-mono">{alert.source_ip}</span>}
                        {alert.username && <span>@{alert.username}</span>}
                        <span className="font-mono">{new Date(alert.timestamp).toLocaleTimeString('en-US', { hour12: false })}</span>
                      </div>
                    </div>
                    <span className={clsx('text-xs font-medium', `severity-${alert.severity}`)}>
                      {alert.status}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Open Incidents */}
      <div className="chart-container">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-dark-100">Open Incidents</h3>
        </div>
        <div className="table-container">
          <table className="table">
            <thead>
              <tr>
                <th className="w-12">#</th>
                <th>Title</th>
                <th className="w-32">Severity</th>
                <th className="w-32">Status</th>
                <th className="w-24">Alerts</th>
                <th className="w-48">Created</th>
              </tr>
            </thead>
            <tbody>
              {openIncidents.length === 0 ? (
                <tr>
                  <td colSpan="6" className="text-center py-8 text-dark-500">No open incidents</td>
                </tr>
              ) : (
                openIncidents.map((incident) => (
                  <tr key={incident.id}>
                    <td className="font-mono text-dark-400">#{incident.id}</td>
                    <td className="font-medium text-dark-100 max-w-md truncate">{incident.title}</td>
                    <td>
                      <span className={clsx('px-2 py-1 text-xs font-medium rounded uppercase', `badge-${incident.severity}`)}>
                        {incident.severity}
                      </span>
                    </td>
                    <td>
                      <span className={clsx('px-2 py-1 text-xs font-medium rounded',
                        incident.status === 'open' ? 'bg-alert-info/20 text-alert-info' :
                        incident.status === 'investigating' ? 'bg-alert-medium/20 text-alert-medium' :
                        'bg-alert-low/20 text-alert-low'
                      )}>
                        {incident.status}
                      </span>
                    </td>
                    <td className="font-mono text-dark-400">{incident.alert_count}</td>
                    <td className="text-dark-500 text-sm">{new Date(incident.timestamp).toLocaleString()}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}