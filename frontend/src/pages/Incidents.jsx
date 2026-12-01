import { useState, useEffect, useCallback } from 'react'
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
  FileText,
  Shield,
  Brain,
  Loader2,
  Clock,
  AlertTriangle,
  CheckCircle,
  Flag,
  ArrowRight,
  Sparkles,
  Users,
  Network,
  FileBarChart,
  Eye,
  ExternalLink,
} from 'lucide-react'
import { incidentsApi, alertsApi } from '../utils/api'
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
  closed: 'bg-dark-600/50 text-dark-500 border-dark-600',
}

const statusIcons = {
  open: AlertTriangle,
  investigating: Shield,
  resolved: CheckCircle,
  closed: Flag,
}

export default function Incidents() {
  const [incidents, setIncidents] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [totalCount, setTotalCount] = useState(0)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [search, setSearch] = useState('')
  const [filters, setFilters] = useState({
    severity: '',
    status: '',
    assignee: '',
    start_date: '',
    end_date: '',
  })
  const [sortBy, setSortBy] = useState('timestamp')
  const [sortOrder, setSortOrder] = useState('desc')
  const [selectedIncident, setSelectedIncident] = useState(null)
  const [showFilters, setShowFilters] = useState(false)
  const [explaining, setExplaining] = useState(null)
  const [updating, setUpdating] = useState(null)
  const [autoCreating, setAutoCreating] = useState(false)

  const fetchIncidents = useCallback(async () => {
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
      const data = await incidentsApi.getAll(params)
      setIncidents(data.items || data)
      setTotalCount(data.total || data.length)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [page, pageSize, sortBy, sortOrder, search, filters])

  useEffect(() => {
    fetchIncidents()
  }, [fetchIncidents])

  const handleSort = (field) => {
    if (sortBy === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')
    } else {
      setSortBy(field)
      setSortOrder('desc')
    }
  }

  const handleExplain = async (incidentId) => {
    setExplaining(incidentId)
    try {
      const explanation = await incidentsApi.explain(incidentId)
      setSelectedIncident(prev => prev?.id === incidentId ? { ...prev, ai_summary: explanation } : prev)
    } catch (err) {
      setError(err.message)
    } finally {
      setExplaining(null)
    }
  }

  const handleUpdateStatus = async (incidentId, status) => {
    setUpdating(incidentId)
    try {
      await incidentsApi.update(incidentId, { status })
      setIncidents(prev => prev.map(i => i.id === incidentId ? { ...i, status } : i))
      if (selectedIncident?.id === incidentId) {
        setSelectedIncident(prev => ({ ...prev, status }))
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setUpdating(null)
    }
  }

  const handleAutoCreate = async () => {
    setAutoCreating(true)
    try {
      const result = await incidentsApi.autoCreate(24, 3)
      setError(null)
      alert(`Auto-creation complete: ${result.incidents_created} incidents created from ${result.alerts_grouped} alerts`)
      fetchIncidents()
    } catch (err) {
      setError(err.message)
    } finally {
      setAutoCreating(false)
    }
  }

  const formatDate = (dateStr) => {
    if (!dateStr) return '-'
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

  const formatDateShort = (dateStr) => {
    if (!dateStr) return '-'
    const date = new Date(dateStr)
    return date.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    })
  }

  const getStatusIcon = (status) => {
    const Icon = statusIcons[status] || AlertTriangle
    return <Icon className="w-4 h-4" />
  }

  const columns = [
    { key: 'timestamp', label: 'Created', sortable: true, width: 'w-40' },
    { key: 'severity', label: 'Severity', sortable: true, width: 'w-24' },
    { key: 'status', label: 'Status', sortable: true, width: 'w-32' },
    { key: 'title', label: 'Title', sortable: false },
    { key: 'alert_count', label: 'Alerts', sortable: true, width: 'w-20' },
    { key: 'source_ips', label: 'Source IPs', sortable: false, width: 'w-40' },
  ]

  const totalPages = Math.ceil(totalCount / pageSize)

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-dark-100">Incidents</h1>
          <p className="text-dark-500 mt-1">Manage and track security incidents</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button onClick={handleAutoCreate} disabled={autoCreating || loading} className="btn-primary flex items-center gap-2">
            <Sparkles className="w-4 h-4" />
            Auto-Create
          </button>
          <button onClick={fetchIncidents} disabled={loading} className="btn-secondary flex items-center gap-2">
            <RefreshCw className={clsx('w-4 h-4', loading && 'animate-spin')} />
            Refresh
          </button>
        </div>
      </div>

      {/* Error Banner */}
      {error && (
        <div className="bg-alert-critical/10 border border-alert-critical/30 text-alert-critical rounded-lg p-4 flex items-center justify-between">
          <span>Error: {error}</span>
          <button onClick={fetchIncidents} className="btn-secondary text-sm">Retry</button>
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
              placeholder="Search incidents... (title, IP, user)"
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
            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-3 pt-4">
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
                <option value="closed">Closed</option>
              </select>
              <input
                type="text"
                value={filters.assignee}
                onChange={(e) => { setFilters(f => ({ ...f, assignee: e.target.value })); setPage(1); }}
                placeholder="Assignee"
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
                  onClick={() => { setFilters({ severity: '', status: '', assignee: '', start_date: '', end_date: '' }); setPage(1); }}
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
          Showing {((page - 1) * pageSize) + 1} to {Math.min(page * pageSize, totalCount)} of {(totalCount || 0).toLocaleString()} incidents
        </span>
        <select
          value={pageSize}
          onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }}
          className="input-field text-sm py-1.5 px-2 w-auto"
        >
          <option value={10}>10 per page</option>
          <option value={20}>20 per page</option>
          <option value={50}>50 per page</option>
          <option value={100}>100 per page</option>
        </select>
      </div>

      {/* Incidents Table */}
      <div className="card overflow-hidden">
        {loading && incidents.length === 0 ? (
          <div className="h-96 flex items-center justify-center">
            <div className="text-center">
              <Loader2 className="spinner mx-auto mb-4" />
              <p className="text-dark-500">Loading incidents...</p>
            </div>
          </div>
        ) : incidents.length === 0 ? (
          <div className="empty-state h-96">
            <FileText className="empty-state-icon" />
            <p className="empty-state-text">No incidents found</p>
            <p className="text-dark-500 text-sm mt-2">Run auto-create to group alerts into incidents</p>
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
                  {incidents.map((incident) => (
                    <tr
                      key={incident.id}
                      className={clsx('hover:bg-dark-700/50 cursor-pointer', `alert-row-${incident.severity}`)}
                      onClick={() => setSelectedIncident(incident)}
                    >
                      <td className="font-mono text-dark-400 whitespace-nowrap">{formatDateShort(incident.timestamp)}</td>
                      <td>
                        <span className={clsx('px-2 py-0.5 text-xs font-medium rounded uppercase', `badge-${incident.severity}`)}>
                          {incident.severity}
                        </span>
                      </td>
                      <td>
                        <span className={clsx('inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded', statusColors[incident.status])}>
                          {getStatusIcon(incident.status)}
                          {incident.status}
                        </span>
                      </td>
                      <td className="font-medium text-dark-300 truncate max-w-xs" title={incident.title}>{incident.title}</td>
                      <td className="font-mono text-dark-400 text-center">{incident.alert_count}</td>
                      <td className="text-dark-400 text-sm">
                        {incident.source_ips && incident.source_ips.length > 0 ? (
                          incident.source_ips.slice(0, 2).join(', ') + (incident.source_ips.length > 2 ? ` +${incident.source_ips.length - 2}` : '')
                        ) : '-'}
                      </td>
                      <td className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={(e) => { e.stopPropagation(); handleExplain(incident.id); }}
                            disabled={explaining === incident.id}
                            className="p-1.5 rounded hover:bg-dark-700 text-dark-400 hover:text-cyber-400 transition-colors disabled:opacity-50"
                            aria-label="Get AI summary"
                          >
                            {explaining === incident.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Brain className="w-4 h-4" />}
                          </button>
                          <button
                            onClick={(e) => { e.stopPropagation(); setSelectedIncident(incident); }}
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

      {/* Incident Detail Modal */}
      {selectedIncident && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in" onClick={() => setSelectedIncident(null)}>
          <div className="bg-dark-800 border border-dark-700 rounded-xl max-w-6xl w-full max-h-[90vh] overflow-hidden animate-slide-up" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between p-4 border-b border-dark-700">
              <div className="flex items-center gap-3 flex-1 min-w-0">
                <div className={clsx('p-2 rounded-lg', severityBgColors[selectedIncident.severity])}>
                  <span className={clsx('px-2 py-0.5 text-xs font-medium rounded uppercase', `badge-${selectedIncident.severity}`)}>
                    {selectedIncident.severity}
                  </span>
                </div>
                <div className="min-w-0">
                  <h3 className="font-semibold text-dark-100 truncate">{selectedIncident.title}</h3>
                  <p className="text-sm text-dark-500">#{selectedIncident.id} • {formatDate(selectedIncident.timestamp)} • {selectedIncident.alert_count} alerts</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={selectedIncident.status}
                  onChange={(e) => handleUpdateStatus(selectedIncident.id, e.target.value)}
                  disabled={updating === selectedIncident.id}
                  className={clsx('input-field text-sm py-1.5 px-2 w-auto', statusColors[selectedIncident.status])}
                >
                  <option value="open">Open</option>
                  <option value="investigating">Investigating</option>
                  <option value="resolved">Resolved</option>
                  <option value="closed">Closed</option>
                </select>
                <button onClick={() => setSelectedIncident(null)} className="p-2 rounded hover:bg-dark-700 text-dark-400 hover:text-dark-100">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="p-4 overflow-y-auto max-h-[calc(90vh-140px)]">
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                {/* Main Content */}
                <div className="lg:col-span-2 space-y-6">
                  {/* AI Summary */}
                  <div>
                    <h4 className="font-medium text-dark-300 mb-3 flex items-center gap-2">
                      <Brain className="w-5 h-5 text-cyber-400" />
                      AI Incident Summary
                    </h4>
                    {selectedIncident.ai_summary ? (
                      <div className={clsx('p-4 rounded-lg border', selectedIncident.ai_summary.source === 'rules_fallback' ? 'bg-dark-900 border-dark-600' : 'bg-cyber-600/10 border-cyber-500/30')}>
                        <div className="flex items-center justify-between mb-3">
                          <span className="text-xs font-medium text-dark-500 capitalize">
                            Source: {selectedIncident.ai_summary.source ? selectedIncident.ai_summary.source.replace('_', ' ') : 'unknown'}
                          </span>
                          <span className="text-xs text-dark-500">
                            Confidence: {Math.round((selectedIncident.ai_summary.confidence || 0) * 100)}%
                          </span>
                        </div>
                        <div className="prose prose-dark max-w-none text-sm text-dark-300 whitespace-pre-wrap">
                          {selectedIncident.ai_summary.summary}
                        </div>
                        {selectedIncident.ai_summary.mitre_techniques && selectedIncident.ai_summary.mitre_techniques.length > 0 && (
                          <div className="mt-3">
                            <p className="text-xs font-medium text-dark-500 mb-2">MITRE ATT&CK Techniques:</p>
                            <div className="flex flex-wrap gap-2">
                              {selectedIncident.ai_summary.mitre_techniques.map((tech, idx) => (
                                <span key={idx} className="px-2 py-1 text-xs bg-dark-700 rounded font-mono text-cyber-400">{tech}</span>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="p-4 bg-dark-900 border border-dark-700 rounded-lg text-center">
                        <p className="text-dark-500 mb-3">No AI summary generated yet</p>
                        <button
                          onClick={() => handleExplain(selectedIncident.id)}
                          disabled={explaining === selectedIncident.id}
                          className="btn-primary text-sm"
                        >
                          {explaining === selectedIncident.id ? (
                            <>
                              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                              Generating...
                            </>
                          ) : (
                            <>
                              <Brain className="w-4 h-4 mr-2" />
                              Generate AI Summary
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Timeline */}
                  <div>
                    <h4 className="font-medium text-dark-300 mb-3 flex items-center gap-2">
                      <Clock className="w-5 h-5 text-cyber-400" />
                      Incident Timeline
                    </h4>
                    <div className="bg-dark-900 border border-dark-700 rounded-lg overflow-hidden">
                      {selectedIncident.timeline && selectedIncident.timeline.length > 0 ? (
                        <div className="divide-y divide-dark-700">
                          {selectedIncident.timeline.map((entry, idx) => (
                            <div key={idx} className="p-4 relative">
                              <div className="flex items-start gap-4">
                                {/* Timeline dot and line */}
                                <div className="flex-shrink-0 w-8 flex flex-col items-center">
                                  <div className={clsx('w-3 h-3 rounded-full border-2 border-dark-700 relative z-10',
                                    entry.severity === 'critical' && 'bg-alert-critical',
                                    entry.severity === 'high' && 'bg-alert-high',
                                    entry.severity === 'medium' && 'bg-alert-medium',
                                    entry.severity === 'low' && 'bg-alert-low',
                                    entry.severity === 'info' && 'bg-alert-info',
                                  )} />
                                  {idx < selectedIncident.timeline.length - 1 && (
                                    <div className="w-0.5 h-full bg-dark-700 ml-1.5" />
                                  )}
                                </div>

                                {/* Timeline content */}
                                <div className="flex-1 min-w-0 pt-1">
                                  <div className="flex items-center gap-3 mb-1">
                                    <span className="font-mono text-dark-400 text-sm whitespace-nowrap">{formatDate(entry.timestamp)}</span>
                                    <span className={clsx('px-2 py-0.5 text-xs font-medium rounded uppercase', `badge-${entry.severity}`)}>
                                      {entry.severity}
                                    </span>
                                    <span className="px-2 py-0.5 text-xs font-medium rounded bg-dark-700 text-dark-300">{entry.event_type}</span>
                                    {entry.rule_name && (
                                      <span className="px-2 py-0.5 text-xs font-medium rounded bg-cyber-600/20 text-cyber-400">{entry.rule_name}</span>
                                    )}
                                  </div>
                                  <p className="text-dark-300 ml-10">{entry.description}</p>
                                  <div className="flex flex-wrap gap-3 mt-1 ml-10 text-xs text-dark-500">
                                    {entry.source_ip && <span className="font-mono">{entry.source_ip}</span>}
                                    {entry.username && <span>@{entry.username}</span>}
                                    {entry.destination_ip && <span>→ {entry.destination_ip}</span>}
                                  </div>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="p-8 text-center">
                          <Clock className="empty-state-icon mx-auto" />
                          <p className="empty-state-text mt-2">No timeline data available</p>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Alerts in Incident */}
                  <div>
                    <h4 className="font-medium text-dark-300 mb-3 flex items-center gap-2">
                      <AlertTriangle className="w-5 h-5 text-alert-high" />
                      Related Alerts ({selectedIncident.alert_count})
                    </h4>
                    {selectedIncident.alerts && selectedIncident.alerts.length > 0 ? (
                      <div className="space-y-2">
                        {selectedIncident.alerts.map((alert) => (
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
                        ))}
                      </div>
                    ) : (
                      <div className="p-4 bg-dark-900 border border-dark-700 rounded-lg text-center">
                        <p className="text-dark-500">No alerts loaded</p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Sidebar */}
                <div className="space-y-4">
                  <div className="bg-dark-900/50 border border-dark-700 rounded-lg p-4">
                    <h4 className="font-medium text-dark-300 mb-3">Incident Details</h4>
                    <dl className="space-y-3 text-sm">
                      <div className="grid grid-cols-2 gap-2">
                        <dt className="text-dark-500">Incident ID</dt>
                        <dd className="font-mono text-dark-100">#{selectedIncident.id}</dd>
                        <dt className="text-dark-500">Severity</dt>
                        <dd className={clsx('font-medium', severityColors[selectedIncident.severity])}>{selectedIncident.severity}</dd>
                        <dt className="text-dark-500">Status</dt>
                        <dd className={clsx('font-medium', statusColors[selectedIncident.status].replace('bg-', 'text-').replace('border-', ''))}>
                          {selectedIncident.status}
                        </dd>
                        <dt className="text-dark-500">Alert Count</dt>
                        <dd className="font-mono text-dark-100">{selectedIncident.alert_count}</dd>
                        <dt className="text-dark-500">Created</dt>
                        <dd className="text-dark-100">{formatDate(selectedIncident.timestamp)}</dd>
                        <dt className="text-dark-500">Updated</dt>
                        <dd className="text-dark-100">{formatDate(selectedIncident.updated_at)}</dd>
                        <dt className="text-dark-500">Assignee</dt>
                        <dd className="text-dark-100">{selectedIncident.assignee || 'Unassigned'}</dd>
                      </div>
                    </dl>
                  </div>

                  <div className="bg-dark-900/50 border border-dark-700 rounded-lg p-4">
                    <h4 className="font-medium text-dark-300 mb-3">Source IPs</h4>
                    <div className="space-y-2">
                      {selectedIncident.source_ips && selectedIncident.source_ips.length > 0 ? (
                        selectedIncident.source_ips.map((ip, idx) => (
                          <div key={idx} className="flex items-center justify-between p-2 bg-dark-800 rounded">
                            <span className="font-mono text-dark-100">{ip}</span>
                            <button className="p-1 rounded hover:bg-dark-700 text-dark-400 hover:text-dark-100 text-xs">
                              <ExternalLink className="w-3 h-3" />
                            </button>
                          </div>
                        ))
                      ) : (
                        <p className="text-dark-500 text-sm">No source IPs</p>
                      )}
                    </div>
                  </div>

                  <div className="bg-dark-900/50 border border-dark-700 rounded-lg p-4">
                    <h4 className="font-medium text-dark-300 mb-3">Quick Actions</h4>
                    <div className="space-y-2">
                      <button
                        onClick={() => handleUpdateStatus(selectedIncident.id, 'investigating')}
                        disabled={updating === selectedIncident.id || selectedIncident.status === 'investigating'}
                        className="btn-secondary w-full justify-start text-sm"
                      >
                        <Shield className="w-4 h-4" />
                        Mark Investigating
                      </button>
                      <button
                        onClick={() => handleUpdateStatus(selectedIncident.id, 'resolved')}
                        disabled={updating === selectedIncident.id || selectedIncident.status === 'resolved'}
                        className="btn-secondary w-full justify-start text-sm"
                      >
                        <CheckCircle className="w-4 h-4" />
                        Mark Resolved
                      </button>
                      <button
                        onClick={() => handleUpdateStatus(selectedIncident.id, 'closed')}
                        disabled={updating === selectedIncident.id || selectedIncident.status === 'closed'}
                        className="btn-secondary w-full justify-start text-sm"
                      >
                        <Flag className="w-4 h-4" />
                        Close Incident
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