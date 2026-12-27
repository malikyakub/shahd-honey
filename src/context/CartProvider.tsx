import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useCatalog } from './catalog'
import { CartContext, type CartItem, type CartLine } from './cart'

const STORAGE_KEY = 'shahd_cart'
const MAX_QTY = 99

function readCart(): CartItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : []
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (i): i is CartItem =>
        !!i && typeof i.id === 'string' && typeof i.qty === 'number' && i.qty > 0,
    )
  } catch {
    return []
  }
}

const clamp = (n: number, max = MAX_QTY) => Math.max(1, Math.min(Math.max(1, max), Math.floor(n)))

export function CartProvider({ children }: { children: ReactNode }) {
  const { getProduct, getStockQty, loading, source } = useCatalog()
  const [items, setItems] = useState<CartItem[]>(readCart)

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items))
    } catch {
      /* ignore */
    }
  }, [items])

  const maxFor = useCallback(
    (id: string) => {
      const stock = getStockQty(id)
      return source === 'supabase' ? Math.min(MAX_QTY, Math.max(0, stock)) : MAX_QTY
    },
    [getStockQty, source],
  )

  const add = useCallback(
    (id: string, qty = 1) => {
      const product = getProduct(id)
      if (!product || product.stockQty <= 0) return
      const max = maxFor(id)
      if (max <= 0) return
      setItems((prev) => {
        const existing = prev.find((i) => i.id === id)
        if (existing) {
          return prev.map((i) => (i.id === id ? { ...i, qty: clamp(i.qty + qty, max) } : i))
        }
        return [...prev, { id, qty: clamp(qty, max) }]
      })
    },
    [getProduct, maxFor],
  )

  const setQty = useCallback(
    (id: string, qty: number) => {
      const max = maxFor(id)
      setItems((prev) =>
        prev.map((i) => (i.id === id ? { ...i, qty: clamp(qty, max > 0 ? max : 1) } : i)),
      )
    },
    [maxFor],
  )

  const remove = useCallback((id: string) => setItems((prev) => prev.filter((i) => i.id !== id)), [])
  const clear = useCallback(() => setItems([]), [])

  const value = useMemo(() => {
    const lines: CartLine[] = items.flatMap((i) => {
      const product = getProduct(i.id)
      if (!product) return []
      const outOfStock = !loading && product.stockQty <= 0
      const exceedsStock = !loading && source === 'supabase' && product.stockQty > 0 && i.qty > product.stockQty
      return [{ product, qty: i.qty, lineTotal: product.priceUSD * i.qty, outOfStock, exceedsStock }]
    })
    return {
      lines,
      count: lines.reduce((n, l) => n + l.qty, 0),
      subtotal: lines.reduce((n, l) => n + l.lineTotal, 0),
      hasStockIssue: lines.some((l) => l.outOfStock || l.exceedsStock),
      add,
      setQty,
      remove,
      clear,
    }
  }, [items, getProduct, loading, source, add, setQty, remove, clear])

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}
