import { useState } from 'react'
import { CheckCircle2, PhoneCall, Smartphone } from 'lucide-react'
import {
  formatUssdCode,
  formatUssdTelHref,
  PAYMENT_METHODS,
  wholeDollars,
  type MobilePaymentMethod,
} from '../data/payment'
import { useLang } from '../i18n/useLang'
import { money } from '../lib/format'

interface UssdPaymentCardProps {
  method: MobilePaymentMethod
  amountUSD: number
  orderNo?: string
  /** Called ONLY to navigate to /order/:id?t=token; never changes payment_status. */
  onPaid: () => void
}

function isAndroidDevice(): boolean {
  if (typeof navigator === 'undefined') return false
  return /android/i.test(navigator.userAgent)
}

export function UssdPaymentCard({ method, amountUSD, orderNo, onPaid }: UssdPaymentCardProps) {
  const { t } = useLang()
  const [android] = useState(isAndroidDevice)
  const [copied, setCopied] = useState(false)
  const [readyForPaid, setReadyForPaid] = useState(false)

  const cfg = PAYMENT_METHODS[method]
  const dollars = wholeDollars(amountUSD)
  const ussd = formatUssdCode(method, dollars)
  const telHref = formatUssdTelHref(method, dollars)

  const handleCopy = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(ussd)
      } else {
        const el = document.createElement('textarea')
        el.value = ussd
        el.style.position = 'fixed'
        el.style.opacity = '0'
        document.body.appendChild(el)
        el.select()
        document.execCommand('copy')
        el.remove()
      }
      setCopied(true)
      setReadyForPaid(true)
      window.setTimeout(() => setCopied(false), 2200)
    } catch {
      /* Even if clipboard API is denied, let user continue after tapping */
      setReadyForPaid(true)
    }
  }

  return (
    <div className="overflow-hidden rounded-lg bg-dark p-5 text-cream shadow-lift ring-1 ring-amber/30 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="eyebrow text-amber">{t.payment.payWith(cfg.label)}</p>
          {orderNo && (
            <p className="mt-1 font-body text-xs font-semibold text-cream/85">{orderNo}</p>
          )}
          <p className="mt-1 font-body text-xs text-cream/70">{t.payment.awaitingNote}</p>
        </div>
        <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber/15 text-amber">
          <Smartphone size={18} strokeWidth={1.75} />
        </span>
      </div>

      <div className="mt-4 flex flex-wrap items-baseline justify-between gap-2 border-y border-cream/10 py-3 font-body text-sm">
        <div>
          <span className="block text-[0.68rem] uppercase tracking-[0.14em] text-cream/55">
            {t.payment.recipientNumber}
          </span>
          <span className="font-semibold tracking-wider text-cream">{cfg.displayNumber}</span>
        </div>
        <div className="text-right">
          <span className="block text-[0.68rem] uppercase tracking-[0.14em] text-cream/55">
            {t.payment.amountToSend}
          </span>
          <span className="font-heading text-2xl font-semibold text-amber">{money(dollars)}</span>
        </div>
      </div>

      {android ? (
        <>
          {/* Android: Display USSD + primary "Pay now" dialer button, then reveal "I've paid" */}
          <div className="mt-4 rounded-lg border border-amber/30 bg-cream/10 px-4 py-3 text-center">
            <code className="break-all font-mono text-lg font-bold tracking-wider text-cream">
              {ussd}
            </code>
          </div>

          <a
            href={telHref}
            onClick={() => setReadyForPaid(true)}
            className="btn-amber mt-3 w-full min-h-[48px]"
          >
            <PhoneCall size={17} strokeWidth={2} />
            <span>{t.payment.payNow}</span>
          </a>
        </>
      ) : (
        <>
          {/* iOS & desktop: Tap USSD box itself to copy (no Copy pill), brief "Copied" text, then "I've paid" */}
          <button
            type="button"
            onClick={() => void handleCopy()}
            aria-label={t.payment.copyCode}
            className="mt-4 flex min-h-[56px] w-full flex-col items-center justify-center rounded-lg border border-amber/40 bg-cream/10 px-4 py-3.5 text-center transition hover:bg-cream/15 active:scale-[0.99] focus:outline-none focus-visible:ring-2 focus-visible:ring-amber"
          >
            <code className="break-all font-mono text-lg font-bold tracking-wider text-cream">
              {ussd}
            </code>
            <span
              aria-live="polite"
              className={`mt-1 font-body text-[0.7rem] font-medium transition-opacity ${
                copied ? 'text-amber opacity-100' : 'text-cream/55 opacity-90'
              }`}
            >
              {copied ? t.payment.copied : t.payment.tapToCopy}
            </span>
          </button>
        </>
      )}

      {/* "I've paid" button — ONLY navigates to /order/:id?t=token; never changes payment_status */}
      {readyForPaid && (
        <button
          type="button"
          onClick={onPaid}
          className="mt-3 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded border border-amber bg-transparent px-4 py-3 font-body text-sm font-semibold uppercase tracking-[0.12em] text-amber transition hover:bg-amber hover:text-dark focus:outline-none focus-visible:ring-2 focus-visible:ring-amber"
        >
          <CheckCircle2 size={17} strokeWidth={2} />
          <span>{t.payment.ivePaid}</span>
        </button>
      )}
    </div>
  )
}
