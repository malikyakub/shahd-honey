import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertCircle, ArrowUpDown, Eye, Filter, Loader2, Search } from 'lucide-react'
import {
  fetchAdminOrders,
  normalizeAdminAddress,
  ORDER_STATUSES,
  type AdminOrderRow,
  type OrderStatus,
} from '../../lib/adminApi'
import { formatDateTime, money } from '../../lib/format'
import { useLang } from '../../i18n/useLang'
import { PaymentStatusBadge, StatusBadge } from '../../components/admin/StatusBadge'
import { ExpandableAddress } from '../../components/admin/ExpandableAddress'

export function AdminOrders() {
  const { t } = useLang()
  const [orders, setOrders] = useState<AdminOrderRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all')
  const mountedRef = useRef(true)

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

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase()
    return orders.filter((o) => {
      if (statusFilter !== 'all' && o.status !== statusFilter) return false
      if (q) {
        const addr = normalizeAdminAddress(o.address)
        const orderNo = (o.order_no || o.id).toLowerCase()
        if (
          !orderNo.includes(q) &&
          !o.name.toLowerCase().includes(q) &&
          !o.phone.toLowerCase().includes(q) &&
          !addr.district.toLowerCase().includes(q)
        ) {
          return false
        }
      }
      return true
    })
  }, [orders, search, statusFilter])

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="font-heading text-3xl font-medium text-dark sm:text-4xl">
          {t.admin.orders.title}
        </h1>
        <p className="font-body text-xs text-dark/60 mt-1">{t.admin.orders.subtitle}</p>
      </div>

      {error && (
        <p role="alert" className="flex items-center gap-2 rounded-[8px] border border-red-800/30 bg-red-50 px-4 py-3 font-body text-xs text-red-900">
          <AlertCircle size={16} className="shrink-0" />
          <span>{t.admin.orders.loadError}</span>
        </p>
      )}

      {/* Search & Filter Bar */}
      <div className="flex flex-col gap-3">
        <div className="relative w-full max-w-md">
          <Search
            size={18}
            strokeWidth={1.75}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-dark/40"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.admin.orders.searchPlaceholder}
            className="h-11 w-full rounded-[8px] border border-dark/15 bg-white/80 py-2.5 pl-10 pr-4 font-body text-base text-dark placeholder:text-dark/40 transition focus:border-amber focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber/60"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setStatusFilter('all')}
            className={`min-h-[44px] flex shrink-0 items-center whitespace-nowrap rounded-full px-4 py-2 font-body text-xs font-semibold uppercase tracking-wider transition ${
              statusFilter === 'all'
                ? 'bg-amber text-dark font-bold shadow-sm'
                : 'bg-white/70 text-dark/70 hover:bg-pale-amber/60 hover:text-dark border border-dark/15'
            }`}
          >
            <span>{t.admin.orders.allStatuses}</span>
            <span
              className={`ml-2 inline-flex h-5 min-w-[1.25rem] items-center justify-center rounded-full px-1 text-[0.65rem] ${
                statusFilter === 'all' ? 'bg-dark text-cream' : 'bg-dark/10 text-dark'
              }`}
            >
              {orders.length}
            </span>
          </button>

          {ORDER_STATUSES.map((status) => {
            const count = orders.filter((o) => o.status === status).length
            const active = statusFilter === status
            return (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`min-h-[44px] flex shrink-0 items-center whitespace-nowrap rounded-full px-4 py-2 font-body text-xs font-semibold uppercase tracking-wider transition ${
                  active
                    ? 'bg-amber text-dark font-bold shadow-sm'
                    : 'bg-white/70 text-dark/70 hover:bg-pale-amber/60 hover:text-dark border border-dark/15'
                }`}
              >
                <span>{t.admin.status[status]}</span>
                <span
                  className={`ml-2 inline-flex h-5 min-w-[1.25rem] items-center justify-center rounded-full px-1 text-[0.65rem] ${
                    active ? 'bg-dark text-cream' : 'bg-dark/10 text-dark'
                  }`}
                >
                  {count}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Orders Container */}
      <div className="rounded-[8px] bg-white/70 shadow-soft ring-1 ring-dark/5 overflow-hidden">
        <div className="border-b border-dark/10 px-4 py-3 text-xs text-dark/60 font-body flex items-center justify-between gap-2">
          <span>{t.admin.orders.showingCount(filteredOrders.length, orders.length)}</span>
          <span className="flex items-center gap-1.5 text-[0.7rem] text-dark/45 font-medium">
            <ArrowUpDown size={14} strokeWidth={1.75} /> {t.admin.orders.newestFirst}
          </span>
        </div>

        {loading && orders.length === 0 ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 size={24} className="animate-spin text-amber-deep" />
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="py-16 text-center px-4">
            <Filter size={28} strokeWidth={1.75} className="mx-auto text-dark/30" />
            <p className="mt-3 font-body text-sm text-dark/60">{t.admin.orders.noMatchingOrders}</p>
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
                    <th className="w-px whitespace-nowrap py-3 px-3">{t.admin.orders.phone}</th>
                    <th className="py-3 px-3">{t.admin.orders.district}</th>
                    <th className="w-px whitespace-nowrap py-3 px-3 text-right">{t.admin.orders.total}</th>
                    <th className="w-px whitespace-nowrap py-3 px-3">{t.admin.orders.payment}</th>
                    <th className="w-px whitespace-nowrap py-3 px-3">{t.admin.orders.status}</th>
                    <th className="w-px whitespace-nowrap py-3 px-3 text-right">{t.admin.orders.actions}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-dark/5">
                  {filteredOrders.map((order) => {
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
                        <td className="py-3 px-3 font-medium text-dark whitespace-nowrap">{order.name}</td>
                        <td className="w-px py-3 px-3 text-dark/70 whitespace-nowrap">{order.phone}</td>
                        <td className="py-3 px-3 min-w-[10rem]">
                          <ExpandableAddress address={fullAddr} />
                        </td>
                        <td className="w-px py-3 px-3 font-semibold text-dark text-right whitespace-nowrap">
                          {money(Number(order.total))}
                        </td>
                        <td className="w-px py-3 px-3 whitespace-nowrap">
                          <PaymentStatusBadge
                            status={order.payment_status}
                            paymentMethod={order.payment_method}
                          />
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
              {filteredOrders.map((order) => {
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
                        <PaymentStatusBadge
                          status={order.payment_status}
                          paymentMethod={order.payment_method}
                        />
                        <StatusBadge status={order.status} />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 xs:grid-cols-2 gap-2 text-xs">
                      <div className="min-w-0">
                        <p className="text-dark/50 text-[0.68rem] uppercase tracking-wider">
                          {t.admin.orders.customer}
                        </p>
                        <p className="font-medium text-dark break-words">{order.name}</p>
                        <p className="text-dark/60 text-[0.7rem]">{order.phone}</p>
                      </div>
                      <div className="min-w-0">
                        <p className="text-dark/50 text-[0.68rem] uppercase tracking-wider">
                          {t.admin.orders.district} & {t.admin.orders.payment}
                        </p>
                        <p className="font-medium text-dark break-words">{addr.district}</p>
                        <p className="text-dark/60 text-[0.7rem]">
                          {(t.checkout.methods as Record<string, string>)[order.payment_method] ??
                            order.payment_method}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between border-t border-dark/5 pt-2">
                      <div>
                        <span className="text-[0.68rem] text-dark/50 mr-2">
                          {formatDateTime(order.created_at)}
                        </span>
                        <span className="font-semibold text-dark text-base">
                          {money(Number(order.total))}
                        </span>
                      </div>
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
