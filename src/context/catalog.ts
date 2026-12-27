import { createContext, useContext } from 'react'
import type { CatalogProduct } from '../lib/catalog'

export type CatalogSource = 'supabase' | 'fallback'

export interface CatalogContextValue {
  products: CatalogProduct[]
  loading: boolean
  /** Non-null only when Supabase is configured and the fetch failed. */
  error: string | null
  source: CatalogSource
  getProduct: (id: string | undefined) => CatalogProduct | undefined
  getStockQty: (id: string) => number
  isInStock: (id: string) => boolean
  refresh: () => Promise<void>
}

export const CatalogContext = createContext<CatalogContextValue | null>(null)

export function useCatalog(): CatalogContextValue {
  const ctx = useContext(CatalogContext)
  if (!ctx) throw new Error('useCatalog must be used inside <CatalogProvider>')
  return ctx
}
