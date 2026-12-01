import { useState, useEffect, useCallback, useMemo } from 'react'
import {
  Search,
  Filter,
  X,
  Download,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Shield,
  Wifi,
  Server,
  Terminal,
  Lock,
  Eye,
  AlertTriangle,
  Loader2,
} from 'lucide-react'
import { eventsApi } from '../utils/api'
import { clsx } from 'clsx'

const eventIcons = {
  login: Shield,
  firewall: Wifi,
  network: Server,
  process: Terminal,
  file_access: Lock,
}

const logTypeLabels = {
  login: 'Login',
  firewall: 'Firewall',
  network: 'Network',
  process: 'Process',
  file_access: 'File Access',
}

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

export default function Events() {
  const [events, setEvents] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [totalCount, setTotalCount] = useState(0)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(50)
  const [search, setSearch] = useState('')
  const [filters, setFilters] = useState({
    log_type: '',
    severity: '',
    source_ip: '',
    username: '',
    event_id: '',
    start_date: '',
    end_date: '',
  })
  const [sortBy, setSortBy] = useState('timestamp')
  const [sortOrder, setSortOrder] = useState('desc')
  const [selectedEvent, setSelectedEvent] = useState(null)
  const [showFilters, setShowFilters] = useState(false)
  const [generating, setGenerating] = useState(false)

  const fetchEvents = useCallback(async () => {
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
      const data = await eventsApi.getAll(params)
      setEvents(data.items || data)
      setTotalCount(data.total || data.length)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [page, pageSize, sortBy, sortOrder, search, filters])

  useEffect(() => {
    fetchEvents()
  }, [fetchEvents])

  const handleSort = (field) => {
    if (sortBy === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')
    } else {
      setSortBy(field)
      setSortOrder('desc')
    }
  }

  const handleGenerateEvents = async () => {
    setGenerating(true)
    try {
      await eventsApi.generate(500, 7, true)
      setPage(1)
      await fetchEvents()
    } catch (err) {
      setError(err.message)
    } finally {
      setGenerating(false)
    }
  }

  const handleClearEvents = async () => {
    if (!window.confirm('Are you sure you want to delete all events? This cannot be undone.')) return
    try {
      await eventsApi.clear()
      setEvents([])
      setTotalCount(0)
      setPage(1)
    } catch (err) {
      setError(err.message)
    }
  }

  const handleExport = () => {
    const params = new URLSearchParams()
    Object.entries({ ...filters, search, sort_by: sortBy, sort_order: sortOrder, page: 1, page_size: totalCount }).forEach(([k, v]) => {
      if (v) params.append(k, v)
    })
    window.open(`/api/events/export?${params.toString()}`, '_blank')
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

  const getEventIcon = (logType) => {
    const Icon = eventIcons[logType] || Terminal
    return <Icon className="w-4 h-4" />
  }

  const columns = [
    { key: 'timestamp', label: 'Time', sortable: true, width: 'w-40' },
    { key: 'log_type', label: 'Type', sortable: true, width: 'w-28' },
    { key: 'event_id', label: 'Event ID', sortable: true, width: 'w-24' },
    { key: 'severity', label: 'Severity', sortable: true, width: 'w-24' },
    { key: 'source_ip', label: 'Source IP', sortable: true, width: 'w-36' },
    { key: 'username', label: 'User', sortable: true, width: 'w-32' },
    { key: 'message', label: 'Message', sortable: false },
  ]

  const totalPages = Math.ceil(totalCount / pageSize)

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-dark-100">Security Events</h1>
          <p className="text-dark-500 mt-1">Search and analyze Windows security event logs</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button onClick={handleGenerateEvents} disabled={generating || loading} className="btn-primary flex items-center gap-2">
            <Shield className="w-4 h-4" />
            Generate Events
          </button>
          <button onClick={handleExport} disabled={loading || totalCount === 0} className="btn-secondary flex items-center gap-2">
            <Download className="w-4 h-4" />
            Export
          </button>
          <button onClick={handleClearEvents} disabled={loading || totalCount === 0} className="btn-secondary text-alert-critical hover:bg-alert-critical/10 border-alert-critical/30 hover:border-alert-critical flex items-center gap-2">
            <AlertTriangle className="w-4 h-4" />
            Clear All
          </button>
          <button onClick={fetchEvents} disabled={loading} className="btn-secondary flex items-center gap-2">
            <RefreshCw className={clsx('w-4 h-4', loading && 'animate-spin')} />
            Refresh
          </button>
        </div>
      </div>

      {/* Error Banner */}
      {error && (
        <div className="bg-alert-critical/10 border border-alert-critical/30 text-alert-critical rounded-lg p-4 flex items-center justify-between">
          <span>Error: {error}</span>
          <button onClick={fetchEvents} className="btn-secondary text-sm">Retry</button>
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
              placeholder="Search events... (message, IP, user, event ID)"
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
                value={filters.log_type}
                onChange={(e) => { setFilters(f => ({ ...f, log_type: e.target.value })); setPage(1); }}
                className="input-field"
              >
                <option value="">All Types</option>
                <option value="login">Login</option>
                <option value="firewall">Firewall</option>
                <option value="network">Network</option>
                <option value="process">Process</option>
                <option value="file_access">File Access</option>
              </select>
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
                type="text"
                value={filters.event_id}
                onChange={(e) => { setFilters(f => ({ ...f, event_id: e.target.value })); setPage(1); }}
                placeholder="Event ID (e.g., 4625)"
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
                  onClick={() => { setFilters({ log_type: '', severity: '', source_ip: '', username: '', event_id: '', start_date: '', end_date: '' }); setPage(1); }}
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
          Showing {((page - 1) * pageSize) + 1} to {Math.min(page * pageSize, totalCount)} of {totalCount.toLocaleString()} events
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

      {/* Events Table */}
      <div className="card overflow-hidden">
        {loading && events.length === 0 ? (
          <div className="h-96 flex items-center justify-center">
            <div className="text-center">
              <Loader2 className="spinner mx-auto mb-4" />
              <p className="text-dark-500">Loading events...</p>
            </div>
          </div>
        ) : events.length === 0 ? (
          <div className="empty-state h-96">
            <Shield className="empty-state-icon" />
            <p className="empty-state-text">No events found</p>
            <p className="text-dark-500 text-sm mt-2">Try adjusting your filters or generate sample events</p>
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
                    <th className="w-12 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {events.map((event) => (
                    <tr
                      key={event.id}
                      className="hover:bg-dark-700/50 cursor-pointer"
                      onClick={() => setSelectedEvent(event)}
                    >
                      <td className="font-mono text-dark-400 whitespace-nowrap">{formatDate(event.timestamp)}</td>
                      <td>
                        <span className={clsx('inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded bg-dark-700 text-dark-300', `badge-${event.log_type || 'info'}`)}>
                          {getEventIcon(event.log_type || 'info')}
                          {logTypeLabels[event.log_type] || (event.log_type ? event.log_type.replace('_', ' ') : 'unknown')}
                        </span>
                      </td>
                      <td className="font-mono text-dark-400">
                        {event.event_id ? `Event ${event.event_id}` : '-'}
                      </td>
                      <td>
                        <span className={clsx('px-2 py-0.5 text-xs font-medium rounded uppercase', `badge-${event.severity}`)}>
                          {event.severity}
                        </span>
                      </td>
                      <td className="font-mono text-dark-300">{event.source_ip || '-'}</td>
                      <td className="text-dark-300">{event.username || '-'}</td>
                      <td className="text-dark-400 truncate max-w-xl" title={event.message}>{event.message}</td>
                      <td className="text-right">
                        <button
                          onClick={(e) => { e.stopPropagation(); setSelectedEvent(event); }}
                          className="p-1.5 rounded hover:bg-dark-700 text-dark-400 hover:text-dark-100 transition-colors"
                          aria-label="View details"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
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

      {/* Event Detail Modal */}
      {selectedEvent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in" onClick={() => setSelectedEvent(null)}>
          <div className="bg-dark-800 border border-dark-700 rounded-xl max-w-4xl w-full max-h-[90vh] overflow-hidden animate-slide-up" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between p-4 border-b border-dark-700">
              <div className="flex items-center gap-3">
                <div className={clsx('p-2 rounded-lg', severityBgColors[selectedEvent.severity])}>
                  <span className={clsx('px-2 py-0.5 text-xs font-medium rounded uppercase', `badge-${selectedEvent.severity}`)}>
                    {selectedEvent.severity}
                  </span>
                </div>
                <div>
                  <h3 className="font-semibold text-dark-100">{selectedEvent.message}</h3>
                  <p className="text-sm text-dark-500">{formatDate(selectedEvent.timestamp)}</p>
                </div>
              </div>
              <button onClick={() => setSelectedEvent(null)} className="p-2 rounded hover:bg-dark-700 text-dark-400 hover:text-dark-100">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto max-h-[calc(90vh-140px)]">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <h4 className="font-medium text-dark-300 mb-3">Event Details</h4>
                  <dl className="space-y-3 text-sm">
                    <div className="grid grid-cols-2 gap-2">
                      <dt className="text-dark-500">Event ID</dt>
                      <dd className="font-mono text-dark-100">{selectedEvent.event_id ? `Event ${selectedEvent.event_id}` : 'N/A'}</dd>
                      <dt className="text-dark-500">Log Type</dt>
                      <dd className="capitalize text-dark-100">{selectedEvent.log_type ? selectedEvent.log_type.replace('_', ' ') : 'unknown'}</dd>
                      <dt className="text-dark-500">Severity</dt>
                      <dd className={clsx('font-medium', severityColors[selectedEvent.severity])}>{selectedEvent.severity}</dd>
                      <dt className="text-dark-500">Source IP</dt>
                      <dd className="font-mono text-dark-100">{selectedEvent.source_ip || 'N/A'}</dd>
                      <dt className="text-dark-500">Destination IP</dt>
                      <dd className="font-mono text-dark-100">{selectedEvent.destination_ip || 'N/A'}</dd>
                      <dt className="text-dark-500">Username</dt>
                      <dd className="text-dark-100">{selectedEvent.username || 'N/A'}</dd>
                      <dt className="text-dark-500">Hostname</dt>
                      <dd className="text-dark-100">{selectedEvent.hostname || 'N/A'}</dd>
                      <dt className="text-dark-500">Process</dt>
                      <dd className="font-mono text-dark-100">{selectedEvent.process_name || 'N/A'}</dd>
                    </div>
                  </dl>
                </div>
                <div>
                  <h4 className="font-medium text-dark-300 mb-3">Raw Data</h4>
                  <pre className="bg-dark-900 border border-dark-700 rounded-lg p-3 text-xs text-dark-300 overflow-auto max-h-64 font-mono">
                    {JSON.stringify(selectedEvent.raw_data, null, 2)}
                  </pre>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}