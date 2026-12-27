import {
  products as fallbackProducts,
  PRODUCT_EXTRAS,
  type Product,
} from '../data/products'
import { requireSupabase } from './supabase'

/** Exact row shape of public.products in Supabase */
export interface DbProductRow {
  id: string
  name_so: string
  name_en: string
  description_so: string
  description_en: string
  price: number | string
  volume_ml: number | null
  stamp_ml: number | null
  image_url: string | null
  stock_qty: number | string
  is_visible: boolean
}

export const PRODUCT_SELECT_COLUMNS =
  'id, name_so, name_en, description_so, description_en, price, volume_ml, stamp_ml, image_url, stock_qty, is_visible'

export interface CatalogProduct extends Product {
  imageUrl: string | null
  stockQty: number
  isVisible: boolean
}

const CANONICAL_ORDER = new Map(fallbackProducts.map((p, i) => [p.id, i]))

function formatVolumeLabel(volumeML: number): string {
  if (volumeML >= 1000 && volumeML % 1000 === 0) return `${volumeML / 1000} L`
  if (volumeML >= 1000) return `${(volumeML / 1000).toFixed(1)} L`
  return `${volumeML} ml`
}

/** Merges a Supabase product row with static UI extras (category, badge, savings, pack). */
export function mapDbProduct(row: DbProductRow): CatalogProduct {
  const extra = PRODUCT_EXTRAS[row.id]
  const volumeML = row.volume_ml ?? extra?.volumeML ?? undefined
  const stampML = row.stamp_ml ?? volumeML ?? 0
  const savingsUSD = extra?.savingsUSD
  const priceUSD = Number(row.price)
  const stockQty = Math.max(0, Math.floor(Number(row.stock_qty) || 0))

  return {
    id: row.id,
    name_so: row.name_so,
    name_en: row.name_en,
    description_so: row.description_so,
    description_en: row.description_en,
    priceUSD: Number.isFinite(priceUSD) ? priceUSD : 0,
    volumeML: volumeML && volumeML > 0 ? volumeML : undefined,
    stampML: Math.max(0, Math.floor(Number(stampML) || 0)),
    category: extra?.category ?? 'packs',
    pack: extra?.pack ?? 'plastic bottle',
    sizeLabel: extra?.sizeLabel ?? (volumeML && volumeML > 0 ? formatVolumeLabel(volumeML) : ''),
    badge: extra?.badge,
    savingsUSD,
    note: savingsUSD ? `saves $${savingsUSD}` : undefined,
    imageUrl: row.image_url?.trim() || null,
    stockQty,
    isVisible: row.is_visible !== false,
  }
}

/** Sorts known products in the storefront's canonical order, then any new rows by English name. */
export function sortCatalogProducts(list: CatalogProduct[]): CatalogProduct[] {
  return [...list].sort((a, b) => {
    const ai = CANONICAL_ORDER.get(a.id)
    const bi = CANONICAL_ORDER.get(b.id)
    if (ai !== undefined && bi !== undefined) return ai - bi
    if (ai !== undefined) return -1
    if (bi !== undefined) return 1
    return a.name_en.localeCompare(b.name_en)
  })
}

/** Static fallback catalog used only when Supabase env is missing or fetch fails. */
export function getFallbackCatalog(): CatalogProduct[] {
  return fallbackProducts.map((p) => ({
    ...p,
    imageUrl: null,
    stockQty: 99,
    isVisible: true,
  }))
}

/** Fetches all visible products from Supabase public.products. */
export async function fetchVisibleProducts(): Promise<CatalogProduct[]> {
  const client = requireSupabase()
  const { data, error } = await client
    .from('products')
    .select(PRODUCT_SELECT_COLUMNS)
    .eq('is_visible', true)

  if (error) {
    throw error
  }

  const rows = (data ?? []) as DbProductRow[]
  return sortCatalogProducts(rows.map(mapDbProduct))
}
