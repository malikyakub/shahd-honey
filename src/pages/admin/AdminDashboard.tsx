import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertCircle,
  ArrowRight,
  Banknote,
  CheckCircle2,
  Clock,
  Eye,
  Loader2,
  RefreshCw,
  ShoppingBag,
} from 'lucide-react'
import {
  fetchAdminOrders,
  normalizeAdminAddress,
  type AdminOrderRow,
} from '../../lib/adminApi'
import { formatDateTime, money } from '../../lib/format'
import { useLang } from '../../i18n/useLang'
import { PaymentStatusBadge, StatusBadge } from '../../components/admin/StatusBadge'
import { ExpandableAddress } from '../../components/admin/ExpandableAddress'

export function AdminDashboard() {
  const { t } = useLang()
  const [orders, setOrders] = useState<AdminOrderRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const mountedRef = useRef(true)

  const load = async () => {
    setLoading(true)
    setError(false)
    try {
      const data = await fetchAdminOrders()
      if (!mountedRef.current) return
      setOrders(data)
    } catch (err) {
      console.error('fetchAdminOrders failed:', err)
      if (mountedRef.current) setError(true)
    } finally {
      if (mountedRef.current) setLoading(false)
    }
  }

  useEffect(() => {
    mountedRef.current = true
    fetchAdminOrders()
      .then((data) => {
        if (!mountedRef.current) return
        setOrders(data)
        setError(false)
      })
      .catch((err: unknown) => {
        console.error('fetchAdminOrders failed:', err)
        if (mountedRef.current) setError(true)
      })
      .finally(() => {
        if (mountedRef.current) setLoading(false)
      })
    return () => {
      mountedRef.current = false
    }
  }, [])

  // Revenue counts PAID orders only
  const totalOrders = orders.length
  const paidRevenue = orders
    .filter((o) => o.payment_status === 'paid')
    .reduce((sum, o) => sum + (Number(o.total) || 0), 0)
  const pendingCount = orders.filter((o) => o.status === 'pending').length
  const deliveredCount = orders.filter((o) => o.status === 'delivered').length
  const recentOrders = orders.slice(0, 5)

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-3xl font-medium text-dark sm:text-4xl">
            {t.admin.dashboard.title}
          </h1>
          <p className="font-body text-xs text-dark/60 mt-1">{t.admin.dashboard.subtitle}</p>
        </div>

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

      {error && (
        <p role="alert" className="flex items-center gap-2 rounded-[8px] border border-red-800/30 bg-red-50 px-4 py-3 font-body text-xs text-red-900">
          <AlertCircle size={16} className="shrink-0" />
          <span>{t.admin.dashboard.loadError}</span>
        </p>
      )}

      {/* STAT CARDS */}
      <div className="grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-[8px] bg-white/70 p-4 sm:p-5 shadow-soft ring-1 ring-dark/5">
          <div className="flex items-center justify-between text-dark/60">
            <span className="eyebrow text-dark/60">{t.admin.dashboard.totalOrders}</span>
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] bg-pale-amber/60 text-dark">
              <ShoppingBag size={18} strokeWidth={1.75} />
            </span>
          </div>
          <p className="mt-3 font-heading text-2xl sm:text-3xl md:text-4xl font-semibold text-dark tabular-nums">
            {totalOrders}
          </p>
        </div>

        <div className="rounded-[8px] bg-white/70 p-4 sm:p-5 shadow-soft ring-1 ring-dark/5">
          <div className="flex items-center justify-between text-dark/60">
            <span className="eyebrow text-dark/60">{t.admin.dashboard.totalRevenue}</span>
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] bg-pale-amber/60 text-amber-deep">
              <Banknote size={18} strokeWidth={1.75} />
            </span>
          </div>
          <p className="mt-3 font-heading text-2xl sm:text-3xl md:text-4xl font-semibold text-dark tabular-nums">
            {money(paidRevenue)}
          </p>
        </div>

        <div className="rounded-[8px] bg-white/70 p-4 sm:p-5 shadow-soft ring-1 ring-dark/5">
          <div className="flex items-center justify-between text-dark/60">
            <span className="eyebrow text-amber-deep">{t.admin.dashboard.pendingOrders}</span>
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] bg-amber/25 text-amber-deep">
              <Clock size={18} strokeWidth={1.75} />
            </span>
          </div>
          <p className="mt-3 font-heading text-2xl sm:text-3xl md:text-4xl font-semibold text-dark tabular-nums">
            {pendingCount}
          </p>
        </div>

        <div className="rounded-[8px] bg-white/70 p-4 sm:p-5 shadow-soft ring-1 ring-dark/5">
          <div className="flex items-center justify-between text-dark/60">
            <span className="eyebrow text-emerald-900">{t.admin.dashboard.deliveredOrders}</span>
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] bg-emerald-100 text-emerald-900">
              <CheckCircle2 size={18} strokeWidth={1.75} />
            </span>
          </div>
          <p className="mt-3 font-heading text-2xl sm:text-3xl md:text-4xl font-semibold text-dark tabular-nums">
            {deliveredCount}
          </p>
        </div>
      </div>

      {/* 5 RECENT ORDERS */}
      <div className="rounded-[8px] bg-white/70 shadow-soft ring-1 ring-dark/5 overflow-hidden">
        <div className="flex items-center justify-between border-b border-dark/10 p-4 sm:p-5">
          <div>
            <h2 className="font-heading text-xl font-medium text-dark sm:text-2xl">
              {t.admin.dashboard.recentOrders}
            </h2>
            <p className="font-body text-xs text-dark/55 mt-0.5">
              {orders.length > 0
                ? t.admin.orders.showingCount(recentOrders.length, orders.length)
                : t.admin.dashboard.noOrders}
            </p>
          </div>

          {orders.length > 0 && (
            <Link
              to="/admin/orders"
              className="inline-flex min-h-[44px] items-center gap-2 font-body text-xs font-semibold uppercase tracking-[0.14em] text-amber-deep hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-amber rounded-[8px] px-2"
            >
              <span>{t.admin.dashboard.viewAllOrders}</span>
              <ArrowRight size={18} strokeWidth={1.75} />
            </Link>
          )}
        </div>

        {loading && orders.length === 0 ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 size={24} className="animate-spin text-amber-deep" />
          </div>
        ) : recentOrders.length === 0 ? (
          <div className="py-12 text-center px-4">
            <ShoppingBag size={32} className="mx-auto text-dark/30" />
            <p className="mt-3 font-body text-sm text-dark/60">{t.admin.dashboard.noOrders}</p>
          </div>
        ) : (
          <>
            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-left font-body text-xs">
                <thead className="border-b border-dark/10 bg-pale-amber/20 text-dark/70 uppercase tracking-wider text-[0.68rem]">
                  <tr>
                    <th className="w-px whitespace-nowrap py-3 px-3">{t.admin.orders.orderNo}</th>
                    <th className="w-px whitespace-nowrap py-3 px-3">{t.admin.orders.date}</th>
                    <th className="py-3 px-3 whitespace-nowrap">{t.admin.orders.customer}</th>
                    <th className="py-3 px-3">{t.admin.orders.district}</th>
                    <th className="w-px whitespace-nowrap py-3 px-3 text-right">{t.admin.orders.total}</th>
                    <th className="w-px whitespace-nowrap py-3 px-3">{t.admin.orders.payment}</th>
                    <th className="w-px whitespace-nowrap py-3 px-3">{t.admin.orders.status}</th>
                    <th className="w-px whitespace-nowrap py-3 px-3 text-right">{t.admin.orders.actions}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-dark/5">
                  {recentOrders.map((order) => {
                    const addr = normalizeAdminAddress(order.address)
                    const fullAddr = [addr.district, addr.xaafad, addr.landmark].filter(Boolean).join(', ')
                    return (
                      <tr key={order.id} className="transition hover:bg-white/90">
                        <td className="w-px py-3 px-3 font-semibold text-dark whitespace-nowrap">
                          <Link to={`/admin/orders/${order.id}`} className="hover:text-amber-deep">
                            {order.order_no || order.id}
                          </Link>
                        </td>
                        <td className="w-px py-3 px-3 text-dark/70 whitespace-nowrap">
                          {formatDateTime(order.created_at)}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <div className="font-medium text-dark whitespace-nowrap">{order.name}</div>
                          <div className="text-[0.68rem] text-dark/50 whitespace-nowrap">{order.phone}</div>
                        </td>
                        <td className="py-3 px-3 min-w-[10rem]">
                          <ExpandableAddress address={fullAddr} />
                        </td>
                        <td className="w-px py-3 px-3 font-semibold text-dark text-right whitespace-nowrap">
                          {money(Number(order.total))}
                        </td>
                        <td className="w-px py-3 px-3 whitespace-nowrap">
                          <PaymentStatusBadge status={order.payment_status} />
                        </td>
                        <td className="w-px py-3 px-3 whitespace-nowrap">
                          <StatusBadge status={order.status} />
                        </td>
                        <td className="w-px py-3 px-3 text-right whitespace-nowrap">
                          <Link
                            to={`/admin/orders/${order.id}`}
                            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[8px] border border-dark/20 bg-cream/50 px-3 py-1.5 text-xs font-semibold text-dark hover:border-dark hover:bg-pale-amber/60 transition whitespace-nowrap"
                          >
                            <Eye size={15} strokeWidth={1.75} />
                            <span>{t.admin.orders.view}</span>
                          </Link>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            <div className="lg:hidden divide-y divide-dark/10">
              {recentOrders.map((order) => {
                const addr = normalizeAdminAddress(order.address)
                return (
                  <div key={order.id} className="p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Link
                        to={`/admin/orders/${order.id}`}
                        className="font-semibold text-dark text-xs hover:text-amber-deep"
                      >
                        {order.order_no || order.id}
                      </Link>
                      <div className="flex flex-wrap gap-1.5">
                        <PaymentStatusBadge status={order.payment_status} />
                        <StatusBadge status={order.status} />
                      </div>
                    </div>
                    <div className="flex items-baseline justify-between text-xs gap-2">
                      <div className="min-w-0">
                        <p className="font-medium text-dark truncate">{order.name}</p>
                        <p className="text-dark/50 text-[0.7rem]">
                          {addr.district} · {order.phone}
                        </p>
                      </div>
                      <p className="font-semibold text-dark text-base shrink-0">
                        {money(Number(order.total))}
                      </p>
                    </div>
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[0.68rem] text-dark/50">
                        {formatDateTime(order.created_at)}
                      </span>
                      <Link
                        to={`/admin/orders/${order.id}`}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-[8px] border border-dark/20 bg-cream/70 px-4 py-2 text-xs font-semibold text-dark hover:bg-pale-amber/60 transition"
                      >
                        <Eye size={16} strokeWidth={1.75} />
                        <span>{t.admin.orders.view}</span>
                      </Link>
                    </div>
                  </div>
                )
              })}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
