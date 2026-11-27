import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import './styles.css'

function App() {
  const [status, setStatus] = useState('Checking connection…')

  useEffect(() => {
    const request = new AbortController()

    async function checkHealth() {
      try {
        const response = await fetch('/api/health', { signal: request.signal })
        const healthy = response.ok && (await response.json()).status === 'UP'
        setStatus(healthy ? 'API and database connected' : 'API or database unavailable')
      } catch {
        if (!request.signal.aborted) {
          setStatus('API or database unavailable')
        }
      }
    }

    void checkHealth()
    return () => request.abort()
  }, [])

  return (
    <main>
      <h1>FarmLink</h1>
      <p>Use one reusable restaurant shopping list to compare suppliers and draft carts by total delivered cost.</p>
      <p role="status">{status}</p>
    </main>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
