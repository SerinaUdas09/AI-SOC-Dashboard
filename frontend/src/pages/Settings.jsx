import { useState, useEffect, useCallback } from 'react'
import {
  RefreshCw,
  Loader2,
  Shield,
  Plus,
  Edit,
  Trash2,
  ToggleLeft,
  ToggleRight,
  Eye,
  X,
  Save,
  AlertTriangle,
  Wifi,
  Server,
  Terminal,
  Lock,
  Users,
  Network,
  Clock,
  FileText,
  ChevronLeft,
  ChevronRight,
  Search,
  Filter,
  Download,
  Brain,
} from 'lucide-react'
import { rulesApi } from '../utils/api'
import { clsx } from 'clsx'

const ruleTypeIcons = {
  brute_force: Shield,
  suspicious_ip: AlertTriangle,
  unusual_time: Clock,
  port_scan: Network,
  c2_beacon: Wifi,
  lateral_movement: Users,
  privilege_escalation: Shield,
  data_exfiltration: FileText,
  suspicious_process: Terminal,
  credential_access: Lock,
}

const ruleTypeLabels = {
  brute_force: 'Brute Force Detection',
  suspicious_ip: 'Suspicious IP Detection',
  unusual_time: 'Unusual Time Access',
  port_scan: 'Port Scan Detection',
  c2_beacon: 'C2 Beacon Detection',
  lateral_movement: 'Lateral Movement',
  privilege_escalation: 'Privilege Escalation',
  data_exfiltration: 'Data Exfiltration',
  suspicious_process: 'Suspicious Process',
  credential_access: 'Credential Access',
}

const severityColors = {
  critical: 'text-alert-critical',
  high: 'text-alert-high',
  medium: 'text-alert-medium',
  low: 'text-alert-low',
  info: 'text-alert-info',
}

const mitreTactics = {
  brute_force: ['T1110'],
  suspicious_ip: ['T1190'],
  unusual_time: ['T1078'],
  port_scan: ['T1046'],
  c2_beacon: ['T1071'],
  lateral_movement: ['T1021'],
  privilege_escalation: ['T1068'],
  data_exfiltration: ['T1041'],
  suspicious_process: ['T1059'],
  credential_access: ['T1003'],
}

export default function Settings() {
  const [rules, setRules] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [showModal, setShowModal] = useState(false)
  const [editingRule, setEditingRule] = useState(null)
  const [formData, setFormData] = useState({
    name: '',
    rule_type: '',
    description: '',
    severity: 'medium',
    enabled: true,
    config: {},
  })
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(null)
  const [toggling, setToggling] = useState(null)
  const [ruleTypes, setRuleTypes] = useState([])
  const [activeTab, setActiveTab] = useState('rules')

  const fetchRules = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const data = await rulesApi.getAll()
      setRules(data)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [])

  const fetchRuleTypes = useCallback(async () => {
    try {
      const data = await rulesApi.getTypes()
      setRuleTypes(data)
    } catch (err) {
      console.error('Failed to fetch rule types:', err)
    }
  }, [])

  useEffect(() => {
    fetchRules()
    fetchRuleTypes()
  }, [fetchRules, fetchRuleTypes])

  const handleOpenModal = (rule = null) => {
    if (rule) {
      setEditingRule(rule)
      setFormData({
        name: rule.name,
        rule_type: rule.rule_type,
        description: rule.description,
        severity: rule.severity,
        enabled: rule.enabled,
        config: rule.config || {},
      })
    } else {
      setEditingRule(null)
      setFormData({
        name: '',
        rule_type: '',
        description: '',
        severity: 'medium',
        enabled: true,
        config: {},
      })
    }
    setShowModal(true)
  }

  const handleCloseModal = () => {
    setShowModal(false)
    setEditingRule(null)
  }

  const handleInputChange = (field, value) => {
    setFormData(prev => ({ ...prev, [field]: value }))
  }

  const handleConfigChange = (key, value) => {
    setFormData(prev => ({ ...prev, config: { ...prev.config, [key]: value } }))
  }

  const handleSave = async () => {
    if (!formData.name || !formData.rule_type) {
      setError('Name and rule type are required')
      return
    }
    setSaving(true)
    try {
      if (editingRule) {
        await rulesApi.update(editingRule.id, formData)
      } else {
        await rulesApi.create(formData)
      }
      handleCloseModal()
      fetchRules()
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const handleToggle = async (rule) => {
    setToggling(rule.id)
    try {
      await rulesApi.toggle(rule.id)
      fetchRules()
    } catch (err) {
      setError(err.message)
    } finally {
      setToggling(null)
    }
  }

  const handleDelete = async (rule) => {
    if (!window.confirm(`Delete rule "${rule.name}"? This cannot be undone.`)) return
    setDeleting(rule.id)
    try {
      await rulesApi.delete(rule.id)
      fetchRules()
    } catch (err) {
      setError(err.message)
    } finally {
      setDeleting(null)
    }
  }

  const getDefaultConfig = (ruleType) => {
    const defaults = {
      brute_force: { threshold: 5, window_minutes: 15 },
      suspicious_ip: { threshold: 3, window_minutes: 60, known_bad_ips: [] },
      unusual_time: { start_hour: 22, end_hour: 6, timezone: 'UTC' },
      port_scan: { threshold: 20, window_minutes: 60 },
      c2_beacon: { interval_min: 30, interval_max: 3600, jitter_threshold: 0.3 },
      lateral_movement: { threshold: 3, window_minutes: 60 },
      privilege_escalation: { threshold: 2, window_minutes: 60 },
      data_exfiltration: { threshold_mb: 100, window_minutes: 60 },
      suspicious_process: { suspicious_commands: ['powershell -enc', 'cmd /c', 'wmic', 'rundll32'] },
      credential_access: { threshold: 3, window_minutes: 60 },
    }
    return defaults[ruleType] || {}
  }

  const getConfigFields = (ruleType) => {
    const configs = {
      brute_force: [
        { key: 'threshold', label: 'Failure Threshold', type: 'number', min: 1, max: 100, step: 1 },
        { key: 'window_minutes', label: 'Time Window (minutes)', type: 'number', min: 1, max: 1440, step: 1 },
      ],
      suspicious_ip: [
        { key: 'threshold', label: 'Alert Threshold', type: 'number', min: 1, max: 100, step: 1 },
        { key: 'window_minutes', label: 'Time Window (minutes)', type: 'number', min: 1, max: 1440, step: 1 },
        { key: 'known_bad_ips', label: 'Known Bad IPs (comma-separated)', type: 'textarea' },
      ],
      unusual_time: [
        { key: 'start_hour', label: 'Start Hour (0-23)', type: 'number', min: 0, max: 23, step: 1 },
        { key: 'end_hour', label: 'End Hour (0-23)', type: 'number', min: 0, max: 23, step: 1 },
        { key: 'timezone', label: 'Timezone', type: 'select', options: ['UTC', 'EST', 'PST', 'CET', 'JST'] },
      ],
      port_scan: [
        { key: 'threshold', label: 'Port Threshold', type: 'number', min: 1, max: 1000, step: 1 },
        { key: 'window_minutes', label: 'Time Window (minutes)', type: 'number', min: 1, max: 1440, step: 1 },
      ],
      c2_beacon: [
        { key: 'interval_min', label: 'Min Interval (seconds)', type: 'number', min: 1, max: 3600, step: 1 },
        { key: 'interval_max', label: 'Max Interval (seconds)', type: 'number', min: 1, max: 86400, step: 1 },
        { key: 'jitter_threshold', label: 'Jitter Threshold (0-1)', type: 'number', min: 0, max: 1, step: 0.1 },
      ],
      lateral_movement: [
        { key: 'threshold', label: 'Connection Threshold', type: 'number', min: 1, max: 100, step: 1 },
        { key: 'window_minutes', label: 'Time Window (minutes)', type: 'number', min: 1, max: 1440, step: 1 },
      ],
      privilege_escalation: [
        { key: 'threshold', label: 'Event Threshold', type: 'number', min: 1, max: 100, step: 1 },
        { key: 'window_minutes', label: 'Time Window (minutes)', type: 'number', min: 1, max: 1440, step: 1 },
      ],
      data_exfiltration: [
        { key: 'threshold_mb', label: 'Data Threshold (MB)', type: 'number', min: 1, max: 10000, step: 1 },
        { key: 'window_minutes', label: 'Time Window (minutes)', type: 'number', min: 1, max: 1440, step: 1 },
      ],
      suspicious_process: [
        { key: 'suspicious_commands', label: 'Suspicious Commands (comma-separated)', type: 'textarea' },
      ],
      credential_access: [
        { key: 'threshold', label: 'Event Threshold', type: 'number', min: 1, max: 100, step: 1 },
        { key: 'window_minutes', label: 'Time Window (minutes)', type: 'number', min: 1, max: 1440, step: 1 },
      ],
    }
    return configs[ruleType] || []
  }

  const renderConfigFields = () => {
    const fields = getConfigFields(formData.rule_type)
    if (fields.length === 0) return null

    return (
      <div className="space-y-3 pt-3 border-t border-dark-700">
        <h4 className="font-medium text-dark-300">Rule Configuration</h4>
        {fields.map(field => (
          <div key={field.key} className="space-y-1">
            <label className="text-sm text-dark-400">{field.label}</label>
            {field.type === 'number' && (
              <input
                type="number"
                value={formData.config[field.key] ?? ''}
                onChange={(e) => handleConfigChange(field.key, e.target.value ? Number(e.target.value) : null)}
                min={field.min}
                max={field.max}
                step={field.step}
                className="input-field"
              />
            )}
            {field.type === 'textarea' && (
              <textarea
                value={Array.isArray(formData.config[field.key]) ? formData.config[field.key].join(', ') : (formData.config[field.key] || '')}
                onChange={(e) => handleConfigChange(field.key, e.target.value.split(',').map(s => s.trim()).filter(Boolean))}
                className="input-field min-h-[80px] font-mono text-sm"
                placeholder="Comma-separated values"
              />
            )}
            {field.type === 'select' && (
              <select
                value={formData.config[field.key] || field.options[0]}
                onChange={(e) => handleConfigChange(field.key, e.target.value)}
                className="input-field"
              >
                {field.options.map(opt => <option key={opt} value={opt}>{opt}</option>)}
              </select>
            )}
          </div>
        ))}
      </div>
    )
  }

  return (
    <>
      <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-dark-100">Settings</h1>
          <p className="text-dark-500 mt-1">Configure detection rules and system settings</p>
        </div>
        <div className="flex items-center gap-3">
          <button onClick={fetchRules} disabled={loading} className="btn-secondary flex items-center gap-2">
            <RefreshCw className={clsx('w-4 h-4', loading && 'animate-spin')} />
            Refresh
          </button>
        </div>
      </div>

      {/* Error Banner */}
      {error && (
        <div className="bg-alert-critical/10 border border-alert-critical/30 text-alert-critical rounded-lg p-4 flex items-center justify-between">
          <span>Error: {error}</span>
          <button onClick={() => setError(null)} className="btn-secondary text-sm">Dismiss</button>
        </div>
      )}

      {/* Tabs */}
      <div className="card">
        <div className="border-b border-dark-700">
          <nav className="flex gap-1 p-1" aria-label="Settings tabs">
            <button
              onClick={() => setActiveTab('rules')}
              className={clsx(
                'px-4 py-2 text-sm font-medium rounded-lg transition-colors',
                activeTab === 'rules'
                  ? 'bg-cyber-600/20 text-cyber-400'
                  : 'text-dark-400 hover:text-dark-100 hover:bg-dark-700'
              )}
            >
              <Shield className="w-4 h-4 inline mr-1" />
              Detection Rules
            </button>
            <button
              onClick={() => setActiveTab('ai')}
              className={clsx(
                'px-4 py-2 text-sm font-medium rounded-lg transition-colors',
                activeTab === 'ai'
                  ? 'bg-cyber-600/20 text-cyber-400'
                  : 'text-dark-400 hover:text-dark-100 hover:bg-dark-700'
              )}
            >
              <FileText className="w-4 h-4 inline mr-1" />
              AI Explanation
            </button>
            <button
              onClick={() => setActiveTab('system')}
              className={clsx(
                'px-4 py-2 text-sm font-medium rounded-lg transition-colors',
                activeTab === 'system'
                  ? 'bg-cyber-600/20 text-cyber-400'
                  : 'text-dark-400 hover:text-dark-100 hover:bg-dark-700'
              )}
            >
              <Server className="w-4 h-4 inline mr-1" />
              System
            </button>
          </nav>
        </div>

        <div className="p-4">
          {/* Detection Rules Tab */}
          {activeTab === 'rules' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-dark-100">Detection Rules</h2>
                <button onClick={() => handleOpenModal()} className="btn-primary flex items-center gap-2">
                  <Plus className="w-4 h-4" />
                  Add Rule
                </button>
              </div>

              {loading && rules.length === 0 ? (
                <div className="h-64 flex items-center justify-center">
                  <div className="text-center">
                    <Loader2 className="spinner mx-auto mb-4" />
                    <p className="text-dark-500">Loading rules...</p>
                  </div>
                </div>
              ) : rules.length === 0 ? (
                <div className="empty-state h-64">
                  <Shield className="empty-state-icon" />
                  <p className="empty-state-text">No detection rules configured</p>
                  <p className="text-dark-500 text-sm mt-2">Click "Add Rule" to create your first detection rule</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="table w-full">
                    <thead>
                      <tr>
                        <th className="text-left w-12">Status</th>
                        <th className="text-left">Name</th>
                        <th className="text-left w-40">Type</th>
                        <th className="text-left w-24">Severity</th>
                        <th className="text-left w-48">Configuration</th>
                        <th className="text-left w-32">MITRE ATT&CK</th>
                        <th className="text-right w-48">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rules.map((rule) => (
                        <tr key={rule.id} className="hover:bg-dark-700/50">
                          <td>
                            <button
                              onClick={() => handleToggle(rule)}
                              disabled={toggling === rule.id}
                              className={clsx(
                                'relative w-10 h-6 rounded-full transition-colors',
                                rule.enabled ? 'bg-cyber-600' : 'bg-dark-600'
                              )}
                              aria-pressed={rule.enabled}
                              aria-label={rule.enabled ? 'Disable rule' : 'Enable rule'}
                            >
                              <div className={clsx(
                                'absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform',
                                rule.enabled ? 'translate-x-5' : 'translate-x-0.5'
                              )} />
                              {toggling === rule.id && <Loader2 className="absolute inset-0 w-4 h-4 animate-spin mx-auto my-auto" />}
                            </button>
                          </td>
                          <td className="font-medium text-dark-100">{rule.name}</td>
                          <td>
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded bg-dark-700 text-dark-300">
                              {(() => {
                                const Icon = ruleTypeIcons[rule.rule_type];
                                return Icon ? <Icon className="w-3 h-3" /> : null;
                              })()}
                              {ruleTypeLabels[rule.rule_type] || rule.rule_type}
                            </span>
                          </td>
                          <td>
                            <span className={clsx('px-2 py-0.5 text-xs font-medium rounded uppercase', `badge-${rule.severity}`)}>
                              {rule.severity}
                            </span>
                          </td>
                          <td className="text-dark-400 text-sm font-mono max-w-xs truncate" title={JSON.stringify(rule.config)}>
                            {JSON.stringify(rule.config)}
                          </td>
                          <td>
                            <div className="flex flex-wrap gap-1">
                              {mitreTactics[rule.rule_type]?.map((tactic, idx) => (
                                <span key={idx} className="px-2 py-0.5 text-xs bg-dark-700 rounded font-mono text-cyber-400">{tactic}</span>
                              ))}
                            </div>
                          </td>
                          <td className="text-right">
                            <div className="flex items-center justify-end gap-1">
                              <button
                                onClick={() => handleOpenModal(rule)}
                                className="p-1.5 rounded hover:bg-dark-700 text-dark-400 hover:text-dark-100 transition-colors"
                                aria-label="Edit rule"
                              >
                                <Edit className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => handleDelete(rule)}
                                disabled={deleting === rule.id}
                                className="p-1.5 rounded hover:bg-dark-700 text-dark-400 hover:text-alert-critical transition-colors disabled:opacity-50"
                                aria-label="Delete rule"
                              >
                                {deleting === rule.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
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
          )}

          {/* AI Explanation Tab */}
          {activeTab === 'ai' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-semibold text-dark-100 mb-4">AI Explanation Settings</h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="card p-6">
                  <h3 className="font-medium text-dark-100 mb-4 flex items-center gap-2">
                    <FileText className="w-5 h-5 text-cyber-400" />
                    Explanation Backends
                  </h3>
                  <div className="space-y-4">
                    <div className="p-4 bg-dark-900/50 border border-dark-700 rounded-lg">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 bg-cyber-600/20 rounded-lg flex items-center justify-center">
                            <Terminal className="w-5 h-5 text-cyber-400" />
                          </div>
                          <div>
                            <p className="font-medium text-dark-100">Ollama (Local)</p>
                            <p className="text-sm text-dark-500">Run local LLMs via Ollama API</p>
                          </div>
                        </div>
                        <span className="px-2 py-1 text-xs font-medium rounded bg-cyber-600/20 text-cyber-400">Available</span>
                      </div>
                    </div>
                    <div className="p-4 bg-dark-900/50 border border-dark-700 rounded-lg">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 bg-cyber-600/20 rounded-lg flex items-center justify-center">
                            <Server className="w-5 h-5 text-cyber-400" />
                          </div>
                          <div>
                            <p className="font-medium text-dark-100">llama.cpp</p>
                            <p className="text-sm text-dark-500">High-performance local inference</p>
                          </div>
                        </div>
                        <span className="px-2 py-1 text-xs font-medium rounded bg-alert-medium/20 text-alert-medium">Optional</span>
                      </div>
                    </div>
                    <div className="p-4 bg-dark-900/50 border border-dark-700 rounded-lg">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 bg-cyber-600/20 rounded-lg flex items-center justify-center">
                            <Shield className="w-5 h-5 text-cyber-400" />
                          </div>
                          <div>
                            <p className="font-medium text-dark-100">Transformers (TinyLlama)</p>
                            <p className="text-sm text-dark-500">Python-based local inference</p>
                          </div>
                        </div>
                        <span className="px-2 py-1 text-xs font-medium rounded bg-alert-medium/20 text-alert-medium">Optional</span>
                      </div>
                    </div>
                    <div className="p-4 bg-dark-900/50 border border-dark-700 rounded-lg border-cyber-500/30">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 bg-cyber-600/20 rounded-lg flex items-center justify-center">
                            <Brain className="w-5 h-5 text-cyber-400" />
                          </div>
                          <div>
                            <p className="font-medium text-dark-100">Rules-Based Fallback</p>
                            <p className="text-sm text-dark-500">Deterministic explanations (always available)</p>
                          </div>
                        </div>
                        <span className="px-2 py-1 text-xs font-medium rounded bg-cyber-600/20 text-cyber-400">Active</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="card p-6">
                  <h3 className="font-medium text-dark-100 mb-4 flex items-center gap-2">
                    <AlertTriangle className="w-5 h-5 text-cyber-400" />
                    Explanation Features
                  </h3>
                  <div className="space-y-3">
                    {[
                      { label: 'Include MITRE ATT&CK mappings', enabled: true },
                      { label: 'Show detection rule logic', enabled: true },
                      { label: 'Provide remediation suggestions', enabled: true },
                      { label: 'Include related event context', enabled: true },
                      { label: 'Confidence scoring', enabled: true },
                      { label: 'Cache explanations for performance', enabled: false },
                    ].map((feature, idx) => (
                      <label key={idx} className="flex items-center justify-between cursor-pointer">
                        <span className="text-dark-300">{feature.label}</span>
                        <input
                          type="checkbox"
                          defaultChecked={feature.enabled}
                          className="w-4 h-4 rounded border-dark-600 text-cyber-600 focus:ring-cyber-500"
                        />
                      </label>
                    ))}
                  </div>
                </div>
              </div>

              <div className="card p-6">
                <h3 className="font-medium text-dark-100 mb-4 flex items-center gap-2">
                  <Shield className="w-5 h-5 text-cyber-400" />
                  Supported Detection Rules
                </h3>
                <p className="text-dark-500 mb-4">The AI explanation engine provides detailed explanations for all built-in detection rule types:</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {Object.entries(ruleTypeLabels).map(([key, label]) => (
                    <div key={key} className="p-3 bg-dark-900/50 border border-dark-700 rounded-lg flex items-center gap-3">
                      <div className="w-10 h-10 bg-cyber-600/20 rounded-lg flex items-center justify-center flex-shrink-0">
                        {(() => {
                          const Icon = ruleTypeIcons[key];
                          return Icon ? <Icon className="w-5 h-5 text-cyber-400" /> : null;
                        })()}
                      </div>
                      <div>
                        <p className="font-medium text-dark-100 text-sm">{label}</p>
                        <p className="text-xs text-dark-500">MITRE: {mitreTactics[key]?.join(', ') || 'N/A'}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* System Tab */}
          {activeTab === 'system' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-semibold text-dark-100 mb-4">System Configuration</h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="card p-6">
                  <h3 className="font-medium text-dark-100 mb-4 flex items-center gap-2">
                    <Server className="w-5 h-5 text-cyber-400" />
                    Database
                  </h3>
                  <div className="space-y-4">
                    <div>
                      <label className="text-sm text-dark-400 block mb-1">Database Path</label>
                      <input type="text" value="data/soc.db" className="input-field font-mono text-sm bg-dark-900" readOnly />
                    </div>
                    <div>
                      <label className="text-sm text-dark-400 block mb-1">Connection Pool Size</label>
                      <input type="number" value={5} className="input-field w-24" />
                    </div>
                    <button className="btn-secondary">Test Connection</button>
                  </div>
                </div>

                <div className="card p-6">
                  <h3 className="font-medium text-dark-100 mb-4 flex items-center gap-2">
                    <Network className="w-5 h-5 text-cyber-400" />
                    API Server
                  </h3>
                  <div className="space-y-4">
                    <div>
                      <label className="text-sm text-dark-400 block mb-1">Host</label>
                      <input type="text" value="0.0.0.0" className="input-field w-32 font-mono text-sm bg-dark-900" readOnly />
                    </div>
                    <div>
                      <label className="text-sm text-dark-400 block mb-1">Port</label>
                      <input type="number" value={8000} className="input-field w-24 font-mono text-sm bg-dark-900" readOnly />
                    </div>
                    <div>
                      <label className="text-sm text-dark-400 block mb-1">CORS Origins</label>
                      <input type="text" value="http://localhost:5173" className="input-field font-mono text-sm bg-dark-900" readOnly />
                    </div>
                  </div>
                </div>

                <div className="card p-6">
                  <h3 className="font-medium text-dark-100 mb-4 flex items-center gap-2">
                    <Shield className="w-5 h-5 text-cyber-400" />
                    Data Retention
                  </h3>
                  <div className="space-y-4">
                    <div>
                      <label className="text-sm text-dark-400 block mb-1">Event Log Retention (days)</label>
                      <input type="number" value={30} className="input-field w-24" />
                    </div>
                    <div>
                      <label className="text-sm text-dark-400 block mb-1">Alert Retention (days)</label>
                      <input type="number" value={90} className="input-field w-24" />
                    </div>
                    <div>
                      <label className="text-sm text-dark-400 block mb-1">Incident Retention (days)</label>
                      <input type="number" value={365} className="input-field w-24" />
                    </div>
                    <button className="btn-secondary">Save Retention Policy</button>
                  </div>
                </div>

                <div className="card p-6">
                  <h3 className="font-medium text-dark-100 mb-4 flex items-center gap-2">
                    <AlertTriangle className="w-5 h-5 text-alert-high" />
                    Danger Zone
                  </h3>
                  <div className="space-y-3">
                    <div className="p-4 bg-alert-critical/10 border border-alert-critical/30 rounded-lg">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="font-medium text-alert-critical">Clear All Events</p>
                          <p className="text-sm text-dark-500">Permanently delete all event logs</p>
                        </div>
                        <button className="btn-secondary text-alert-critical hover:bg-alert-critical/10 border-alert-critical/30 text-sm">Clear Events</button>
                      </div>
                    </div>
                    <div className="p-4 bg-alert-critical/10 border border-alert-critical/30 rounded-lg">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="font-medium text-alert-critical">Clear All Alerts</p>
                          <p className="text-sm text-dark-500">Permanently delete all alerts</p>
                        </div>
                        <button className="btn-secondary text-alert-critical hover:bg-alert-critical/10 border-alert-critical/30 text-sm">Clear Alerts</button>
                      </div>
                    </div>
                    <div className="p-4 bg-alert-critical/10 border border-alert-critical/30 rounded-lg">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="font-medium text-alert-critical">Clear All Incidents</p>
                          <p className="text-sm text-dark-500">Permanently delete all incidents</p>
                        </div>
                        <button className="btn-secondary text-alert-critical hover:bg-alert-critical/10 border-alert-critical/30 text-sm">Clear Incidents</button>
                      </div>
                    </div>
                    <div className="p-4 bg-alert-critical/10 border border-alert-critical/30 rounded-lg">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="font-medium text-alert-critical">Reset Detection Rules</p>
                          <p className="text-sm text-dark-500">Restore default detection rules</p>
                        </div>
                        <button className="btn-secondary text-alert-critical hover:bg-alert-critical/10 border-alert-critical/30 text-sm">Reset Rules</button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>

    {/* Add/Edit Rule Modal */}
    {showModal && (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in" onClick={handleCloseModal}>
        <div className="bg-dark-800 border border-dark-700 rounded-xl max-w-2xl w-full max-h-[90vh] overflow-hidden animate-slide-up" onClick={e => e.stopPropagation()}>
          <div className="flex items-center justify-between p-4 border-b border-dark-700">
            <h3 className="text-lg font-semibold text-dark-100">{editingRule ? 'Edit Detection Rule' : 'Add Detection Rule'}</h3>
            <button onClick={handleCloseModal} className="p-2 rounded hover:bg-dark-700 text-dark-400 hover:text-dark-100">
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="p-4 overflow-y-auto max-h-[calc(90vh-140px)]">
            <div className="space-y-4">
              <div>
                <label className="text-sm text-dark-400 block mb-1">Rule Name *</label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) => handleInputChange('name', e.target.value)}
                  placeholder="e.g., SSH Brute Force Detection"
                  className="input-field"
                />
              </div>

              <div>
                <label className="text-sm text-dark-400 block mb-1">Rule Type *</label>
                <select
                  value={formData.rule_type}
                  onChange={(e) => { handleInputChange('rule_type', e.target.value); handleConfigChange('config', getDefaultConfig(e.target.value)); }}
                  className="input-field"
                >
                  <option value="">Select rule type</option>
                  {Object.entries(ruleTypeLabels).map(([key, label]) => (
                    <option key={key} value={key}>{label}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-sm text-dark-400 block mb-1">Description</label>
                <textarea
                  value={formData.description}
                  onChange={(e) => handleInputChange('description', e.target.value)}
                  placeholder="Describe what this rule detects..."
                  className="input-field min-h-[80px]"
                  rows={3}
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-sm text-dark-400 block mb-1">Severity *</label>
                  <select
                    value={formData.severity}
                    onChange={(e) => handleInputChange('severity', e.target.value)}
                    className="input-field"
                  >
                    <option value="critical">Critical</option>
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="low">Low</option>
                    <option value="info">Info</option>
                  </select>
                </div>
                <div>
                  <label className="text-sm text-dark-400 block mb-1">Status</label>
                  <div className="flex items-center gap-3">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={formData.enabled}
                        onChange={(e) => handleInputChange('enabled', e.target.checked)}
                        className="w-4 h-4 rounded border-dark-600 text-cyber-600 focus:ring-cyber-500"
                      />
                      <span className="text-dark-300">Enabled</span>
                    </label>
                  </div>
                </div>
              </div>

              {renderConfigFields()}
            </div>
          </div>
          <div className="flex items-center justify-end gap-3 p-4 border-t border-dark-700">
            <button onClick={handleCloseModal} className="btn-secondary">Cancel</button>
            <button onClick={handleSave} disabled={saving} className="btn-primary flex items-center gap-2">
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              {editingRule ? 'Update Rule' : 'Create Rule'}
            </button>
          </div>
        </div>
      </div>
    )}
    </>
  )
}