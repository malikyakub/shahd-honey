import type { MobilePaymentMethod } from '../data/payment'
import { getSavedOrders, removeSavedOrderRef } from './orderStorage'
import { requireSupabase } from './supabase'

export interface MogadishuAddress {
  district: string
  xaafad: string
  landmark: string
}

export interface CreateOrderItemInput {
  product_id: string
  qty: number
}

export interface CreateOrderInput {
  name: string
  phone: string
  address: MogadishuAddress
  paymentMethod: MobilePaymentMethod
  items: CreateOrderItemInput[]
}

export interface CreateOrderResult {
  order_id: string
  order_no: string
  lookup_token: string
  subtotal: number
  delivery_fee: number
  total: number
}

export interface RpcOrder {
  id: string
  order_no?: string | null
  created_at?: string | null
  name?: string | null
  customer_name?: string | null
  phone?: string | null
  customer_phone?: string | null
  address?: Partial<MogadishuAddress> | string | null
  district?: string | null
  xaafad?: string | null
  landmark?: string | null
  payment_method?: string | null
  payment_status?: string | null
  status?: string | null
  subtotal?: number | string | null
  delivery_fee?: number | string | null
  total?: number | string | null
  customer_id?: string | null
  joined_stamp_card?: boolean | null
  lookup_token?: string | null
}

export interface RpcOrderItem {
  id?: string
  product_id: string
  name_so?: string | null
  name_en?: string | null
  name?: string | null
  qty: number | string
  unit_price: number | string
  stamp_ml?: number | string | null
}

export interface RpcOrderHistoryItem {
  status: string
  created_at?: string | null
  timestamp?: string | null
  note?: string | null
}

export interface RpcDriver {
  id?: string
  name: string
  phone: string
}

export interface GetOrderResult {
  order: RpcOrder
  items: RpcOrderItem[]
  history: RpcOrderHistoryItem[]
  driver: RpcDriver | null
}

export type OrderRpcErrorCode =
  | 'invalid_name'
  | 'invalid_phone'
  | 'invalid_address'
  | 'invalid_items'
  | 'invalid_quantity'
  | 'invalid_payment_method'
  | 'unknown_product'
  | 'out_of_stock'
  | 'too_many_unpaid_orders'
  | 'not_found'
  | 'unknown'

export interface ParsedOrderRpcError {
  code: OrderRpcErrorCode
  productId?: string
  rawMessage: string
}

function unwrapSingle<T>(data: T | T[] | null): T | null {
  if (data === null || data === undefined) return null
  return Array.isArray(data) ? (data[0] ?? null) : data
}

function num(value: number | string | null | undefined, fallback = 0): number {
  const n = Number(value)
  return Number.isFinite(n) ? n : fallback
}

/**
 * Extracts a known RPC error code (including "out_of_stock:<id>") from a Supabase error.
 */
export function parseOrderRpcError(err: unknown): ParsedOrderRpcError {
  const rawMessage =
    typeof err === 'string'
      ? err
      : err && typeof err === 'object' && 'message' in err && typeof err.message === 'string'
        ? err.message
        : ''

  const text = rawMessage.trim()
  const lower = text.toLowerCase()

  const outOfStockMatch = text.match(/out_of_stock:([a-z0-9_-]+)/i)
  if (outOfStockMatch) {
    return { code: 'out_of_stock', productId: outOfStockMatch[1], rawMessage: text }
  }

  const exactCodes: Exclude<OrderRpcErrorCode, 'out_of_stock' | 'not_found' | 'unknown'>[] = [
    'invalid_name',
    'invalid_phone',
    'invalid_address',
    'invalid_items',
    'invalid_quantity',
    'invalid_payment_method',
    'unknown_product',
    'too_many_unpaid_orders',
  ]

  for (const code of exactCodes) {
    if (lower.includes(code)) {
      return { code, rawMessage: text }
    }
  }

  if (lower.includes('not_found') || lower.includes('order not found')) {
    return { code: 'not_found', rawMessage: text }
  }

  return { code: 'unknown', rawMessage: text }
}

/**
 * Calls public.create_order in Supabase.
 * Prices, stock checks, and totals are enforced server-side.
 */
export async function createOrderRpc(input: CreateOrderInput): Promise<CreateOrderResult> {
  const client = requireSupabase()
  const { data, error } = await client.rpc('create_order', {
    p_name: input.name.trim(),
    p_phone: input.phone,
    p_address: {
      district: input.address.district.trim(),
      xaafad: input.address.xaafad.trim(),
      landmark: input.address.landmark.trim(),
    },
    p_payment_method: input.paymentMethod,
    p_items: input.items.map((i) => ({ product_id: i.product_id, qty: i.qty })),
  })

  if (error) throw error

  const row = unwrapSingle(data as Record<string, unknown> | Record<string, unknown>[] | null)
  if (!row || typeof row.order_id !== 'string' || typeof row.lookup_token !== 'string') {
    throw new Error('Invalid response from create_order')
  }

  return {
    order_id: row.order_id,
    order_no: typeof row.order_no === 'string' && row.order_no ? row.order_no : row.order_id,
    lookup_token: row.lookup_token,
    subtotal: num(row.subtotal as number | string | undefined),
    delivery_fee: num(row.delivery_fee as number | string | undefined),
    total: num(row.total as number | string | undefined),
  }
}

/**
 * Calls public.get_order(p_order_id, p_token) in Supabase.
 * Returns null if no order matches the id + lookup token.
 */
export async function getOrderRpc(orderId: string, token: string): Promise<GetOrderResult | null> {
  const client = requireSupabase()
  const { data, error } = await client.rpc('get_order', {
    p_order_id: orderId,
    p_token: token,
  })

  if (error) throw error

  const row = unwrapSingle(data as Record<string, unknown> | Record<string, unknown>[] | null)
  if (!row || !row.order || typeof row.order !== 'object') {
    return null
  }

  const order = row.order as RpcOrder
  const items = Array.isArray(row.items) ? (row.items as RpcOrderItem[]) : []
  const history = Array.isArray(row.history) ? (row.history as RpcOrderHistoryItem[]) : []
  const driver =
    row.driver && typeof row.driver === 'object' && 'phone' in row.driver && 'name' in row.driver
      ? (row.driver as RpcDriver)
      : null

  return { order, items, history, driver }
}

/**
 * Opts the authenticated customer into the stamp card for an order id + token.
 */
export async function joinStampCardRpc(orderId: string, token: string): Promise<boolean> {
  const client = requireSupabase()
  const { data, error } = await client.rpc('join_stamp_card', {
    p_order_id: orderId,
    p_token: token,
  })

  if (error) throw error
  return Boolean(data)
}

/**
 * Joins the primary order (if provided) plus any other saved device order tokens
 * to the currently signed-in customer's account. Removes successfully joined refs.
 */
export async function joinAllSavedOrders(primary?: {
  order_id: string
  lookup_token: string
}): Promise<void> {
  const map = new Map<string, string>()
  if (primary?.order_id && primary?.lookup_token) {
    map.set(primary.order_id, primary.lookup_token)
  }
  for (const ref of getSavedOrders()) {
    if (ref.order_id && ref.lookup_token && !map.has(ref.order_id)) {
      map.set(ref.order_id, ref.lookup_token)
    }
  }
  if (map.size === 0) return

  const entries = Array.from(map.entries())
  const settled = await Promise.allSettled(
    entries.map(([orderId, token]) => joinStampCardRpc(orderId, token)),
  )
  settled.forEach((res, idx) => {
    if (res.status === 'fulfilled') {
      removeSavedOrderRef(entries[idx][0])
    }
  })
}

/**
 * Fetches all orders belonging to the currently authenticated customer.
 * Returns [{ order, items, history, driver }].
 */
export async function getMyOrdersRpc(): Promise<GetOrderResult[]> {
  const client = requireSupabase()
  const { data, error } = await client.rpc('get_my_orders')
  if (error) throw error

  const list = Array.isArray(data) ? data : []
  return list
    .filter((row): row is Record<string, unknown> => !!row && typeof row === 'object' && !!row.order)
    .map((row) => ({
      order: row.order as RpcOrder,
      items: Array.isArray(row.items) ? (row.items as RpcOrderItem[]) : [],
      history: Array.isArray(row.history) ? (row.history as RpcOrderHistoryItem[]) : [],
      driver:
        row.driver && typeof row.driver === 'object' && 'phone' in row.driver && 'name' in row.driver
          ? (row.driver as RpcDriver)
          : null,
    }))
}

/**
 * Extracts district, xaafad, and landmark from an RPC order regardless of whether
 * address is stored as a JSON object or string.
 */
export function normalizeOrderAddress(order: RpcOrder): MogadishuAddress {
  if (order.address && typeof order.address === 'object') {
    return {
      district: order.address.district ?? order.district ?? '',
      xaafad: order.address.xaafad ?? order.xaafad ?? '',
      landmark: order.address.landmark ?? order.landmark ?? '',
    }
  }
  return {
    district: order.district ?? (typeof order.address === 'string' ? order.address : ''),
    xaafad: order.xaafad ?? '',
    landmark: order.landmark ?? '',
  }
}
