import { useSearchParams } from 'react-router-dom'
import { AlertCircle, RefreshCw } from 'lucide-react'
import type { ProductCategory } from '../data/products'
import { useCatalog } from '../context/catalog'
import { useLang } from '../i18n/useLang'
import { ProductCard } from '../components/ProductCard'
import { Reveal } from '../components/Reveal'

type Filter = 'all' | ProductCategory
const FILTERS: Filter[] = ['all', 'bottle', 'jar', 'packs']

export function Shop() {
  const { t } = useLang()
  const { products, loading, error, refresh } = useCatalog()
  const [params, setParams] = useSearchParams()
  const raw = params.get('c')
  const filter: Filter = FILTERS.includes(raw as Filter) ? (raw as Filter) : 'all'
  const list = filter === 'all' ? products : products.filter((p) => p.category === filter)

  return (
    <div className="bg-cream">
      <section className="container-site py-space-7 sm:py-space-8">
        <div className="text-center">
          <p className="eyebrow text-amber-deep">{t.shop.eyebrow}</p>
          <h1 className="mt-space-2 font-heading text-5xl font-medium text-dark sm:text-6xl">{t.shop.title}</h1>
        </div>

        <div
          role="tablist"
          aria-label={t.shop.title}
          className="mt-space-6 flex flex-wrap justify-center gap-2 pb-space-2"
        >
          {FILTERS.map((f) => {
            const active = f === filter
            return (
              <button
                key={f}
                role="tab"
                aria-selected={active}
                type="button"
                onClick={() => setParams(f === 'all' ? {} : { c: f }, { replace: true })}
                className={`min-h-[44px] shrink-0 whitespace-nowrap rounded-full border px-space-4 py-space-2 font-body text-xs font-semibold uppercase tracking-[0.12em] transition ${
                  active
                    ? 'border-dark bg-dark text-cream'
                    : 'border-dark/20 text-dark hover:border-dark/40 hover:bg-pale-amber/60'
                }`}
              >
                {t.shop.filters[f]}
              </button>
            )
          })}
        </div>

        {error && (
          <div
            role="status"
            className="mx-auto mt-space-5 flex max-w-xl flex-wrap items-center justify-between gap-3 rounded-lg border border-amber/40 bg-pale-amber/40 px-4 py-3 font-body text-xs text-dark"
          >
            <span className="flex items-center gap-2">
              <AlertCircle size={16} className="shrink-0 text-amber-deep" />
              <span>{t.shop.loadError}</span>
            </span>
            <button
              type="button"
              onClick={() => void refresh()}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded border border-dark/20 bg-white/70 px-3 font-semibold text-dark transition hover:bg-white"
            >
              <RefreshCw size={14} />
              <span>{t.shop.retry}</span>
            </button>
          </div>
        )}

        {loading && products.length === 0 ? (
          <div aria-label={t.shop.loading} className="mt-space-6 grid grid-cols-1 xs:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                aria-hidden
                className="h-[360px] animate-pulse rounded-lg bg-pale-amber/40 ring-1 ring-dark/5"
              />
            ))}
          </div>
        ) : (
          <div className="mt-space-6 grid grid-cols-1 xs:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {list.map((p, i) => (
              <Reveal key={`${filter}-${p.id}`} delay={(i % 4) * 70}>
                <ProductCard product={p} />
              </Reveal>
            ))}
          </div>
        )}
        {!loading && list.length === 0 && <p className="mt-space-7 text-center text-dark/60">{t.shop.empty}</p>}
      </section>
    </div>
  )
}
