import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import './styles.css'

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
  }
  static getDerivedStateFromError(error) {
    return { error }
  }
  render() {
    if (this.state.error) {
      return (
        <div style={{ padding: '32px', fontFamily: '-apple-system, BlinkMacSystemFont, sans-serif', color: '#e8eaf0', background: '#0f1115', minHeight: '100vh' }}>
          <h2 style={{ color: '#ff5d5d', marginTop: 0 }}>Niečo sa pokazilo / Something went wrong</h2>
          <pre style={{ color: '#8b93a7', fontSize: '12px', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
            {this.state.error.message}
          </pre>
          <button
            onClick={() => this.setState({ error: null })}
            style={{ marginTop: '16px', padding: '8px 20px', background: '#ff8a1f', border: 'none', borderRadius: '8px', color: '#1a1206', fontWeight: 600, cursor: 'pointer', font: 'inherit' }}
          >
            Skúsiť znova / Try again
          </button>
        </div>
      )
    }
    return this.props.children
  }
}

if (typeof window !== 'undefined' && window.api) {
  document.documentElement.dataset.platform = window.api.platform
}

createRoot(document.getElementById('root')).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
)
