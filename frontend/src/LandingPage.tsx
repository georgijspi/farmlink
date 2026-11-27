import { ArrowRight, ArrowUpRight, ClipboardList, Store, Wheat } from 'lucide-react'
import { ingredientImage } from './catalogImages'
import type { DemoSnapshot } from './demo'
import './landing.css'

const departmentFeatures = [
  { id: 'produce', ingredient: 'carrots-organic', color: '#eee9d4' },
  { id: 'fruit', ingredient: 'strawberries', color: '#f5e6df' },
  { id: 'dairy-eggs', ingredient: 'cheddar', color: '#f4edd6' },
  { id: 'bakery', ingredient: 'sourdough', color: '#efe3d4' },
  { id: 'herbs', ingredient: 'basil', color: '#e3ecd9' },
  { id: 'meat-poultry', ingredient: 'beef-brisket', color: '#f2e2d9' },
  { id: 'fish-seafood', ingredient: 'salmon', color: '#e3eae6' },
  { id: 'pantry', ingredient: 'pasta-penne', color: '#ece9d9' },
]

export default function LandingPage({ snapshot }: { snapshot: DemoSnapshot }) {
  const departments = snapshot.categories.map(category => {
    const items = snapshot.ingredients.filter(item => item.categoryId === category.id)
    const feature = departmentFeatures.find(entry => entry.id === category.id)
    const image = items.find(item => item.id === feature?.ingredient) ?? items.find(item => ingredientImage(item))
    return {
      category,
      count: items.length,
      color: feature?.color ?? '#e8ebdf',
      image: image && ingredientImage(image),
      order: feature ? departmentFeatures.indexOf(feature) : departmentFeatures.length,
    }
  }).filter(entry => entry.count > 0).sort((a, b) => a.order - b.order || a.category.name.localeCompare(b.category.name))

  return (
    <div className="landing">
      <section className="landing-hero" aria-labelledby="landing-title">
        <div className="landing-hero-copy">
          <h1 id="landing-title">Local suppliers.<br /><em>One shopping list.</em></h1>
          <p>Source ingredients for your kitchen from farms, bakeries and local shops. Compare prices, pack sizes and delivery in one order plan.</p>
          <div className="landing-actions">
            <a className="landing-primary" href="#ingredients">Browse ingredients <ArrowRight aria-hidden="true" size={17} /></a>
            <a className="landing-secondary" href="#planner"><ClipboardList aria-hidden="true" size={16} /> Open order planner</a>
          </div>
        </div>
        <div className="landing-hero-photo">
          <img src="/catalog/harvest.webp" alt="" fetchPriority="high" />
        </div>
      </section>

      <section className="landing-departments" aria-labelledby="landing-departments-title">
        <div className="landing-section-heading">
          <div>
            <h2 id="landing-departments-title">Shop by department</h2>
            <p>{snapshot.ingredients.length} ingredient varieties from {snapshot.shops.length} suppliers</p>
          </div>
          <a href="#ingredients" className="landing-text-link">Browse all <ArrowRight aria-hidden="true" size={15} /></a>
        </div>
        <nav className="landing-department-grid" aria-label="Ingredient departments">
          {departments.map(({ category, count, image, color }) => (
            <a key={category.id} href={`#ingredients?department=${encodeURIComponent(category.id)}`}
              className="landing-department" style={{ backgroundColor: color }}>
              <span className="landing-department-copy">
                <strong>{category.name}</strong>
                <span>{count} {count === 1 ? 'variety' : 'varieties'}</span>
              </span>
              {image ? <img className="landing-department-photo" src={image} alt="" loading="lazy" />
                : <Wheat className="landing-department-fallback" aria-hidden="true" />}
            </a>
          ))}
        </nav>
      </section>

      <section className="landing-supplier" aria-labelledby="landing-supplier-title">
        <span className="landing-supplier-icon"><Store size={24} aria-hidden="true" /></span>
        <div>
          <h2 id="landing-supplier-title">Selling to restaurants?</h2>
          <p>Set your pack prices, list available stock and manage your delivery windows.</p>
        </div>
        <a className="landing-supplier-link" href="#suppliers">Open supplier workspace <ArrowUpRight size={16} aria-hidden="true" /></a>
      </section>
    </div>
  )
}
