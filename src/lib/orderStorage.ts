/**
 * Browser-local storage for the customer's phone and order lookup tokens.
 * Invoices are ALWAYS fetched via get_order(order_id, lookup_token) — never by phone.
 */

const SAVED_PHONE_KEY = 'shahd_saved_phone'
const SAVED_ORDERS_KEY = 'shahd_saved_orders'
const MILESTONE_SHOWN_KEY = 'shahd_milestone_shown'

export interface SavedOrderRef {
  order_id: string
  order_no: string
  lookup_token: string
  name?: string
  phone: string
  created_at: string
}

export function getSavedPhone(): string {
  try {
    return localStorage.getItem(SAVED_PHONE_KEY)?.trim() ?? ''
  } catch {
    return ''
  }
}

export function savePhone(phone: string): void {
  const cleaned = phone.trim()
  if (!cleaned) return
  try {
    localStorage.setItem(SAVED_PHONE_KEY, cleaned)
  } catch {
    /* ignore storage errors */
  }
}

export function getSavedOrders(): SavedOrderRef[] {
  try {
    const raw = localStorage.getItem(SAVED_ORDERS_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : []
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (item): item is SavedOrderRef =>
        !!item &&
        typeof item === 'object' &&
        typeof item.order_id === 'string' &&
        typeof item.lookup_token === 'string' &&
        item.order_id.length > 0 &&
        item.lookup_token.length > 0,
    )
  } catch {
    return []
  }
}

export function saveOrderRef(ref: SavedOrderRef): void {
  const current = getSavedOrders().filter((o) => o.order_id !== ref.order_id)
  const next = [ref, ...current]
  try {
    localStorage.setItem(SAVED_ORDERS_KEY, JSON.stringify(next))
  } catch {
    /* ignore storage errors */
  }
  if (ref.phone) {
    savePhone(ref.phone)
  }
}

export function getSavedOrderToken(orderId: string): string | null {
  return getSavedOrders().find((o) => o.order_id === orderId)?.lookup_token ?? null
}

export function removeSavedOrderRef(orderId: string): void {
  const next = getSavedOrders().filter((o) => o.order_id !== orderId)
  try {
    localStorage.setItem(SAVED_ORDERS_KEY, JSON.stringify(next))
  } catch {
    /* ignore storage errors */
  }
}

export function hasShownMilestone(orderId: string): boolean {
  if (!orderId) return false
  try {
    const raw = localStorage.getItem(MILESTONE_SHOWN_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) && parsed.includes(orderId)
  } catch {
    return false
  }
}

export function markMilestoneShown(orderId: string): void {
  if (!orderId) return
  try {
    const raw = localStorage.getItem(MILESTONE_SHOWN_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : []
    const list = Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : []
    if (!list.includes(orderId)) {
      list.push(orderId)
      localStorage.setItem(MILESTONE_SHOWN_KEY, JSON.stringify(list))
    }
  } catch {
    /* ignore storage errors */
  }
}
