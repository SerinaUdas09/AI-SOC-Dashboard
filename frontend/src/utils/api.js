const API_BASE = '/api'

class ApiError extends Error {
  constructor(message, status, data) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.data = data
  }
}

async function request(endpoint, options = {}) {
  const url = `${API_BASE}${endpoint}`
  const config = {
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
    ...options,
  }

  if (config.body && typeof config.body === 'object') {
    config.body = JSON.stringify(config.body)
  }

  try {
    const response = await fetch(url, config)

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}))
      throw new ApiError(
        errorData.detail || `HTTP error ${response.status}`,
        response.status,
        errorData
      )
    }

    const contentType = response.headers.get('content-type')
    if (contentType && contentType.includes('application/json')) {
      return await response.json()
    }

    return await response.text()
  } catch (error) {
    if (error instanceof ApiError) throw error
    throw new ApiError(error.message, 0, {})
  }
}

// Events API
export const eventsApi = {
  getAll: (params = {}) => {
    const searchParams = new URLSearchParams()
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        searchParams.append(key, value)
      }
    })
    return request(`/events/?${searchParams.toString()}`)
  },

  getStats: (hours = 24) => request(`/events/stats/summary?hours=${hours}`),

  getLiveFeed: (limit = 50, since = null) => {
    const params = new URLSearchParams({ limit: limit.toString() })
    if (since) params.append('since', since.toISOString())
    return request(`/events/live-feed?${params.toString()}`)
  },

  generate: (count = 100, daysBack = 7, attackScenarios = true) =>
    request(`/events/generate?count=${count}&days_back=${daysBack}&attack_scenarios=${attackScenarios}`, { method: 'POST' }),

  clear: () => request('/events/clear', { method: 'DELETE' }),
}

// Alerts API
export const alertsApi = {
  getAll: (params = {}) => {
    const searchParams = new URLSearchParams()
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        searchParams.append(key, value)
      }
    })
    return request(`/alerts/?${searchParams.toString()}`)
  },

  getStats: (hours = 24) => request(`/alerts/stats/summary?hours=${hours}`),

  getById: (id) => request(`/alerts/${id}`),

  getEvents: (id) => request(`/alerts/${id}/events`),

  explain: (id) => request(`/alerts/${id}/explain`),

  generateExplanation: (id) => request(`/alerts/${id}/explain`, { method: 'POST' }),

  update: (id, data) => request(`/alerts/${id}`, { method: 'PATCH', body: data }),

  analyze: (hours = 24) => request(`/alerts/analyze?hours=${hours}`, { method: 'POST' }),

  clear: () => request('/alerts/clear', { method: 'DELETE' }),
}

// Incidents API
export const incidentsApi = {
  getAll: (params = {}) => {
    const searchParams = new URLSearchParams()
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        searchParams.append(key, value)
      }
    })
    return request(`/incidents/?${searchParams.toString()}`)
  },

  getStats: (hours = 168) => request(`/incidents/stats/summary?hours=${hours}`),

  getById: (id) => request(`/incidents/${id}`),

  getTimeline: (id) => request(`/incidents/${id}/timeline`),

  explain: (id) => request(`/incidents/${id}/explain`),

  create: (data) => request('/incidents/', { method: 'POST', body: data }),

  update: (id, data) => request(`/incidents/${id}`, { method: 'PATCH', body: data }),

  autoCreate: (hours = 24, minAlerts = 3) =>
    request(`/incidents/auto-create?hours=${hours}&min_alerts=${minAlerts}`, { method: 'POST' }),

  clear: () => request('/incidents/clear', { method: 'DELETE' }),
}

// Dashboard API
export const dashboardApi = {
  getStats: (hours = 24) => request(`/dashboard/stats?hours=${hours}`),

  getEventsByHour: (hours = 24) => request(`/dashboard/charts/events-by-hour?hours=${hours}`),

  getEventsByType: (hours = 24) => request(`/dashboard/charts/events-by-type?hours=${hours}`),

  getAlertsBySeverity: (hours = 24) => request(`/dashboard/charts/alerts-by-severity?hours=${hours}`),

  getTopSourceIps: (hours = 24, limit = 10) => request(`/dashboard/charts/top-source-ips?hours=${hours}&limit=${limit}`),

  getTopAlertRules: (hours = 24, limit = 10) => request(`/dashboard/charts/top-alert-rules?hours=${hours}&limit=${limit}`),

  getAlertTimeline: (hours = 24) => request(`/dashboard/charts/alert-timeline?hours=${hours}`),

  getRecentAlerts: (limit = 10) => request(`/dashboard/recent-alerts?limit=${limit}`),

  getOpenIncidents: (limit = 10) => request(`/dashboard/open-incidents?limit=${limit}`),

  refreshStats: () => request('/dashboard/refresh-stats', { method: 'POST' }),

  initialize: () => request('/dashboard/initialize', { method: 'POST' }),
}

// Reports API
export const reportsApi = {
  generateIncidentReport: (incidentId, format = 'html') =>
    request(`/reports/incident/${incidentId}?format=${format}`),

  downloadIncidentReport: (incidentId, format = 'html') =>
    request(`/reports/incident/${incidentId}/download?format=${format}`),

  getExecutiveSummary: (hours = 168) => request(`/reports/executive-summary?hours=${hours}`),
}

// Rules API
export const rulesApi = {
  getAll: (enabledOnly = false, ruleType = null) => {
    const params = new URLSearchParams()
    if (enabledOnly) params.append('enabled_only', 'true')
    if (ruleType) params.append('rule_type', ruleType)
    return request(`/rules/?${params.toString()}`)
  },

  getById: (id) => request(`/rules/${id}`),

  create: (data) => request('/rules/', { method: 'POST', body: data }),

  update: (id, data) => request(`/rules/${id}`, { method: 'PATCH', body: data }),

  delete: (id) => request(`/rules/${id}`, { method: 'DELETE' }),

  toggle: (id) => request(`/rules/${id}/toggle`, { method: 'POST' }),

  getTypes: () => request('/rules/types/list'),
}

export { ApiError }