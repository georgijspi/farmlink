export type Category = { id: string; name: string }
export type Allergen = { id: string; name: string }
export type Ingredient = {
  id: string
  name: string
  variety: string
  categoryId: string
  unit: 'g' | 'ml' | 'each'
  allergenIds: string[]
}
export type Offer = {
  ingredientId: string
  sku: string
  packSize: number
  priceCents: number
  stockPacks: number
}
export type DeliveryOption = {
  id: string
  label: string
  startMinutes: number
  endMinutes: number
  feeCents: number
}
export type Shop = {
  id: string
  name: string
  area: string
  categoryId: string
  minimumOrderCents: number
  offers: Offer[]
  deliveryOptions: DeliveryOption[]
  directProducer: boolean
}
export type Restaurant = { id: string; name: string; area: string }
export type ListItem = { ingredientId: string; quantity: number }
export type ShoppingList = {
  id: string
  restaurantId: string
  deliveryDate: string | null
  version: number
  name: string
  items: ListItem[]
}
export type DemoSnapshot = {
  categories: Category[]
  shopCategories: Category[]
  allergens: Allergen[]
  ingredients: Ingredient[]
  shops: Shop[]
  restaurants: Restaurant[]
  lists: ShoppingList[]
}
export type PlanRequest = {
  items: ListItem[]
  deadlineMinutes: number
  maxSuppliers: number
  objective: 'LOWEST_TOTAL' | 'BALANCED' | 'FEWEST_DELIVERIES'
  maxPremiumPercent?: number
  supplierScope: 'ANY' | 'INCLUDE_DIRECT' | 'DIRECT_ONLY'
  preferredProducerId?: string
  allowPartial?: boolean
}
export type CartLine = {
  ingredientId: string
  sku: string
  packs: number
  packSize: number
  quantity: number
  totalCents: number
}
export type Cart = {
  shopId: string
  deliveryOption: DeliveryOption
  lines: CartLine[]
  subtotalCents: number
  totalCents: number
}
export type Plan = {
  carts: Cart[]
  subtotalCents: number
  deliveryCents: number
  totalCents: number
  singleSupplierTotalCents: number | null
  unmetItems: ListItem[]
  lowestTotalCents: number | null
  lowestTotalDeliveryCount: number | null
}

const euros = new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR' })
const decimals = new Intl.NumberFormat('en-IE', { maximumFractionDigits: 3 })

export const money = (cents: number) => euros.format(cents / 100)

export function quantityLabel(quantity: number, unit: Ingredient['unit']) {
  if (unit === 'each') return `${decimals.format(quantity)} each`
  if (quantity < 1000) return `${decimals.format(quantity)} ${unit === 'ml' ? 'mL' : unit}`
  return `${decimals.format(quantity / 1000)} ${unit === 'g' ? 'kg' : 'L'}`
}

export function timeLabel(minutes: number) {
  const hours = Math.floor(minutes / 60)
  return `${String(hours).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}

export function ingredientLabel(ingredient: Ingredient) {
  const variety = ingredient.variety.trim()
  return !variety || ['standard', 'conventional', 'regular', 'default'].includes(variety.toLowerCase())
    ? ingredient.name
    : `${ingredient.name} · ${variety}`
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, init)
  if (response.ok) return response.json()
  const error = await response.json().catch(() => ({}))
  throw new Error(error.detail || error.message || 'FarmLink could not complete that request. Please try again.')
}
