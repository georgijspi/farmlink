import { useId, useMemo, useRef, useState } from 'react'
import {
  Apple, ArrowRight, Beef, Carrot, Check, ChevronDown, ChevronRight, Croissant,
  Fish, Leaf, Milk, Minus, Plus, Search, ShoppingBasket, SlidersHorizontal, Store, Wheat, X,
} from 'lucide-react'
import {
  ingredientLabel, money, quantityLabel,
  type DemoSnapshot, type Ingredient, type ListItem, type Offer, type Shop,
} from './demo'
import { ingredientImage } from './catalogImages'
import { catalogTokens, matchesCatalogQuery } from './catalogSearch'
import './catalog.css'

type CatalogProps = {
  snapshot: DemoSnapshot
  listName: string
  items: ListItem[]
  onChange: (items: ListItem[]) => void
  onBack: () => void
  initialDepartmentId?: string
}

type SupplierOffer = { offer: Offer; shop: Shop }
type CatalogEntry = {
  ingredient: Ingredient
  department: string
  allergens: string[]
  offers: SupplierOffer[]
  words: string[]
}

const listLimit = 20
const maxQuantity = 1_000_000
const featuredIds = ['tomatoes-cherry', 'carrots-organic', 'sourdough', 'basil', 'blueberries', 'cheddar']
const featuredOrder = new Map(featuredIds.map((id, index) => [id, index]))
const departmentIcons: Record<string, typeof Wheat> = {
  produce: Carrot, fruit: Apple, herbs: Leaf, 'dairy-eggs': Milk, bakery: Croissant,
  'meat-poultry': Beef, 'fish-seafood': Fish,
}
const collator = new Intl.Collator('en-IE', { numeric: true, sensitivity: 'base' })

function buildCatalog(snapshot: DemoSnapshot): CatalogEntry[] {
  const offersByIngredient = new Map<string, SupplierOffer[]>()
  for (const shop of snapshot.shops) {
    for (const offer of shop.offers) {
      const offers = offersByIngredient.get(offer.ingredientId) ?? []
      offers.push({ shop, offer })
      offersByIngredient.set(offer.ingredientId, offers)
    }
  }
  const categories = new Map(snapshot.categories.map(category => [category.id, category.name]))
  const allergenNames = new Map(snapshot.allergens.map(allergen => [allergen.id, allergen.name]))
  return snapshot.ingredients.map(ingredient => {
    const department = categories.get(ingredient.categoryId) ?? 'Other'
    const offers = (offersByIngredient.get(ingredient.id) ?? []).sort((a, b) =>
      a.offer.priceCents / a.offer.packSize - b.offer.priceCents / b.offer.packSize || collator.compare(a.shop.name, b.shop.name))
    return {
      ingredient, department, offers,
      allergens: ingredient.allergenIds.map(id => allergenNames.get(id) ?? id),
      words: catalogTokens([ingredient.name, ingredient.variety, department].join(' ')),
    }
  })
}

function QuantityPicker({ entry, selected, quantity, full, setQuantity }: {
  entry: CatalogEntry; selected: boolean; quantity: number; full: boolean; setQuantity: (next: number) => void
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const { ingredient, offers } = entry
  const name = ingredientLabel(ingredient)
  const scale = ingredient.unit === 'each' ? 1 : 1000
  const unit = ingredient.unit === 'each' ? 'each' : ingredient.unit === 'ml' ? 'L' : 'kg'
  const step = Math.min(scale, ...offers.map(({ offer }) => offer.packSize))

  if (!selected) {
    return (
      <button className="market-add" disabled={full} type="button"
        aria-label={`Add ${name} to shopping list`} onClick={() => setQuantity(step)}>
        <Plus size={16} aria-hidden="true" /> Add {quantityLabel(step, ingredient.unit)}
      </button>
    )
  }
  return (
    <div className="market-stepper">
      <button type="button" aria-label={`Decrease ${name}`} onClick={() => { setDraft(null); setQuantity(Math.max(0, quantity - step)) }}>
        <Minus size={16} aria-hidden="true" />
      </button>
      <label>
        <span className="sr-only">Quantity for {name} in {unit}</span>
        <input type="number" inputMode={scale === 1 ? 'numeric' : 'decimal'} step={1 / scale} min={0} max={maxQuantity / scale}
          value={draft ?? quantity / scale} onChange={event => {
            const value = event.target.value
            setDraft(value)
            const raw = Number(value) * scale
            const next = Math.round(raw)
            if (value && next > 0 && next <= maxQuantity && Math.abs(raw - next) < 1e-7) setQuantity(next)
          }}
          onBlur={() => {
            if (draft !== null && draft.trim() && Number(draft) === 0) setQuantity(0)
            setDraft(null)
          }}
          onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur() }}
        />
        <span aria-hidden="true">{unit}</span>
      </label>
      <button type="button" aria-label={`Increase ${name}`} disabled={quantity >= maxQuantity}
        onClick={() => { setDraft(null); setQuantity(Math.min(maxQuantity, quantity + step)) }}>
        <Plus size={16} aria-hidden="true" />
      </button>
    </div>
  )
}

export default function IngredientCatalog({ snapshot, listName, items, onChange, onBack, initialDepartmentId }: CatalogProps) {
  const [query, setQuery] = useState('')
  const [departmentId, setDepartmentId] = useState(() =>
    snapshot.categories.find(category => category.id === initialDepartmentId)?.id ?? '')
  const [stockOnly, setStockOnly] = useState(false)
  const [directOnly, setDirectOnly] = useState(false)
  const [sort, setSort] = useState<'featured' | 'az'>('featured')
  const [notice, setNotice] = useState('')
  const searchBox = useRef<HTMLInputElement>(null)
  const searchId = useId()
  const catalog = useMemo(() => buildCatalog(snapshot), [snapshot])
  const listQuantities = new Map(items.map(item => [item.ingredientId, item.quantity]))
  const tokens = catalogTokens(query)

  const matches = catalog.flatMap(entry => {
    const offers = directOnly ? entry.offers.filter(({ shop }) => shop.directProducer) : entry.offers
    if (directOnly && !offers.length) return []
    if (stockOnly && !offers.some(({ offer }) => offer.stockPacks > 0)) return []
    let relevance = 0
    if (tokens.length) {
      const words = entry.words.concat(catalogTokens(offers.map(({ shop, offer }) => `${shop.name} ${offer.sku}`).join(' ')))
      if (!matchesCatalogQuery(tokens, words)) return []
      const nameWords = catalogTokens(entry.ingredient.name)
      if (nameWords.join(' ') === tokens.join(' ')) relevance = 3
      else if (matchesCatalogQuery(tokens, nameWords)) relevance = 2
      else if (matchesCatalogQuery(tokens, entry.words)) relevance = 1
    }
    return [{ ...entry, offers, relevance }]
  })
  const departments = [...snapshot.categories].sort((a, b) => collator.compare(a.name, b.name))
  const counts = new Map<string, number>()
  for (const entry of matches) counts.set(entry.ingredient.categoryId, (counts.get(entry.ingredient.categoryId) ?? 0) + 1)
  const results = matches.filter(entry => !departmentId || entry.ingredient.categoryId === departmentId)
  results.sort((a, b) => {
    if (sort === 'featured') {
      const diff = tokens.length ? b.relevance - a.relevance
        : (featuredOrder.get(a.ingredient.id) ?? featuredIds.length) - (featuredOrder.get(b.ingredient.id) ?? featuredIds.length)
      if (diff) return diff
    }
    return collator.compare(a.ingredient.name, b.ingredient.name) || collator.compare(a.ingredient.variety, b.ingredient.variety)
  })
  const heroImage = useMemo(() => {
    const carrots = catalog.find(({ ingredient }) => ingredient.id === 'carrots-organic')
    return carrots && ingredientImage(carrots.ingredient)
  }, [catalog])

  function updateQuantity(ingredient: Ingredient, next: number) {
    const exists = listQuantities.has(ingredient.id)
    if (next === 0) {
      onChange(items.filter(item => item.ingredientId !== ingredient.id))
      setNotice(`${ingredientLabel(ingredient)} removed from ${listName}.`)
    } else if (exists || items.length < listLimit) {
      onChange(exists
        ? items.map(item => item.ingredientId === ingredient.id ? { ...item, quantity: next } : item)
        : [...items, { ingredientId: ingredient.id, quantity: next }])
      setNotice(`${ingredientLabel(ingredient)}, ${quantityLabel(next, ingredient.unit)} in ${listName}.`)
    }
  }

  function clearFilters() {
    setQuery('')
    setDepartmentId('')
    setDirectOnly(false)
    setStockOnly(false)
    searchBox.current?.focus()
  }

  return (
    <div className="ingredient-market">
      <div className="market-context">
        <span className="market-trail"><ShoppingBasket size={16} aria-hidden="true" /> <span>{listName}</span> <ChevronRight size={14} aria-hidden="true" /> Ingredients</span>
        <button className="market-review" type="button" onClick={onBack}>Review list <b>{items.length}</b><ArrowRight size={15} aria-hidden="true" /></button>
      </div>

      <header className="market-mast">
        <div className="market-mast-content">
          <h1>Ingredient market</h1>
          <div className="market-search">
            <Search size={21} aria-hidden="true" />
            <label className="sr-only" htmlFor={searchId}>Search ingredients, varieties or suppliers</label>
            <input ref={searchBox} id={searchId} type="search" placeholder="Search ingredients or suppliers…" value={query}
              autoComplete="off" onChange={event => setQuery(event.target.value)} />
            {query && <button className="market-clear-search" type="button" aria-label="Clear search" onClick={() => { setQuery(''); searchBox.current?.focus() }}><X size={16} /></button>}
          </div>
        </div>
        {heroImage && <div className="market-mast-art" aria-hidden="true"><img src={heroImage} alt="" /></div>}
      </header>

      <div className="market-layout">
        <aside className="market-departments" aria-label="Departments">
          <h2>Departments</h2>
          <div className="market-department-controls">
            {[{ id: '', name: 'All ingredients' }, ...departments].map(department => (
              <button key={department.id} type="button" aria-pressed={departmentId === department.id}
                onClick={() => setDepartmentId(department.id)}>
                <span>{department.name}</span><small>{department.id ? counts.get(department.id) ?? 0 : matches.length}</small>
              </button>
            ))}
          </div>
        </aside>

        <section className="market-results" aria-label="Ingredient results">
          <div className="market-results-heading">
            <div>
              <h2>{query.trim() ? 'Search results' : departments.find(category => category.id === departmentId)?.name ?? 'All ingredients'}</h2>
              <p role="status">{results.length} ingredient {results.length === 1 ? 'variety' : 'varieties'} · Prices before delivery</p>
            </div>
            <label className="market-sort">
              <SlidersHorizontal size={15} aria-hidden="true" /><span className="sr-only">Sort ingredients</span>
              <select value={sort} onChange={event => setSort(event.target.value as typeof sort)}>
                <option value="featured">{tokens.length ? 'Best match' : 'Featured'}</option><option value="az">Name A–Z</option>
              </select>
              <ChevronDown size={13} aria-hidden="true" />
            </label>
          </div>
          <div className="market-filters" aria-label="Filter ingredients">
            <button className="market-filter" type="button" aria-pressed={stockOnly} onClick={() => setStockOnly(!stockOnly)}>
              <Check size={14} aria-hidden="true" /> In stock
            </button>
            <button className="market-filter" type="button" aria-pressed={directOnly} onClick={() => setDirectOnly(!directOnly)}>
              <Leaf size={14} aria-hidden="true" /> Direct producers
            </button>
            {(query || departmentId || directOnly || stockOnly) && <button className="market-reset" type="button" onClick={clearFilters}>Clear filters <X size={13} aria-hidden="true" /></button>}
          </div>
          {items.length >= listLimit && <p className="market-full">This list has {listLimit} ingredients. Remove an ingredient to add another.</p>}
          <span className="sr-only" role="status">{notice}</span>
          {results.length ? <div className="market-grid">
            {results.map(entry => {
              const { ingredient, offers } = entry
              const selected = listQuantities.has(ingredient.id)
              const available = offers.filter(({ offer }) => offer.stockPacks > 0)
              const cheapest = available[0]?.offer
              const scale = ingredient.unit === 'each' ? 1 : 1000
              const unit = ingredient.unit === 'g' ? 'kg' : ingredient.unit === 'ml' ? 'L' : 'each'
              const photo = ingredientImage(ingredient)
              const DepartmentIcon = departmentIcons[ingredient.categoryId] ?? Wheat
              return (
                <article key={ingredient.id} className="market-card" aria-label={ingredientLabel(ingredient)} data-selected={selected || undefined}>
                  <div className="market-card-art">
                    {photo ? <img src={photo} alt="" loading="lazy" /> : <DepartmentIcon size={43} strokeWidth={1.2} aria-hidden="true" />}
                    {selected && <span className="market-selected"><Check size={13} aria-hidden="true" /> On list</span>}
                  </div>
                  <div className="market-card-body">
                    <p className="market-variety">{ingredient.variety || entry.department}</p>
                    <h3>{ingredient.name}</h3>
                    <div className="market-price">
                      {cheapest
                        ? <><small>From</small> <strong>{money(cheapest.priceCents * scale / cheapest.packSize)}</strong><small> / {unit}</small></>
                        : <span>Currently unavailable</span>}
                    </div>
                    <details className="market-offers">
                      <summary><Store size={13} aria-hidden="true" />{available.length} {available.length === 1 ? 'supplier' : 'suppliers'} in stock<ChevronDown size={12} aria-hidden="true" /></summary>
                      <ul>
                        {offers.map(({ shop, offer }) => (
                          <li key={shop.id}>
                            <strong>{shop.name}</strong>
                            <span>{money(offer.priceCents)} / {quantityLabel(offer.packSize, ingredient.unit)} · {offer.stockPacks} packs</span>
                          </li>
                        ))}
                        {offers.length === 0 && <li>No supplier offers yet.</li>}
                      </ul>
                      {!!entry.allergens.length && <p>Listed allergens: {entry.allergens.join(', ')}</p>}
                    </details>
                    <QuantityPicker entry={entry} selected={selected} quantity={listQuantities.get(ingredient.id) ?? 0}
                      full={items.length >= listLimit} setQuantity={next => updateQuantity(ingredient, next)} />
                  </div>
                </article>
              )
            })}
          </div> : (
            <div className="market-empty"><Search size={30} aria-hidden="true" /><h3>No ingredients found</h3>
              <p>Try another name or clear your filters to browse the catalog.</p>
              <button type="button" className="secondary" onClick={clearFilters}>Clear filters</button>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
