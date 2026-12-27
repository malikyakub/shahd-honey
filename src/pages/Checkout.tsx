import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AlertCircle, Check, Loader2, Smartphone, X } from 'lucide-react'
import {
  MOGADISHU_DRIVER_FEE_USD,
  PAYMENT_METHOD_LIST,
  PAYMENT_METHODS,
  wholeDollars,
  type MobilePaymentMethod,
} from '../data/payment'
import { useAuth } from '../context/auth'
import { useCatalog } from '../context/catalog'
import { useCart } from '../context/cart'
import { useLang } from '../i18n/useLang'
import { money, productName } from '../lib/format'
import { createOrderRpc, getMyOrdersRpc, normalizeOrderAddress, parseOrderRpcError, type CreateOrderResult } from '../lib/orderApi'
import { getStampCardRpc } from '../lib/stampApi'
import { saveOrderRef } from '../lib/orderStorage'
import { isValidSomaliaPhone, normalizeLocalPhoneDigits, toE164SomaliaPhone } from '../lib/phone'
import { PhoneInput } from '../components/PhoneInput'
import { UssdPaymentCard } from '../components/UssdPaymentCard'

interface Form {
  name: string
  phoneDigits: string
  district: string
  xaafad: string
  landmark: string
  payment: MobilePaymentMethod | ''
}

interface PendingPaymentOrder {
  result: CreateOrderResult
  paymentMethod: MobilePaymentMethod
  prevTotalMl: number | null
  orderStampMl: number
}

type Errors = Partial<Record<keyof Form, string>>

const EMPTY: Form = {
  name: '',
  phoneDigits: '',
  district: '',
  xaafad: '',
  landmark: '',
  payment: '',
}

export function Checkout() {
  const { t, lang } = useLang()
  const { session, profile } = useAuth()
  const { getProduct, refresh } = useCatalog()
  const { lines, subtotal, hasStockIssue, clear } = useCart()
  const navigate = useNavigate()

  const [form, setForm] = useState<Form>(EMPTY)
  const touchedRef = useRef<Set<keyof Form>>(new Set())
  const latestOrderFetchedRef = useRef(false)
  const [submitted, setSubmitted] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [rpcError, setRpcError] = useState<string | null>(null)
  const [activeOrder, setActiveOrder] = useState<PendingPaymentOrder | null>(null)
  const [modalDismissed, setModalDismissed] = useState(false)

  const paymentTotal = wholeDollars(subtotal)
  const modalOpen = Boolean(activeOrder && !modalDismissed)

  useEffect(() => {
    if (!modalOpen) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModalDismissed(true)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [modalOpen])

  // Prefill name & phone from profile for signed-in customers without overwriting user input
  useEffect(() => {
    if (!session || !profile) return
    setForm((prev) => {
      const next = { ...prev }
      let changed = false
      if (profile.name && !touchedRef.current.has('name') && !prev.name.trim()) {
        next.name = profile.name
        changed = true
      }
      if (profile.phone && !touchedRef.current.has('phoneDigits') && !prev.phoneDigits.trim()) {
        next.phoneDigits = normalizeLocalPhoneDigits(profile.phone)
        changed = true
      }
      return changed ? next : prev
    })
  }, [session, profile])

  // Prefill district, xaafad, and landmark from latest order for signed-in customers
  useEffect(() => {
    if (!session) {
      latestOrderFetchedRef.current = false
      return
    }
    if (latestOrderFetchedRef.current) return
    latestOrderFetchedRef.current = true

    getMyOrdersRpc()
      .then((orders) => {
        if (!orders.length) return
        const sorted = [...orders].sort((a, b) => {
          const ta = a.order.created_at ? new Date(a.order.created_at).getTime() : 0
          const tb = b.order.created_at ? new Date(b.order.created_at).getTime() : 0
          return tb - ta
        })
        const latest = normalizeOrderAddress(sorted[0].order)
        setForm((prev) => {
          const next = { ...prev }
          let changed = false
          if (latest.district && !touchedRef.current.has('district') && !prev.district.trim()) {
            next.district = latest.district
            changed = true
          }
          if (latest.xaafad && !touchedRef.current.has('xaafad') && !prev.xaafad.trim()) {
            next.xaafad = latest.xaafad
            changed = true
          }
          if (latest.landmark && !touchedRef.current.has('landmark') && !prev.landmark.trim()) {
            next.landmark = latest.landmark
            changed = true
          }
          return changed ? next : prev
        })
      })
      .catch(() => {
        /* ignore prefill errors — checkout remains usable */
      })
  }, [session])

  const errors: Errors = useMemo(() => {
    const e: Errors = {}
    const req = t.checkout.errors.required
    if (!form.name.trim()) e.name = req
    if (!form.phoneDigits.trim() || !isValidSomaliaPhone(form.phoneDigits)) {
      e.phoneDigits = t.checkout.errors.phone
    }
    if (!form.district.trim()) e.district = req
    if (!form.xaafad.trim()) e.xaafad = req
    if (!form.landmark.trim()) e.landmark = req
    if (!form.payment) e.payment = t.checkout.errors.payment
    return e
  }, [form, t])

  const shown: Errors = submitted ? errors : {}
  const hasErrors = Object.keys(errors).length > 0

  const set = (key: keyof Form) => (value: string) => {
    touchedRef.current.add(key)
    setForm((f) => ({ ...f, [key]: value }))
    if (rpcError) setRpcError(null)
  }

  const formatRpcError = (err: unknown): string => {
    const parsed = parseOrderRpcError(err)
    const msgs = t.checkout.errors.rpc
    switch (parsed.code) {
      case 'invalid_name':
        return msgs.invalid_name
      case 'invalid_phone':
        return msgs.invalid_phone
      case 'invalid_address':
        return msgs.invalid_address
      case 'invalid_items':
        return msgs.invalid_items
      case 'invalid_quantity':
        return msgs.invalid_quantity
      case 'invalid_payment_method':
        return msgs.invalid_payment_method
      case 'unknown_product':
        return msgs.unknown_product
      case 'out_of_stock': {
        const prod = getProduct(parsed.productId)
        const label = prod ? productName(prod, lang) : parsed.productId ?? ''
        return msgs.out_of_stock(label)
      }
      case 'too_many_unpaid_orders':
        return msgs.too_many_unpaid_orders
      default:
        return msgs.unknown
    }
  }

  const goToOrderThankYou = () => {
    if (!activeOrder) return
    const { order_id, lookup_token } = activeOrder.result
    navigate(`/order/${encodeURIComponent(order_id)}?t=${encodeURIComponent(lookup_token)}`, {
      replace: true,
      state: {
        fromPayment: true,
        prevTotalMl: activeOrder.prevTotalMl,
        orderStampMl: activeOrder.orderStampMl,
      },
    })
  }

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (submitting) return
    setSubmitted(true)
    setRpcError(null)

    const e164Phone = toE164SomaliaPhone(form.phoneDigits)
    if (hasStockIssue || hasErrors || !e164Phone || !form.payment) {
      setTimeout(() => {
        const first = document.querySelector<HTMLElement>('[aria-invalid="true"]')
        first?.focus()
        first?.scrollIntoView({ block: 'center', behavior: 'smooth' })
      }, 0)
      return
    }

    setSubmitting(true)
    try {
      const orderStampMl = lines.reduce(
        (sum, l) => sum + Math.max(0, l.product.stampML ?? 0) * l.qty,
        0,
      )
      let prevTotalMl: number | null = null
      if (session) {
        try {
          const prevCard = await getStampCardRpc()
          prevTotalMl = prevCard.delivered_ml + prevCard.pending_ml
        } catch {
          prevTotalMl = null
        }
      }

      const result = await createOrderRpc({
        name: form.name.trim(),
        phone: e164Phone,
        address: {
          district: form.district.trim(),
          xaafad: form.xaafad.trim(),
          landmark: form.landmark.trim(),
        },
        paymentMethod: form.payment,
        items: lines.map((l) => ({
          product_id: l.product.id,
          qty: l.qty,
        })),
      })

      saveOrderRef({
        order_id: result.order_id,
        order_no: result.order_no,
        lookup_token: result.lookup_token,
        name: form.name.trim(),
        phone: e164Phone,
        created_at: new Date().toISOString(),
      })

      setActiveOrder({
        result,
        paymentMethod: form.payment,
        prevTotalMl,
        orderStampMl,
      })
      setModalDismissed(false)
      void refresh()
      clear()
    } catch (err) {
      console.error('create_order failed:', err)
      const parsed = parseOrderRpcError(err)
      setRpcError(formatRpcError(err))
      if (parsed.code === 'out_of_stock' || parsed.code === 'unknown_product') {
        void refresh()
      }
    } finally {
      setSubmitting(false)
    }
  }

  if (lines.length === 0 && !activeOrder) {
    return (
      <section className="container-site flex min-h-[50vh] flex-col items-center justify-center py-space-8 text-center">
        <h1 className="font-heading text-4xl font-medium text-dark">{t.checkout.emptyCart}</h1>
        <Link to="/shop" className="btn-amber mt-space-6">
          {t.cart.emptyCta}
        </Link>
      </section>
    )
  }

  return (
    <section className="container-site py-4 sm:py-space-8">
      {activeOrder ? (
        <div className="mx-auto flex min-h-[50vh] max-w-md flex-col items-center justify-center text-center">
          <p className="eyebrow text-amber-deep">{activeOrder.result.order_no}</p>
          <h1 className="mt-2 font-heading text-3xl font-medium text-dark sm:text-4xl">
            {t.order.thanks}
          </h1>
          <p className="mt-2 font-body text-sm text-dark/70">{t.payment.awaitingNote}</p>
          <button
            type="button"
            onClick={() => setModalDismissed(false)}
            className="btn-amber mt-5 w-full min-h-[48px]"
          >
            <Smartphone size={18} strokeWidth={1.75} />
            <span>{t.payment.payNow}</span>
          </button>
        </div>
      ) : (
        <>
          <h1 className="font-heading text-3xl sm:text-4xl md:text-5xl font-medium text-dark">{t.checkout.title}</h1>

          <form
            noValidate
            onSubmit={(e) => void onSubmit(e)}
            className="mt-4 sm:mt-space-6 grid gap-5 sm:gap-space-6 lg:grid-cols-[1fr_24rem] lg:gap-space-7"
          >
            <div className="space-y-4 sm:space-y-space-6 min-w-0">
              {submitted && hasErrors && (
                <p role="alert" className="flex items-center gap-space-2 rounded border border-red-800/30 bg-red-50 px-space-4 py-space-3 font-body text-sm text-red-900">
                  <AlertCircle size={16} className="shrink-0" /> {t.checkout.errors.summary}
                </p>
              )}

              {rpcError && (
                <p role="alert" className="flex items-start gap-space-2 rounded border border-red-800/30 bg-red-50 px-space-4 py-space-3 font-body text-sm text-red-900">
                  <AlertCircle size={16} className="mt-0.5 shrink-0" />
                  <span>{rpcError}</span>
                </p>
              )}

              <Fieldset legend={t.checkout.contact}>
                <Field id="name" label={t.checkout.fullName} error={shown.name}>
                  <input
                    id="name"
                    autoComplete="name"
                    disabled={submitting}
                    value={form.name}
                    onChange={(e) => set('name')(e.target.value)}
                    {...inputProps(shown.name, 'name')}
                  />
                </Field>
                <Field id="phone" label={t.checkout.phone} error={shown.phoneDigits}>
                  <PhoneInput
                    id="phone"
                    value={form.phoneDigits}
                    onChange={(digits) => set('phoneDigits')(digits)}
                    placeholder={t.checkout.phonePlaceholder}
                    error={shown.phoneDigits}
                    disabled={submitting}
                  />
                </Field>
              </Fieldset>

              <Fieldset legend={t.checkout.address}>
                <Field id="district" label={t.checkout.district} error={shown.district}>
                  <input
                    id="district"
                    disabled={submitting}
                    value={form.district}
                    onChange={(e) => set('district')(e.target.value)}
                    {...inputProps(shown.district, 'district')}
                  />
                </Field>
                <Field id="xaafad" label={t.checkout.xaafad} error={shown.xaafad}>
                  <input
                    id="xaafad"
                    disabled={submitting}
                    value={form.xaafad}
                    onChange={(e) => set('xaafad')(e.target.value)}
                    {...inputProps(shown.xaafad, 'xaafad')}
                  />
                </Field>
                <Field id="landmark" label={t.checkout.landmark} error={shown.landmark} wide>
                  <input
                    id="landmark"
                    disabled={submitting}
                    value={form.landmark}
                    onChange={(e) => set('landmark')(e.target.value)}
                    {...inputProps(shown.landmark, 'landmark')}
                  />
                </Field>
              </Fieldset>

              <fieldset>
                <legend className="font-heading text-xl sm:text-2xl font-medium text-dark">{t.checkout.payment}</legend>
                <p className="mt-1 font-body text-xs text-dark/65">{t.checkout.mobileMoneyNote}</p>
                <div
                  role="radiogroup"
                  aria-invalid={shown.payment ? true : undefined}
                  aria-describedby={shown.payment ? 'payment-error' : undefined}
                  tabIndex={shown.payment ? -1 : undefined}
                  className="mt-3 grid grid-cols-2 gap-2.5 sm:gap-space-3 focus:outline-none"
                >
                  {PAYMENT_METHOD_LIST.map((m) => {
                    const active = form.payment === m
                    const cfg = PAYMENT_METHODS[m]
                    return (
                      <label
                        key={m}
                        className={`relative flex min-h-[68px] cursor-pointer flex-col gap-1 rounded-lg border p-3 sm:p-space-4 transition ${
                          active ? 'border-dark bg-white shadow-soft ring-1 ring-dark' : 'border-dark/15 bg-white/60 hover:border-dark/40'
                        } ${shown.payment ? 'border-red-800/50' : ''} ${submitting ? 'opacity-60 pointer-events-none' : ''}`}
                      >
                        <input
                          type="radio"
                          name="payment"
                          value={m}
                          checked={active}
                          disabled={submitting}
                          onChange={() => set('payment')(m)}
                          className="sr-only"
                        />
                        <Smartphone size={18} strokeWidth={1.6} className={active ? 'text-amber-deep' : 'text-dark/60'} />
                        <span className="font-body text-sm font-semibold leading-snug text-dark">{cfg.label}</span>
                        {active && (
                          <span className="absolute right-2.5 top-2.5 inline-flex h-5 w-5 items-center justify-center rounded-full bg-amber">
                            <Check size={12} strokeWidth={3} className="text-dark" />
                          </span>
                        )}
                      </label>
                    )
                  })}
                </div>
                {shown.payment && <ErrorText id="payment-error">{shown.payment}</ErrorText>}
              </fieldset>
            </div>

            {/* Order summary */}
            <aside className="h-fit rounded-lg bg-white/60 p-space-5 shadow-soft ring-1 ring-dark/5 sm:p-space-6 lg:sticky lg:top-28">
              <h2 className="font-heading text-2xl font-medium text-dark">{t.checkout.summary}</h2>
              <ul className="mt-space-4 space-y-space-3 border-b border-pale-amber pb-space-4">
                {lines.map(({ product, qty, lineTotal }) => (
                  <li key={product.id} className="flex justify-between gap-space-3 font-body text-sm">
                    <span className="text-dark/80 min-w-0 break-words">
                      {productName(product, lang)} <span className="text-dark/50 whitespace-nowrap">× {qty}</span>
                    </span>
                    <span className="shrink-0 font-medium text-dark">{money(lineTotal)}</span>
                  </li>
                ))}
              </ul>
              <dl className="mt-space-4 space-y-space-2 font-body text-sm">
                <div className="flex justify-between">
                  <dt className="text-dark/70">{t.cart.subtotal}</dt>
                  <dd className="font-medium text-dark">{money(subtotal)}</dd>
                </div>
                <div className="flex justify-between gap-space-3 text-xs">
                  <dt className="text-dark/65">{t.checkout.delivery}</dt>
                  <dd className="text-right font-medium text-dark/80">
                    {money(MOGADISHU_DRIVER_FEE_USD)} · {t.checkout.driverFeeValue}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between border-t border-pale-amber pt-space-3">
                  <dt className="font-semibold text-dark">{t.checkout.total}</dt>
                  <dd className="text-2xl font-semibold text-dark">{money(paymentTotal)}</dd>
                </div>
              </dl>
              <p className="mt-space-2 font-body text-[0.72rem] leading-relaxed text-dark/60">
                {t.checkout.driverFeeDisclaimer}
              </p>

              {hasStockIssue && (
                <p role="alert" className="mt-space-4 flex items-start gap-2 rounded border border-red-800/30 bg-red-50 px-3 py-2.5 font-body text-xs text-red-900">
                  <AlertCircle size={15} className="mt-0.5 shrink-0" />
                  <span>{t.cart.stockIssueBanner}</span>
                </p>
              )}
              <button type="submit" disabled={hasStockIssue || submitting} className="btn-amber mt-space-5 w-full">
                {submitting && <Loader2 size={16} className="animate-spin" />}
                <span>{submitting ? t.checkout.placingOrder : t.checkout.placeOrder}</span>
              </button>
            </aside>
          </form>
        </>
      )}

      {/* Payment Modal opened right on /checkout after order creation (stays open after cart clears) */}
      {modalOpen && activeOrder && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t.payment.payNow}
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalDismissed(true)
          }}
          className="fixed inset-0 z-[200] flex items-center justify-center bg-dark/70 p-3 backdrop-blur-sm sm:p-6"
        >
          <div className="relative max-h-[calc(100svh-1.5rem)] w-full max-w-sm overflow-y-auto sm:max-w-md">
            <div className="mb-2 flex justify-end">
              <button
                type="button"
                onClick={() => setModalDismissed(true)}
                aria-label={t.payment.close}
                className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-cream text-dark shadow-soft transition hover:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-amber"
              >
                <X size={20} strokeWidth={2} />
              </button>
            </div>
            <UssdPaymentCard
              method={activeOrder.paymentMethod}
              amountUSD={activeOrder.result.total}
              orderNo={activeOrder.result.order_no}
              onPaid={goToOrderThankYou}
            />
          </div>
        </div>
      )}
    </section>
  )
}

function inputProps(error: string | undefined, id: string) {
  return {
    'aria-invalid': error ? true : undefined,
    'aria-describedby': error ? `${id}-error` : undefined,
    className: `field-input ${error ? 'border-red-800/60 focus:border-red-800' : ''}`,
  } as const
}

function Fieldset({ legend, children }: { legend: string; children: ReactNode }) {
  return (
    <fieldset>
      <legend className="font-heading text-xl sm:text-2xl font-medium text-dark">{legend}</legend>
      <div className="mt-3 sm:mt-space-4 grid gap-3 sm:gap-space-4 sm:grid-cols-2">{children}</div>
    </fieldset>
  )
}

function Field({
  id,
  label,
  error,
  optional,
  wide,
  children,
}: {
  id: string
  label: string
  error?: string
  optional?: string
  wide?: boolean
  children: ReactNode
}) {
  return (
    <div className={wide ? 'sm:col-span-2' : ''}>
      <label htmlFor={id} className="mb-space-1 block font-body text-xs font-semibold uppercase tracking-[0.1em] text-dark/75">
        {label}
        {optional ? <span className="ml-1 font-normal normal-case tracking-normal text-dark/50">({optional})</span> : <span className="text-amber-deep"> *</span>}
      </label>
      {children}
      {error && <ErrorText id={`${id}-error`}>{error}</ErrorText>}
    </div>
  )
}

function ErrorText({ id, children }: { id: string; children: ReactNode }) {
  return (
    <p id={id} className="mt-space-1 flex items-center gap-space-1 font-body text-xs font-medium text-red-800">
      <AlertCircle size={12} /> {children}
    </p>
  )
}
