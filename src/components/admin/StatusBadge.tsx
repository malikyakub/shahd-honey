import type { OrderStatus, PaymentStatus } from '../../lib/adminApi'
import { useLang } from '../../i18n/useLang'

export function StatusBadge({ status, className = '' }: { status: OrderStatus; className?: string }) {
  const { t } = useLang()
  const label = t.admin.status[status] ?? status

  let style = 'bg-dark/10 text-dark border border-dark/20'
  switch (status) {
    case 'pending':
      style = 'bg-amber text-dark font-bold shadow-sm'
      break
    case 'confirmed':
      style = 'bg-sky-100 text-sky-950 border border-sky-300 font-semibold'
      break
    case 'out_for_delivery':
      style = 'bg-purple-100 text-purple-950 border border-purple-300 font-semibold'
      break
    case 'delivered':
      style = 'bg-emerald-100 text-emerald-950 border border-emerald-300 font-semibold'
      break
    case 'cancelled':
      style = 'bg-rose-100 text-rose-900 border border-rose-300 font-semibold'
      break
  }

  return (
    <span
      className={`inline-flex items-center rounded-sm px-space-2 py-[2px] font-body text-[0.68rem] uppercase tracking-[0.12em] whitespace-nowrap ${style} ${className}`}
    >
      {label}
    </span>
  )
}

export function PaymentStatusBadge({
  status,
  paymentMethod,
  className = '',
}: {
  status: PaymentStatus | string
  paymentMethod?: string | null
  className?: string
}) {
  const { t } = useLang()

  if (paymentMethod === 'reward') {
    return (
      <span
        className={`inline-flex items-center rounded-sm bg-amber px-space-2 py-[2px] font-body text-[0.65rem] font-bold uppercase tracking-[0.1em] text-dark whitespace-nowrap ${className}`}
      >
        {t.stampCard.freeGiftBadge}
      </span>
    )
  }

  const label = t.paymentStatus[status] ?? status

  let style = 'bg-pale-amber text-dark border border-dark/15 font-semibold'
  if (status === 'paid' || status === 'confirmed' || status === 'approved') {
    style = 'bg-emerald-100 text-emerald-950 border border-emerald-300 font-semibold'
  } else if (status === 'declined' || status === 'rejected') {
    style = 'bg-rose-100 text-rose-900 border border-rose-300 font-semibold'
  } else if (status === 'awaiting_payment') {
    style = 'bg-amber/25 text-amber-deep border border-amber/50 font-semibold'
  }

  return (
    <span
      className={`inline-flex items-center rounded-sm px-space-2 py-[2px] font-body text-[0.65rem] uppercase tracking-[0.1em] whitespace-nowrap ${style} ${className}`}
    >
      {label}
    </span>
  )
}
