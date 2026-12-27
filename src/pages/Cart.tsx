import { Link } from 'react-router-dom'
import { AlertCircle, ArrowRight, ShoppingBag, Trash2, Truck } from 'lucide-react'
import { MOGADISHU_DRIVER_FEE_USD } from '../data/payment'
import { useCatalog } from '../context/catalog'
import { useCart } from '../context/cart'
import { useLang } from '../i18n/useLang'
import { money, productName } from '../lib/format'
import { ProductImage } from '../components/ProductImage'
import { QuantityPicker } from '../components/QuantityPicker'

export function Cart() {
  const { t, lang } = useLang()
  const { source } = useCatalog()
  const { lines, subtotal, hasStockIssue, setQty, remove } = useCart()

  if (lines.length === 0) {
    return (
      <section className="container-site flex min-h-[55vh] flex-col items-center justify-center py-space-8 text-center">
        <span className="inline-flex h-20 w-20 items-center justify-center rounded-full bg-pale-amber/70">
          <ShoppingBag size={30} strokeWidth={1.4} className="text-amber-deep" />
        </span>
        <h1 className="mt-space-5 font-heading text-4xl font-medium text-dark">{t.cart.empty}</h1>
        <p className="mt-space-2 font-body text-sm text-dark/65">{t.cart.emptyText}</p>
        <Link to="/shop" className="btn-amber mt-space-6">
          {t.cart.emptyCta} <ArrowRight size={16} />
        </Link>
      </section>
    )
  }

  return (
    <section className="container-site py-space-5 sm:py-space-8">
      <h1 className="font-heading text-3xl sm:text-4xl md:text-5xl font-medium text-dark">{t.cart.title}</h1>

      <div className="mt-space-5 sm:mt-space-6 grid gap-space-6 lg:grid-cols-[1fr_22rem] lg:gap-space-7">
        <ul className="divide-y divide-pale-amber border-y border-pale-amber">
          {lines.map(({ product, qty, lineTotal, outOfStock, exceedsStock }) => {
            const name = productName(product, lang)
            const maxQty = source === 'supabase' ? Math.max(1, product.stockQty) : 99
            return (
              <li key={product.id} className="flex gap-3 sm:gap-space-4 py-4 sm:py-space-5">
                <Link to={`/product/${product.id}`} className="h-20 w-20 xs:h-24 xs:w-24 shrink-0 overflow-hidden rounded bg-cream border border-dark/5">
                  <ProductImage product={product} compact />
                </Link>
                <div className="flex min-w-0 flex-1 flex-col">
                  <div className="flex items-start justify-between gap-space-2">
                    <div className="min-w-0">
                      <Link to={`/product/${product.id}`} className="font-heading text-base sm:text-lg font-semibold leading-snug text-dark hover:underline break-words">
                        {name}
                      </Link>
                      <p className="mt-0.5 font-body text-xs text-dark/60">{money(product.priceUSD)}</p>
                      {outOfStock && (
                        <p className="mt-1 flex items-center gap-1 font-body text-xs font-medium text-red-800">
                          <AlertCircle size={13} className="shrink-0" />
                          <span>{t.cart.outOfStockWarning}</span>
                        </p>
                      )}
                      {exceedsStock && (
                        <p className="mt-1 flex items-center gap-1 font-body text-xs font-medium text-amber-deep">
                          <AlertCircle size={13} className="shrink-0" />
                          <span>{t.cart.stockLimitWarning(product.stockQty)}</span>
                        </p>
                      )}
                    </div>
                    <p className="shrink-0 font-body text-sm sm:text-base font-semibold text-dark">{money(lineTotal)}</p>
                  </div>
                  <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-space-2">
                    <QuantityPicker value={qty} max={maxQty} onChange={(n) => setQty(product.id, n)} size="sm" />
                    <button
                      type="button"
                      onClick={() => remove(product.id)}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded px-2.5 py-2 font-body text-xs font-medium text-dark/60 transition hover:text-dark focus:outline-none focus-visible:ring-2 focus-visible:ring-amber"
                    >
                      <Trash2 size={16} /> <span>{t.cart.remove}</span>
                    </button>
                  </div>
                </div>
              </li>
            )
          })}
        </ul>

        <aside className="h-fit rounded-lg bg-white/60 p-4 sm:p-space-6 shadow-soft ring-1 ring-dark/5 lg:sticky lg:top-28">
          <div className="rounded bg-pale-amber/50 p-space-4">
            <p className="flex items-start gap-space-2 font-body text-xs font-medium leading-relaxed text-dark break-words">
              <Truck size={16} className="mt-0.5 shrink-0 text-amber-deep" />
              <span className="min-w-0 flex-1">{t.cart.deliveryNote}</span>
            </p>
          </div>

          <dl className="mt-space-5 space-y-2 font-body text-sm">
            <div className="flex items-baseline justify-between">
              <dt className="font-medium text-dark/70">{t.cart.subtotal}</dt>
              <dd className="text-2xl font-semibold text-dark">{money(subtotal)}</dd>
            </div>
            <div className="flex items-start justify-between gap-2 text-xs text-dark/65">
              <dt>{t.cart.driverFeeLabel}</dt>
              <dd className="text-right font-medium">{money(MOGADISHU_DRIVER_FEE_USD)} · {t.checkout.driverFeeValue}</dd>
            </div>
          </dl>

          {hasStockIssue && (
            <p role="alert" className="mt-space-4 flex items-start gap-2 rounded border border-red-800/30 bg-red-50 px-3 py-2.5 font-body text-xs text-red-900">
              <AlertCircle size={15} className="mt-0.5 shrink-0" />
              <span>{t.cart.stockIssueBanner}</span>
            </p>
          )}

          {hasStockIssue ? (
            <button type="button" disabled className="btn-amber mt-space-4 w-full opacity-50 pointer-events-none">
              {t.cart.checkout} <ArrowRight size={16} />
            </button>
          ) : (
            <Link to="/checkout" className="btn-amber mt-space-5 w-full">
              {t.cart.checkout} <ArrowRight size={16} />
            </Link>
          )}
          <Link to="/shop" className="mt-space-4 flex min-h-[44px] items-center justify-center text-center font-body text-xs font-semibold uppercase tracking-[0.14em] text-dark/70 hover:text-dark">
            {t.cart.continue}
          </Link>
        </aside>
      </div>
    </section>
  )
}
