import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { AlertCircle, ChevronUp, Eye, Gift, Loader2, X } from 'lucide-react'
import { useAuth } from '../context/auth'
import { useCatalog } from '../context/catalog'
import { useLang } from '../i18n/useLang'
import { formatDateTime, money } from '../lib/format'
import {
  getMyOrdersRpc,
  joinAllSavedOrders,
  normalizeOrderAddress,
  type GetOrderResult,
  type MogadishuAddress,
  type RpcOrderItem,
} from '../lib/orderApi'
import {
  claimRewardRpc,
  getStampCardRpc,
  parseClaimRewardError,
  type StampCardResult,
} from '../lib/stampApi'
import { hasShownMilestone, markMilestoneShown, saveOrderRef } from '../lib/orderStorage'
import { StampCardVisual } from '../components/StampCardVisual'
import { StampMilestoneModal } from '../components/StampMilestoneModal'
import { PaymentStatusBadge, StatusBadge } from '../components/admin/StatusBadge'
import type { OrderStatus } from '../lib/adminApi'

const ORDER_STATUS_SET = new Set<OrderStatus>([
  'pending',
  'confirmed',
  'out_for_delivery',
  'delivered',
  'cancelled',
])

const EMPTY_ADDRESS: MogadishuAddress = { district: '', xaafad: '', landmark: '' }

export function StampCard() {
  const { t, lang } = useLang()
  const { profile } = useAuth()
  const { getProduct } = useCatalog()
  const location = useLocation()
  const navigate = useNavigate()
  const milestoneNav = (location.state ?? {}) as {
    milestoneOrderId?: string
    prevTotalMl?: number
  }

  const [card, setCard] = useState<StampCardResult | null>(null)
  const [cardLoading, setCardLoading] = useState(true)
  const [cardError, setCardError] = useState(false)

  const [invoices, setInvoices] = useState<GetOrderResult[]>([])
  const [invoicesLoading, setInvoicesLoading] = useState(true)
  const [invoicesError, setInvoicesError] = useState(false)

  const [claimModalOpen, setClaimModalOpen] = useState(false)
  const [claimAddress, setClaimAddress] = useState<MogadishuAddress>(EMPTY_ADDRESS)
  const [claiming, setClaiming] = useState(false)
  const [claimError, setClaimError] = useState<string | null>(null)
  const [justClaimed, setJustClaimed] = useState(false)
  const [milestoneSlot, setMilestoneSlot] = useState<number | null>(null)
  const [mobileCardOpen, setMobileCardOpen] = useState(false)

  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true

    const loadAll = async () => {
      try {
        await joinAllSavedOrders()
      } catch {
        /* ignore join failure; still load account card and orders */
      }

      const [cardRes, ordersRes] = await Promise.allSettled([
        getStampCardRpc(),
        getMyOrdersRpc(),
      ])

      if (!mountedRef.current) return

      if (cardRes.status === 'fulfilled') {
        const fetchedCard = cardRes.value
        setCard(fetchedCard)
        setCardError(false)

        // Check milestone popup once per order right after joining from thank-you page
        const mOrderId = milestoneNav.milestoneOrderId
        if (mOrderId && !hasShownMilestone(mOrderId)) {
          const prevTotal = milestoneNav.prevTotalMl ?? 0
          const afterTotal = fetchedCard.delivered_ml + fetchedCard.pending_ml
          if (Math.floor(afterTotal / 1000) > Math.floor(prevTotal / 1000)) {
            markMilestoneShown(mOrderId)
            setMilestoneSlot((Math.floor(afterTotal / 1000) - 1) % 10)
          }
        }
      } else {
        console.error('get_stamp_card failed:', cardRes.reason)
        setCardError(true)
      }
      setCardLoading(false)

      if (ordersRes.status === 'fulfilled') {
        setInvoices(ordersRes.value)
        setInvoicesError(false)
      } else {
        console.error('get_my_orders failed:', ordersRes.reason)
        setInvoicesError(true)
      }
      setInvoicesLoading(false)
    }

    void loadAll()

    return () => {
      mountedRef.current = false
    }
  }, [milestoneNav.milestoneOrderId, milestoneNav.prevTotalMl])

  useEffect(() => {
    if (!mobileCardOpen && !claimModalOpen) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (claimModalOpen && !claiming) setClaimModalOpen(false)
        else if (mobileCardOpen) setMobileCardOpen(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', onKey)
    }
  }, [mobileCardOpen, claimModalOpen, claiming])

  const latestAddress = (): MogadishuAddress => {
    if (!invoices.length) return EMPTY_ADDRESS
    const sorted = [...invoices].sort((a, b) => {
      const ta = a.order.created_at ? new Date(a.order.created_at).getTime() : 0
      const tb = b.order.created_at ? new Date(b.order.created_at).getTime() : 0
      return tb - ta
    })
    return normalizeOrderAddress(sorted[0].order)
  }

  const openClaimModal = () => {
    setClaimError(null)
    setClaimAddress(latestAddress())
    setClaimModalOpen(true)
  }

  const handleClaimReward = async (e: FormEvent) => {
    e.preventDefault()
    if (claiming) return

    const address: MogadishuAddress = {
      district: claimAddress.district.trim(),
      xaafad: claimAddress.xaafad.trim(),
      landmark: claimAddress.landmark.trim(),
    }
    if (!address.district || !address.xaafad || !address.landmark) {
      setClaimError(t.stampCard.claimErrors.invalid_address)
      return
    }

    setClaiming(true)
    setClaimError(null)
    try {
      const res = await claimRewardRpc(address)
      setJustClaimed(true)
      saveOrderRef({
        order_id: res.order_id,
        order_no: res.order_no,
        lookup_token: res.lookup_token,
        name: profile?.name ?? undefined,
        phone: profile?.phone ?? '',
        created_at: new Date().toISOString(),
      })

      const [updatedCard, updatedOrders] = await Promise.allSettled([
        getStampCardRpc(),
        getMyOrdersRpc(),
      ])
      if (!mountedRef.current) return
      if (updatedCard.status === 'fulfilled') setCard(updatedCard.value)
      if (updatedOrders.status === 'fulfilled') setInvoices(updatedOrders.value)

      setClaimModalOpen(false)
      navigate(`/order/${res.order_id}?t=${encodeURIComponent(res.lookup_token)}`)
    } catch (err) {
      console.error('claim_reward failed:', err)
      const code = parseClaimRewardError(err)
      setClaimError(t.stampCard.claimErrors[code] ?? t.stampCard.claimErrors.unknown)
    } finally {
      if (mountedRef.current) setClaiming(false)
    }
  }

  const itemLabel = (item: RpcOrderItem) => {
    const cat = getProduct(item.product_id)
    return lang === 'so'
      ? (item.name_so ?? cat?.name_so ?? item.name ?? item.product_id)
      : (item.name_en ?? item.name ?? cat?.name_en ?? item.product_id)
  }

  const itemsSummary = (items: RpcOrderItem[]) => {
    if (items.length === 0) return '—'
    const first = `${itemLabel(items[0])} × ${items[0].qty}`
    if (items.length === 1) return first
    return `${first} +${items.length - 1}`
  }

  const orderViewHref = (entry: GetOrderResult) => {
    const token = entry.order.lookup_token?.trim()
    if (!token) return null
    return `/order/${entry.order.id}?t=${encodeURIComponent(token)}`
  }

  const combinedMl = card ? Math.max(0, card.delivered_ml + card.pending_ml) : 0
  const combinedLitres = (combinedMl / 1000)
    .toFixed(combinedMl % 1000 === 0 ? 0 : 2)
    .replace(/\.?0+$/, '')
  const rolloverMl = card && card.rewards_available > 0 ? card.delivered_ml % 10000 : 0
  const rolloverLitres = (rolloverMl / 1000)
    .toFixed(rolloverMl % 1000 === 0 ? 0 : 2)
    .replace(/\.?0+$/, '')

  const cardDisplayedMl = card
    ? card.rewards_available > 0
      ? 10000
      : combinedMl >= 10000 && combinedMl % 10000 === 0
        ? 10000
        : combinedMl % 10000
    : 0
  const cardLitres = (cardDisplayedMl / 1000)
    .toFixed(cardDisplayedMl % 1000 === 0 ? 0 : 2)
    .replace(/\.?0+$/, '')
  const nearTenLocked = Boolean(card && card.rewards_available === 0 && combinedMl >= 9000)

  return (
    <section className="container-site py-space-5 pb-28 sm:py-space-8 lg:pb-space-8">
      {/* Desktop: reserve space on right (lg:pr-[15.75rem]) so fixed stamp card never covers content */}
      <div className="min-w-0 lg:pr-[15.75rem]">
        {/* Main Dashboard Column */}
        <div className="min-w-0 space-y-space-6">
          <div>
            <p className="eyebrow text-amber-deep">{t.stampCard.eyebrow}</p>
            <h1 className="mt-1 font-heading text-4xl font-medium text-dark sm:text-5xl">
              {t.stampCard.title}
            </h1>
            {(profile?.name || profile?.phone) && (
              <p className="mt-1 font-body text-xs text-dark/65">
                {[profile?.name, profile?.phone].filter(Boolean).join(' · ')}
              </p>
            )}
            <p className="mt-2 font-body text-sm text-dark/70">{t.stampCard.subtitle}</p>
          </div>

          {cardError && (
            <p role="alert" className="flex items-center gap-2 rounded-lg border border-red-800/30 bg-red-50 px-4 py-3 font-body text-xs text-red-900">
              <AlertCircle size={16} className="shrink-0" />
              <span>{t.stampCard.loadError}</span>
            </p>
          )}

          {card && (
            <div className="space-y-4">
              {/* Compact stats outside the stamp card */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div className="col-span-2 rounded-lg bg-white/75 p-4 shadow-soft ring-1 ring-dark/5 sm:col-span-1">
                  <p className="eyebrow text-dark/55">{t.stampCard.cardEyebrow}</p>
                  <p className="mt-1 font-heading text-2xl font-semibold text-dark">
                    {t.stampCard.progress(combinedLitres)}
                  </p>
                  {nearTenLocked && (
                    <p className="mt-0.5 font-body text-[0.7rem] font-semibold text-amber-deep">
                      {t.stampCard.unlocksAfterDelivery}
                    </p>
                  )}
                  {rolloverMl > 0 && (
                    <p className="mt-0.5 font-body text-[0.7rem] text-dark/60">
                      {t.stampCard.rolloverNote(rolloverLitres)}
                    </p>
                  )}
                </div>
                <div className="rounded-lg bg-white/75 p-4 text-center shadow-soft ring-1 ring-dark/5">
                  <p className="eyebrow text-dark/55">{t.stampCard.statsAvailable}</p>
                  <p className="mt-1 font-heading text-3xl font-semibold text-amber-deep">
                    {card.rewards_available}
                  </p>
                </div>
                <div className="rounded-lg bg-white/75 p-4 text-center shadow-soft ring-1 ring-dark/5">
                  <p className="eyebrow text-dark/55">{t.stampCard.statsClaimed}</p>
                  <p className="mt-1 font-heading text-3xl font-semibold text-dark">
                    {card.rewards_claimed}
                  </p>
                </div>
              </div>

              {card.rewards_available > 0 && (
                <div className="rounded-lg border border-amber bg-pale-amber/50 p-5 text-center shadow-soft">
                  <Gift size={28} strokeWidth={1.6} className="mx-auto text-amber-deep" />
                  <h2 className="mt-2 font-heading text-2xl font-medium text-dark">
                    {t.stampCard.claimTitle}
                  </h2>
                  <p className="mt-1 font-body text-xs leading-relaxed text-dark/75">
                    {t.stampCard.claimText(profile?.phone ?? '')}
                  </p>
                  <p className="mt-1 font-body text-xs font-semibold text-amber-deep">
                    {t.stampCard.claimDeliveryNote}
                  </p>
                  <button
                    type="button"
                    onClick={openClaimModal}
                    className="btn-amber mt-4 min-h-[44px]"
                  >
                    <Gift size={16} />
                    <span>{t.stampCard.claimBtn}</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Invoices from get_my_orders() */}
          <div className="pt-2">
            <div className="mb-3">
              <h2 className="font-heading text-2xl font-medium text-dark sm:text-3xl">
                {t.stampCard.invoicesTitle}
              </h2>
            </div>

            {invoicesError && (
              <p role="alert" className="mb-3 flex items-center gap-2 rounded-lg border border-red-800/30 bg-red-50 px-4 py-3 font-body text-xs text-red-900">
                <AlertCircle size={16} className="shrink-0" />
                <span>{t.order.loadError}</span>
              </p>
            )}

            {invoicesLoading ? (
              <div className="h-28 animate-pulse rounded-lg bg-pale-amber/40" />
            ) : invoices.length === 0 ? (
              <div className="rounded-lg bg-white/60 p-6 text-center shadow-soft ring-1 ring-dark/5">
                <p className="font-body text-sm text-dark/65">{t.stampCard.noInvoices}</p>
                <Link to="/shop" className="btn-dark mt-4 min-h-[44px] text-xs">
                  {t.stampCard.shopNow}
                </Link>
              </div>
            ) : (
              <div className="rounded-lg bg-white/80 shadow-soft ring-1 ring-dark/5 overflow-hidden">
                {/* Desktop / tablet table */}
                <div className="hidden sm:block overflow-x-auto">
                  <table className="w-full text-left font-body text-xs">
                    <thead className="border-b border-dark/10 bg-pale-amber/20 text-dark/70 uppercase tracking-wider text-[0.68rem]">
                      <tr>
                        <th className="w-px whitespace-nowrap py-3 px-3">{t.order.orderNo}</th>
                        <th className="w-px whitespace-nowrap py-3 px-3">{t.order.date}</th>
                        <th className="py-3 px-3">{t.order.items}</th>
                        <th className="w-px whitespace-nowrap py-3 px-3 text-right">{t.admin.orders.total}</th>
                        <th className="w-px whitespace-nowrap py-3 px-3">{t.order.paymentMethod}</th>
                        <th className="w-px whitespace-nowrap py-3 px-3">{t.order.status}</th>
                        <th className="w-px whitespace-nowrap py-3 px-3 text-right" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-dark/5">
                      {invoices.map((entry) => {
                        const { order, items } = entry
                        const orderNo = order.order_no || order.id
                        const rawStatus = (order.status ?? 'pending') as OrderStatus
                        const status: OrderStatus = ORDER_STATUS_SET.has(rawStatus)
                          ? rawStatus
                          : 'pending'
                        const href = orderViewHref(entry)
                        return (
                          <tr key={order.id} className="transition hover:bg-white/90">
                            <td className="w-px py-3 px-3 font-semibold text-dark whitespace-nowrap">
                              {href ? (
                                <Link to={href} className="hover:text-amber-deep">
                                  {orderNo}
                                </Link>
                              ) : (
                                orderNo
                              )}
                            </td>
                            <td className="w-px py-3 px-3 text-dark/70 whitespace-nowrap">
                              {order.created_at ? formatDateTime(order.created_at) : '—'}
                            </td>
                            <td className="py-3 px-3 text-dark/80 min-w-[8rem] max-w-[14rem]">
                              <span className="line-clamp-2">{itemsSummary(items)}</span>
                            </td>
                            <td className="w-px py-3 px-3 font-semibold text-dark text-right whitespace-nowrap">
                              {money(Number(order.total ?? 0))}
                            </td>
                            <td className="w-px py-3 px-3 whitespace-nowrap">
                              <PaymentStatusBadge
                                status={order.payment_status ?? 'awaiting_payment'}
                                paymentMethod={order.payment_method}
                              />
                            </td>
                            <td className="w-px py-3 px-3 whitespace-nowrap">
                              <StatusBadge status={status} />
                            </td>
                            <td className="w-px py-3 px-3 text-right whitespace-nowrap">
                              {href ? (
                                <Link
                                  to={href}
                                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[8px] border border-dark/20 bg-cream/50 px-3 py-1.5 text-xs font-semibold text-dark hover:border-dark hover:bg-pale-amber/60 transition"
                                >
                                  <Eye size={14} strokeWidth={1.75} />
                                  <span>{t.stampCard.viewOrder}</span>
                                </Link>
                              ) : null}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Phone: compact rows with View */}
                <ul className="sm:hidden divide-y divide-dark/10">
                  {invoices.map((entry) => {
                    const { order, items } = entry
                    const orderNo = order.order_no || order.id
                    const rawStatus = (order.status ?? 'pending') as OrderStatus
                    const status: OrderStatus = ORDER_STATUS_SET.has(rawStatus)
                      ? rawStatus
                      : 'pending'
                    const href = orderViewHref(entry)
                    return (
                      <li key={order.id} className="flex items-center gap-3 px-3 py-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="font-body text-xs font-semibold text-dark">{orderNo}</p>
                            <StatusBadge status={status} />
                          </div>
                          <p className="mt-0.5 font-body text-[0.7rem] text-dark/55">
                            {order.created_at ? formatDateTime(order.created_at) : '—'}
                            {' · '}
                            {money(Number(order.total ?? 0))}
                          </p>
                          <p className="mt-0.5 truncate font-body text-[0.7rem] text-dark/70">
                            {itemsSummary(items)}
                          </p>
                          <div className="mt-1">
                            <PaymentStatusBadge
                              status={order.payment_status ?? 'awaiting_payment'}
                              paymentMethod={order.payment_method}
                            />
                          </div>
                        </div>
                        {href && (
                          <Link
                            to={href}
                            className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-[8px] border border-dark/20 bg-cream/50 px-3 font-body text-xs font-semibold text-dark"
                          >
                            <Eye size={14} strokeWidth={1.75} />
                            <span>{t.stampCard.viewOrder}</span>
                          </Link>
                        )}
                      </li>
                    )
                  })}
                </ul>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* DESKTOP: Fixed floating stamp card pinned top-right below header, scaled to fit short screens */}
      <aside
        aria-label={t.stampCard.cardEyebrow}
        className="hidden lg:block fixed top-24 right-[max(1.5rem,calc((100vw-72rem)/2+1.5rem))] z-30 w-[13.75rem] max-h-[calc(100svh-7rem)] overflow-y-auto"
      >
        {cardLoading ? (
          <div className="h-[420px] w-full animate-pulse rounded-2xl bg-dark/15" />
        ) : (
          card && (
            <StampCardVisual
              deliveredMl={card.delivered_ml}
              pendingMl={card.pending_ml}
              rewardsAvailable={card.rewards_available}
              justClaimed={justClaimed}
              forceTall
              className="w-full p-3.5"
            />
          )
        )}
      </aside>

      {/* PHONES / TABLETS: Compact floating stamp card at bottom with safe-area padding; tap opens full card */}
      {card && (
        <button
          type="button"
          onClick={() => setMobileCardOpen(true)}
          aria-expanded={mobileCardOpen}
          className="lg:hidden fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom,0px))] z-40 flex min-h-[58px] items-center justify-between gap-3 rounded-2xl bg-dark px-4 py-2.5 text-left text-cream shadow-lift ring-1 ring-amber/40 transition active:scale-[0.99] focus:outline-none focus-visible:ring-2 focus-visible:ring-amber"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber text-dark">
              <Gift size={18} strokeWidth={2} />
            </span>
            <div className="min-w-0">
              <p className="truncate font-body text-xs font-semibold text-cream">
                {t.stampCard.cardLine(cardLitres)}
              </p>
              {/* Mini 10-dot progress indicator (solid for delivered_ml + pending_ml) */}
              <div className="mt-1.5 flex items-center gap-1" aria-hidden>
                {Array.from({ length: 10 }).map((_, idx) => {
                  const slotStart = idx * 1000
                  const filled = cardDisplayedMl >= slotStart + 1000
                  const partial = !filled && cardDisplayedMl > slotStart
                  return (
                    <span
                      key={idx}
                      className={`h-2 w-2 rounded-full ${
                        filled
                          ? 'bg-amber'
                          : partial
                            ? 'bg-amber/80 ring-1 ring-cream/60'
                            : 'bg-cream/20'
                      }`}
                    />
                  )
                })}
              </div>
            </div>
          </div>
          <ChevronUp size={18} className="shrink-0 text-amber" />
        </button>
      )}

      {/* Mobile Full Stamp Card Modal */}
      {mobileCardOpen && card && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t.stampCard.cardEyebrow}
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileCardOpen(false)
          }}
          className="lg:hidden fixed inset-0 z-[220] flex items-center justify-center bg-dark/75 p-4 pt-[max(1rem,env(safe-area-inset-top,0px))] pb-[max(1rem,env(safe-area-inset-bottom,0px))] backdrop-blur-sm"
        >
          <div className="relative max-h-[calc(100svh-2rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] w-full max-w-[290px] overflow-y-auto rounded-2xl">
            <div className="mb-2 flex justify-end">
              <button
                type="button"
                onClick={() => setMobileCardOpen(false)}
                aria-label={t.payment.close}
                className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-cream text-dark shadow-soft transition hover:bg-white"
              >
                <X size={20} strokeWidth={2} />
              </button>
            </div>
            <StampCardVisual
              deliveredMl={card.delivered_ml}
              pendingMl={card.pending_ml}
              rewardsAvailable={card.rewards_available}
              justClaimed={justClaimed}
              forceTall
              className="w-full"
            />
          </div>
        </div>
      )}

      {/* Milestone popup shown once per order when crossing a new full litre */}
      {card && milestoneSlot !== null && (
        <StampMilestoneModal
          open
          deliveredMl={card.delivered_ml}
          pendingMl={card.pending_ml}
          rewardsAvailable={card.rewards_available}
          dropSlotIndex={milestoneSlot}
          onClose={() => setMilestoneSlot(null)}
        />
      )}

      {/* Claim reward: address form → claim_reward(p_address) → order page */}
      {claimModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="claim-modal-title"
          onClick={(e) => {
            if (!claiming && e.target === e.currentTarget) setClaimModalOpen(false)
          }}
          className="fixed inset-0 z-[230] flex items-end justify-center bg-dark/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
        >
          <div className="relative max-h-[calc(100svh-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] w-full max-w-md overflow-y-auto rounded-t-2xl bg-cream p-5 shadow-lift ring-1 ring-dark/10 sm:rounded-2xl sm:p-6">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h2 id="claim-modal-title" className="font-heading text-2xl font-medium text-dark">
                  {t.stampCard.claimModalTitle}
                </h2>
                <p className="mt-1 font-body text-xs text-dark/70">{t.stampCard.claimDeliveryNote}</p>
              </div>
              <button
                type="button"
                disabled={claiming}
                onClick={() => setClaimModalOpen(false)}
                aria-label={t.payment.close}
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-dark shadow-soft ring-1 ring-dark/10 transition hover:bg-pale-amber disabled:opacity-50"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={(e) => void handleClaimReward(e)} className="space-y-3">
              <div>
                <label htmlFor="claim-district" className="eyebrow text-dark/60">
                  {t.checkout.district}
                </label>
                <input
                  id="claim-district"
                  type="text"
                  autoComplete="address-level2"
                  value={claimAddress.district}
                  onChange={(e) =>
                    setClaimAddress((prev) => ({ ...prev, district: e.target.value }))
                  }
                  disabled={claiming}
                  className="mt-1 w-full rounded-lg border border-dark/15 bg-white px-3 py-2.5 font-body text-sm text-dark outline-none focus:border-amber focus:ring-2 focus:ring-amber/30 disabled:opacity-60"
                />
              </div>
              <div>
                <label htmlFor="claim-xaafad" className="eyebrow text-dark/60">
                  {t.checkout.xaafad}
                </label>
                <input
                  id="claim-xaafad"
                  type="text"
                  autoComplete="address-level3"
                  value={claimAddress.xaafad}
                  onChange={(e) =>
                    setClaimAddress((prev) => ({ ...prev, xaafad: e.target.value }))
                  }
                  disabled={claiming}
                  className="mt-1 w-full rounded-lg border border-dark/15 bg-white px-3 py-2.5 font-body text-sm text-dark outline-none focus:border-amber focus:ring-2 focus:ring-amber/30 disabled:opacity-60"
                />
              </div>
              <div>
                <label htmlFor="claim-landmark" className="eyebrow text-dark/60">
                  {t.checkout.landmark}
                </label>
                <input
                  id="claim-landmark"
                  type="text"
                  autoComplete="street-address"
                  value={claimAddress.landmark}
                  onChange={(e) =>
                    setClaimAddress((prev) => ({ ...prev, landmark: e.target.value }))
                  }
                  disabled={claiming}
                  className="mt-1 w-full rounded-lg border border-dark/15 bg-white px-3 py-2.5 font-body text-sm text-dark outline-none focus:border-amber focus:ring-2 focus:ring-amber/30 disabled:opacity-60"
                />
              </div>

              {claimError && (
                <p
                  role="alert"
                  className="flex items-center gap-2 rounded-lg border border-red-800/30 bg-red-50 px-3 py-2.5 font-body text-xs text-red-900"
                >
                  <AlertCircle size={15} className="shrink-0" />
                  <span>{claimError}</span>
                </p>
              )}

              <button type="submit" disabled={claiming} className="btn-amber mt-2 w-full min-h-[44px]">
                {claiming ? <Loader2 size={16} className="animate-spin" /> : <Gift size={16} />}
                <span>{claiming ? t.stampCard.claiming : t.stampCard.claimBtn}</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </section>
  )
}
