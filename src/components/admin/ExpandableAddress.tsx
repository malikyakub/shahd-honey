import { useState } from 'react'

/**
 * Truncates long addresses cleanly inside tables, revealing the full text
 * on hover (`title`) or tap/click (accessible button toggle).
 */
export function ExpandableAddress({ address }: { address: string }) {
  const [expanded, setExpanded] = useState(false)
  if (!address) return <span className="text-dark/40">—</span>

  return (
    <button
      type="button"
      title={address}
      aria-expanded={expanded}
      onClick={() => setExpanded((v) => !v)}
      className={`block w-full text-left font-body text-xs text-dark/80 transition hover:text-dark focus:outline-none focus-visible:ring-2 focus-visible:ring-amber rounded ${
        expanded ? 'whitespace-normal break-words' : 'max-w-[14rem] xl:max-w-[22rem] truncate'
      }`}
    >
      {address}
    </button>
  )
}
