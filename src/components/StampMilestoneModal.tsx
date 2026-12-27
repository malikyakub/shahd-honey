import { useEffect, useState } from 'react'
import { useLang } from '../i18n/useLang'
import { StampCardVisual } from './StampCardVisual'

interface StampMilestoneModalProps {
  open: boolean
  deliveredMl: number
  pendingMl: number
  rewardsAvailable: number
  /** Index (0..9) of the newly earned stamp to drop in */
  dropSlotIndex: number
  onClose: () => void
}

/** Computes a scale factor so the 2x5 card + Close link fit short screens without scrolling. */
function computeScale(viewportHeight: number): number {
  // Base height of the 216px-wide 2x5 card (~550px) + Close link (~54px) + vertical padding (~36px)
  const needed = 640
  const available = Math.max(280, viewportHeight)
  return Math.min(1, Number((available / needed).toFixed(3)))
}

export function StampMilestoneModal({
  open,
  deliveredMl,
  pendingMl,
  rewardsAvailable,
  dropSlotIndex,
  onClose,
}: StampMilestoneModalProps) {
  const { t } = useLang()
  const [scale, setScale] = useState(() =>
    typeof window !== 'undefined' ? computeScale(window.innerHeight) : 1,
  )

  useEffect(() => {
    if (!open) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    const onResize = () => setScale(computeScale(window.innerHeight))
    onResize()
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('resize', onResize)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('resize', onResize)
    }
  }, [open, onClose])

  if (!open) return null

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.stampCard.cardEyebrow}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
      className="fixed inset-0 z-[220] flex items-center justify-center overflow-hidden bg-dark/75 p-4 backdrop-blur-sm"
    >
      <div
        className="flex flex-col items-center gap-2.5"
        style={scale < 1 ? { transform: `scale(${scale})`, transformOrigin: 'center center' } : undefined}
      >
        <div className="w-[216px]">
          <StampCardVisual
            deliveredMl={deliveredMl}
            pendingMl={pendingMl}
            rewardsAvailable={rewardsAvailable}
            dropSlotIndex={dropSlotIndex}
            forceTall
            className="w-full"
          />
        </div>

        <button
          type="button"
          onClick={onClose}
          className="inline-flex min-h-[44px] items-center justify-center px-4 font-body text-xs font-semibold uppercase tracking-[0.14em] text-cream/85 underline underline-offset-4 transition hover:text-amber focus:outline-none focus-visible:ring-2 focus-visible:ring-amber rounded"
        >
          {t.payment.close}
        </button>
      </div>
    </div>
  )
}
