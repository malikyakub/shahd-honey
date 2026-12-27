import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Download,
  Gift,
  Loader2,
  MapPin,
  PhoneCall,
  UserCheck,
} from 'lucide-react'
import { MOGADISHU_DRIVER_FEE_USD } from '../data/payment'
import { useAuth } from '../context/auth'
import { useCatalog } from '../context/catalog'
import { useLang } from '../i18n/useLang'
import { formatDateTime, money } from '../lib/format'
import { phoneTelHref } from '../lib/phone'
import {
  getOrderRpc,
  joinAllSavedOrders,
  normalizeOrderAddress,
  type GetOrderResult,
} from '../lib/orderApi'
import { getStampCardRpc, type StampCardResult } from '../lib/stampApi'
import {
  getSavedOrders,
  hasShownMilestone,
  markMilestoneShown,
  saveOrderRef,
} from '../lib/orderStorage'
import { exportReceiptElementToPng } from '../lib/exportReceipt'
import { Receipt, type ReceiptData } from '../components/Receipt'
import { PaymentStatusBadge, StatusBadge } from '../components/admin/StatusBadge'
import { StampMilestoneModal } from '../components/StampMilestoneModal'
import type { OrderStatus } from '../lib/adminApi'
import { NotFound } from './NotFound'

interface ThankYouLocationState {
  fromPayment?: boolean
  prevTotalMl?: number | null
  orderStampMl?: number
}

interface MilestoneState {
  card: StampCardResult
  dropSlotIndex: number
}

const ORDER_STATUS_SET = new Set<OrderStatus>([
  'pending',
  'confirmed',
  'out_for_delivery',
  'delivered',
  'cancelled',
])

/**
 * Order page (/order/:id?t=token):
 * - Right after checkout (location.state.fromPayment === true): shows the clean thank-you-only view
 *   with the "Create your stamp card" button (+ milestone popup for signed-in users).
 * - When opened via "View" from My Orders or after claiming a free gift box: shows FULL order details,
 *   assigned driver with Call button, status history, and PNG receipt download.
 */
export function OrderConfirmation() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const location = useLocation()
  const token = params.get('t')?.trim() ?? ''
  const navigate = useNavigate()
  const { session } = useAuth()
  const { getProduct } = useCatalog()
  const { t, lang } = useLang()

  const navState = (location.state ?? {}) as ThankYouLocationState
  const isThankYouOnly = Boolean(navState.fromPayment)

  const [orderResult, setOrderResult] = useState<GetOrderResult | null>(null)
  const [loading, setLoading] = useState(!isThankYouOnly && Boolean(id && token))
  const [notFound, setNotFound] = useState(false)
  const [loadFailed, setLoadFailed] = useState(false)

  const [joining, setJoining] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [milestone, setMilestone] = useState<MilestoneState | null>(null)

  const [downloading, setDownloading] = useState(false)
  const [downloadError, setDownloadError] = useState(false)
  const exportRef = useRef<HTMLDivElement>(null)
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    if (!id || !token) {
      return () => {
        mountedRef.current = false
      }
    }

    const existing = getSavedOrders().find((o) => o.order_id === id)
    if (!isThankYouOnly || !existing?.phone || !existing?.name) {
      getOrderRpc(id, token)
        .then((res) => {
          if (!mountedRef.current) return
          if (!res) {
            if (!isThankYouOnly) setNotFound(true)
            return
          }
          setOrderResult(res)
          const phone = res.order.phone ?? res.order.customer_phone ?? ''
          const name = res.order.name ?? res.order.customer_name ?? ''
          saveOrderRef({
            order_id: res.order.id || id,
            order_no: res.order.order_no || id,
            lookup_token: token,
            name,
            phone,
            created_at: res.order.created_at ?? new Date().toISOString(),
          })
        })
        .catch((err: unknown) => {
          if (!mountedRef.current) return
          console.error('get_order failed:', err)
          if (!isThankYouOnly) {
            setLoadFailed(true)
          } else if (!existing) {
            saveOrderRef({
              order_id: id,
              order_no: id,
              lookup_token: token,
              name: '',
              phone: '',
              created_at: new Date().toISOString(),
            })
          }
        })
        .finally(() => {
          if (mountedRef.current && !isThankYouOnly) setLoading(false)
        })
    }

    // Milestone popup right after checkout for signed-in customers (once per order)
    if (session && isThankYouOnly && !hasShownMilestone(id)) {
      getStampCardRpc()
        .then((card) => {
          if (!mountedRef.current || hasShownMilestone(id)) return
          const prevTotal = navState.prevTotalMl
          const afterTotal = card.delivered_ml + card.pending_ml
          if (
            typeof prevTotal === 'number' &&
            Math.floor(afterTotal / 1000) > Math.floor(prevTotal / 1000)
          ) {
            markMilestoneShown(id)
            const dropSlot = (Math.floor(afterTotal / 1000) - 1) % 10
            setMilestone({ card, dropSlotIndex: dropSlot })
          }
        })
        .catch(() => {
          /* ignore */
        })
    }

    return () => {
      mountedRef.current = false
    }
  }, [id, token, session, isThankYouOnly, navState.prevTotalMl])

  if (!id || !token) {
    return <NotFound message={t.order.missingToken} />
  }

  const handleCreateStampCard = async () => {
    if (joining) return
    if (!session) {
      const saved = getSavedOrders().find((o) => o.order_id === id)
      navigate('/login?mode=register', {
        state: {
          orderId: id,
          token,
          name: saved?.name ?? orderResult?.order.name ?? '',
          phone: saved?.phone ?? orderResult?.order.phone ?? '',
        },
      })
      return
    }

    setJoining(true)
    setError(null)
    try {
      let prevTotalMl = navState.prevTotalMl ?? 0
      try {
        const before = await getStampCardRpc()
        prevTotalMl = before.delivered_ml + before.pending_ml
      } catch {
        /* keep fallback */
      }
      await joinAllSavedOrders({ order_id: id, lookup_token: token })
      navigate('/stamp-card', {
        replace: true,
        state: { milestoneOrderId: id, prevTotalMl },
      })
    } catch (err) {
      console.error('join_stamp_card failed:', err)
      setError(t.stampOptIn.error)
    } finally {
      setJoining(false)
    }
  }

  // THANK-YOU-ONLY VIEW (right after checkout)
  if (isThankYouOnly) {
    return (
      <section className="container-site flex min-h-[65vh] items-center justify-center py-space-8">
        <div className="animate-fade-in w-full max-w-md rounded-lg bg-white/80 p-6 text-center shadow-soft ring-1 ring-dark/5 sm:p-8">
          <CheckCircle2 size={48} strokeWidth={1.4} className="mx-auto text-amber-deep" />
          <h1 className="mt-space-4 font-heading text-3xl font-medium text-dark sm:text-4xl">
            {t.order.thanks}
          </h1>
          <p className="mt-space-3 font-body text-sm leading-relaxed text-dark/75">
            {t.order.thanksText}
          </p>

          {error && (
            <p role="alert" className="mt-4 flex items-center justify-center gap-1.5 font-body text-xs text-red-800">
              <AlertCircle size={14} className="shrink-0" />
              <span>{error}</span>
            </p>
          )}

          <button
            type="button"
            disabled={joining}
            onClick={() => void handleCreateStampCard()}
            className="btn-amber mt-space-6 min-h-[44px]"
          >
            {joining ? (
              <Loader2 size={17} className="animate-spin" />
            ) : (
              <Gift size={17} strokeWidth={1.9} />
            )}
            <span>{joining ? t.stampOptIn.joining : t.stampOptIn.createCta}</span>
          </button>
        </div>

        {milestone && (
          <StampMilestoneModal
            open
            deliveredMl={milestone.card.delivered_ml}
            pendingMl={milestone.card.pending_ml}
            rewardsAvailable={milestone.card.rewards_available}
            dropSlotIndex={milestone.dropSlotIndex}
            onClose={() => setMilestone(null)}
          />
        )}
      </section>
    )
  }

  // FULL ORDER DETAILS VIEW (opened from My Orders or after claiming free gift box)
  if (loading) {
    return (
      <section className="container-site flex min-h-[55vh] flex-col items-center justify-center py-space-8 text-center">
        <Loader2 size={32} className="animate-spin text-amber-deep" />
        <p className="mt-space-3 font-body text-sm text-dark/70">{t.order.loading}</p>
      </section>
    )
  }

  if (notFound) {
    return <NotFound message={t.order.notFound} />
  }

  if (loadFailed || !orderResult) {
    return (
      <section className="container-site flex min-h-[55vh] flex-col items-center justify-center py-space-8 text-center">
        <AlertCircle size={36} className="text-red-800" />
        <p className="mt-space-3 font-body text-sm text-dark/80">{t.order.loadError}</p>
        <Link to={session ? '/stamp-card' : '/'} className="btn-dark mt-space-5">
          {session ? t.stampCard.backToStampCard : t.order.backHome}
        </Link>
      </section>
    )
  }

  const { order, items, history, driver } = orderResult
  const orderNo = order.order_no || order.id
  const addr = normalizeOrderAddress(order)
  const customerName = order.name ?? order.customer_name ?? ''
  const customerPhone = order.phone ?? order.customer_phone ?? ''
  const paymentMethod = order.payment_method ?? 'evc'
  const isReward = paymentMethod === 'reward'
  const paymentStatus = order.payment_status ?? 'awaiting_payment'
  const rawStatus = (order.status ?? 'pending') as OrderStatus
  const status: OrderStatus = ORDER_STATUS_SET.has(rawStatus) ? rawStatus : 'pending'
  const total = Number(order.total ?? 0)
  const subtotal = Number(order.subtotal ?? total)
  const deliveryFee = Number(order.delivery_fee ?? MOGADISHU_DRIVER_FEE_USD)

  const receiptData: ReceiptData = {
    orderNo,
    createdAt: order.created_at,
    customerName,
    customerPhone,
    addressLines: [addr.district, addr.xaafad, addr.landmark, 'Muqdisho'].filter(Boolean),
    items: items.map((item) => {
      const cat = getProduct(item.product_id)
      return {
        id: item.product_id,
        name: item.name_en ?? item.name ?? cat?.name_en ?? item.product_id,
        name_so: item.name_so ?? cat?.name_so ?? item.name ?? item.product_id,
        qty: Number(item.qty) || 1,
        unitPrice: Number(item.unit_price) || 0,
      }
    }),
    subtotal,
    deliveryFee,
    isDriverFeeSeparate: true,
    total,
    paymentMethod,
    paymentStatus,
    status,
  }

  const handleDownload = async () => {
    const target = exportRef.current
    if (!target || downloading) return
    setDownloading(true)
    setDownloadError(false)
    try {
      await exportReceiptElementToPng(target, `${orderNo}.png`)
    } catch (err) {
      console.error('Receipt download failed:', err)
      setDownloadError(true)
    } finally {
      setDownloading(false)
    }
  }

  return (
    <section className="container-site py-space-5 sm:py-space-8">
      <div className="mx-auto max-w-2xl space-y-5 animate-fade-in">
        <Link
          to={session ? '/stamp-card' : '/'}
          className="inline-flex min-h-[44px] items-center gap-2 font-body text-xs font-semibold uppercase tracking-[0.14em] text-dark/70 hover:text-dark"
        >
          <ArrowLeft size={16} />
          <span>{session ? t.stampCard.backToStampCard : t.order.backHome}</span>
        </Link>

        {/* Order Header */}
        <div className="rounded-lg bg-white/80 p-5 shadow-soft ring-1 ring-dark/5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h1 className="font-heading text-3xl font-medium text-dark">{orderNo}</h1>
              {order.created_at && (
                <p className="mt-0.5 font-body text-xs text-dark/60">
                  {formatDateTime(order.created_at)}
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <PaymentStatusBadge status={paymentStatus} paymentMethod={paymentMethod} />
              <StatusBadge status={status} />
            </div>
          </div>

          <p className="font-body text-xs text-dark/70">
            {isReward ? t.stampCard.claimDeliveryNote : t.stampCard.driverFeeLine}
          </p>
        </div>

        {/* Assigned Driver */}
        {driver && (
          <div className="flex items-center justify-between gap-3 rounded-lg bg-white/80 p-4 shadow-soft ring-1 ring-amber/35">
            <div className="flex items-center gap-3 min-w-0">
              <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-pale-amber text-amber-deep">
                <UserCheck size={20} strokeWidth={1.75} />
              </span>
              <div className="min-w-0">
                <p className="eyebrow text-dark/55">{t.driver.title}</p>
                <p className="truncate font-heading text-lg font-semibold text-dark">{driver.name}</p>
              </div>
            </div>
            <a href={phoneTelHref(driver.phone)} className="btn-dark shrink-0 min-h-[44px]">
              <PhoneCall size={15} />
              <span>{t.driver.call}</span>
            </a>
          </div>
        )}

        {/* Customer & Address */}
        <div className="grid gap-4 rounded-lg bg-white/80 p-5 shadow-soft ring-1 ring-dark/5 sm:grid-cols-2">
          <div>
            <p className="eyebrow text-dark/55">{t.order.customer}</p>
            <p className="mt-1.5 font-body text-sm font-semibold text-dark">{customerName}</p>
            <p className="font-body text-xs text-dark/70">{customerPhone}</p>
          </div>
          <div>
            <p className="eyebrow flex items-center gap-1.5 text-dark/55">
              <MapPin size={13} className="text-amber-deep" />
              <span>{t.order.deliverTo}</span>
            </p>
            <p className="mt-1.5 font-body text-xs leading-relaxed text-dark/80 break-words">
              {[addr.district, addr.xaafad, addr.landmark, 'Muqdisho'].filter(Boolean).join(', ')}
            </p>
          </div>
        </div>

        {/* Items & Totals */}
        <div className="rounded-lg bg-white/80 p-5 shadow-soft ring-1 ring-dark/5 space-y-4">
          <h2 className="font-heading text-2xl font-medium text-dark">{t.order.items}</h2>
          <ul className="divide-y divide-dark/10 border-y border-dark/10">
            {items.map((item) => {
              const cat = getProduct(item.product_id)
              const label =
                lang === 'so'
                  ? (item.name_so ?? cat?.name_so ?? item.name ?? item.product_id)
                  : (item.name_en ?? item.name ?? cat?.name_en ?? item.product_id)
              return (
                <li key={item.product_id} className="flex justify-between gap-3 py-2.5 font-body text-sm">
                  <span className="min-w-0 break-words text-dark">
                    {label} <span className="text-dark/50 whitespace-nowrap">× {item.qty}</span>
                  </span>
                  <span className="shrink-0 font-medium text-dark">
                    {isReward ? t.stampCard.freeGiftBadge : money(Number(item.unit_price) * Number(item.qty))}
                  </span>
                </li>
              )
            })}
          </ul>

          <dl className="space-y-2 font-body text-sm">
            <div className="flex justify-between text-dark/70">
              <dt>{t.cart.subtotal}</dt>
              <dd className="font-medium text-dark">
                {isReward ? money(0) : money(subtotal)}
              </dd>
            </div>
            <div className="flex justify-between text-xs text-dark/65">
              <dt>{t.checkout.delivery}</dt>
              <dd className="font-medium text-dark/80">{t.stampCard.driverFeeLine}</dd>
            </div>
            <div className="flex items-baseline justify-between border-t border-dark/10 pt-2.5">
              <dt className="font-semibold text-dark">{t.checkout.total}</dt>
              <dd className="font-heading text-2xl font-semibold text-dark">
                {isReward ? t.stampCard.freeGiftBadge : money(total)}
              </dd>
            </div>
          </dl>

          <button
            type="button"
            disabled={downloading}
            onClick={() => void handleDownload()}
            className="btn-amber min-h-[44px]"
          >
            {downloading ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}
            <span>{downloading ? t.order.downloading : t.order.download}</span>
          </button>
          {downloadError && (
            <p role="alert" className="font-body text-xs text-red-800">
              {t.order.downloadError}
            </p>
          )}
        </div>

        {/* Status History */}
        {history.length > 0 && (
          <div className="rounded-lg bg-white/80 p-5 shadow-soft ring-1 ring-dark/5">
            <p className="eyebrow text-dark/55 mb-3">{t.admin.orderDetails.statusHistory}</p>
            <div className="space-y-2 font-body text-xs">
              {history.map((h, i) => (
                <div key={`${h.status}-${h.created_at ?? h.timestamp ?? i}`} className="flex items-center gap-2.5 text-dark/80">
                  <Clock size={14} className="shrink-0 text-dark/40" />
                  <span className="font-semibold text-dark">
                    {(t.admin.status as Record<string, string>)[h.status] ?? h.status}
                  </span>
                  {(h.created_at || h.timestamp) && (
                    <span className="text-dark/50">
                      · {formatDateTime((h.created_at ?? h.timestamp)!)}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Offscreen 420px receipt for PNG download */}
      <div
        style={{ position: 'fixed', left: '-9999px', top: 0, width: '420px', pointerEvents: 'none' }}
        aria-hidden="true"
      >
        <Receipt ref={exportRef} data={receiptData} />
      </div>
    </section>
  )
}
