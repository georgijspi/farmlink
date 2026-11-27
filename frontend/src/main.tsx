import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ClipboardList, Leaf, Search, Store } from 'lucide-react'
import { api, type DemoSnapshot } from './demo'
import PlannerView from './PlannerView'
import ShopsView from './ShopsView'
import LandingPage from './LandingPage'
import './styles.css'

type View = 'home' | 'planner' | 'ingredients' | 'suppliers'

function currentRoute(): { view: View; department?: string } {
  const [section, query] = window.location.hash.slice(1).split('?')
  if (section === 'ingredients') return { view: section, department: new URLSearchParams(query).get('department') ?? undefined }
  return { view: section === 'suppliers' || section === 'planner' ? section : 'home' }
}

function App() {
  const [snapshot, setSnapshot] = useState<DemoSnapshot>()
  const [catalogRevision, setCatalogRevision] = useState(0)
  const [route, setRoute] = useState(currentRoute)
  const { view, department } = route
  const [plannerVisited, setPlannerVisited] = useState(view === 'planner' || view === 'ingredients')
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
      const next = currentRoute()
      if (next.view === 'planner' || next.view === 'ingredients') setPlannerVisited(true)
      setRoute(next)
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', navigate)
    return () => window.removeEventListener('hashchange', navigate)
  }, [])

  useEffect(() => {
    const titles = { home: 'FarmLink', planner: 'Order planner', ingredients: 'Ingredients', suppliers: 'Suppliers' }
    document.title = view === 'home' ? 'FarmLink' : `${titles[view]} · FarmLink`
  }, [view])

  return (
    <>
      <header className="site-header">
        <div className="header-inner">
          <a href="#home" className="wordmark" aria-label="FarmLink home">
            <span className="brand-icon"><Leaf size={22} aria-hidden="true" /></span>
            FarmLink
          </a>
          <nav aria-label="Workspace">
            <a href="#planner" aria-current={view === 'planner' ? 'page' : undefined}>
              <ClipboardList size={17} aria-hidden="true" /> Order planner
            </a>
            <a href="#ingredients" aria-current={view === 'ingredients' ? 'page' : undefined}>
              <Search size={17} aria-hidden="true" /> Ingredients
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
            {view === 'home' && <LandingPage snapshot={snapshot} />}
            {plannerVisited && <div hidden={view !== 'ingredients' && view !== 'planner'}>
              <PlannerView snapshot={snapshot} catalogRevision={catalogRevision} onSnapshot={setSnapshot}
                catalogOpen={view === 'ingredients'} initialDepartmentId={department} />
            </div>}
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
