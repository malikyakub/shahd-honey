import {
  formatLocalPhoneDisplay,
  normalizeLocalPhoneDigits,
  SOMALIA_COUNTRY_CODE,
} from '../lib/phone'

interface PhoneInputProps {
  id: string
  value: string
  onChange: (localDigits: string) => void
  placeholder?: string
  error?: string
  disabled?: boolean
}

/**
 * Fixed "+252" country-code box paired with a 9-digit Somalia phone input
 * displayed as "612 34 56 78".
 */
export function PhoneInput({
  id,
  value,
  onChange,
  placeholder = '612 34 56 78',
  error,
  disabled = false,
}: PhoneInputProps) {
  const displayValue = formatLocalPhoneDisplay(value)

  return (
    <div
      className={`flex min-h-[44px] w-full overflow-hidden rounded border bg-white/70 transition focus-within:border-dark/40 focus-within:ring-2 focus-within:ring-amber/60 ${
        error ? 'border-red-800/60 focus-within:border-red-800' : 'border-dark/15'
      } ${disabled ? 'opacity-60' : ''}`}
    >
      <span
        aria-hidden
        className="inline-flex shrink-0 select-none items-center border-r border-dark/15 bg-pale-amber/40 px-3.5 font-body text-base font-semibold text-dark"
      >
        {SOMALIA_COUNTRY_CODE}
      </span>
      <input
        id={id}
        type="tel"
        inputMode="numeric"
        autoComplete="tel-national"
        placeholder={placeholder}
        value={displayValue}
        disabled={disabled}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        onChange={(e) => onChange(normalizeLocalPhoneDigits(e.target.value))}
        className="min-h-[44px] w-full min-w-0 bg-transparent px-3.5 py-2.5 font-body text-base tracking-wide text-dark placeholder:text-dark/40 focus:outline-none"
      />
    </div>
  )
}
