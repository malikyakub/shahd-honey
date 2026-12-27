import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertCircle, Gift, Loader2, RefreshCw } from 'lucide-react'
import { fetchAdminRewards, type RewardRow } from '../../lib/adminApi'
import { formatDateTime } from '../../lib/format'
import { useLang } from '../../i18n/useLang'

export function AdminRewards() {
  const { t } = useLang()
  const [rewards, setRewards] = useState<RewardRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const mountedRef = useRef(true)

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const list = await fetchAdminRewards()
      if (mountedRef.current) setRewards(list)
    } catch (err) {
      console.error('fetchAdminRewards failed:', err)
      if (mountedRef.current) setError(t.admin.rewards.loadError)
    } finally {
      if (mountedRef.current) setLoading(false)
    }
  }

  useEffect(() => {
    mountedRef.current = true
    setLoading(true)
    setError(null)
    fetchAdminRewards()
      .then((list) => {
        if (mountedRef.current) setRewards(list)
      })
      .catch((err: unknown) => {
        console.error('fetchAdminRewards failed:', err)
        if (mountedRef.current) setError(t.admin.rewards.loadError)
      })
      .finally(() => {
        if (mountedRef.current) setLoading(false)
      })
    return () => {
      mountedRef.current = false
    }
  }, [t.admin.rewards.loadError])

  const badgeStyle = (status: string) => {
    if (status === 'fulfilled') return 'bg-emerald-100 text-emerald-950 border border-emerald-300'
    if (status === 'rejected') return 'bg-rose-100 text-rose-900 border border-rose-300'
    return 'bg-amber/25 text-amber-deep border border-amber/50'
  }

  const statusText = (status: string) => {
    if (status === 'fulfilled') return t.admin.rewards.fulfilled
    if (status === 'rejected') return t.admin.rewards.rejected
    if (status === 'pending') return t.admin.rewards.pending
    return status
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-3xl font-medium text-dark sm:text-4xl">
            {t.admin.rewards.title}
          </h1>
          <p className="font-body text-xs text-dark/60 mt-1">{t.admin.rewards.subtitle}</p>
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

      <p className="font-body text-xs text-dark/65">{t.admin.rewards.readOnlyNote}</p>

      {error && (
        <p role="alert" className="flex items-center gap-2 rounded-[8px] border border-red-800/30 bg-red-50 px-4 py-3 font-body text-xs text-red-900">
          <AlertCircle size={16} className="shrink-0" />
          <span>{error}</span>
        </p>
      )}

      <div className="rounded-[8px] bg-white/75 shadow-soft ring-1 ring-dark/5 overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 size={24} className="animate-spin text-amber-deep" />
          </div>
        ) : rewards.length === 0 ? (
          <div className="py-12 text-center px-4">
            <Gift size={30} className="mx-auto text-dark/30" />
            <p className="mt-2 font-body text-sm text-dark/60">{t.admin.rewards.noRewards}</p>
          </div>
        ) : (
          <ul className="divide-y divide-dark/10">
            {rewards.map((reward) => {
              const customerName = reward.profile?.name ?? reward.customer_id
              const customerPhone = reward.profile?.phone ?? ''

              return (
                <li
                  key={reward.id}
                  className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-heading text-xl font-semibold text-dark">{customerName}</p>
                      <span
                        className={`rounded-sm px-2 py-[2px] font-body text-[0.65rem] font-semibold uppercase tracking-wider ${badgeStyle(
                          reward.status,
                        )}`}
                      >
                        {statusText(reward.status)}
                      </span>
                    </div>
                    <p className="mt-1 font-body text-xs text-dark/65">
                      {[customerPhone, reward.claimed_at ? formatDateTime(reward.claimed_at) : '']
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </div>

                  {reward.order_id && (
                    <Link
                      to={`/admin/orders/${reward.order_id}`}
                      className="inline-flex min-h-[44px] items-center rounded-[8px] border border-dark/15 bg-cream/60 px-4 font-body text-xs font-semibold uppercase tracking-wider text-dark transition hover:border-dark hover:bg-pale-amber/60"
                    >
                      {t.admin.orders.view}
                    </Link>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </div>
  )
}
