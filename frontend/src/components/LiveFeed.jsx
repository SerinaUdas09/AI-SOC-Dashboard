import { useState, useEffect, useRef, useCallback } from 'react'
import { X, AlertTriangle, Shield, Wifi, Terminal, Server, Lock, FileText, Clock } from 'lucide-react'
import { eventsApi } from '../utils/api'
import { clsx } from 'clsx'

const eventIcons = {
  login: Shield,
  firewall: Wifi,
  network: Server,
  process: Terminal,
  file_access: Lock,
}

const severityColors = {
  critical: 'border-alert-critical bg-alert-critical/10 text-alert-critical',
  high: 'border-alert-high bg-alert-high/10 text-alert-high',
  medium: 'border-alert-medium bg-alert-medium/10 text-alert-medium',
  low: 'border-alert-low bg-alert-low/10 text-alert-low',
  info: 'border-alert-info bg-alert-info/10 text-alert-info',
}

export default function LiveFeed({ onClose }) {
  const [events, setEvents] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [paused, setPaused] = useState(false)
  const [filter, setFilter] = useState('all')
  const feedRef = useRef(null)
  const lastTimestampRef = useRef(null)

  // Fetch initial events
  const fetchInitial = useCallback(async () => {
    try {
      setLoading(true)
      const data = await eventsApi.getLiveFeed(50)
      const eventsData = Array.isArray(data) ? data : (data ? [data] : [])
      if (eventsData.length > 0) {
        setEvents(eventsData)
        lastTimestampRef.current = eventsData[0].timestamp
      }
      setError(null)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [])

  // Poll for new events
  useEffect(() => {
    fetchInitial()

    const interval = setInterval(async () => {
      if (paused) return

      try {
        const since = lastTimestampRef.current ? new Date(lastTimestampRef.current) : new Date(Date.now() - 60000)
        const data = await eventsApi.getLiveFeed(50, since)
        const eventsData = Array.isArray(data) ? data : (data ? [data] : [])

        if (eventsData.length > 0) {
          // Add new events to the top
          setEvents(prev => {
            const newEvents = eventsData.filter(e => !prev.some(pe => pe.id === e.id))
            if (newEvents.length > 0) {
              lastTimestampRef.current = newEvents[0].timestamp
              return [...newEvents, ...prev].slice(0, 100)
            }
            return prev
          })
        }
      } catch (err) {
        console.error('Live feed error:', err)
      }
    }, 5000)

    return () => clearInterval(interval)
  }, [fetchInitial, paused])

  // Filter events - safely handle events not being an array
  const validEvents = Array.isArray(events) ? events : []
  const filteredEvents = validEvents.filter(e => {
    if (filter === 'all') return true
    if (filter === 'alerts') return e.severity !== 'info'
    return e.log_type === filter
  })

  const formatTime = (timestamp) => {
    return new Date(timestamp).toLocaleTimeString('en-US', {
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    })
  }

  const getEventIcon = (logType) => {
    const Icon = eventIcons[logType] || Terminal
    return <Icon className="w-4 h-4" />
  }

  if (loading && events.length === 0) {
    return (
      <div className="h-64 bg-dark-800 border-t border-dark-700 flex items-center justify-center">
        <div className="text-center">
          <div className="spinner mx-auto mb-2" />
          <p className="text-dark-500 text-sm">Loading live feed...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="bg-dark-800 border-t border-dark-700 h-64 lg:h-72 flex flex-col overflow-hidden animate-slide-in">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-dark-700 bg-dark-800/80 backdrop-blur-sm">
        <div className="flex items-center gap-3">
          <button
            onClick={onClose}
            className="p-1.5 rounded hover:bg-dark-700 text-dark-400 hover:text-dark-100 transition-colors"
            aria-label="Close live feed"
          >
            <X className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-cyber-500 animate-pulse" />
            <span className="font-medium text-dark-100">Live Feed</span>
            <span className="px-2 py-0.5 text-xs bg-dark-700 rounded text-dark-400 font-mono">
              {filteredEvents.length} events
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Pause/Resume */}
          <button
            onClick={() => setPaused(!paused)}
            className={clsx(
              'px-3 py-1.5 text-xs font-medium rounded-lg transition-colors',
              paused
                ? 'bg-alert-medium/20 text-alert-medium border border-alert-medium/30 hover:bg-alert-medium/30'
                : 'bg-dark-700 text-dark-300 border border-dark-600 hover:bg-dark-600'
            )}
            aria-pressed={paused}
          >
            {paused ? 'Resume' : 'Pause'}
          </button>

          {/* Filter */}
          <select
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="input-field text-xs py-1.5 px-2 min-w-[140px]"
            aria-label="Filter events"
          >
            <option value="all">All Events</option>
            <option value="alerts">Alerts Only</option>
            <option value="login">Logins</option>
            <option value="firewall">Firewall</option>
            <option value="network">Network</option>
            <option value="process">Process</option>
            <option value="file_access">File Access</option>
          </select>
        </div>
      </div>

      {/* Event List */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2" ref={feedRef}>
        {error && (
          <div className="text-center py-4 text-alert-critical text-sm">
            Error loading feed: {error}
          </div>
        )}

        {filteredEvents.length === 0 && !loading && (
          <div className="empty-state h-full">
            <Clock className="empty-state-icon" />
            <p className="empty-state-text">No events match current filter</p>
          </div>
        )}

        {filteredEvents.map((event) => (
          <div
            key={event.id}
            className={clsx(
              'alert-row p-3 rounded-r-lg animate-fade-in',
              severityColors[event.severity] || severityColors.info
            )}
          >
            <div className="flex items-start gap-3">
              {/* Time & Icon */}
              <div className="flex-shrink-0 flex flex-col items-center gap-1">
                <span className="font-mono text-xs text-dark-400 tabular-nums">
                  {formatTime(event.timestamp)}
                </span>
                <div className="w-8 h-8 rounded-lg bg-dark-900/50 flex items-center justify-center text-dark-500">
                  {getEventIcon(event.log_type)}
                </div>
              </div>

              {/* Event Details */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <span className={clsx(
                    'px-2 py-0.5 text-xs font-medium rounded uppercase',
                    `badge-${event.severity}`
                  )}>
                    {event.severity}
                  </span>
                  <span className="px-2 py-0.5 text-xs font-medium rounded bg-dark-700 text-dark-300 uppercase">
                    {event.log_type ? event.log_type.replace('_', ' ') : 'unknown'}
                  </span>
                  {event.event_id && (
                    <span className="px-2 py-0.5 text-xs font-mono rounded bg-dark-700 text-dark-400">
                      Event {event.event_id}
                    </span>
                  )}
                </div>
                <p className="text-sm text-dark-200 font-mono truncate">{event.message}</p>
                <div className="flex flex-wrap gap-3 mt-1 text-xs text-dark-500">
                  {event.source_ip && (
                    <span className="flex items-center gap-1">
                      <span className="font-mono">{event.source_ip}</span>
                    </span>
                  )}
                  {event.username && (
                    <span className="flex items-center gap-1">
                      <span className="font-mono">@{event.username}</span>
                    </span>
                  )}
                  {event.destination_ip && (
                    <span className="flex items-center gap-1">
                      <span className="font-mono">→ {event.destination_ip}</span>
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}