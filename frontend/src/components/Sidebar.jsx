import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import {
  LayoutDashboard,
  ListFilter,
  AlertTriangle,
  FileText,
  FileBarChart,
  Settings,
  ChevronLeft,
  ChevronRight,
  Shield,
  Activity,
  Bell,
  FolderGit2
} from 'lucide-react'
import { clsx } from 'clsx'

const navigation = [
  { name: 'Dashboard', href: '/', icon: LayoutDashboard, description: 'Overview & statistics' },
  { name: 'Events', href: '/events', icon: ListFilter, description: 'Security event logs' },
  { name: 'Alerts', href: '/alerts', icon: AlertTriangle, description: 'Security alerts' },
  { name: 'Incidents', href: '/incidents', icon: FileText, description: 'Incident management' },
  { name: 'Reports', href: '/reports', icon: FileBarChart, description: 'Reports & exports' },
  { name: 'Settings', href: '/settings', icon: Settings, description: 'Configuration' },
]

export default function Sidebar({ isOpen, onClose, currentPath }) {
  const [collapsed, setCollapsed] = useState(false)
  const location = useLocation()

  return (
    <>
      {/* Overlay for mobile */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-40 lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      {/* Sidebar */}
      <aside
        className={clsx(
          'fixed lg:relative z-50 h-full bg-dark-800 border-r border-dark-700 transition-all duration-300 flex flex-col',
          collapsed ? 'w-20' : 'w-64',
          isOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        )}
        aria-label="Main navigation"
      >
        {/* Logo & Toggle */}
        <div className="flex items-center justify-between h-16 px-4 border-b border-dark-700">
          {!collapsed && (
            <Link to="/" className="flex items-center gap-3" onClick={onClose}>
              <div className="w-8 h-8 bg-cyber-600 rounded-lg flex items-center justify-center">
                <Shield className="w-5 h-5 text-dark-950" />
              </div>
              <span className="font-bold text-lg text-dark-100">SOC Dashboard</span>
            </Link>
          )}
          {collapsed && (
            <Link to="/" className="flex justify-center" onClick={onClose} title="SOC Dashboard">
              <div className="w-8 h-8 bg-cyber-600 rounded-lg flex items-center justify-center">
                <Shield className="w-5 h-5 text-dark-950" />
              </div>
            </Link>
          )}
          <button
            onClick={() => setCollapsed(!collapsed)}
            className="p-2 rounded-lg hover:bg-dark-700 text-dark-400 hover:text-dark-100 transition-colors lg:hidden"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!collapsed}
          >
            {collapsed ? <ChevronRight className="w-5 h-5" /> : <ChevronLeft className="w-5 h-5" />}
          </button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 py-4 px-3 overflow-y-auto" aria-label="Main navigation">
          <ul className="space-y-1" role="list">
            {navigation.map((item) => {
              const isActive = location.pathname === item.href ||
                (item.href !== '/' && location.pathname.startsWith(item.href))

              return (
                <li key={item.name}>
                  <Link
                    to={item.href}
                    onClick={onClose}
                    className={clsx(
                      'flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all duration-200',
                      'group relative overflow-hidden',
                      isActive
                        ? 'bg-cyber-600/20 text-cyber-400 border border-cyber-500/30'
                        : 'text-dark-400 hover:bg-dark-700 hover:text-dark-100',
                      collapsed && 'justify-center'
                    )}
                    aria-current={isActive ? 'page' : undefined}
                    title={collapsed ? item.name : undefined}
                  >
                    <div className={clsx('flex-shrink-0 w-5 h-5 flex items-center justify-center', isActive && 'text-cyber-400')}>
                      <item.icon className="w-5 h-5" aria-hidden="true" />
                    </div>
                    {!collapsed && (
                      <div className="flex-1 text-left min-w-0">
                        <span className="font-medium truncate block">{item.name}</span>
                        <span className="text-xs text-dark-500 truncate block">{item.description}</span>
                      </div>
                    )}
                    {isActive && !collapsed && (
                      <div className="absolute left-0 top-0 bottom-0 w-1 bg-cyber-500" aria-hidden="true" />
                    )}
                  </Link>
                </li>
              )
            })}
          </ul>
        </nav>

        {/* Footer */}
        <div className="p-3 border-t border-dark-700">
          {!collapsed && (
            <div className="text-center text-xs text-dark-500">
              <p>AI-Powered SOC Dashboard</p>
              <p className="mt-1">v1.0.0</p>
            </div>
          )}
        </div>
      </aside>
    </>
  )
}