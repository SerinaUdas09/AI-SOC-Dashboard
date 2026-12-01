import { useState, useEffect, useCallback, useMemo } from 'react'
import {
  Search,
  Filter,
  X,
  Download,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  AlertTriangle,
  Shield,
  Eye,
  Brain,
  Loader2,
  FileText,
  Bell,
  CheckCircle,
  Flag,
  ArrowRight,
  Sparkles,
} from 'lucide-react'
import { alertsApi } from '../utils/api'
import { clsx } from 'clsx'

const severityColors = {
  critical: 'text-alert-critical',
  high: 'text-alert-high',
  medium: 'text-alert-medium',
  low: 'text-alert-low',
  info: 'text-alert-info',
}

const severityBgColors = {
  critical: 'bg-alert-critical/10 border-alert-critical/30',
  high: 'bg-alert-high/10 border-alert-high/30',
  medium: 'bg-alert-medium/10 border-alert-medium/30',
  low: 'bg-alert-low/10 border-alert-low/30',
  info: 'bg-alert-info/10 border-alert-info/30',
}

const statusColors = {
  open: 'bg-alert-info/20 text-alert-info border-alert-info/30',
  investigating: 'bg-alert-medium/20 text-alert-medium border-alert-medium/30',
  resolved: 'bg-alert-low/20 text-alert-low border-alert-low/30',
  dismissed: 'bg-dark-600/50 text-dark-500 border-dark-600',
}

const statusIcons = {
  open: Bell,
  investigating: Shield,
  resolved: CheckCircle,
  dismissed: Flag,
}

export default function Alerts() {
  const [alerts, setAlerts] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [totalCount, setTotalCount] = useState(0)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(50)
  const [search, setSearch] = useState('')
  const [filters, setFilters] = useState({
    severity: '',
    status: '',
    rule_id: '',
    source_ip: '',
    username: '',
    start_date: '',
    end_date: '',
  })
  const [sortBy, setSortBy] = useState('timestamp')
  const [sortOrder, setSortOrder] = useState('desc')
  const [selectedAlert, setSelectedAlert] = useState(null)
  const [showFilters, setShowFilters] = useState(false)
  const [explaining, setExplaining] = useState(null)
  const [updating, setUpdating] = useState(null)
  const [analyzing, setAnalyzing] = useState(false)

  const fetchAlerts = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const params = {
        page,
        page_size: pageSize,
        sort_by: sortBy,
        sort_order: sortOrder,
        search: search || undefined,
        ...filters,
      }
      const data = await alertsApi.getAll(params)
      setAlerts(data.items || data)
      setTotalCount(data.total || data.length)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [page, pageSize, sortBy, sortOrder, search, filters])

  useEffect(() => {
    fetchAlerts()
  }, [fetchAlerts])

  const handleSort = (field) => {
    if (sortBy === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')
    } else {
      setSortBy(field)
      setSortOrder('desc')
    }
  }

  const handleExplain = async (alertId) => {
    setExplaining(alertId)
    try {
      const explanation = await alertsApi.generateExplanation(alertId)
      setSelectedAlert(prev => prev?.id === alertId ? { ...prev, explanation } : prev)
    } catch (err) {
      setError(err.message)
    } finally {
      setExplaining(null)
    }
  }

  const handleUpdateStatus = async (alertId, status) => {
    setUpdating(alertId)
    try {
      await alertsApi.update(alertId, { status })
      setAlerts(prev => prev.map(a => a.id === alertId ? { ...a, status } : a))
      if (selectedAlert?.id === alertId) {
        setSelectedAlert(prev => ({ ...prev, status }))
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setUpdating(null)
    }
  }

  const handleAnalyze = async () => {
    setAnalyzing(true)
    try {
      const result = await alertsApi.analyze(24)
      setError(null)
      alert(`Analysis complete: ${result.new_alerts_created} new alerts created from ${result.events_analyzed} events`)
      fetchAlerts()
    } catch (err) {
      setError(err.message)
    } finally {
      setAnalyzing(false)
    }
  }

  const formatDate = (dateStr) => {
    const date = new Date(dateStr)
    return date.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    })
  }

  const getStatusIcon = (status) => {
    const Icon = statusIcons[status] || Bell
    return <Icon className="w-4 h-4" />
  }

  const columns = [
    { key: 'timestamp', label: 'Time', sortable: true, width: 'w-40' },
    { key: 'severity', label: 'Severity', sortable: true, width: 'w-24' },
    { key: 'status', label: 'Status', sortable: true, width: 'w-32' },
    { key: 'rule_name', label: 'Rule', sortable: true, width: 'w-40' },
    { key: 'source_ip', label: 'Source IP', sortable: true, width: 'w-36' },
    { key: 'username', label: 'User', sortable: true, width: 'w-32' },
    { key: 'title', label: 'Title', sortable: false },
  ]

  const totalPages = Math.ceil(totalCount / pageSize)

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-dark-100">Security Alerts</h1>
          <p className="text-dark-500 mt-1">Investigate and manage detected security threats</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button onClick={handleAnalyze} disabled={analyzing || loading} className="btn-primary flex items-center gap-2">
            <Sparkles className="w-4 h-4" />
            Run Analysis
          </button>
          <button onClick={fetchAlerts} disabled={loading} className="btn-secondary flex items-center gap-2">
            <RefreshCw className={clsx('w-4 h-4', loading && 'animate-spin')} />
            Refresh
          </button>
        </div>
      </div>

      {/* Error Banner */}
      {error && (
        <div className="bg-alert-critical/10 border border-alert-critical/30 text-alert-critical rounded-lg p-4 flex items-center justify-between">
          <span>Error: {error}</span>
          <button onClick={fetchAlerts} className="btn-secondary text-sm">Retry</button>
        </div>
      )}

      {/* Search & Filters */}
      <div className="card">
        <div className="flex flex-col lg:flex-row gap-4 p-4">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-dark-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              placeholder="Search alerts... (title, IP, user, rule)"
              className="input-field pl-10"
            />
          </div>
          <button
            onClick={() => setShowFilters(!showFilters)}
            className={clsx(
              'btn-secondary flex items-center gap-2 whitespace-nowrap',
              showFilters && 'bg-cyber-600/20 text-cyber-400 border-cyber-500/30'
            )}
          >
            <Filter className="w-4 h-4" />
            Filters
          </button>
        </div>

        {showFilters && (
          <div className="px-4 pb-4 border-t border-dark-700 animate-slide-down">
            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3 pt-4">
              <select
                value={filters.severity}
                onChange={(e) => { setFilters(f => ({ ...f, severity: e.target.value })); setPage(1); }}
                className="input-field"
              >
                <option value="">All Severities</option>
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
                <option value="info">Info</option>
              </select>
              <select
                value={filters.status}
                onChange={(e) => { setFilters(f => ({ ...f, status: e.target.value })); setPage(1); }}
                className="input-field"
              >
                <option value="">All Statuses</option>
                <option value="open">Open</option>
                <option value="investigating">Investigating</option>
                <option value="resolved">Resolved</option>
                <option value="dismissed">Dismissed</option>
              </select>
              <select
                value={filters.rule_id}
                onChange={(e) => { setFilters(f => ({ ...f, rule_id: e.target.value })); setPage(1); }}
                className="input-field"
              >
                <option value="">All Rules</option>
                <option value="brute_force">Brute Force</option>
                <option value="suspicious_ip">Suspicious IP</option>
                <option value="unusual_time">Unusual Time</option>
                <option value="port_scan">Port Scan</option>
                <option value="c2_beacon">C2 Beacon</option>
                <option value="lateral_movement">Lateral Movement</option>
                <option value="privilege_escalation">Privilege Escalation</option>
                <option value="data_exfiltration">Data Exfiltration</option>
                <option value="suspicious_process">Suspicious Process</option>
                <option value="credential_access">Credential Access</option>
              </select>
              <input
                type="text"
                value={filters.source_ip}
                onChange={(e) => { setFilters(f => ({ ...f, source_ip: e.target.value })); setPage(1); }}
                placeholder="Source IP"
                className="input-field"
              />
              <input
                type="text"
                value={filters.username}
                onChange={(e) => { setFilters(f => ({ ...f, username: e.target.value })); setPage(1); }}
                placeholder="Username"
                className="input-field"
              />
              <input
                type="datetime-local"
                value={filters.start_date}
                onChange={(e) => { setFilters(f => ({ ...f, start_date: e.target.value })); setPage(1); }}
                className="input-field"
              />
              <input
                type="datetime-local"
                value={filters.end_date}
                onChange={(e) => { setFilters(f => ({ ...f, end_date: e.target.value })); setPage(1); }}
                className="input-field"
              />
            </div>
            {Object.values(filters).some(v => v) && (
              <div className="flex justify-end pt-3">
                <button
                  onClick={() => { setFilters({ severity: '', status: '', rule_id: '', source_ip: '', username: '', start_date: '', end_date: '' }); setPage(1); }}
                  className="btn-secondary text-sm"
                >
                  <X className="w-4 h-4 mr-1" />
                  Clear Filters
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Results Info */}
      <div className="flex items-center justify-between text-sm text-dark-500">
        <span>
          Showing {((page - 1) * pageSize) + 1} to {Math.min(page * pageSize, totalCount)} of {totalCount.toLocaleString()} alerts
        </span>
        <select
          value={pageSize}
          onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }}
          className="input-field text-sm py-1.5 px-2 w-auto"
        >
          <option value={25}>25 per page</option>
          <option value={50}>50 per page</option>
          <option value={100}>100 per page</option>
          <option value={200}>200 per page</option>
        </select>
      </div>

      {/* Alerts Table */}
      <div className="card overflow-hidden">
        {loading && alerts.length === 0 ? (
          <div className="h-96 flex items-center justify-center">
            <div className="text-center">
              <Loader2 className="spinner mx-auto mb-4" />
              <p className="text-dark-500">Loading alerts...</p>
            </div>
          </div>
        ) : alerts.length === 0 ? (
          <div className="empty-state h-96">
            <AlertTriangle className="empty-state-icon" />
            <p className="empty-state-text">No alerts found</p>
            <p className="text-dark-500 text-sm mt-2">Run analysis to generate alerts from events</p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="table w-full">
                <thead>
                  <tr>
                    {columns.map(col => (
                      <th
                        key={col.key}
                        className={clsx('text-left', col.width, col.sortable && 'cursor-pointer hover:text-cyber-400')}
                        onClick={() => col.sortable && handleSort(col.key)}
                        style={{ width: col.width }}
                      >
                        <div className="flex items-center gap-1">
                          <span>{col.label}</span>
                          {col.sortable && sortBy === col.key && (
                            sortOrder === 'asc' ? <ChevronUp className="w-4 h-4 text-cyber-400" /> : <ChevronDown className="w-4 h-4 text-cyber-400" />
                          )}
                          {col.sortable && sortBy !== col.key && (
                            <span className="text-dark-600">⇅</span>
                          )}
                        </div>
                      </th>
                    ))}
                    <th className="w-36 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {alerts.map((alert) => (
                    <tr
                      key={alert.id}
                      className={clsx('hover:bg-dark-700/50 cursor-pointer', `alert-row-${alert.severity}`)}
                      onClick={() => setSelectedAlert(alert)}
                    >
                      <td className="font-mono text-dark-400 whitespace-nowrap">{formatDate(alert.timestamp)}</td>
                      <td>
                        <span className={clsx('px-2 py-0.5 text-xs font-medium rounded uppercase', `badge-${alert.severity}`)}>
                          {alert.severity}
                        </span>
                      </td>
                      <td>
                        <span className={clsx('inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded', statusColors[alert.status])}>
                          {getStatusIcon(alert.status)}
                          {alert.status}
                        </span>
                      </td>
                      <td className="font-medium text-dark-300">{alert.rule_name}</td>
                      <td className="font-mono text-dark-300">{alert.source_ip || '-'}</td>
                      <td className="text-dark-300">{alert.username || '-'}</td>
                      <td className="text-dark-400 truncate max-w-xl" title={alert.title}>{alert.title}</td>
                      <td className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={(e) => { e.stopPropagation(); handleExplain(alert.id); }}
                            disabled={explaining === alert.id}
                            className="p-1.5 rounded hover:bg-dark-700 text-dark-400 hover:text-cyber-400 transition-colors disabled:opacity-50"
                            aria-label="Get AI explanation"
                          >
                            {explaining === alert.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Brain className="w-4 h-4" />}
                          </button>
                          <button
                            onClick={(e) => { e.stopPropagation(); setSelectedAlert(alert); }}
                            className="p-1.5 rounded hover:bg-dark-700 text-dark-400 hover:text-dark-100 transition-colors"
                            aria-label="View details"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="flex items-center justify-between p-4 border-t border-dark-700">
                <div className="text-sm text-dark-500">
                  Page {page} of {totalPages}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setPage(p => Math.max(1, p - 1))}
                    disabled={page === 1}
                    className="btn-secondary text-sm"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                    disabled={page === totalPages}
                    className="btn-secondary text-sm"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Alert Detail Modal */}
      {selectedAlert && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in" onClick={() => setSelectedAlert(null)}>
          <div className="bg-dark-800 border border-dark-700 rounded-xl max-w-4xl w-full max-h-[90vh] overflow-hidden animate-slide-up" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between p-4 border-b border-dark-700">
              <div className="flex items-center gap-3 flex-1 min-w-0">
                <div className={clsx('p-2 rounded-lg', severityBgColors[selectedAlert.severity])}>
                  <span className={clsx('px-2 py-0.5 text-xs font-medium rounded uppercase', `badge-${selectedAlert.severity}`)}>
                    {selectedAlert.severity}
                  </span>
                </div>
                <div className="min-w-0">
                  <h3 className="font-semibold text-dark-100 truncate">{selectedAlert.title}</h3>
                  <p className="text-sm text-dark-500">{formatDate(selectedAlert.timestamp)} • Rule: {selectedAlert.rule_name}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={selectedAlert.status}
                  onChange={(e) => handleUpdateStatus(selectedAlert.id, e.target.value)}
                  disabled={updating === selectedAlert.id}
                  className={clsx('input-field text-sm py-1.5 px-2 w-auto', statusColors[selectedAlert.status])}
                >
                  <option value="open">Open</option>
                  <option value="investigating">Investigating</option>
                  <option value="resolved">Resolved</option>
                  <option value="dismissed">Dismissed</option>
                </select>
                <button onClick={() => setSelectedAlert(null)} className="p-2 rounded hover:bg-dark-700 text-dark-400 hover:text-dark-100">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="p-4 overflow-y-auto max-h-[calc(90vh-140px)]">
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                {/* Main Details */}
                <div className="lg:col-span-2 space-y-6">
                  {/* Description */}
                  <div>
                    <h4 className="font-medium text-dark-300 mb-3 flex items-center gap-2">
                      <AlertTriangle className="w-5 h-5 text-alert-high" />
                      Description
                    </h4>
                    <p className="text-dark-400 whitespace-pre-wrap">{selectedAlert.description}</p>
                  </div>

                  {/* Event Details */}
                  <div>
                    <h4 className="font-medium text-dark-300 mb-3 flex items-center gap-2">
                      <FileText className="w-5 h-5 text-cyber-400" />
                      Related Events
                    </h4>
                    <div className="bg-dark-900 border border-dark-700 rounded-lg p-3 text-sm text-dark-300 overflow-auto max-h-64 font-mono">
                      {selectedAlert.events && selectedAlert.events.length > 0 ? (
                        selectedAlert.events.map((event, idx) => (
                          <div key={idx} className="border-b border-dark-700 last:border-0 py-2">
                            <div className="flex flex-wrap gap-3 text-xs">
                              <span className="font-mono text-dark-400">{new Date(event.timestamp).toLocaleString()}</span>
                              <span className={clsx('px-1.5 py-0.5 text-xs rounded', `badge-${event.severity}`)}>{event.severity}</span>
                              <span className="text-dark-500">{event.log_type ? event.log_type.replace('_', ' ') : 'unknown'}</span>
                              <span className="font-mono">{event.source_ip}</span>
                              <span>@{event.username || '-'}</span>
                            </div>
                            <p className="text-dark-400 mt-1 truncate">{event.message}</p>
                          </div>
                        ))
                      ) : (
                        <p className="text-dark-500 text-center py-4">No related events loaded</p>
                      )}
                    </div>
                  </div>

                  {/* AI Explanation */}
                  <div>
                    <h4 className="font-medium text-dark-300 mb-3 flex items-center gap-2">
                      <Brain className="w-5 h-5 text-cyber-400" />
                      AI Explanation
                    </h4>
                    {selectedAlert.explanation ? (
                      <div className={clsx('p-4 rounded-lg border', selectedAlert.explanation.source === 'rules_fallback' ? 'bg-dark-900 border-dark-600' : 'bg-cyber-600/10 border-cyber-500/30')}>
                        <div className="flex items-center justify-between mb-3">
                          <span className="text-xs font-medium text-dark-500 capitalize">
                            Source: {selectedAlert.explanation.source ? selectedAlert.explanation.source.replace('_', ' ') : 'unknown'}
                          </span>
                          <span className="text-xs text-dark-500">
                            Confidence: {Math.round((selectedAlert.explanation.confidence || 0) * 100)}%
                          </span>
                        </div>
                        <div className="prose prose-dark max-w-none text-sm text-dark-300 whitespace-pre-wrap">
                          {selectedAlert.explanation.explanation}
                        </div>
                        {selectedAlert.explanation.mitre_techniques && selectedAlert.explanation.mitre_techniques.length > 0 && (
                          <div className="mt-3">
                            <p className="text-xs font-medium text-dark-500 mb-2">MITRE ATT&CK Techniques:</p>
                            <div className="flex flex-wrap gap-2">
                              {selectedAlert.explanation.mitre_techniques.map((tech, idx) => (
                                <span key={idx} className="px-2 py-1 text-xs bg-dark-700 rounded font-mono text-cyber-400">{tech}</span>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="p-4 bg-dark-900 border border-dark-700 rounded-lg text-center">
                        <p className="text-dark-500 mb-3">No explanation generated yet</p>
                        <button
                          onClick={() => handleExplain(selectedAlert.id)}
                          disabled={explaining === selectedAlert.id}
                          className="btn-primary text-sm"
                        >
                          {explaining === selectedAlert.id ? (
                            <>
                              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                              Generating...
                            </>
                          ) : (
                            <>
                              <Brain className="w-4 h-4 mr-2" />
                              Generate Explanation
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Sidebar Details */}
                <div className="space-y-4">
                  <div className="bg-dark-900/50 border border-dark-700 rounded-lg p-4">
                    <h4 className="font-medium text-dark-300 mb-3">Alert Details</h4>
                    <dl className="space-y-3 text-sm">
                      <div className="grid grid-cols-2 gap-2">
                        <dt className="text-dark-500">Alert ID</dt>
                        <dd className="font-mono text-dark-100">#{selectedAlert.id}</dd>
                        <dt className="text-dark-500">Rule</dt>
                        <dd className="text-dark-100">{selectedAlert.rule_name}</dd>
                        <dt className="text-dark-500">Status</dt>
                        <dd className={clsx('font-medium', statusColors[selectedAlert.status].replace('bg-', 'text-').replace('border-', ''))}>
                          {selectedAlert.status}
                        </dd>
                        <dt className="text-dark-500">Source IP</dt>
                        <dd className="font-mono text-dark-100">{selectedAlert.source_ip || 'N/A'}</dd>
                        <dt className="text-dark-500">Destination IP</dt>
                        <dd className="font-mono text-dark-100">{selectedAlert.destination_ip || 'N/A'}</dd>
                        <dt className="text-dark-500">Username</dt>
                        <dd className="text-dark-100">{selectedAlert.username || 'N/A'}</dd>
                        <dt className="text-dark-500">Event Count</dt>
                        <dd className="font-mono text-dark-100">{selectedAlert.event_count}</dd>
                      </div>
                    </dl>
                  </div>

                  <div className="bg-dark-900/50 border border-dark-700 rounded-lg p-4">
                    <h4 className="font-medium text-dark-300 mb-3">Quick Actions</h4>
                    <div className="space-y-2">
                      <button
                        onClick={() => handleUpdateStatus(selectedAlert.id, 'investigating')}
                        disabled={updating === selectedAlert.id || selectedAlert.status === 'investigating'}
                        className="btn-secondary w-full justify-start text-sm"
                      >
                        <Shield className="w-4 h-4" />
                        Mark Investigating
                      </button>
                      <button
                        onClick={() => handleUpdateStatus(selectedAlert.id, 'resolved')}
                        disabled={updating === selectedAlert.id || selectedAlert.status === 'resolved'}
                        className="btn-secondary w-full justify-start text-sm"
                      >
                        <CheckCircle className="w-4 h-4" />
                        Mark Resolved
                      </button>
                      <button
                        onClick={() => handleUpdateStatus(selectedAlert.id, 'dismissed')}
                        disabled={updating === selectedAlert.id || selectedAlert.status === 'dismissed'}
                        className="btn-secondary w-full justify-start text-sm text-alert-critical hover:bg-alert-critical/10 border-alert-critical/30"
                      >
                        <Flag className="w-4 h-4" />
                        Dismiss
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}