import { createContext, useContext } from 'react'
import type { CatalogProduct } from '../lib/catalog'

export interface CartItem {
  id: string
  qty: number
}

export interface CartLine {
  product: CatalogProduct
  qty: number
  lineTotal: number
  outOfStock: boolean
  exceedsStock: boolean
}

export interface CartContextValue {
  lines: CartLine[]
  count: number
  subtotal: number
  hasStockIssue: boolean
  add: (id: string, qty?: number) => void
  setQty: (id: string, qty: number) => void
  remove: (id: string) => void
  clear: () => void
}

export const CartContext = createContext<CartContextValue | null>(null)

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext)
  if (!ctx) throw new Error('useCart must be used inside <CartProvider>')
  return ctx
}
