import { useId } from 'react'
import { useLang } from '../i18n/useLang'

interface StampCardVisualProps {
  deliveredMl: number
  pendingMl: number
  rewardsAvailable: number
  justClaimed?: boolean
  /** Slot index (0..9) to animate with the milestone drop-in animation */
  dropSlotIndex?: number | null
  /** Force the 2-column × 5-row tall layout at all breakpoints (used inside milestone modal) */
  forceTall?: boolean
  className?: string
}

const SLOTS = 10
const ML_PER_SLOT = 1000
const CARD_ML = SLOTS * ML_PER_SLOT

/** Exact Shahd logo wave mark extracted from public/favicon.svg */
function ShahdMark({ fill }: { fill: string }) {
  return (
    <g fill={fill}>
      <path d="M468.84,732.83l-1.41-1.56a7.84,7.84,0,0,0,.75.69C468.39,732.26,468.61,732.53,468.84,732.83Z" />
      <path d="M727.89,572.56C670.33,605.76,654,493,555.73,540.24c-.79-5.12-1.62-10.24-2.48-15.33,272.15-180-54.48-371.09-34.4-29-81.43,52.22-97.79-78.24-184.93-18.68-34.32,28.4-68.19,58.91-97.51,92.92,43.24-17.81,82.29-42.7,122.17-66.21,56-19.46,69.29,80.75,165.66,35.82q1.2,7.69,2.49,15.34c-272.15,180,54.5,371,34.4,28.93,81.45-52.17,97.79,78.2,184.93,18.71,34.3-28.43,68.16-58.9,97.53-92.93C802.86,527.05,765.05,549.25,727.89,572.56ZM524.42,659.79c-6.51,26-20.58,83.43-56.24,72.17.21.3.43.57.66.87l-1.41-1.56a7.84,7.84,0,0,0,.75.69c-28.49-44.85,21.83-96.27,62.47-128.42A316.16,316.16,0,0,1,524.42,659.79Zm31.14-239.58c38-154.43,126.24-37-6.23,56.25A316.16,316.16,0,0,1,555.56,420.21Z" />
      <path d="M749.3,486.91c-37.27,21.49-57.25-18.19-93.38-36.05l-23,36.67c43.41,11.43,68.86,74.41,134.54,29.59,34.29-28.43,68.16-58.89,97.53-92.93C824.26,441.4,786.46,463.6,749.3,486.91Z" />
      <path d="M312.53,563C278.24,591.46,244.37,621.92,215,656c40.74-17.21,78.54-39.41,115.7-62.72,37.27-21.49,57.25,18.2,93.38,36l23-36.67C403.66,581.19,378.21,518.21,312.53,563Z" />
    </g>
  )
}

/** Clockwise pie-slice SVG path starting at 12 o'clock. */
function sectorPath(fillFrac: number, cx = 50, cy = 50, r = 50): string {
  const f = Math.max(0, Math.min(1, fillFrac))
  if (f <= 0) return ''
  if (f >= 0.9999) {
    return `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx} ${cy + r} A ${r} ${r} 0 1 1 ${cx} ${cy - r} Z`
  }
  const a = f * 2 * Math.PI - Math.PI / 2
  const x = cx + r * Math.cos(a)
  const y = cy + r * Math.sin(a)
  const largeArc = f > 0.5 ? 1 : 0
  return `M ${cx} ${cy} L ${cx} ${cy - r} A ${r} ${r} 0 ${largeArc} 1 ${x.toFixed(2)} ${y.toFixed(2)} Z`
}

function StampCircle({
  index,
  fill,
  celebrate,
  isMilestoneDrop,
}: {
  index: number
  fill: number
  celebrate: boolean
  isMilestoneDrop: boolean
}) {
  const clipId = useId()
  const hasFill = fill > 0

  // Bold, full-contrast Shahd wave mark
  const logoTransform = 'translate(50 50) scale(0.118) translate(-540 -540)'

  const animClass = isMilestoneDrop
    ? 'animate-stamp-drop-in'
    : celebrate
      ? 'animate-gift-pop'
      : hasFill
        ? 'animate-honey-drop'
        : ''

  return (
    <div
      style={{
        animationDelay: isMilestoneDrop ? '120ms' : hasFill ? `${index * 60}ms` : undefined,
      }}
      className={`relative aspect-square w-full ${animClass}`}
    >
      <svg viewBox="0 0 100 100" className="h-full w-full overflow-visible" aria-hidden>
        <defs>
          {hasFill && (
            <clipPath id={clipId}>
              <path d={sectorPath(fill, 50, 50, 52)} />
            </clipPath>
          )}
        </defs>

        {/* Empty circle base with dashed border */}
        <circle
          cx="50"
          cy="50"
          r="46"
          fill="rgba(251, 243, 224, 0.05)"
          stroke="rgba(251, 243, 224, 0.34)"
          strokeWidth="2.5"
          strokeDasharray="6 5"
        />

        {/* Solid full-opacity sticker stamp (delivered_ml + pending_ml combined) */}
        {hasFill && (
          <g clipPath={`url(#${clipId})`}>
            <circle cx="50" cy="50" r="46" fill="#f9a11b" />
            <g transform={logoTransform}>
              <ShahdMark fill="#101010" />
            </g>
            <circle cx="50" cy="50" r="45.5" fill="none" stroke="#fbf3e0" strokeWidth="2.6" />
          </g>
        )}
      </svg>
    </div>
  )
}

/**
 * Floating stamp card:
 * - Shows delivered_ml + pending_ml as solid stamps immediately (no faded/clock badges).
 * - One line inside: "X of 10 litres to your gift box" (SO/EN).
 */
export function StampCardVisual({
  deliveredMl,
  pendingMl,
  rewardsAvailable,
  justClaimed = false,
  dropSlotIndex = null,
  forceTall = false,
  className = '',
}: StampCardVisualProps) {
  const { t } = useLang()

  const combinedMl = Math.max(0, deliveredMl + pendingMl)
  const hasFullReward = rewardsAvailable > 0
  const displayedMl = hasFullReward ? CARD_ML : Math.min(CARD_ML, combinedMl % CARD_ML === 0 && combinedMl >= CARD_ML ? CARD_ML : combinedMl % CARD_ML)

  const displayLitres = (displayedMl / 1000)
    .toFixed(displayedMl % 1000 === 0 ? 0 : 2)
    .replace(/\.?0+$/, '')
  const totalLitres = (combinedMl / 1000)
    .toFixed(combinedMl % 1000 === 0 ? 0 : 2)
    .replace(/\.?0+$/, '')
  const pendingLitres = (pendingMl / 1000)
    .toFixed(pendingMl % 1000 === 0 ? 0 : 2)
    .replace(/\.?0+$/, '')

  return (
    <div
      role="img"
      aria-label={t.stampCard.ariaProgress(totalLitres, pendingLitres)}
      className={`rounded-2xl bg-dark p-4 shadow-lift ring-1 ring-amber/35 sm:p-5 ${className}`}
    >
      <p className="mb-3 text-center font-body text-[0.72rem] font-semibold leading-snug text-cream/90">
        {t.stampCard.cardLine(displayLitres)}
      </p>

      <div className={`grid gap-3 ${forceTall ? 'grid-cols-2' : 'grid-cols-5 lg:grid-cols-2'}`}>
        {Array.from({ length: SLOTS }).map((_, idx) => {
          const slotStart = idx * ML_PER_SLOT
          const fill = Math.max(0, Math.min(1, (displayedMl - slotStart) / ML_PER_SLOT))
          return (
            <StampCircle
              key={idx}
              index={idx}
              fill={fill}
              celebrate={idx === SLOTS - 1 && (hasFullReward || justClaimed)}
              isMilestoneDrop={dropSlotIndex === idx}
            />
          )
        })}
      </div>
    </div>
  )
}
