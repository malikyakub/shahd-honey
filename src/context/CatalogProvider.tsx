import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { isSupabaseConfigured } from '../lib/supabase'
import {
  fetchVisibleProducts,
  getFallbackCatalog,
  type CatalogProduct,
} from '../lib/catalog'
import { CatalogContext, type CatalogSource } from './catalog'

export function CatalogProvider({ children }: { children: ReactNode }) {
  const [products, setProducts] = useState<CatalogProduct[]>(() =>
    isSupabaseConfigured ? [] : getFallbackCatalog(),
  )
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured)
  const [error, setError] = useState<string | null>(null)
  const [source, setSource] = useState<CatalogSource>(
    isSupabaseConfigured ? 'supabase' : 'fallback',
  )
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    if (!isSupabaseConfigured) {
      return () => {
        mountedRef.current = false
      }
    }

    fetchVisibleProducts()
      .then((live) => {
        if (!mountedRef.current) return
        setProducts(live)
        setSource('supabase')
        setError(null)
      })
      .catch((err: unknown) => {
        if (!mountedRef.current) return
        const message = err instanceof Error ? err.message : 'Failed to load products'
        console.error('Failed to fetch products from Supabase:', err)
        setError(message)
        setProducts((prev) => (prev.length > 0 ? prev : getFallbackCatalog()))
        setSource('fallback')
      })
      .finally(() => {
        if (mountedRef.current) setLoading(false)
      })

    return () => {
      mountedRef.current = false
    }
  }, [])

  const refresh = useCallback(async () => {
    if (!isSupabaseConfigured) {
      if (mountedRef.current) {
        setProducts(getFallbackCatalog())
        setSource('fallback')
        setError(null)
        setLoading(false)
      }
      return
    }

    if (mountedRef.current) {
      setLoading(true)
      setError(null)
    }

    try {
      const live = await fetchVisibleProducts()
      if (!mountedRef.current) return
      setProducts(live)
      setSource('supabase')
      setError(null)
    } catch (err) {
      if (!mountedRef.current) return
      const message = err instanceof Error ? err.message : 'Failed to load products'
      console.error('Failed to fetch products from Supabase:', err)
      setError(message)
      setProducts((prev) => (prev.length > 0 ? prev : getFallbackCatalog()))
      setSource('fallback')
    } finally {
      if (mountedRef.current) setLoading(false)
    }
  }, [])

  const value = useMemo(() => {
    const byId = new Map(products.map((p) => [p.id, p]))
    const getProduct = (id: string | undefined) => (id ? byId.get(id) : undefined)
    const getStockQty = (id: string) => byId.get(id)?.stockQty ?? 0
    const isInStock = (id: string) => getStockQty(id) > 0

    return {
      products,
      loading,
      error,
      source,
      getProduct,
      getStockQty,
      isInStock,
      refresh,
    }
  }, [products, loading, error, source, refresh])

  return <CatalogContext.Provider value={value}>{children}</CatalogContext.Provider>
}
