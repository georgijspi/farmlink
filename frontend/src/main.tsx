import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ClipboardList, Leaf, Store } from 'lucide-react'
import { api, type DemoSnapshot } from './demo'
import PlannerView from './PlannerView'
import ShopsView from './ShopsView'
import './styles.css'

type View = 'planner' | 'suppliers'

function currentView(): View {
  return window.location.hash === '#suppliers' ? 'suppliers' : 'planner'
}

function App() {
  const [snapshot, setSnapshot] = useState<DemoSnapshot>()
  const [catalogRevision, setCatalogRevision] = useState(0)
  const [view, setView] = useState<View>(currentView)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const request = new AbortController()
    api<DemoSnapshot>('/api/demo', { signal: request.signal })
      .then(setSnapshot)
      .catch((failure: Error) => {
        if (!request.signal.aborted) setError(failure.message)
      })
    return () => request.abort()
  }, [attempt])

  useEffect(() => {
    function navigate() {
      setView(currentView())
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', navigate)
    return () => window.removeEventListener('hashchange', navigate)
  }, [])

  return (
    <>
      <header className="site-header">
        <div className="header-inner">
          <a href="#planner" className="wordmark" aria-label="FarmLink home">
            <span className="brand-icon"><Leaf size={22} aria-hidden="true" /></span>
            FarmLink
          </a>
          <nav aria-label="Workspace">
            <a href="#planner" aria-current={view === 'planner' ? 'page' : undefined}>
              <ClipboardList size={17} aria-hidden="true" /> Order planner
            </a>
            <a href="#suppliers" aria-current={view === 'suppliers' ? 'page' : undefined}>
              <Store size={17} aria-hidden="true" /> Suppliers
            </a>
          </nav>
        </div>
      </header>
      <main className="page">
        {snapshot ? (
          <>
            <div hidden={view !== 'planner'}>
              <PlannerView snapshot={snapshot} catalogRevision={catalogRevision} onSnapshot={setSnapshot} />
            </div>
            {view === 'suppliers' && (
              <>
                <div className="page-heading">
                  <h1>Supplier workspace</h1>
                  <p>Manage product offers, stock and delivery options for the next order.</p>
                </div>
                <ShopsView snapshot={snapshot} onSnapshot={(updated) => {
                  setSnapshot(updated)
                  setCatalogRevision((revision) => revision + 1)
                }} />
              </>
            )}
          </>
        ) : (
          <section className="surface load-state">
            <h1>FarmLink</h1>
            <p role="status">{error || 'Loading the demo catalog…'}</p>
            {error && <button className="secondary" type="button" onClick={() => {
              setError('')
              setAttempt((value) => value + 1)
            }}>Try again</button>}
          </section>
        )}
      </main>
      <footer className="site-footer">FarmLink demo · Fictional suppliers, inventory and restaurant lists</footer>
    </>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
