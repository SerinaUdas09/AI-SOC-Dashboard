import { useState, useEffect, useCallback } from 'react'
import {
  FileText,
  Download,
  RefreshCw,
  Loader2,
  Shield,
  AlertTriangle,
  Clock,
  BarChart2,
  FileCheck,
  X,
  ExternalLink,
  Sparkles,
  Eye,
} from 'lucide-react'
import { reportsApi, incidentsApi } from '../utils/api'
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

const formatDate = (dateStr) => {
  if (!dateStr) return '-'
  const date = new Date(dateStr)
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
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

export default function Reports() {
  const [incidents, setIncidents] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [executiveSummary, setExecutiveSummary] = useState(null)
  const [summaryLoading, setSummaryLoading] = useState(false)
  const [selectedIncident, setSelectedIncident] = useState(null)
  const [generatingReport, setGeneratingReport] = useState(null)
  const [reportContent, setReportContent] = useState(null)
  const [reportFormat, setReportFormat] = useState('html')
  const [hoursRange, setHoursRange] = useState(168)

  const fetchIncidents = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const data = await incidentsApi.getAll({ page: 1, page_size: 100, sort_by: 'timestamp', sort_order: 'desc' })
      setIncidents(data.items || data)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [])

  const fetchExecutiveSummary = useCallback(async () => {
    setSummaryLoading(true)
    try {
      const data = await reportsApi.getExecutiveSummary(hoursRange)
      setExecutiveSummary(data)
    } catch (err) {
      setError(err.message)
    } finally {
      setSummaryLoading(false)
    }
  }, [hoursRange])

  useEffect(() => {
    fetchIncidents()
  }, [fetchIncidents])

  useEffect(() => {
    fetchExecutiveSummary()
  }, [fetchExecutiveSummary])

  const handleGenerateReport = async (incidentId, format) => {
    setGeneratingReport(incidentId)
    setReportFormat(format)
    try {
      const data = await reportsApi.generateIncidentReport(incidentId, format)
      setReportContent(data)
      setSelectedIncident(incidents.find(i => i.id === incidentId) || null)
    } catch (err) {
      setError(err.message)
    } finally {
      setGeneratingReport(null)
    }
  }

  const handleDownloadReport = async (incidentId, format) => {
    try {
      const blob = await reportsApi.downloadIncidentReport(incidentId, format)
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `incident-${incidentId}-report.${format}`
      document.body.appendChild(a)
      a.click()
      window.URL.revokeObjectURL(url)
      document.body.removeChild(a)
    } catch (err) {
      setError(err.message)
    }
  }

  const handlePrintReport = () => {
    if (reportContent) {
      const printWindow = window.open('', '_blank')
      printWindow.document.write(`
        <!DOCTYPE html>
        <html>
        <head>
          <title>Incident Report</title>
          <style>
            body { font-family: system-ui, sans-serif; padding: 20px; max-width: 800px; margin: 0 auto; }
            pre { white-space: pre-wrap; word-wrap: break-word; }
            @media print { body { padding: 0; } }
          </style>
        </head>
        <body>${reportContent}</body>
        </html>
      `)
      printWindow.document.close()
      printWindow.print()
    }
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-dark-100">Reports</h1>
          <p className="text-dark-500 mt-1">Generate and download incident reports and executive summaries</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="text-sm text-dark-500">Time Range:</span>
            <select
              value={hoursRange}
              onChange={(e) => { setHoursRange(Number(e.target.value)); }}
              className="input-field text-sm py-1.5 px-2 w-auto"
            >
              <option value={24}>Last 24 Hours</option>
              <option value={168}>Last 7 Days</option>
              <option value={720}>Last 30 Days</option>
            </select>
          </div>
          <button onClick={fetchExecutiveSummary} disabled={summaryLoading} className="btn-secondary flex items-center gap-2">
            <RefreshCw className={clsx('w-4 h-4', summaryLoading && 'animate-spin')} />
            Refresh Summary
          </button>
        </div>
      </div>

      {/* Error Banner */}
      {error && (
        <div className="bg-alert-critical/10 border border-alert-critical/30 text-alert-critical rounded-lg p-4 flex items-center justify-between">
          <span>Error: {error}</span>
          <button onClick={() => { fetchIncidents(); fetchExecutiveSummary(); }} className="btn-secondary text-sm">Retry</button>
        </div>
      )}

      {/* Executive Summary */}
      <div className="card">
        <div className="p-4 border-b border-dark-700 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-dark-100 flex items-center gap-2">
            <BarChart2 className="w-5 h-5 text-cyber-400" />
            Executive Summary
          </h2>
          <span className="text-sm text-dark-500">Last {hoursRange} hours</span>
        </div>
        <div className="p-4">
          {summaryLoading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="spinner mr-3" />
              <span className="text-dark-500">Loading summary...</span>
            </div>
          ) : executiveSummary ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
              <div className="bg-dark-900/50 border border-dark-700 rounded-lg p-4">
                <p className="text-sm text-dark-500">Total Incidents</p>
                <p className="text-3xl font-bold text-dark-100 mt-1">{executiveSummary.total_incidents}</p>
              </div>
              <div className="bg-dark-900/50 border border-dark-700 rounded-lg p-4">
                <p className="text-sm text-dark-500">Critical Incidents</p>
                <p className="text-3xl font-bold text-alert-critical mt-1">{executiveSummary.critical_incidents}</p>
              </div>
              <div className="bg-dark-900/50 border border-dark-700 rounded-lg p-4">
                <p className="text-sm text-dark-500">Total Alerts</p>
                <p className="text-3xl font-bold text-dark-100 mt-1">{(executiveSummary.total_alerts || 0).toLocaleString()}</p>
              </div>
              <div className="bg-dark-900/50 border border-dark-700 rounded-lg p-4">
                <p className="text-sm text-dark-500">Avg Resolution Time</p>
                <p className="text-3xl font-bold text-dark-100 mt-1">{executiveSummary.avg_resolution_hours?.toFixed(1) || 'N/A'}h</p>
              </div>
            </div>
          ) : (
            <p className="text-dark-500 text-center py-4">No summary data available</p>
          )}

          {executiveSummary && (
            <div className="bg-dark-900/50 border border-dark-700 rounded-lg p-4">
              <h3 className="font-medium text-dark-300 mb-3">Key Findings</h3>
              <div className="prose prose-dark max-w-none text-sm text-dark-400 whitespace-pre-wrap">
                {executiveSummary.summary || 'No summary generated.'}
              </div>
              {executiveSummary.top_threats && executiveSummary.top_threats.length > 0 && (
                <div className="mt-4">
                  <h4 className="font-medium text-dark-300 mb-2">Top Threats</h4>
                  <div className="flex flex-wrap gap-2">
                    {executiveSummary.top_threats.map((threat, idx) => (
                      <span key={idx} className="px-2 py-1 text-xs bg-dark-700 rounded font-mono text-cyber-400">{threat}</span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Incident Reports */}
      <div className="card">
        <div className="p-4 border-b border-dark-700">
          <h2 className="text-lg font-semibold text-dark-100 flex items-center gap-2">
            <FileText className="w-5 h-5 text-cyber-400" />
            Incident Reports
          </h2>
        </div>
        <div className="p-4">
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <label className="text-sm text-dark-400">Format:</label>
            <div className="flex gap-2">
              <button
                onClick={() => setReportFormat('html')}
                className={clsx('px-3 py-1.5 text-sm rounded transition-colors', reportFormat === 'html' ? 'bg-cyber-600/20 text-cyber-400 border border-cyber-500/30' : 'bg-dark-700 text-dark-300 hover:bg-dark-600')}
              >
                HTML
              </button>
              <button
                onClick={() => setReportFormat('json')}
                className={clsx('px-3 py-1.5 text-sm rounded transition-colors', reportFormat === 'json' ? 'bg-cyber-600/20 text-cyber-400 border border-cyber-500/30' : 'bg-dark-700 text-dark-300 hover:bg-dark-600')}
              >
                JSON
              </button>
              <button
                onClick={() => setReportFormat('text')}
                className={clsx('px-3 py-1.5 text-sm rounded transition-colors', reportFormat === 'text' ? 'bg-cyber-600/20 text-cyber-400 border border-cyber-500/30' : 'bg-dark-700 text-dark-300 hover:bg-dark-600')}
              >
                Text
              </button>
            </div>
          </div>

          {loading && incidents.length === 0 ? (
            <div className="h-64 flex items-center justify-center">
              <div className="text-center">
                <Loader2 className="spinner mx-auto mb-4" />
                <p className="text-dark-500">Loading incidents...</p>
              </div>
            </div>
          ) : incidents.length === 0 ? (
            <div className="empty-state h-64">
              <FileText className="empty-state-icon" />
              <p className="empty-state-text">No incidents available</p>
              <p className="text-dark-500 text-sm mt-2">Create incidents from alerts first</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="table w-full">
                <thead>
                  <tr>
                    <th className="text-left w-12">#</th>
                    <th className="text-left">Title</th>
                    <th className="text-left w-24">Severity</th>
                    <th className="text-left w-32">Status</th>
                    <th className="text-left w-20">Alerts</th>
                    <th className="text-left w-40">Created</th>
                    <th className="text-right w-48">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {incidents.map((incident) => (
                    <tr key={incident.id} className={clsx('hover:bg-dark-700/50', `alert-row-${incident.severity}`)}>
                      <td className="font-mono text-dark-400">#{incident.id}</td>
                      <td className="font-medium text-dark-300 truncate max-w-xs" title={incident.title}>{incident.title}</td>
                      <td>
                        <span className={clsx('px-2 py-0.5 text-xs font-medium rounded uppercase', `badge-${incident.severity}`)}>
                          {incident.severity}
                        </span>
                      </td>
                      <td>
                        <span className={clsx('px-2 py-0.5 text-xs font-medium rounded',
                          incident.status === 'open' ? 'bg-alert-info/20 text-alert-info' :
                          incident.status === 'investigating' ? 'bg-alert-medium/20 text-alert-medium' :
                          incident.status === 'resolved' ? 'bg-alert-low/20 text-alert-low' :
                          'bg-dark-600/50 text-dark-500'
                        )}>
                          {incident.status}
                        </span>
                      </td>
                      <td className="font-mono text-dark-400 text-center">{incident.alert_count}</td>
                      <td className="text-dark-500 text-sm">{formatDateShort(incident.timestamp)}</td>
                      <td className="text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => handleGenerateReport(incident.id, reportFormat)}
                            disabled={generatingReport === incident.id}
                            className="btn-secondary text-sm flex items-center gap-1"
                          >
                            {generatingReport === incident.id ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <FileCheck className="w-4 h-4" />
                            )}
                            Generate
                          </button>
                          <button
                            onClick={() => handleDownloadReport(incident.id, reportFormat)}
                            disabled={generatingReport === incident.id}
                            className="btn-secondary text-sm flex items-center gap-1"
                          >
                            <Download className="w-4 h-4" />
                            Download
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Report Preview Modal */}
      {reportContent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in" onClick={() => setReportContent(null)}>
          <div className="bg-dark-800 border border-dark-700 rounded-xl max-w-4xl w-full max-h-[90vh] overflow-hidden animate-slide-up" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between p-4 border-b border-dark-700">
              <div className="flex items-center gap-3">
                <FileText className="w-5 h-5 text-cyber-400" />
                <div>
                  <h3 className="font-semibold text-dark-100">Report Preview - Incident #{selectedIncident?.id}</h3>
                  <p className="text-sm text-dark-500">Format: {reportFormat.toUpperCase()}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={handlePrintReport}
                  className="btn-secondary text-sm flex items-center gap-1"
                >
                  <Eye className="w-4 h-4" />
                  Print
                </button>
                <button
                  onClick={() => handleDownloadReport(selectedIncident?.id, reportFormat)}
                  className="btn-secondary text-sm flex items-center gap-1"
                >
                  <Download className="w-4 h-4" />
                  Download
                </button>
                <button
                  onClick={() => { setReportContent(null); setSelectedIncident(null); }}
                  className="p-2 rounded hover:bg-dark-700 text-dark-400 hover:text-dark-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="p-4 overflow-auto max-h-[calc(90vh-140px)]">
              {reportFormat === 'html' ? (
                <div
                  className="prose prose-dark max-w-none p-4 bg-white text-dark-900 rounded"
                  dangerouslySetInnerHTML={{ __html: reportContent }}
                />
              ) : (
                <pre className="bg-dark-900 border border-dark-700 rounded-lg p-4 text-sm text-dark-300 overflow-auto font-mono max-h-[60vh]">
                  {reportContent}
                </pre>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}