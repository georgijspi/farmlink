import { NewShoppingList, ListDeliveryDate } from './shopping/ListControls'
import { useEffect, useRef, useState } from 'react'
import { ArrowDown, CalendarClock, ChevronDown, Clock3, PackageCheck, Plus, Save, Sparkles, Store, Trash2, Truck } from 'lucide-react'
import {
  api, ingredientLabel, money, quantityLabel, timeLabel,
  type DemoSnapshot, type Ingredient, type ListItem, type Plan, type PlanRequest,
} from './demo'

const deadlines = [480, 540, 630, 720, 840, 1020]
const defaultRules: Omit<PlanRequest, 'items'> = {
  deadlineMinutes: 720,
  maxSuppliers: 3,
  objective: 'LOWEST_TOTAL',
  supplierScope: 'ANY',
  allowPartial: true,
}

type PlanResult = { plan?: Plan; error?: string }

function requestPlan(request: PlanRequest, signal: AbortSignal) {
  return api<Plan>('/api/plans', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
    signal,
  })
}

function unitInput(unit: Ingredient['unit']) {
  if (unit === 'each') return { scale: 1, label: 'each' }
  return { scale: 1000, label: unit === 'g' ? 'kg' : 'L' }
}

function baseQuantity(value: number, scale: number) {
  const quantity = value * scale
  const rounded = Math.round(quantity)
  return Math.abs(quantity - rounded) < 1e-8 ? rounded : quantity
}

type PlannerProps = {
  snapshot: DemoSnapshot
  catalogRevision: number
  onSnapshot: (updated: DemoSnapshot) => void
}

export default function PlannerView(props: PlannerProps) {
  if (!props.snapshot.lists.length) return <section className="surface">
    <h1>Shopping lists</h1><NewShoppingList onCreated={list => props.onSnapshot({ ...props.snapshot, lists: [list] })} />
  </section>
  return <ListPlanner {...props} />
}

function ListPlanner({ snapshot, catalogRevision, onSnapshot }: PlannerProps) {
  const [listId, setListId] = useState(() => (snapshot.lists.find((list) => list.id === 'weekly-prep') ?? snapshot.lists[0]).id)
  const [drafts, setDrafts] = useState<Record<string, ListItem[]>>({})
  const [dates, setDates] = useState<Record<string, string>>({})
  const [versions, setVersions] = useState<Record<string, number>>({})
  const [rules, setRules] = useState(defaultRules)
  const [premium, setPremium] = useState('20')
  const [addId, setAddId] = useState('')
  const [pendingKey, setPendingKey] = useState<string>()
  const [saving, setSaving] = useState(false)
  const [saveStatus, setSaveStatus] = useState<{ message: string; error?: boolean }>()
  const [results, setResults] = useState<Record<string, PlanResult>>({})
  const planRequest = useRef<AbortController | null>(null)
  const cartsSection = useRef<HTMLElement>(null)
  const list = snapshot.lists.find((entry) => entry.id === listId)!
  const restaurant = snapshot.restaurants.find((entry) => entry.id === list.restaurantId)
  const items = drafts[listId] ?? list.items
  const deliveryDate = dates[listId] ?? list.deliveryDate ?? ''
  const balanced = rules.objective === 'BALANCED'
  const percent = Number(premium)
  const validPremium = !balanced || (premium.trim() !== '' && Number.isInteger(percent) && percent >= 0 && percent <= 100)
  const input: PlanRequest = { ...rules, items, ...(balanced ? { maxPremiumPercent: percent } : {}) }
  const key = JSON.stringify([catalogRevision, input])
  const pending = pendingKey === key
  const [initial] = useState(() => ({ key, input }))
  const plan = validPremium ? results[key]?.plan : undefined
  const planError = validPremium ? results[key]?.error : undefined
  const validQuantities = items.length <= 20 && items.every((item) => (
    Number.isInteger(item.quantity) && item.quantity > 0 && item.quantity <= 1_000_000
  ))
  const validItems = items.length > 0 && validQuantities
  const unlisted = snapshot.ingredients.filter((ingredient) => !items.some((item) => item.ingredientId === ingredient.id))
  const savings = plan?.singleSupplierTotalCents == null ? 0 : plan.singleSupplierTotalCents - plan.totalCents
  const cheapest = results[JSON.stringify([catalogRevision, { ...rules, objective: 'LOWEST_TOTAL', items }])]?.plan
  const partial = Boolean(plan?.unmetItems?.length)
  const cheapestTotal = plan?.lowestTotalCents ?? (cheapest?.unmetItems?.length ? undefined : cheapest?.totalCents)
  const conveniencePremium = plan && !partial && cheapestTotal != null ? plan.totalCents - cheapestTotal : 0
  const deliveriesSaved = plan?.lowestTotalDeliveryCount != null ? plan.lowestTotalDeliveryCount - plan.carts.length : 0
  const unrestricted = results[JSON.stringify([catalogRevision, { ...input, supplierScope: 'ANY', preferredProducerId: undefined }])]?.plan
  const sourcingPremium = plan && unrestricted && !partial && !unrestricted.unmetItems.length ? plan.totalCents - unrestricted.totalCents : 0
  const directSpend = plan?.carts
    .filter((cart) => snapshot.shops.some((shop) => shop.id === cart.shopId && shop.directProducer))
    .reduce((total, cart) => total + cart.subtotalCents, 0) ?? 0

  useEffect(() => {
    if (initial.input.items.length > 0) void calculate(initial.key, initial.input)
    return () => planRequest.current?.abort()
  }, [initial])

  async function calculate(requestKey: string, requestInput: PlanRequest) {
    planRequest.current?.abort()
    const controller = new AbortController()
    planRequest.current = controller
    setPendingKey(requestKey)
    try {
      const calculated = await requestPlan(requestInput, controller.signal)
      if (!controller.signal.aborted) setResults((previous) => ({ ...previous, [requestKey]: { plan: calculated } }))
    } catch (error) {
      if (!controller.signal.aborted) setResults((previous) => ({ ...previous, [requestKey]: { error: (error as Error).message } }))
    } finally {
      if (!controller.signal.aborted) setPendingKey(undefined)
    }
  }

  function startEdit() {
    setVersions(previous => ({ ...previous, [listId]: previous[listId] ?? list.version }))
    setSaveStatus(undefined)
  }

  function updateItems(next: ListItem[]) {
    startEdit()
    setDrafts((previous) => ({ ...previous, [listId]: next }))
  }

  async function saveList() {
    setSaving(true)
    setSaveStatus(undefined)
    try {
      const updated = await api<DemoSnapshot>(`/api/lists/${encodeURIComponent(listId)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items, deliveryDate: deliveryDate || null, version: versions[listId] ?? list.version }),
      })
      onSnapshot(updated)
      const saved = updated.lists.find(entry => entry.id === listId)!
      setVersions(previous => ({ ...previous, [listId]: saved.version }))
      setSaveStatus({ message: 'Shopping list saved.' })
    } catch (error) {
      setSaveStatus({ message: (error as Error).message, error: true })
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <section className="page-heading planner-heading">
        <div>
          <span className="restaurant-name"><Store size={15} aria-hidden="true" /> {restaurant?.name}{restaurant?.area && ` · ${restaurant.area}`}</span>
          <h1>Plan your next order</h1>
          <p>Find the lowest delivered cost for your shopping list.</p>
        </div>
        <div className="delivery-day"><CalendarClock size={20} aria-hidden="true" /><div><span>Planning for</span><strong>{deliveryDate || 'Next delivery day'}</strong></div></div>
      </section>

      <div className="workbench">
        <section className="surface shopping-panel" aria-labelledby="shopping-title">
          <div className="panel-heading shopping-heading">
            <div><h2 id="shopping-title">Shopping list</h2><p>{items.length} {items.length === 1 ? 'ingredient' : 'ingredients'}</p></div>
            <label className="select-wrap">
              <span className="sr-only">Saved shopping list</span>
              <select disabled={saving} value={listId} onChange={(event) => {
                setListId(event.target.value)
                setAddId('')
                setSaveStatus(undefined)
              }}>
                {snapshot.lists.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}
              </select>
              <ChevronDown size={15} aria-hidden="true" />
            </label>
          </div>

          <NewShoppingList onCreated={created => {
            onSnapshot({ ...snapshot, lists: [...snapshot.lists, created] })
            setListId(created.id)
            setAddId('')
            setSaveStatus(undefined)
          }} />
          <ul className="shopping-items">
            {items.map((item) => {
              const ingredient = snapshot.ingredients.find((entry) => entry.id === item.ingredientId)!
              const unit = unitInput(ingredient.unit)
              const name = ingredientLabel(ingredient)
              const supportingText = [
                snapshot.categories.find((category) => category.id === ingredient.categoryId)?.name,
                ...ingredient.allergenIds.map((id) => snapshot.allergens.find((allergen) => allergen.id === id)?.name),
              ].filter(Boolean).join(' · ')
              return (
                <li className="shopping-row" key={item.ingredientId}>
                  <div className="ingredient-name"><strong>{name}</strong><small>{supportingText}</small></div>
                  <label className="quantity-input">
                    <span className="sr-only">Quantity for {name} ({unit.label})</span>
                    <input type="number" min={1 / unit.scale} max={1_000_000 / unit.scale} step={1 / unit.scale}
                      value={item.quantity ? item.quantity / unit.scale : ''} onChange={(event) => updateItems(items.map((entry) => (
                        entry.ingredientId === item.ingredientId
                          ? { ...entry, quantity: baseQuantity(Number(event.target.value), unit.scale) }
                          : entry
                      )))} />
                    <span aria-hidden="true">{unit.label}</span>
                  </label>
                  <button className="icon-button remove-ingredient" type="button" aria-label={`Remove ${name}`}
                    onClick={() => updateItems(items.filter((entry) => entry.ingredientId !== item.ingredientId))}>
                    <Trash2 size={16} aria-hidden="true" />
                  </button>
                </li>
              )
            })}
            {items.length === 0 && <li className="empty-list">Add an ingredient to start this list.</li>}
          </ul>

          <div className="list-actions">
            <form className="add-ingredient" onSubmit={(event) => {
              event.preventDefault()
              const selected = unlisted.find((ingredient) => ingredient.id === addId)
              if (!selected || items.length >= 20) return
              updateItems([...items, { ingredientId: selected.id, quantity: unitInput(selected.unit).scale }])
              setAddId('')
            }}>
              <label className="select-wrap">
                <span className="sr-only">Ingredient to add</span>
                <select value={addId} onChange={(event) => setAddId(event.target.value)} disabled={unlisted.length === 0 || items.length >= 20}>
                  <option value="">Add an ingredient…</option>
                  {unlisted.map((ingredient) => <option key={ingredient.id} value={ingredient.id}>{ingredientLabel(ingredient)}</option>)}
                </select>
                <ChevronDown size={15} aria-hidden="true" />
              </label>
              <button className="secondary add-button" type="submit" disabled={!addId || items.length >= 20}><Plus size={16} aria-hidden="true" /> Add</button>
            </form>
            <button className="secondary save-button" type="button" disabled={!validQuantities || saving} onClick={saveList}>
              <Save size={16} aria-hidden="true" /> {saving ? 'Saving…' : 'Save list'}
            </button>
          </div>
          {saveStatus && <p role={saveStatus.error ? 'alert' : 'status'} className={saveStatus.error ? 'feedback error' : 'feedback'}>{saveStatus.message}</p>}
        </section>

        <aside className="plan-sidebar" aria-label="Delivery rules and estimate">
          <section className="surface settings-panel">
            <div className="panel-heading"><div><h2>Order preferences</h2><p>Set the delivery deadline and how you want to buy.</p></div><Truck size={22} className="panel-icon" aria-hidden="true" /></div>
            <div className="rule-fields">
              <ListDeliveryDate value={deliveryDate} onChange={date => {
                startEdit()
                setDates(previous => ({ ...previous, [listId]: date }))
              }} />
              <label className="field">Delivery by
                <span className="select-wrap">
                  <select value={rules.deadlineMinutes} onChange={(event) => setRules({ ...rules, deadlineMinutes: Number(event.target.value) })}>
                    {deadlines.map((deadline) => <option key={deadline} value={deadline}>{timeLabel(deadline)}</option>)}
                  </select>
                  <ChevronDown size={15} aria-hidden="true" />
                </span>
              </label>
              <label className="field">Maximum suppliers
                <span className="select-wrap">
                  <select value={rules.maxSuppliers} onChange={(event) => setRules({ ...rules, maxSuppliers: Number(event.target.value) })}>
                    {Array.from({ length: snapshot.shops.length }, (_, index) => index + 1).map((count) => <option key={count} value={count}>{count} {count === 1 ? 'supplier' : 'suppliers'}</option>)}
                  </select>
                  <ChevronDown size={15} aria-hidden="true" />
                </span>
              </label>
              <label className="field">Optimize for
                <span className="select-wrap">
                  <select value={rules.objective} onChange={(event) => setRules({ ...rules, objective: event.target.value as PlanRequest['objective'] })}>
                    <option value="LOWEST_TOTAL">Lowest delivered cost</option>
                    <option value="BALANCED">Balanced</option>
                    <option value="FEWEST_DELIVERIES">Fewest deliveries</option>
                  </select>
                  <ChevronDown size={15} aria-hidden="true" />
                </span>
              </label>
              <label className="field">Source from
                <span className="select-wrap">
                  <select value={rules.preferredProducerId ? `producer:${rules.preferredProducerId}` : rules.supplierScope}
                    onChange={(event) => {
                      const value = event.target.value
                      if (value.startsWith('producer:')) {
                        setRules({ ...rules, supplierScope: 'ANY', preferredProducerId: value.slice('producer:'.length) })
                      } else {
                        setRules({ ...rules, supplierScope: value as PlanRequest['supplierScope'], preferredProducerId: undefined })
                      }
                    }}>
                    <option value="ANY">Any supplier</option>
                    <option value="INCLUDE_DIRECT">Include a direct producer</option>
                    <option value="DIRECT_ONLY">Direct producers only</option>
                    <optgroup label="Keep a specific producer">
                      {snapshot.shops.filter((shop) => shop.directProducer).map((shop) => (
                        <option key={shop.id} value={`producer:${shop.id}`}>Keep {shop.name}</option>
                      ))}
                    </optgroup>
                  </select>
                  <ChevronDown size={15} aria-hidden="true" />
                </span>
              </label>
            </div>
            {balanced && <div className="balance-rule">
              <label className="field">Maximum extra spend (%)
                <input type="number" min="0" max="100" step="1" value={premium} onChange={(event) => setPremium(event.target.value)} />
              </label>
              <p>Choose the fewest deliveries within this percentage of the lowest delivered cost.</p>
            </div>}
            {!validPremium && <p className="feedback error" role="alert">Enter a whole percentage from 0 to 100.</p>}
            <button className="primary calculate-button" type="button" disabled={!validItems || !validPremium || pending} onClick={() => calculate(key, input)}>
              <Sparkles size={17} aria-hidden="true" /> {pending ? 'Comparing suppliers…' : 'Compare suppliers'}
            </button>
            {!validItems && <p className="feedback">Add at least one ingredient and enter valid quantities to compare carts.</p>}
            {planError && <p className="feedback error" role="alert">{planError}</p>}
          </section>

          <section className="estimate-panel" aria-label="Delivered estimate" aria-live="polite">
            <div>
              <span className="estimate-label">{partial ? 'Delivered total for available items' : 'Delivered total'}</span>
              <div className="estimate-value">{plan ? money(plan.totalCents) : '—'}</div>
            </div>
            {plan ? (
              <>
                <p>{money(plan.subtotalCents)} ingredients <span aria-hidden="true">+</span> {money(plan.deliveryCents)} delivery</p>
                {savings > 0 && <p className="estimate-savings">Save {money(savings)} vs. the cheapest single supplier ({money(plan.singleSupplierTotalCents!)})</p>}
                {conveniencePremium > 0 && <p>{deliveriesSaved > 0 && `${deliveriesSaved} fewer ${deliveriesSaved === 1 ? 'delivery' : 'deliveries'} for `}{money(conveniencePremium)} more than the lowest delivered cost.</p>}
                {sourcingPremium > 0 && <p>{money(sourcingPremium)} more than allowing any supplier with these delivery rules.</p>}
                {directSpend > 0 && <p>{money(directSpend)} in ingredients from direct producers</p>}
                <button className="results-link" type="button" onClick={() => cartsSection.current?.scrollIntoView({ behavior: 'smooth' })}>
                  {partial ? 'Review unfilled quantities' : `View ${plan.carts.length} draft ${plan.carts.length === 1 ? 'cart' : 'carts'}`} <ArrowDown size={15} aria-hidden="true" />
                </button>
              </>
            ) : <p>{pending ? 'Checking prices, pack sizes and delivery windows.' : 'Compare suppliers to see your delivered total.'}</p>}
          </section>
        </aside>
      </div>

      {plan && <section className="carts-section" ref={cartsSection} aria-labelledby="draft-carts-title">
        <div className="carts-heading">
          <div><h2 id="draft-carts-title">Draft supplier carts</h2>{plan.carts.length > 0 && <p>All deliveries arrive by {timeLabel(rules.deadlineMinutes)} on the next delivery day.</p>}</div>
          <span className="draft-label"><PackageCheck size={17} aria-hidden="true" /> {partial ? 'Incomplete list' : 'Ready to review'}</span>
        </div>
        {partial && <section aria-label="Unfilled quantities">
          <h3>Unfilled quantities</h3>
          <p>{plan.carts.length ? 'These quantities are still needed after the draft carts.' : 'No cart meets your current delivery and supplier rules.'}</p>
          <ul>{plan.unmetItems.map(item => {
            const ingredient = snapshot.ingredients.find(entry => entry.id === item.ingredientId)!
            return <li key={item.ingredientId}>{ingredientLabel(ingredient)} · {quantityLabel(item.quantity, ingredient.unit)}</li>
          })}</ul>
        </section>}
        <div className="carts-grid">
          {plan.carts.map((cart) => {
            const shop = snapshot.shops.find((entry) => entry.id === cart.shopId)!
            const delivery = cart.deliveryOption
            return (
              <article className="surface cart" key={cart.shopId}>
                <div className="cart-heading">
                  <div className="cart-icon"><Store size={19} aria-hidden="true" /></div>
                  <div><h3>{shop.name}</h3><small>{shop.area}{shop.directProducer && ' · Direct producer'}</small></div>
                </div>
                <div className="cart-window"><Clock3 size={16} aria-hidden="true" /> <span>{delivery.label} · {timeLabel(delivery.startMinutes)}–{timeLabel(delivery.endMinutes)}</span></div>
                <ul className="cart-lines">
                  {cart.lines.map((line) => {
                    const ingredient = snapshot.ingredients.find((entry) => entry.id === line.ingredientId)!
                    return <li key={line.sku}><div><strong>{ingredientLabel(ingredient)}</strong><small>{line.packs} × {quantityLabel(line.packSize, ingredient.unit)}</small></div><span>{money(line.totalCents)}</span></li>
                  })}
                </ul>
                <dl className="cart-costs">
                  <div><dt>Ingredients</dt><dd>{money(cart.subtotalCents)}</dd></div>
                  <div><dt>Delivery</dt><dd>{money(delivery.feeCents)}</dd></div>
                  <div className="cart-total"><dt>Cart total</dt><dd>{money(cart.totalCents)}</dd></div>
                </dl>
              </article>
            )
          })}
        </div>
        <div className="extras">
          {items.map((item) => {
            const ordered = plan.carts.flatMap((cart) => cart.lines)
              .filter((line) => line.ingredientId === item.ingredientId)
              .reduce((sum, line) => sum + line.quantity, 0)
            const ingredient = snapshot.ingredients.find((entry) => entry.id === item.ingredientId)!
            if (ordered <= item.quantity) return null
            return <span key={item.ingredientId}>Extra {ingredientLabel(ingredient).toLowerCase()} from whole packs: {quantityLabel(ordered - item.quantity, ingredient.unit)}</span>
          })}
        </div>
      </section>}
    </>
  )
}
