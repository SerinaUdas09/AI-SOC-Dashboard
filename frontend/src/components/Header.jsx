import { useState, useEffect } from 'react'
import {
  Menu,
  Bell,
  RefreshCw,
  Database,
  Wifi,
  WifiOff,
  Loader2,
  Sun,
  Moon
} from 'lucide-react'
import { clsx } from 'clsx'

export default function Header({ onMenuClick, onLiveFeedToggle, liveFeedOpen }) {
  // Simulating user auth state
  const [user, setUser] = useState({ username: 'admin', role: 'admin' })
  const [time, setTime] = useState(new Date())
  const [apiStatus, setApiStatus] = useState('checking') // checking, connected, disconnected
  const [darkMode, setDarkMode] = useState(true)

  const handleLogout = () => {
    // In a real app, this would clear tokens
    console.log('Logging out...')
  }

  // Update time every second
  useEffect(() => {
    const interval = setInterval(() => setTime(new Date()), 1000)
    return () => clearInterval(interval)
  }, [])

  // Check API status
  useEffect(() => {
    const checkApi = async () => {
      try {
        const res = await fetch('/health')
        if (res.ok) setApiStatus('connected')
        else setApiStatus('disconnected')
      } catch {
        setApiStatus('disconnected')
      }
    }
    checkApi()
    const interval = setInterval(checkApi, 30000)
    return () => clearInterval(interval)
  }, [])

  const formatTime = (date) => {
    return date.toLocaleTimeString('en-US', {
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    })
  }

  const formatDate = (date) => {
    return date.toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    })
  }

  return (
    <header className="h-16 bg-dark-800/80 backdrop-blur-sm border-b border-dark-700 sticky top-0 z-30 flex items-center justify-between px-4 md:px-6">
      {/* Left: Menu + Title */}
      <div className="flex items-center gap-4">
        <button
          onClick={onMenuClick}
          className="lg:hidden p-2 rounded-lg hover:bg-dark-700 text-dark-400 hover:text-dark-100 transition-colors"
          aria-label="Open menu"
        >
          <Menu className="w-6 h-6" />
        </button>
        <div className="hidden sm:block">
          <h1 className="text-lg font-bold text-dark-100">AI SOC Dashboard</h1>
        </div>
      </div>

      {/* Center: Simulation Badge + Date/Time */}
      <div className="flex flex-col items-center gap-1">
        <div className="px-2 py-0.5 rounded bg-cyber-600/20 text-cyber-400 text-[10px] font-bold uppercase tracking-wider border border-cyber-500/30">
          Simulation Mode
        </div>
        <div className="hidden md:flex items-center gap-3">
          <span className="text-sm font-mono text-cyber-400 tabular-nums">{formatTime(time)}</span>
          <span className="text-xs text-dark-500">{formatDate(time)}</span>
        </div>
      </div>

      {/* Right: User Profile & Actions */}
      <div className="flex items-center gap-3">
        {/* User Profile Widget */}
        <div className="hidden md:flex items-center gap-3 pr-4 border-r border-dark-700">
          <div className="text-right">
            <p className="text-sm font-medium text-dark-100">{user.username}</p>
            <span className="text-[10px] uppercase font-bold text-cyber-400 bg-cyber-600/10 px-1.5 py-0.5 rounded">{user.role}</span>
          </div>
          <button onClick={handleLogout} className="text-xs text-dark-400 hover:text-alert-critical transition-colors">Logout</button>
        </div>

        {/* API Status */}
        <div className="hidden lg:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-dark-700/50 border border-dark-600">
          <div className={clsx(
            'w-2 h-2 rounded-full',
            apiStatus === 'connected' && 'bg-cyber-500 animate-pulse',
            apiStatus === 'disconnected' && 'bg-alert-critical',
            apiStatus === 'checking' && 'bg-alert-medium animate-pulse'
          )} />
          <span className="text-xs font-medium text-dark-300 capitalize">{apiStatus}</span>
        </div>

        {/* Live Feed Toggle */}
        <button
          onClick={onLiveFeedToggle}
          className={clsx(
            'p-2 rounded-lg transition-colors relative',
            liveFeedOpen
              ? 'bg-cyber-600/20 text-cyber-400 border border-cyber-500/30'
              : 'text-dark-400 hover:bg-dark-700 hover:text-dark-100'
          )}
          aria-label={liveFeedOpen ? 'Hide live feed' : 'Show live feed'}
          aria-pressed={liveFeedOpen}
        >
          <Bell className="w-5 h-5" />
          {liveFeedOpen && (
            <span className="absolute -top-1 -right-1 w-2 h-2 bg-cyber-500 rounded-full animate-blink" />
          )}
        </button>

        {/* Theme Toggle */}
        <button
          onClick={() => setDarkMode(!darkMode)}
          className="p-2 rounded-lg text-dark-400 hover:bg-dark-700 hover:text-dark-100 transition-colors"
          aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
        >
          {darkMode ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
        </button>
      </div>
    </header>
  )
}