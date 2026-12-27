import { useEffect, useRef, useState } from 'react'
import {
  AlertCircle,
  Check,
  Eye,
  EyeOff,
  Loader2,
  Minus,
  Plus,
  RefreshCw,
  Upload,
} from 'lucide-react'
import {
  fetchAdminProducts,
  updateAdminProduct,
  uploadProductImage,
} from '../../lib/adminApi'
import type { CatalogProduct } from '../../lib/catalog'
import { useCatalog } from '../../context/catalog'
import { productName } from '../../lib/format'
import { useLang } from '../../i18n/useLang'
import { ProductImage } from '../../components/ProductImage'

interface DraftState {
  price: string
  stockQty: string
  isVisible: boolean
}

function toDraft(p: CatalogProduct): DraftState {
  return {
    price: String(p.priceUSD),
    stockQty: String(p.stockQty),
    isVisible: p.isVisible,
  }
}

export function AdminProducts() {
  const { t, lang } = useLang()
  const { refresh: refreshStorefront } = useCatalog()
  const [products, setProducts] = useState<CatalogProduct[]>([])
  const [drafts, setDrafts] = useState<Record<string, DraftState>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [savingId, setSavingId] = useState<string | null>(null)
  const [uploadingId, setUploadingId] = useState<string | null>(null)
  const [savedId, setSavedId] = useState<string | null>(null)
  const mountedRef = useRef(true)

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const list = await fetchAdminProducts()
      if (!mountedRef.current) return
      setProducts(list)
      setDrafts(Object.fromEntries(list.map((p) => [p.id, toDraft(p)])))
    } catch (err) {
      console.error('fetchAdminProducts failed:', err)
      if (mountedRef.current) setError(t.admin.products.saveError)
    } finally {
      if (mountedRef.current) setLoading(false)
    }
  }

  useEffect(() => {
    mountedRef.current = true
    fetchAdminProducts()
      .then((list) => {
        if (!mountedRef.current) return
        setProducts(list)
        setDrafts(Object.fromEntries(list.map((p) => [p.id, toDraft(p)])))
      })
      .catch((err: unknown) => {
        console.error('fetchAdminProducts failed:', err)
        if (mountedRef.current) setError(t.admin.products.saveError)
      })
      .finally(() => {
        if (mountedRef.current) setLoading(false)
      })
    return () => {
      mountedRef.current = false
    }
  }, [t.admin.products.saveError])

  const patchDraft = (id: string, patch: Partial<DraftState>) => {
    setDrafts((prev) => ({
      ...prev,
      [id]: { ...prev[id], ...patch },
    }))
  }

  const handleSave = async (product: CatalogProduct) => {
    const draft = drafts[product.id]
    if (!draft || savingId) return
    const price = Number(draft.price)
    const stockQty = Math.max(0, Math.floor(Number(draft.stockQty)))
    if (!Number.isFinite(price) || price < 0 || !Number.isFinite(stockQty)) {
      setError(t.admin.products.saveError)
      return
    }

    setSavingId(product.id)
    setError(null)
    try {
      const updated = await updateAdminProduct(product.id, {
        price,
        stock_qty: stockQty,
        is_visible: draft.isVisible,
      })
      if (!mountedRef.current) return
      setProducts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)))
      setDrafts((prev) => ({ ...prev, [updated.id]: toDraft(updated) }))
      setSavedId(updated.id)
      window.setTimeout(() => {
        if (mountedRef.current) setSavedId((curr) => (curr === updated.id ? null : curr))
      }, 1800)
      void refreshStorefront()
    } catch (err) {
      console.error('updateAdminProduct failed:', err)
      if (mountedRef.current) setError(t.admin.products.saveError)
    } finally {
      if (mountedRef.current) setSavingId(null)
    }
  }

  const handleUploadImage = async (product: CatalogProduct, file: File | undefined) => {
    if (!file || uploadingId) return
    setUploadingId(product.id)
    setError(null)
    try {
      const newUrl = await uploadProductImage(product.id, file)
      const updated = await updateAdminProduct(product.id, { image_url: newUrl })
      if (!mountedRef.current) return
      setProducts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)))
      setSavedId(updated.id)
      window.setTimeout(() => {
        if (mountedRef.current) setSavedId((curr) => (curr === updated.id ? null : curr))
      }, 1800)
      void refreshStorefront()
    } catch (err) {
      console.error('uploadProductImage failed:', err)
      if (mountedRef.current) setError(t.admin.products.saveError)
    } finally {
      if (mountedRef.current) setUploadingId(null)
    }
  }

  const visibleCount = products.filter((p) => p.isVisible).length

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-3xl font-medium text-dark sm:text-4xl">
            {t.admin.products.title}
          </h1>
          <p className="font-body text-xs text-dark/60 mt-1">{t.admin.products.subtitle}</p>
        </div>

        <div className="flex items-center gap-2">
          <span className="font-body text-xs text-dark/70 bg-white/70 rounded-full px-4 py-1.5 shadow-sm border border-dark/10">
            <span className="font-semibold text-emerald-900">{visibleCount}</span> / {products.length}{' '}
            {t.admin.products.visible}
          </span>
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            aria-label={t.shop.retry}
            className="inline-flex h-11 w-11 items-center justify-center rounded-[8px] border border-dark/15 bg-white/70 text-dark transition hover:bg-white disabled:opacity-50"
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {error && (
        <p role="alert" className="flex items-center gap-2 rounded-[8px] border border-red-800/30 bg-red-50 px-4 py-3 font-body text-xs text-red-900">
          <AlertCircle size={16} className="shrink-0" />
          <span>{error}</span>
        </p>
      )}

      {loading && products.length === 0 ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 size={28} className="animate-spin text-amber-deep" />
        </div>
      ) : (
        <div className="grid gap-4">
          {products.map((product) => {
            const draft = drafts[product.id] ?? toDraft(product)
            const name = productName(product, lang)
            const isSaving = savingId === product.id
            const isUploading = uploadingId === product.id
            const isSaved = savedId === product.id
            const dirty =
              draft.price !== String(product.priceUSD) ||
              draft.stockQty !== String(product.stockQty) ||
              draft.isVisible !== product.isVisible

            return (
              <article
                key={product.id}
                className="rounded-[8px] bg-white/75 p-4 shadow-soft ring-1 ring-dark/5 sm:p-5"
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  {/* Image + Name */}
                  <div className="flex items-center gap-4 min-w-0">
                    <div className="h-20 w-20 shrink-0 overflow-hidden rounded-[8px] bg-cream ring-1 ring-dark/10">
                      <ProductImage product={product} />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <h2 className="font-heading text-xl font-semibold text-dark leading-tight break-words">
                        {name}
                      </h2>
                      <p className="font-body text-[0.7rem] text-dark/55">
                        {product.id} · {product.sizeLabel || t.packs[product.pack]}
                      </p>

                      <label className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-[8px] border border-dark/20 bg-cream/70 px-3 py-1 font-body text-[0.7rem] font-semibold text-dark transition hover:bg-pale-amber/50">
                        {isUploading ? (
                          <Loader2 size={13} className="animate-spin" />
                        ) : (
                          <Upload size={13} />
                        )}
                        <span>
                          {isUploading ? t.admin.products.uploading : t.admin.products.uploadImage}
                        </span>
                        <input
                          type="file"
                          accept="image/webp,image/png,image/jpeg"
                          disabled={isUploading}
                          onChange={(e) => {
                            const f = e.target.files?.[0]
                            e.target.value = ''
                            void handleUploadImage(product, f)
                          }}
                          className="sr-only"
                        />
                      </label>
                    </div>
                  </div>

                  {/* Editable Controls */}
                  <div className="flex flex-wrap items-end gap-3">
                    {/* Price */}
                    <div className="w-28">
                      <label
                        htmlFor={`price-${product.id}`}
                        className="mb-1 block font-body text-[0.68rem] font-semibold uppercase tracking-wider text-dark/65"
                      >
                        {t.admin.products.price}
                      </label>
                      <input
                        id={`price-${product.id}`}
                        type="number"
                        min={0}
                        step="0.5"
                        value={draft.price}
                        onChange={(e) => patchDraft(product.id, { price: e.target.value })}
                        className="field-input h-11 px-3 text-base"
                      />
                    </div>

                    {/* Stock qty stepper */}
                    <div>
                      <label
                        htmlFor={`stock-${product.id}`}
                        className="mb-1 block font-body text-[0.68rem] font-semibold uppercase tracking-wider text-dark/65"
                      >
                        {t.admin.products.stockQty}
                      </label>
                      <div className="inline-flex items-center overflow-hidden rounded border border-dark/15 bg-white/80">
                        <button
                          type="button"
                          aria-label="-1"
                          onClick={() =>
                            patchDraft(product.id, {
                              stockQty: String(Math.max(0, (Number(draft.stockQty) || 0) - 1)),
                            })
                          }
                          className="inline-flex h-11 w-10 items-center justify-center text-dark hover:bg-pale-amber/50"
                        >
                          <Minus size={15} />
                        </button>
                        <input
                          id={`stock-${product.id}`}
                          type="number"
                          min={0}
                          value={draft.stockQty}
                          onChange={(e) => patchDraft(product.id, { stockQty: e.target.value })}
                          className="h-11 w-14 bg-transparent text-center font-body text-base font-semibold text-dark focus:outline-none"
                        />
                        <button
                          type="button"
                          aria-label="+1"
                          onClick={() =>
                            patchDraft(product.id, {
                              stockQty: String((Number(draft.stockQty) || 0) + 1),
                            })
                          }
                          className="inline-flex h-11 w-10 items-center justify-center text-dark hover:bg-pale-amber/50"
                        >
                          <Plus size={15} />
                        </button>
                      </div>
                    </div>

                    {/* Visibility toggle */}
                    <button
                      type="button"
                      onClick={() => patchDraft(product.id, { isVisible: !draft.isVisible })}
                      className={`inline-flex min-h-[44px] items-center gap-2 rounded-[8px] border px-3.5 font-body text-xs font-semibold transition ${
                        draft.isVisible
                          ? 'border-emerald-300 bg-emerald-100 text-emerald-950'
                          : 'border-dark/20 bg-dark/10 text-dark/70'
                      }`}
                    >
                      {draft.isVisible ? <Eye size={16} /> : <EyeOff size={16} />}
                      <span>
                        {draft.isVisible ? t.admin.products.visible : t.admin.products.hidden}
                      </span>
                    </button>

                    {/* Save button */}
                    <button
                      type="button"
                      disabled={isSaving || (!dirty && !isSaved)}
                      onClick={() => void handleSave(product)}
                      className="btn-amber min-h-[44px] px-5 text-xs disabled:opacity-45"
                    >
                      {isSaving ? (
                        <Loader2 size={15} className="animate-spin" />
                      ) : isSaved ? (
                        <Check size={15} />
                      ) : null}
                      <span>
                        {isSaving
                          ? t.admin.products.saving
                          : isSaved
                            ? t.admin.products.saved
                            : t.admin.products.save}
                      </span>
                    </button>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}
