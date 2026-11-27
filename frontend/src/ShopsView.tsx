import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { Clock3, Plus, Search, Store, Truck, Wheat } from 'lucide-react'
import { ingredientImage } from './catalogImages'
import { catalogTokens, matchesCatalogQuery } from './catalogSearch'
import {
  api,
  ingredientLabel,
  money,
  quantityLabel,
  timeLabel,
  type DeliveryOption,
  type DemoSnapshot,
  type Ingredient,
  type Offer,
  type Shop,
} from './demo'
import './shops.css'

type ShopViewProps = {
  snapshot: DemoSnapshot
  onSnapshot: (snapshot: DemoSnapshot) => void
}

type OfferDraft = {
  ingredientId: string
  sku: string
  pack: string
  price: string
  stock: string
}

type WindowDraft = {
  id: string
  label: string
  start: string
  end: string
  fee: string
}

type IngredientDraft = Omit<Ingredient, 'id'>
type SaveNotice = { section: 'catalog' | 'delivery'; message: string }

const units = {
  g: { name: 'kg', scale: 1000, step: 0.001 },
  ml: { name: 'L', scale: 1000, step: 0.001 },
  each: { name: 'items', scale: 1, step: 1 },
}

const emptyOffer: OfferDraft = { ingredientId: '', sku: '', pack: '', price: '', stock: '' }

const centsInput = (cents: number) => (cents / 100).toFixed(2)
const timeInput = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`

function inputMinutes(value: string) {
  const [hours, minutes] = value.split(':').map(Number)
  return hours * 60 + minutes
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'The changes could not be saved.'
}

export default function ShopsView({ snapshot, onSnapshot }: ShopViewProps) {
  const [shopId, setShopId] = useState(snapshot.shops[0]?.id)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<SaveNotice>()
  const shop = snapshot.shops.find((entry) => entry.id === shopId) ?? snapshot.shops[0]

  async function save(path: string, body: unknown, confirmation: SaveNotice, method = 'PUT') {
    setBusy(true)
    setNotice(undefined)
    try {
      const updated = await api<DemoSnapshot>(path, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      onSnapshot(updated)
      setNotice(confirmation)
      return updated
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="shops-view">
      {shop ? (
        <div className="shops-workspace">
          <nav className="shops-shop-list" aria-label="Suppliers">
            {snapshot.shops.map((entry) => (
              <button
                key={entry.id}
                type="button"
                className="shops-shop-option"
                aria-pressed={entry.id === shop.id}
                disabled={busy}
                onClick={() => {
                  setShopId(entry.id)
                  setNotice(undefined)
                }}
              >
                <Store aria-hidden="true" size={17} />
                <strong>{entry.name}</strong>
                <span>{entry.area} · {snapshot.shopCategories.find((category) => category.id === entry.categoryId)?.name}</span>
                {entry.directProducer && <span className="shops-producer">Direct producer</span>}
              </button>
            ))}
          </nav>
          <div className="shops-detail" key={shop.id}>
            <CatalogCard
              snapshot={snapshot}
              shop={shop}
              busy={busy}
              notice={notice?.section === 'catalog' ? notice.message : undefined}
              onCreate={(ingredient) =>
                save('/api/ingredients', ingredient, {
                  section: 'catalog',
                  message: `${ingredient.name} · ${ingredient.variety} added to the shared catalog.`,
                }, 'POST')
              }
              onSave={(offer) =>
                save(
                  `/api/shops/${encodeURIComponent(shop.id)}/offers/${encodeURIComponent(offer.ingredientId)}`,
                  offer,
                  { section: 'catalog', message: `${offer.sku} saved to ${shop.name}.` },
                )
              }
            />
            <DeliveryCard
              shop={shop}
              busy={busy}
              notice={notice?.section === 'delivery' ? notice.message : undefined}
              onSave={(minimumOrderCents, deliveryOptions) =>
                save(
                  `/api/shops/${encodeURIComponent(shop.id)}/delivery`,
                  { minimumOrderCents, deliveryOptions },
                  { section: 'delivery', message: `Delivery settings saved for ${shop.name}.` },
                )
              }
            />
          </div>
        </div>
      ) : (
        <p className="shops-muted">No suppliers are available.</p>
      )}
      <AllergenIndex snapshot={snapshot} />
    </div>
  )
}

function CatalogCard({ snapshot, shop, busy, notice, onCreate, onSave }: {
  snapshot: DemoSnapshot
  shop: Shop
  busy: boolean
  notice?: string
  onCreate: (ingredient: IngredientDraft) => Promise<DemoSnapshot>
  onSave: (offer: Offer) => Promise<DemoSnapshot>
}) {
  const [query, setQuery] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [editing, setEditing] = useState<Offer | 'new' | 'variety' | null>(null)
  const [newIngredientId, setNewIngredientId] = useState('')
  const ingredientById = new Map(snapshot.ingredients.map((ingredient) => [ingredient.id, ingredient]))
  const allergenById = new Map(snapshot.allergens.map((allergen) => [allergen.id, allergen.name]))
  const listedIds = new Set(shop.offers.map((offer) => offer.ingredientId))
  const unlisted = snapshot.ingredients.filter((ingredient) => !listedIds.has(ingredient.id))
  const search = query.trim().toLowerCase()
  const rows = shop.offers.flatMap((offer) => {
    const ingredient = ingredientById.get(offer.ingredientId)
    if (!ingredient || (categoryId && ingredient.categoryId !== categoryId)) return []

    const allergenNames = ingredient.allergenIds.flatMap((id) => allergenById.get(id) ?? [])
    const description = [ingredientLabel(ingredient), ingredient.variety, offer.sku, ...allergenNames].join(' ')
    return description.toLowerCase().includes(search) ? [{ offer, ingredient, allergenNames }] : []
  })

  return (
    <section className="shops-card" aria-label={`${shop.name} catalog`}>
      <div className="shops-card-header">
        <div>
          <h3>Catalog</h3>
          <p className="shops-muted">{shop.offers.length} {shop.offers.length === 1 ? 'SKU' : 'SKUs'} at {shop.name}</p>
        </div>
        <div className="shops-catalog-actions">
          <button
            type="button"
            className="shops-secondary"
            disabled={busy || editing !== null}
            onClick={() => setEditing('variety')}
          >
            New variety
          </button>
          <button
            type="button"
            className="shops-primary"
            disabled={!unlisted.length || busy || editing !== null}
            onClick={() => {
              setNewIngredientId('')
              setEditing('new')
            }}
          >
            <Plus size={16} aria-hidden="true" /> Add offer
          </button>
        </div>
      </div>
      {notice && <p className="shops-update" role="status">{notice}</p>}
      {editing === 'variety' && (
        <VarietyForm
          snapshot={snapshot}
          busy={busy}
          onCancel={() => setEditing(null)}
          onSave={async (ingredient) => {
            const updated = await onCreate(ingredient)
            const match = updated.ingredients.find((candidate) =>
              candidate.name === ingredient.name && candidate.variety === ingredient.variety,
            )
            setNewIngredientId(match?.id ?? '')
            setEditing('new')
          }}
        />
      )}
      {editing && editing !== 'variety' && (
        <OfferForm
          key={editing === 'new' ? 'new' : editing.ingredientId}
          offer={editing === 'new' ? undefined : editing}
          choices={editing === 'new' ? unlisted : snapshot.ingredients}
          initialIngredientId={newIngredientId}
          busy={busy}
          onCancel={() => setEditing(null)}
          onSave={async (offer) => {
            await onSave(offer)
            setEditing(null)
          }}
        />
      )}
      <div className="shops-toolbar">
        <label>
          Search catalog
          <span className="shops-search">
            <Search size={16} aria-hidden="true" />
            <input type="search" value={query} placeholder="Ingredient, SKU or allergen" onChange={(event) => setQuery(event.target.value)} />
          </span>
        </label>
        <label>
          Category
          <select value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
            <option value="">All categories</option>
            {snapshot.categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
          </select>
        </label>
      </div>
      {rows.length ? (
        <div className="shops-table-scroll" role="region" aria-label="Supplier offers" tabIndex={0}>
          <table className="shops-table">
            <thead>
              <tr>
                <th scope="col">Ingredient</th>
                <th scope="col">SKU</th>
                <th scope="col">Pack</th>
                <th scope="col">Price</th>
                <th scope="col">Stock</th>
                <th scope="col"><span className="shops-visually-hidden">Actions</span></th>
              </tr>
            </thead>
            {snapshot.categories.map((category) => {
              const group = rows.filter((entry) => entry.ingredient.categoryId === category.id)
              if (!group.length) return null

              return (
                <tbody key={category.id}>
                  <tr><th scope="rowgroup" className="shops-group-heading" colSpan={6}>{category.name}</th></tr>
                  {group.map(({ offer, ingredient, allergenNames }) => (
                    <tr key={offer.ingredientId}>
                      <td>
                        <strong className="shops-product-name">{ingredientLabel(ingredient)}</strong>
                        {allergenNames.length > 0 && (
                          <span className="shops-product-details">
                            {allergenNames.map((name) => <span className="shops-pill" key={name}>{name}</span>)}
                          </span>
                        )}
                      </td>
                      <td className="shops-sku">{offer.sku}</td>
                      <td className="shops-number">{quantityLabel(offer.packSize, ingredient.unit)}</td>
                      <td className="shops-number">{money(offer.priceCents)}</td>
                      <td className={offer.stockPacks ? 'shops-number' : 'shops-out-of-stock'}>
                        {offer.stockPacks ? `${offer.stockPacks} packs` : 'Out of stock'}
                      </td>
                      <td>
                        <button
                          className="shops-secondary"
                          type="button"
                          aria-label={`Edit ${ingredientLabel(ingredient)} offer`}
                          disabled={busy || editing !== null}
                          onClick={() => setEditing(offer)}
                        >
                          Edit
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              )
            })}
          </table>
        </div>
      ) : (
        <p className="shops-muted">{shop.offers.length ? 'No offers match these filters.' : 'Add an offer to start this catalog.'}</p>
      )}
    </section>
  )
}

function VarietyForm({ snapshot, busy, onSave, onCancel }: {
  snapshot: DemoSnapshot
  busy: boolean
  onSave: (ingredient: IngredientDraft) => Promise<void>
  onCancel: () => void
}) {
  const [draft, setDraft] = useState<IngredientDraft>({
    name: '',
    variety: '',
    categoryId: '',
    unit: 'g',
    allergenIds: [],
  })
  const [error, setError] = useState('')
  const nameRef = useRef<HTMLInputElement>(null)
  const listId = useId()
  const ingredientNames = Array.from(new Set(snapshot.ingredients.map((ingredient) => ingredient.name))).sort()

  useEffect(() => {
    nameRef.current?.focus()
  }, [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setError('')
    try {
      await onSave({ ...draft, name: draft.name.trim(), variety: draft.variety.trim() })
    } catch (failure) {
      setError(errorMessage(failure))
    }
  }

  return (
    <form className="shops-form" onSubmit={submit}>
      <fieldset disabled={busy}>
        <legend>New catalog variety</legend>
        <div className="shops-offer-fields">
          <label>
            Ingredient name
            <input ref={nameRef} value={draft.name} list={listId} required maxLength={80} onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
            <datalist id={listId}>
              {ingredientNames.map((name) => <option key={name} value={name} />)}
            </datalist>
          </label>
          <label>
            Variety
            <input required maxLength={60} placeholder="e.g. Organic" value={draft.variety} onChange={(event) => setDraft({ ...draft, variety: event.target.value })} />
          </label>
          <label>
            Category
            <select required value={draft.categoryId} onChange={(event) => setDraft({ ...draft, categoryId: event.target.value })}>
              <option value="">Choose a category</option>
              {snapshot.categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
            </select>
          </label>
          <label>
            Measure
            <select value={draft.unit} onChange={(event) => setDraft({ ...draft, unit: event.target.value as Ingredient['unit'] })}>
              <option value="g">Weight</option>
              <option value="ml">Volume</option>
              <option value="each">Count</option>
            </select>
          </label>
        </div>
        <fieldset className="shops-catalog-allergens">
          <legend>Contains allergens</legend>
          {snapshot.allergens.map((allergen) => (
            <label key={allergen.id}>
              <input
                type="checkbox"
                checked={draft.allergenIds.includes(allergen.id)}
                onChange={(event) => setDraft({
                  ...draft,
                  allergenIds: event.target.checked
                    ? [...draft.allergenIds, allergen.id]
                    : draft.allergenIds.filter((id) => id !== allergen.id),
                })}
              />
              {allergen.name}
            </label>
          ))}
        </fieldset>
      </fieldset>
      <div className="shops-actions">
        {error && <p role="alert">{error}</p>}
        <button className="shops-secondary" type="button" disabled={busy} onClick={onCancel}>Cancel</button>
        <button className="shops-primary" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save variety'}</button>
      </div>
    </form>
  )
}

function OfferVarietyPicker({ choices, selected, onSelect }: {
  choices: Ingredient[]
  selected?: Ingredient
  onSelect: (id: string) => void
}) {
  const [query, setQuery] = useState('')
  if (selected) return (
    <div className="shops-selected-variety">
      <strong>{ingredientLabel(selected)}</strong>
      <button type="button" className="shops-secondary" onClick={() => onSelect('')}>Change variety</button>
    </div>
  )
  const terms = catalogTokens(query)
  const matches = choices.filter((choice) => matchesCatalogQuery(terms, catalogTokens(choice.name + ' ' + choice.variety)))
  return (
    <div className="shops-variety-picker">
      <label>Find an ingredient variety
        <input type="search" value={query} placeholder="Search by ingredient or variety"
          onChange={(event) => setQuery(event.target.value)} />
      </label>
      {matches.length ? <ul aria-label="Matching ingredient varieties">
        {matches.map((choice) => {
          const image = ingredientImage(choice)
          return <li key={choice.id}>
            <button type="button" onClick={() => onSelect(choice.id)}>
              {image && <img src={image} width="36" height="36" loading="lazy" alt="" />}
              {ingredientLabel(choice)}
            </button>
          </li>
        })}
      </ul> : <p className="shops-muted" role="status">No unlisted varieties match your search.</p>}
    </div>
  )
}

function OfferForm({ offer, choices, initialIngredientId, busy, onSave, onCancel }: {
  offer?: Offer
  choices: Ingredient[]
  initialIngredientId: string
  busy: boolean
  onSave: (offer: Offer) => Promise<void>
  onCancel: () => void
}) {
  const existingIngredient = choices.find((ingredient) => ingredient.id === offer?.ingredientId)
  const [draft, setDraft] = useState<OfferDraft>(() =>
    offer && existingIngredient ? {
      ingredientId: offer.ingredientId,
      sku: offer.sku,
      pack: String(offer.packSize / units[existingIngredient.unit].scale),
      price: centsInput(offer.priceCents),
      stock: String(offer.stockPacks),
    } : { ...emptyOffer, ingredientId: initialIngredientId },
  )
  const [error, setError] = useState('')
  const formRef = useRef<HTMLFormElement>(null)
  const ingredient = choices.find((entry) => entry.id === draft.ingredientId)
  const unit = ingredient ? units[ingredient.unit] : units.each

  useEffect(() => {
    formRef.current?.querySelector<HTMLElement>('select, input')?.focus()
  }, [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!ingredient || busy) return
    setError('')
    try {
      await onSave({
        ingredientId: ingredient.id,
        sku: draft.sku.trim(),
        packSize: Math.round(Number(draft.pack) * unit.scale),
        priceCents: Math.round(Number(draft.price) * 100),
        stockPacks: Number(draft.stock),
      })
    } catch (failure) {
      setError(errorMessage(failure))
    }
  }

  return (
    <form ref={formRef} className="shops-form" onSubmit={submit}>
      <fieldset disabled={busy}>
        <legend>{offer ? `Edit ${existingIngredient && ingredientLabel(existingIngredient)}` : 'Add an offer'}</legend>
        {!offer && (
          <OfferVarietyPicker choices={choices} selected={ingredient}
            onSelect={(ingredientId) => setDraft({ ...draft, ingredientId, pack: '' })} />
        )}
        <div className="shops-offer-fields">
          <label>
            Supplier SKU
            <input required maxLength={60} value={draft.sku} onChange={(event) => setDraft({ ...draft, sku: event.target.value })} />
          </label>
          <label>
            Pack size ({unit.name})
            <input required type="number" min={unit.step} max={1_000_000 / unit.scale} step={unit.step} disabled={!ingredient} value={draft.pack} onChange={(event) => setDraft({ ...draft, pack: event.target.value })} />
          </label>
          <label>
            Price per pack (€)
            <input required type="number" min="0.01" max="1000" step="0.01" value={draft.price} onChange={(event) => setDraft({ ...draft, price: event.target.value })} />
          </label>
          <label>
            Packs in stock
            <input required type="number" min="0" max="100" step="1" value={draft.stock} onChange={(event) => setDraft({ ...draft, stock: event.target.value })} />
          </label>
        </div>
      </fieldset>
      <div className="shops-actions">
        {error && <p role="alert">{error}</p>}
        <button className="shops-secondary" type="button" disabled={busy} onClick={onCancel}>Cancel</button>
        <button className="shops-primary" type="submit" disabled={busy || !ingredient}>{busy ? 'Saving…' : 'Save offer'}</button>
      </div>
    </form>
  )
}

function DeliveryCard({ shop, busy, notice, onSave }: {
  shop: Shop
  busy: boolean
  notice?: string
  onSave: (minimum: number, windows: DeliveryOption[]) => Promise<DemoSnapshot>
}) {
  const [editing, setEditing] = useState(false)

  return (
    <section className="shops-card" aria-label={`${shop.name} delivery`}>
      <div className="shops-card-header">
        <div>
          <h3>Delivery settings</h3>
          <p className="shops-muted">{money(shop.minimumOrderCents)} minimum before delivery</p>
        </div>
        {!editing && (
          <button className="shops-secondary" type="button" disabled={busy} onClick={() => setEditing(true)}>
            <Truck size={17} aria-hidden="true" /> Edit delivery
          </button>
        )}
      </div>
      {notice && <p className="shops-update" role="status">{notice}</p>}
      {editing ? (
        <DeliveryForm
          shop={shop}
          busy={busy}
          onCancel={() => setEditing(false)}
          onSave={async (minimum, windows) => {
            await onSave(minimum, windows)
            setEditing(false)
          }}
        />
      ) : shop.deliveryOptions.length ? (
        <ul className="shops-delivery-summary">
          {shop.deliveryOptions.map((window) => (
            <li key={window.id}>
              <strong><Clock3 size={15} aria-hidden="true" /> {window.label}</strong>
              <span>{timeLabel(window.startMinutes)}–{timeLabel(window.endMinutes)} · {money(window.feeCents)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="shops-muted">No delivery windows are available.</p>
      )}
    </section>
  )
}

function DeliveryForm({ shop, busy, onSave, onCancel }: {
  shop: Shop
  busy: boolean
  onSave: (minimum: number, windows: DeliveryOption[]) => Promise<void>
  onCancel: () => void
}) {
  const [minimum, setMinimum] = useState(centsInput(shop.minimumOrderCents))
  const [windows, setWindows] = useState<WindowDraft[]>(() =>
    shop.deliveryOptions.map((window) => ({
      id: window.id,
      label: window.label,
      start: timeInput(window.startMinutes),
      end: timeInput(window.endMinutes),
      fee: centsInput(window.feeCents),
    })),
  )
  const [error, setError] = useState('')
  const minimumInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    minimumInputRef.current?.focus()
  }, [])

  function updateWindow(id: string, changes: Partial<WindowDraft>) {
    setWindows(windows.map((window) => window.id === id ? { ...window, ...changes } : window))
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const options = windows.map((window) => ({
      id: window.id,
      label: window.label.trim(),
      startMinutes: inputMinutes(window.start),
      endMinutes: inputMinutes(window.end),
      feeCents: Math.round(Number(window.fee) * 100),
    }))

    if (options.some((window) => window.endMinutes <= window.startMinutes)) {
      setError('Each delivery window must end after it starts.')
      return
    }

    setError('')
    try {
      await onSave(Math.round(Number(minimum) * 100), options)
    } catch (failure) {
      setError(errorMessage(failure))
    }
  }

  return (
    <form className="shops-form" onSubmit={submit}>
      <fieldset disabled={busy}>
        <legend>Edit delivery settings</legend>
        <label className="shops-minimum-field">
          Order minimum (€)
          <input ref={minimumInputRef} required type="number" min="0" max="10000" step="0.01" value={minimum} onChange={(event) => setMinimum(event.target.value)} />
        </label>
        {windows.map((window, index) => (
          <fieldset key={window.id} className="shops-window">
            <legend>Window {index + 1}</legend>
            <div className="shops-window-fields">
              <label>
                Name
                <input required maxLength={80} value={window.label} onChange={(event) => updateWindow(window.id, { label: event.target.value })} />
              </label>
              <label>
                Starts
                <input required type="time" value={window.start} onChange={(event) => updateWindow(window.id, { start: event.target.value })} />
              </label>
              <label>
                Ends
                <input required placeholder="HH:MM" pattern="(?:[01][0-9]|2[0-3]):[0-5][0-9]|24:00" title="Enter a 24-hour time, such as 11:30 or 24:00" value={window.end} onChange={(event) => updateWindow(window.id, { end: event.target.value })} />
              </label>
              <label>
                Delivery fee (€)
                <input required type="number" min="0" max="1000" step="0.01" value={window.fee} onChange={(event) => updateWindow(window.id, { fee: event.target.value })} />
              </label>
            </div>
            <button
              className="shops-remove"
              type="button"
              aria-label={`Remove delivery window ${index + 1}`}
              onClick={() => setWindows(windows.filter((entry) => entry.id !== window.id))}
            >
              Remove window
            </button>
          </fieldset>
        ))}
        <button
          className="shops-secondary"
          type="button"
          disabled={windows.length >= 12}
          onClick={() => setWindows([...windows, {
            id: `window-${crypto.randomUUID().slice(0, 8)}`,
            label: '',
            start: '08:00',
            end: '10:00',
            fee: '0.00',
          }])}
        >
          <Plus size={16} aria-hidden="true" /> Add window
        </button>
      </fieldset>
      <div className="shops-actions">
        {error && <p role="alert">{error}</p>}
        <button className="shops-secondary" type="button" disabled={busy} onClick={onCancel}>Cancel</button>
        <button className="shops-primary" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save delivery'}</button>
      </div>
    </form>
  )
}

function AllergenIndex({ snapshot }: { snapshot: DemoSnapshot }) {
  const [query, setQuery] = useState('')
  const search = query.trim().toLowerCase()
  const matches = snapshot.allergens.filter((allergen) => allergen.name.toLowerCase().includes(search))

  return (
    <details className="shops-card shops-allergen-index">
      <summary><Wheat size={19} aria-hidden="true" /> Allergen index <span className="shops-pill">{snapshot.allergens.length} categories</span></summary>
      <label className="shops-index-search">
        Search allergens
        <span className="shops-search">
          <Search size={16} aria-hidden="true" />
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} />
        </span>
      </label>
      {matches.length ? (
        <ul className="shops-allergen-list">
          {matches.map((allergen) => {
            const ingredients = snapshot.ingredients.filter((ingredient) => ingredient.allergenIds.includes(allergen.id))
            return (
              <li key={allergen.id}>
                <strong>{allergen.name}</strong>
                {ingredients.length > 0 && (
                  <span className="shops-muted">{ingredients.map(ingredientLabel).join(', ')}</span>
                )}
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="shops-muted">No allergen categories match your search.</p>
      )}
    </details>
  )
}
