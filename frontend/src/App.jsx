import { useState, useEffect, useCallback } from 'react'
import { BrowserRouter as Router, Routes, Route, Link, useNavigate, useLocation } from 'react-router-dom'
import ErrorBoundary from './components/ErrorBoundary'
import './index.css'

// Pages
import Dashboard from './pages/Dashboard'
import Events from './pages/Events'
import Alerts from './pages/Alerts'
import Incidents from './pages/Incidents'
import Reports from './pages/Reports'
import Settings from './pages/Settings'

// Components
import Sidebar from './components/Sidebar'
import Header from './components/Header'
import LiveFeed from './components/LiveFeed'

function App() {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [liveFeedOpen, setLiveFeedOpen] = useState(false)

  // Close sidebar on route change (mobile)
  useEffect(() => {
    setSidebarOpen(false)
  }, [])

  return (
    <ErrorBoundary fallback={<div className="min-h-screen bg-dark-900 flex flex-col">Loading...</div>}>
      <Router>
        <div className="min-h-screen bg-dark-900 flex">
          {/* Sidebar */}
          <Sidebar
            isOpen={sidebarOpen}
            onClose={() => setSidebarOpen(false)}
          />

          {/* Main Content */}
          <div className="flex-1 flex flex-col min-w-0">
            {/* Header */}
            <Header
              onMenuClick={() => setSidebarOpen(true)}
              onLiveFeedToggle={() => setLiveFeedOpen(!liveFeedOpen)}
              liveFeedOpen={liveFeedOpen}
            />

            {/* Live Feed Panel */}
            {liveFeedOpen && (
              <LiveFeed onClose={() => setLiveFeedOpen(false)} />
            )}

            {/* Page Content */}
            <main className="flex-1 p-4 md:p-6 lg:p-8 overflow-auto">
              <Routes>
                <Route path="/" element={<Dashboard />} />
                <Route path="/events" element={<Events />} />
                <Route path="/alerts" element={<Alerts />} />
                <Route path="/incidents" element={<Incidents />} />
                <Route path="/reports" element={<Reports />} />
                <Route path="/settings" element={<Settings />} />
              </Routes>
            </main>
          </div>
        </div>
      </Router>
    </ErrorBoundary>
  )
}

export default App