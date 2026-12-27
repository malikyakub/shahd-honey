import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  Loader2,
  MapPin,
  Maximize2,
  MessageCircle,
  PackageCheck,
  ShieldAlert,
  Truck,
  User,
  X,
  XCircle,
} from 'lucide-react'
import {
  fetchAdminOrderDetail,
  fetchDrivers,
  isOrderClosed,
  normalizeAdminAddress,
  updateAdminOrder,
  type AdminOrderHistoryRow,
  type AdminOrderItemRow,
  type AdminOrderRow,
  type DriverRow,
  type OrderStatus,
} from '../../lib/adminApi'
import { useCatalog } from '../../context/catalog'
import { formatDateTime, money } from '../../lib/format'
import { phoneWhatsAppHref } from '../../lib/phone'
import { exportReceiptElementToPng } from '../../lib/exportReceipt'
import { useLang } from '../../i18n/useLang'
import { PaymentStatusBadge, StatusBadge } from '../../components/admin/StatusBadge'
import { ConfirmModal } from '../../components/admin/ConfirmModal'
import { Receipt, type ReceiptData } from '../../components/Receipt'
import { NotFound } from '../NotFound'

type ConfirmAction = 'decline_payment' | 'cancel_order' | null

export function AdminOrderDetail() {
  const { id } = useParams()
  const { t, lang } = useLang()
  const { getProduct } = useCatalog()

  const [order, setOrder] = useState<AdminOrderRow | null>(null)
  const [items, setItems] = useState<AdminOrderItemRow[]>([])
  const [history, setHistory] = useState<AdminOrderHistoryRow[]>([])
  const [drivers, setDrivers] = useState<DriverRow[]>([])
  const [selectedDriverId, setSelectedDriverId] = useState('')
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)

  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [confirmAction, setConfirmAction] = useState<ConfirmAction>(null)

  const [downloading, setDownloading] = useState(false)
  const [downloadError, setDownloadError] = useState(false)
  const [receiptModalOpen, setReceiptModalOpen] = useState(false)
  const exportReceiptRef = useRef<HTMLDivElement>(null)
  const driverSectionRef = useRef<HTMLDivElement>(null)
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    if (!id) {
      return () => {
        mountedRef.current = false
      }
    }

    Promise.all([fetchAdminOrderDetail(id), fetchDrivers()])
      .then(([detail, driverList]) => {
        if (!mountedRef.current) return
        if (!detail.order) {
          setNotFound(true)
          return
        }
        setOrder(detail.order)
        setItems(detail.items)
        setHistory(detail.history)
        setDrivers(driverList)
        setSelectedDriverId(detail.order.driver_id ?? '')
      })
      .catch((err: unknown) => {
        console.error('Failed to load order detail:', err)
        if (mountedRef.current) setSaveError(t.admin.orders.loadError)
      })
      .finally(() => {
        if (mountedRef.current) setLoading(false)
      })

    return () => {
      mountedRef.current = false
    }
  }, [id, t.admin.orders.loadError])

  useEffect(() => {
    if (!receiptModalOpen) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setReceiptModalOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', onKey)
    }
  }, [receiptModalOpen])

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <Loader2 size={28} className="animate-spin text-amber-deep" />
      </div>
    )
  }

  if (notFound || !order) {
    return <NotFound message={t.order.notFound} />
  }

  const closed = isOrderClosed(order)
  const orderNo = order.order_no || order.id
  const addr = normalizeAdminAddress(order.address)
  const assignedDriver = drivers.find((d) => d.id === order.driver_id) ?? null
  const activeDrivers = drivers.filter((d) => d.is_active || d.id === order.driver_id)

  const refreshOrder = async () => {
    const detail = await fetchAdminOrderDetail(order.id)
    if (!mountedRef.current || !detail.order) return
    setOrder(detail.order)
    setItems(detail.items)
    setHistory(detail.history)
    setSelectedDriverId(detail.order.driver_id ?? '')
  }

  const applyPatch = async (
    patch: Partial<Pick<AdminOrderRow, 'payment_status' | 'status' | 'driver_id'>>,
  ) => {
    if (saving || closed) return
    setSaving(true)
    setSaveError(null)
    try {
      const updated = await updateAdminOrder(order.id, patch)
      if (mountedRef.current) {
        setOrder(updated)
        setSelectedDriverId(updated.driver_id ?? '')
      }
      await refreshOrder()
      if (patch.status === 'out_for_delivery') {
        window.setTimeout(() => {
          driverSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
        }, 120)
      }
    } catch (err) {
      console.error('Order update failed:', err)
      if (mountedRef.current) setSaveError(t.admin.orderDetails.saveError)
    } finally {
      if (mountedRef.current) {
        setSaving(false)
        setConfirmAction(null)
      }
    }
  }

  const receiptData: ReceiptData = {
    orderNo,
    createdAt: order.created_at,
    customerName: order.name,
    customerPhone: order.phone,
    addressLines: [addr.district, addr.xaafad, addr.landmark, 'Muqdisho'].filter(Boolean),
    items: items.map((item) => {
      const cat = getProduct(item.product_id)
      return {
        id: item.product_id,
        name: cat?.name_en ?? item.product_id,
        name_so: cat?.name_so ?? item.product_id,
        qty: Number(item.qty) || 1,
        unitPrice: Number(item.unit_price) || 0,
      }
    }),
    subtotal: Number(order.subtotal),
    deliveryFee: Number(order.delivery_fee),
    isDriverFeeSeparate: true,
    total: Number(order.total),
    paymentMethod: order.payment_method,
    paymentStatus: order.payment_status,
    status: order.status,
  }

  const handleDownloadReceipt = async () => {
    const target = exportReceiptRef.current
    if (!target || downloading) return
    setDownloading(true)
    setDownloadError(false)
    try {
      await exportReceiptElementToPng(target, `${orderNo}.png`)
    } catch (err) {
      console.error('Receipt download error', err)
      setDownloadError(true)
    } finally {
      setDownloading(false)
    }
  }

  const isRewardOrder = order.payment_method === 'reward'
  const statusLabel = t.admin.status[order.status] ?? order.status
  const paymentStatusLabel = isRewardOrder
    ? t.stampCard.freeGiftBadge
    : (t.paymentStatus[order.payment_status] ?? order.payment_status)
  const customerWaUrl = phoneWhatsAppHref(
    order.phone,
    t.admin.orderDetails.whatsappMessage(order.name, orderNo, statusLabel, money(Number(order.total))),
  )

  const addressSummary = [addr.district, addr.xaafad, addr.landmark].filter(Boolean).join(', ')
  const itemsSummary = items
    .map((item) => {
      const cat = getProduct(item.product_id)
      const label = cat ? (lang === 'so' ? cat.name_so : cat.name_en) : item.product_id
      return `${label} x${item.qty}`
    })
    .join(', ')

  const driverWaUrl = assignedDriver
    ? phoneWhatsAppHref(
        assignedDriver.phone,
        t.admin.orderDetails.driverWhatsAppMessage(
          orderNo,
          order.name,
          order.phone,
          addressSummary,
          itemsSummary,
          paymentStatusLabel,
        ),
      )
    : ''

  const progressionStatuses: { status: OrderStatus; icon: typeof Clock }[] = [
    { status: 'pending', icon: Clock },
    { status: 'confirmed', icon: CheckCircle2 },
    { status: 'out_for_delivery', icon: Truck },
    { status: 'delivered', icon: PackageCheck },
  ]

  return (
    <>
      <div className="space-y-6 animate-fade-in">
        <div>
          <Link
            to="/admin/orders"
            className="inline-flex min-h-[44px] items-center gap-3 font-body text-xs font-semibold uppercase tracking-[0.16em] text-dark/70 hover:text-dark transition rounded-[8px] px-2 -ml-2"
          >
            <ArrowLeft size={18} strokeWidth={1.75} />
            <span>{t.admin.orderDetails.backToOrders}</span>
          </Link>
        </div>

        {/* Order Header */}
        <div className="flex flex-col gap-4 rounded-[8px] bg-white/70 p-5 shadow-soft ring-1 ring-dark/5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-heading text-3xl font-medium text-dark">{orderNo}</h1>
              <PaymentStatusBadge
                status={order.payment_status}
                paymentMethod={order.payment_method}
              />
              <StatusBadge status={order.status} />
            </div>
            <p className="mt-1 font-body text-xs text-dark/60">
              {t.order.date}: {formatDateTime(order.created_at)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <a
              href={customerWaUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center gap-2.5 rounded-[8px] bg-[#25D366]/20 border border-[#25D366]/50 px-4 py-2.5 font-body text-xs font-semibold uppercase tracking-[0.1em] text-dark hover:bg-[#25D366] hover:text-white transition"
            >
              <MessageCircle size={18} strokeWidth={1.75} className="shrink-0" />
              <span>{t.admin.orderDetails.contactWhatsApp}</span>
            </a>

            <button
              type="button"
              onClick={() => void handleDownloadReceipt()}
              disabled={downloading}
              className="btn-amber min-h-[44px] rounded-[8px] px-4 py-2.5 text-xs"
            >
              <Download size={18} strokeWidth={1.75} className="shrink-0" />
              <span>{downloading ? t.order.downloading : t.admin.orderDetails.downloadReceipt}</span>
            </button>
          </div>
        </div>

        {saveError && (
          <p role="alert" className="flex items-center gap-2 rounded-[8px] bg-red-50 border border-red-800/30 p-3 text-xs text-red-900">
            <AlertCircle size={18} className="shrink-0" />
            <span>{saveError}</span>
          </p>
        )}

        {downloadError && (
          <p role="alert" className="flex items-center gap-2 rounded-[8px] bg-red-50 border border-red-800/30 p-3 text-xs text-red-900">
            <AlertCircle size={18} className="shrink-0" />
            <span>{t.order.downloadError}</span>
          </p>
        )}

        {closed && (
          <div className="flex items-start gap-2.5 rounded-[8px] border border-rose-300 bg-rose-50 p-4 font-body text-xs text-rose-900">
            <ShieldAlert size={18} className="shrink-0 mt-0.5" />
            <p>{t.admin.orderDetails.closedNotice}</p>
          </div>
        )}

        {/* PAYMENT VERIFICATION */}
        <div className="rounded-[8px] bg-white/70 p-5 shadow-soft ring-1 ring-dark/5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-heading text-xl font-medium text-dark">
                {t.admin.orderDetails.paymentControlTitle}
              </h2>
              <p className="font-body text-xs text-dark/60 mt-0.5">
                {paymentStatusLabel} ·{' '}
                {(t.checkout.methods as Record<string, string>)[order.payment_method] ??
                  order.payment_method}
              </p>
            </div>
            {saving && (
              <span className="font-body text-xs font-semibold text-amber-deep animate-pulse">
                {t.admin.orderDetails.updating}
              </span>
            )}
          </div>

          {!isRewardOrder && (
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                disabled={saving || closed || (order.payment_status === 'paid' && order.status === 'confirmed')}
                onClick={() => void applyPatch({ payment_status: 'paid', status: 'confirmed' })}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[8px] bg-emerald-700 px-4 py-2 font-body text-xs font-semibold uppercase tracking-[0.08em] text-white transition hover:bg-emerald-800 disabled:opacity-45 disabled:pointer-events-none"
              >
                <CheckCircle2 size={16} />
                <span>{t.admin.orderDetails.approvePayment}</span>
              </button>

              <button
                type="button"
                disabled={saving || closed || order.payment_status === 'declined'}
                onClick={() => setConfirmAction('decline_payment')}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[8px] border border-[#B3261E]/40 bg-[#B3261E]/10 px-4 py-2 font-body text-xs font-semibold uppercase tracking-[0.08em] text-[#B3261E] transition hover:bg-[#B3261E] hover:text-white disabled:opacity-45 disabled:pointer-events-none"
              >
                <XCircle size={16} />
                <span>{t.admin.orderDetails.declinePayment}</span>
              </button>
            </div>
          )}
        </div>

        {/* STATUS CONTROLS & READ-ONLY HISTORY */}
        <div className="rounded-[8px] bg-white/70 p-5 shadow-soft ring-1 ring-dark/5 space-y-4">
          <h2 className="font-heading text-xl font-medium text-dark">
            {t.admin.orderDetails.statusControlTitle}
          </h2>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {progressionStatuses.map(({ status, icon: Icon }) => {
              const active = order.status === status
              return (
                <button
                  key={status}
                  type="button"
                  disabled={saving || closed}
                  onClick={() => void applyPatch({ status })}
                  className={`flex min-h-[44px] items-center justify-center gap-2 rounded-[8px] border px-3 py-2.5 text-center font-body text-xs font-semibold transition disabled:opacity-45 disabled:pointer-events-none ${
                    active
                      ? 'border-dark bg-dark text-cream shadow-sm'
                      : 'border-dark/15 bg-white/70 text-dark hover:border-dark/40 hover:bg-pale-amber/50'
                  }`}
                >
                  <Icon
                    size={17}
                    strokeWidth={1.75}
                    className={`shrink-0 ${active ? 'text-amber' : 'text-dark/60'}`}
                  />
                  <span className="truncate">{t.admin.status[status]}</span>
                </button>
              )
            })}
          </div>

          <div className="pt-2 border-t border-dark/10 flex flex-col gap-2 xs:flex-row xs:items-center xs:justify-between">
            <span className="font-body text-xs text-dark/60">
              {order.status === 'cancelled'
                ? t.admin.status.cancelled
                : t.admin.orderDetails.cancelPrompt}
            </span>
            <button
              type="button"
              disabled={saving || closed}
              onClick={() => setConfirmAction('cancel_order')}
              className="flex min-h-[44px] items-center justify-center gap-2 rounded-[8px] border border-[#B3261E]/30 bg-[#B3261E]/10 px-4 py-2 font-body text-xs font-semibold text-[#B3261E] transition hover:bg-[#B3261E] hover:text-white disabled:opacity-45 disabled:pointer-events-none"
            >
              <XCircle size={17} strokeWidth={1.75} />
              <span>{t.admin.status.cancelled}</span>
            </button>
          </div>

          {/* Read-only Status History */}
          <div className="border-t border-dark/10 pt-4">
            <p className="eyebrow text-dark/60 mb-3">{t.admin.orderDetails.statusHistory}</p>
            {history.length === 0 ? (
              <p className="font-body text-xs text-dark/55">{t.admin.orderDetails.noHistory}</p>
            ) : (
              <div className="space-y-2 font-body text-xs">
                {history.map((h, i) => (
                  <div key={`${h.status}-${h.created_at ?? i}`} className="flex items-center gap-2.5 text-dark/80">
                    <Clock size={15} className="text-dark/40 shrink-0" />
                    <span className="font-semibold text-dark">
                      {(t.admin.status as Record<string, string>)[h.status] ?? h.status}
                    </span>
                    {h.created_at && (
                      <span className="text-dark/50">· {formatDateTime(h.created_at)}</span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* DRIVER ASSIGNMENT */}
        <div
          ref={driverSectionRef}
          className="scroll-mt-24 rounded-[8px] bg-white/70 p-5 shadow-soft ring-1 ring-dark/5 space-y-4"
        >
          <div className="flex items-center gap-2.5">
            <Truck size={18} className="text-amber-deep shrink-0" />
            <h2 className="font-heading text-xl font-medium text-dark">
              {t.admin.orderDetails.driverTitle}
            </h2>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <select
              value={selectedDriverId}
              disabled={saving || closed}
              onChange={(e) => setSelectedDriverId(e.target.value)}
              className="field-input flex-1"
            >
              <option value="">{t.admin.orderDetails.noDriver}</option>
              {activeDrivers.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.phone})
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={saving || closed || selectedDriverId === (order.driver_id ?? '')}
              onClick={() => void applyPatch({ driver_id: selectedDriverId || null })}
              className="btn-dark min-h-[44px] px-5 text-xs disabled:opacity-45"
            >
              {t.admin.orderDetails.saveDriver}
            </button>
          </div>

          {assignedDriver && (
            <a
              href={driverWaUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center gap-2.5 rounded-[8px] bg-[#25D366]/20 border border-[#25D366]/50 px-4 py-2.5 font-body text-xs font-semibold uppercase tracking-[0.08em] text-dark hover:bg-[#25D366] hover:text-white transition"
            >
              <MessageCircle size={17} className="shrink-0" />
              <span>{t.admin.orderDetails.whatsappDriver}</span>
            </a>
          )}
        </div>

        {/* DETAILS & SUMMARY */}
        <div className="grid gap-6 lg:grid-cols-3 lg:items-stretch">
          <div className="flex flex-col gap-6 lg:col-span-2">
            <div className="grid gap-4 rounded-[8px] bg-white/70 p-5 shadow-soft ring-1 ring-dark/5 sm:grid-cols-2">
              <div>
                <div className="flex items-center gap-2.5 text-dark font-medium pb-2 border-b border-dark/10">
                  <User size={18} className="text-amber-deep shrink-0" />
                  <h3 className="font-heading text-lg">{t.admin.orderDetails.customerInfo}</h3>
                </div>
                <dl className="mt-3 space-y-2 font-body text-xs">
                  <div>
                    <dt className="text-dark/50">{t.admin.orderDetails.customerName}</dt>
                    <dd className="font-semibold text-dark text-sm mt-0.5">{order.name}</dd>
                  </div>
                  <div>
                    <dt className="text-dark/50">{t.admin.orderDetails.customerPhone}</dt>
                    <dd className="font-medium text-dark mt-0.5">{order.phone}</dd>
                  </div>
                </dl>
              </div>

              <div>
                <div className="flex items-center gap-2.5 text-dark font-medium pb-2 border-b border-dark/10">
                  <MapPin size={18} className="text-amber-deep shrink-0" />
                  <h3 className="font-heading text-lg">{t.admin.orderDetails.deliveryAddress}</h3>
                </div>
                <div className="mt-3 font-body text-xs text-dark space-y-1 leading-relaxed">
                  <p>
                    <span className="text-dark/50">{t.checkout.district}:</span> {addr.district}
                  </p>
                  <p>
                    <span className="text-dark/50">{t.checkout.xaafad}:</span> {addr.xaafad}
                  </p>
                  {addr.landmark && (
                    <p>
                      <span className="text-dark/50">{t.checkout.landmark}:</span> {addr.landmark}
                    </p>
                  )}
                </div>
              </div>
            </div>

            <div className="rounded-[8px] bg-white/70 p-4 sm:p-5 shadow-soft ring-1 ring-dark/5">
              <h3 className="font-heading text-xl font-medium text-dark pb-3 border-b border-dark/10">
                {t.admin.orderDetails.orderedItems} ({items.reduce((s, i) => s + Number(i.qty), 0)})
              </h3>

              <div className="hidden lg:block mt-3 overflow-x-auto">
                <table className="w-full text-left font-body text-xs">
                  <thead className="border-b border-dark/10 text-dark/60 uppercase tracking-wider text-[0.68rem]">
                    <tr>
                      <th className="py-2.5 pr-3">{t.admin.products.product}</th>
                      <th className="w-px whitespace-nowrap py-2.5 px-3 text-center">{t.order.qty}</th>
                      <th className="w-px whitespace-nowrap py-2.5 px-3 text-right">{t.admin.products.price}</th>
                      <th className="w-px whitespace-nowrap py-2.5 pl-3 text-right">{t.admin.orders.total}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-dark/5">
                    {items.map((item) => {
                      const cat = getProduct(item.product_id)
                      const label = cat
                        ? lang === 'so'
                          ? cat.name_so
                          : cat.name_en
                        : item.product_id
                      return (
                        <tr key={item.product_id}>
                          <td className="py-3 pr-3 font-medium text-dark whitespace-nowrap">{label}</td>
                          <td className="w-px py-3 px-3 text-center whitespace-nowrap">{item.qty}</td>
                          <td className="w-px py-3 px-3 text-right whitespace-nowrap">{money(Number(item.unit_price))}</td>
                          <td className="w-px py-3 pl-3 text-right font-semibold text-dark whitespace-nowrap">
                            {money(Number(item.unit_price) * Number(item.qty))}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>

              <div className="lg:hidden divide-y divide-dark/10 mt-1">
                {items.map((item) => {
                  const cat = getProduct(item.product_id)
                  const label = cat
                    ? lang === 'so'
                      ? cat.name_so
                      : cat.name_en
                    : item.product_id
                  return (
                    <div key={item.product_id} className="py-3 flex items-start justify-between gap-3 text-xs">
                      <div className="min-w-0 flex-1">
                        <p className="font-medium text-dark break-words">{label}</p>
                        <p className="text-[0.68rem] text-dark/50 mt-0.5">
                          {money(Number(item.unit_price))} · {t.admin.orderDetails.qtyLabel}:{' '}
                          {item.qty}
                        </p>
                      </div>
                      <p className="font-semibold text-dark text-sm shrink-0">
                        {money(Number(item.unit_price) * Number(item.qty))}
                      </p>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-6">
            <div className="rounded-[8px] bg-white/70 p-5 shadow-soft ring-1 ring-dark/5 space-y-4">
              <h3 className="font-heading text-xl font-medium text-dark pb-3 border-b border-dark/10">
                {t.admin.orderDetails.orderSummary}
              </h3>

              <dl className="space-y-2.5 font-body text-xs">
                <div className="flex justify-between text-dark/70">
                  <dt>{t.cart.subtotal}</dt>
                  <dd className="font-medium text-dark">{money(Number(order.subtotal))}</dd>
                </div>
                <div className="flex justify-between text-dark/70">
                  <dt>{t.checkout.delivery}</dt>
                  <dd className="font-medium text-dark">
                    {money(Number(order.delivery_fee))} · {t.checkout.driverFeeValue}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between border-t border-dark/10 pt-3 text-dark">
                  <dt className="font-semibold text-sm">{t.checkout.total}</dt>
                  <dd className="font-heading text-2xl font-bold">{money(Number(order.total))}</dd>
                </div>
              </dl>

              <div className="border-t border-dark/10 pt-3">
                <div className="flex items-center gap-2 font-body text-xs text-dark/60 mb-1">
                  <CreditCard size={16} />
                  <span>{t.admin.orderDetails.paymentMethod}</span>
                </div>
                <p className="font-body text-sm font-semibold text-dark">
                  {(t.checkout.methods as Record<string, string>)[order.payment_method] ??
                    order.payment_method}
                </p>
              </div>
            </div>

            <div
              role="button"
              tabIndex={0}
              aria-label={t.order.receipt}
              onClick={() => setReceiptModalOpen(true)}
              onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && setReceiptModalOpen(true)}
              className="group flex flex-1 cursor-pointer flex-col items-center justify-center gap-3 rounded-[8px] bg-white/70 p-5 shadow-soft ring-1 ring-dark/5 transition hover:ring-amber/50"
            >
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-cream ring-1 ring-dark/10">
                <Maximize2 size={22} className="text-amber-deep" />
              </span>
              <div className="text-center">
                <p className="font-heading text-base font-medium text-dark">{t.order.receipt}</p>
                <p className="mt-0.5 font-body text-xs text-dark/50">
                  {t.admin.orderDetails.clickToViewReceipt}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {receiptModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t.order.receipt}
          className="fixed inset-0 z-[200] flex items-start justify-center overflow-y-auto bg-dark/60 p-4 backdrop-blur-sm sm:items-center sm:p-6"
          onClick={(e) => {
            if (e.target === e.currentTarget) setReceiptModalOpen(false)
          }}
        >
          <div className="relative my-auto w-full max-w-md">
            <div className="mb-3 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => void handleDownloadReceipt()}
                disabled={downloading}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-[8px] bg-amber px-4 py-2 font-body text-xs font-semibold text-dark"
              >
                <Download size={16} />
                <span>{downloading ? t.order.downloading : t.admin.orderDetails.downloadReceipt}</span>
              </button>
              <button
                type="button"
                onClick={() => setReceiptModalOpen(false)}
                aria-label={t.admin.orderDetails.close}
                className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-white text-dark"
              >
                <X size={20} />
              </button>
            </div>
            <Receipt ref={exportReceiptRef} data={receiptData} />
          </div>
        </div>
      )}

      {/* Offscreen 420px receipt when modal is closed */}
      {!receiptModalOpen && (
        <div
          style={{ position: 'fixed', left: '-9999px', top: 0, width: '420px', pointerEvents: 'none' }}
          aria-hidden="true"
        >
          <Receipt ref={exportReceiptRef} data={receiptData} />
        </div>
      )}

      <ConfirmModal
        open={confirmAction === 'decline_payment'}
        title={t.admin.orderDetails.declineConfirmTitle}
        message={t.admin.orderDetails.declineConfirmText}
        confirmLabel={t.admin.orderDetails.confirmAction}
        cancelLabel={t.admin.dashboard.cancel}
        destructive
        busy={saving}
        onCancel={() => setConfirmAction(null)}
        onConfirm={() => void applyPatch({ payment_status: 'declined' })}
      />

      <ConfirmModal
        open={confirmAction === 'cancel_order'}
        title={t.admin.orderDetails.cancelConfirmTitle}
        message={t.admin.orderDetails.cancelConfirmText}
        confirmLabel={t.admin.orderDetails.confirmAction}
        cancelLabel={t.admin.dashboard.cancel}
        destructive
        busy={saving}
        onCancel={() => setConfirmAction(null)}
        onConfirm={() => void applyPatch({ status: 'cancelled' })}
      />
    </>
  )
}
