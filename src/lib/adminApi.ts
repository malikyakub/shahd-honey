import {
  mapDbProduct,
  PRODUCT_SELECT_COLUMNS,
  sortCatalogProducts,
  type CatalogProduct,
  type DbProductRow,
} from './catalog'
import { requireSupabase } from './supabase'

export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled'

export const ORDER_STATUSES: OrderStatus[] = [
  'pending',
  'confirmed',
  'out_for_delivery',
  'delivered',
  'cancelled',
]

export type PaymentStatus = 'awaiting_payment' | 'paid' | 'declined'

export const PAYMENT_STATUSES: PaymentStatus[] = [
  'awaiting_payment',
  'paid',
  'declined',
]

export interface AdminOrderAddress {
  district: string
  xaafad: string
  landmark: string
}

export interface AdminOrderRow {
  id: string
  order_no: string | null
  customer_id: string | null
  name: string
  phone: string
  address: Partial<AdminOrderAddress> | string | null
  subtotal: number | string
  delivery_fee: number | string
  total: number | string
  payment_method: string
  payment_status: PaymentStatus
  status: OrderStatus
  driver_id: string | null
  created_at: string
}

export interface AdminOrderItemRow {
  id?: string
  order_id: string
  product_id: string
  qty: number | string
  unit_price: number | string
  stamp_ml?: number | string | null
}

export interface AdminOrderHistoryRow {
  id?: string
  order_id: string
  status: OrderStatus | string
  created_at?: string | null
  note?: string | null
}

export interface DriverRow {
  id: string
  name: string
  phone: string
  is_active: boolean
}

export interface RewardRow {
  id: string
  customer_id: string
  order_id: string | null
  status: 'pending' | 'fulfilled' | 'rejected' | string
  claimed_at: string
  profile: {
    name: string | null
    phone: string | null
  } | null
}

export function normalizeAdminAddress(
  address: AdminOrderRow['address'],
): AdminOrderAddress {
  if (address && typeof address === 'object') {
    return {
      district: address.district ?? '',
      xaafad: address.xaafad ?? '',
      landmark: address.landmark ?? '',
    }
  }
  return {
    district: typeof address === 'string' ? address : '',
    xaafad: '',
    landmark: '',
  }
}

export function isOrderClosed(order: Pick<AdminOrderRow, 'payment_status' | 'status'>): boolean {
  return order.payment_status === 'declined' || order.status === 'cancelled'
}

const ORDER_COLUMNS =
  'id, order_no, customer_id, name, phone, address, subtotal, delivery_fee, total, payment_method, payment_status, status, driver_id, created_at'

export async function fetchAdminOrders(): Promise<AdminOrderRow[]> {
  const client = requireSupabase()
  const { data, error } = await client
    .from('orders')
    .select(ORDER_COLUMNS)
    .order('created_at', { ascending: false })

  if (error) throw error
  return (data ?? []) as AdminOrderRow[]
}

export async function fetchAdminOrderDetail(orderId: string): Promise<{
  order: AdminOrderRow | null
  items: AdminOrderItemRow[]
  history: AdminOrderHistoryRow[]
}> {
  const client = requireSupabase()
  const [orderRes, itemsRes, historyRes] = await Promise.all([
    client.from('orders').select(ORDER_COLUMNS).eq('id', orderId).maybeSingle(),
    client
      .from('order_items')
      .select('order_id, product_id, qty, unit_price, stamp_ml')
      .eq('order_id', orderId),
    client
      .from('order_status_history')
      .select('order_id, status, created_at')
      .eq('order_id', orderId)
      .order('created_at', { ascending: true }),
  ])

  if (orderRes.error) throw orderRes.error
  if (itemsRes.error) throw itemsRes.error
  if (historyRes.error) throw historyRes.error

  return {
    order: (orderRes.data as AdminOrderRow | null) ?? null,
    items: (itemsRes.data ?? []) as AdminOrderItemRow[],
    history: (historyRes.data ?? []) as AdminOrderHistoryRow[],
  }
}

export async function updateAdminOrder(
  orderId: string,
  patch: Partial<Pick<AdminOrderRow, 'payment_status' | 'status' | 'driver_id'>>,
): Promise<AdminOrderRow> {
  const client = requireSupabase()
  const { data, error } = await client
    .from('orders')
    .update(patch)
    .eq('id', orderId)
    .select(ORDER_COLUMNS)
    .single()

  if (error) throw error
  return data as AdminOrderRow
}

/* ---------- DRIVERS ---------- */

export async function fetchDrivers(): Promise<DriverRow[]> {
  const client = requireSupabase()
  const { data, error } = await client
    .from('drivers')
    .select('id, name, phone, is_active')
    .order('name', { ascending: true })

  if (error) throw error
  return (data ?? []) as DriverRow[]
}

export async function createDriver(input: {
  name: string
  phone: string
  is_active: boolean
}): Promise<DriverRow> {
  const client = requireSupabase()
  const { data, error } = await client
    .from('drivers')
    .insert({
      name: input.name.trim(),
      phone: input.phone.trim(),
      is_active: input.is_active,
    })
    .select('id, name, phone, is_active')
    .single()

  if (error) throw error
  return data as DriverRow
}

export async function updateDriver(
  id: string,
  patch: Partial<Pick<DriverRow, 'name' | 'phone' | 'is_active'>>,
): Promise<DriverRow> {
  const client = requireSupabase()
  const clean: Partial<Pick<DriverRow, 'name' | 'phone' | 'is_active'>> = {}
  if (patch.name !== undefined) clean.name = patch.name.trim()
  if (patch.phone !== undefined) clean.phone = patch.phone.trim()
  if (patch.is_active !== undefined) clean.is_active = patch.is_active

  const { data, error } = await client
    .from('drivers')
    .update(clean)
    .eq('id', id)
    .select('id, name, phone, is_active')
    .single()

  if (error) throw error
  return data as DriverRow
}

export async function deleteDriver(id: string): Promise<void> {
  const client = requireSupabase()
  const { error } = await client.from('drivers').delete().eq('id', id)
  if (error) throw error
}

/* ---------- PRODUCTS ---------- */

export async function fetchAdminProducts(): Promise<CatalogProduct[]> {
  const client = requireSupabase()
  const { data, error } = await client
    .from('products')
    .select(PRODUCT_SELECT_COLUMNS)

  if (error) throw error
  return sortCatalogProducts(((data ?? []) as DbProductRow[]).map(mapDbProduct))
}

export async function updateAdminProduct(
  id: string,
  patch: Partial<{
    price: number
    stock_qty: number
    is_visible: boolean
    image_url: string
  }>,
): Promise<CatalogProduct> {
  const client = requireSupabase()
  const { data, error } = await client
    .from('products')
    .update(patch)
    .eq('id', id)
    .select(PRODUCT_SELECT_COLUMNS)
    .single()

  if (error) throw error
  return mapDbProduct(data as DbProductRow)
}

export async function uploadProductImage(productId: string, file: File): Promise<string> {
  const client = requireSupabase()
  const rawExt = file.name.split('.').pop()?.toLowerCase() ?? 'webp'
  const ext = rawExt.replace(/[^a-z0-9]/g, '') || 'webp'
  const filePath = `${productId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`

  const { error: uploadError } = await client.storage
    .from('product-images')
    .upload(filePath, file, {
      cacheControl: '31536000',
      upsert: false,
      contentType: file.type || undefined,
    })

  if (uploadError) throw uploadError

  const { data } = client.storage.from('product-images').getPublicUrl(filePath)
  if (!data.publicUrl) throw new Error('Failed to get uploaded image URL')
  return data.publicUrl
}

/* ---------- REWARDS (read-only — DB updates status from order status) ---------- */

export async function fetchAdminRewards(): Promise<RewardRow[]> {
  const client = requireSupabase()
  const { data, error } = await client
    .from('rewards')
    .select('id, customer_id, order_id, status, claimed_at, profiles(name, phone)')
    .order('claimed_at', { ascending: false })

  if (error) {
    // Fallback without embedded join if foreign-key relationship alias differs
    const basic = await client
      .from('rewards')
      .select('id, customer_id, order_id, status, claimed_at')
      .order('claimed_at', { ascending: false })
    if (basic.error) throw basic.error

    const rows = (basic.data ?? []) as {
      id: string
      customer_id: string
      order_id?: string | null
      status: string
      claimed_at: string
    }[]
    const ids = Array.from(new Set(rows.map((r) => r.customer_id).filter(Boolean)))
    const profileMap = new Map<string, { name: string | null; phone: string | null }>()

    if (ids.length > 0) {
      const profRes = await client
        .from('profiles')
        .select('id, name, phone')
        .in('id', ids)
      if (!profRes.error && Array.isArray(profRes.data)) {
        for (const p of profRes.data as { id: string; name: string | null; phone: string | null }[]) {
          profileMap.set(p.id, { name: p.name, phone: p.phone })
        }
      }
    }

    return rows.map((r) => ({
      id: r.id,
      customer_id: r.customer_id,
      order_id: r.order_id ?? null,
      status: r.status,
      claimed_at: r.claimed_at,
      profile: profileMap.get(r.customer_id) ?? null,
    }))
  }

  return ((data ?? []) as Record<string, unknown>[]).map((r) => {
    const prof = r.profiles
    const profileObj = Array.isArray(prof) ? prof[0] : prof
    return {
      id: String(r.id),
      customer_id: String(r.customer_id),
      order_id: typeof r.order_id === 'string' && r.order_id ? r.order_id : null,
      status: String(r.status ?? 'pending'),
      claimed_at: String(r.claimed_at ?? ''),
      profile:
        profileObj && typeof profileObj === 'object'
          ? {
              name: (profileObj as { name?: string | null }).name ?? null,
              phone: (profileObj as { phone?: string | null }).phone ?? null,
            }
          : null,
    }
  })
}
