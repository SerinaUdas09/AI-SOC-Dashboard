import { Component, useState } from 'react'

// Error Boundary to catch runtime errors in descendant components
// and display a friendly fallback UI instead of a blank white screen
class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, error: null, errorInfo: null }
  }

  static getDerivedStateFromError(error) {
    // Update state so the next render will show the fallback UI
    return { hasError: true, error }
  }

  componentDidCatch(error, errorInfo) {
    // Log the error to console (you could send to an error tracking service)
    console.error('Error caught by ErrorBoundary:', error, errorInfo)
    this.setState({ errorInfo })
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback || (
        <div className="min-h-screen bg-dark-900 flex items-center justify-center p-8">
          <div className="bg-dark-800 border border-dark-700 rounded-lg p-6 max-w-md w-full text-center">
            <h2 className="text-2xl font-bold text-alert-critical mb-4">Something went wrong</h2>
            <p className="text-dark-400 mb-6">An unexpected error occurred in the component.</p>
            <button
              onClick={() => window.location.reload()}
              className="btn-primary"
            >
              Reload Page
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

export default ErrorBoundary