/**
 * Somalia phone helpers for fixed "+252" input UX.
 * Silently accepts only 9-digit numbers starting with 61, 62, or 77.
 */

export const SOMALIA_COUNTRY_CODE = '+252'
const ALLOWED_PREFIXES = ['61', '62', '77'] as const
const LOCAL_LENGTH = 9

/**
 * Extracts up to 9 local digits from user input/paste.
 * Strips non-digits and leading "+252" / "252" or leading "0".
 */
export function normalizeLocalPhoneDigits(raw: string): string {
  const trimmed = raw.trim()
  let digits = trimmed.replace(/\D/g, '')
  if (digits.startsWith('00252')) digits = digits.slice(5)
  else if (trimmed.startsWith('+252') && digits.startsWith('252')) digits = digits.slice(3)
  else if (digits.startsWith('252') && digits.length > LOCAL_LENGTH) digits = digits.slice(3)
  while (digits.startsWith('0')) digits = digits.slice(1)
  return digits.slice(0, LOCAL_LENGTH)
}

/**
 * Formats local digits as "612 34 56 78" (3-2-2-2 grouping) while typing.
 */
export function formatLocalPhoneDisplay(raw: string): string {
  const d = normalizeLocalPhoneDigits(raw)
  const parts = [d.slice(0, 3), d.slice(3, 5), d.slice(5, 7), d.slice(7, 9)].filter(Boolean)
  return parts.join(' ')
}

/**
 * Silent validation: returns true iff input is exactly 9 digits
 * starting with an allowed prefix (61, 62, or 77).
 * UI should only show a generic "check your number" error when false.
 */
export function isValidSomaliaPhone(raw: string): boolean {
  const d = normalizeLocalPhoneDigits(raw)
  if (d.length !== LOCAL_LENGTH) return false
  return ALLOWED_PREFIXES.some((prefix) => d.startsWith(prefix))
}

/**
 * Converts local or full input to canonical E.164 storage format: "+252XXXXXXXXX".
 * Returns null if the phone number is invalid.
 */
export function toE164SomaliaPhone(raw: string): string | null {
  if (!isValidSomaliaPhone(raw)) return null
  return `${SOMALIA_COUNTRY_CODE}${normalizeLocalPhoneDigits(raw)}`
}

/** Builds a tel: link from a stored "+252XXXXXXXXX" or local number. */
export function phoneTelHref(phone: string): string {
  const d = normalizeLocalPhoneDigits(phone)
  return d ? `tel:${SOMALIA_COUNTRY_CODE}${d}` : ''
}

/** Builds a wa.me link from a stored "+252XXXXXXXXX" or local number. */
export function phoneWhatsAppHref(phone: string, message?: string): string {
  const digits = `252${normalizeLocalPhoneDigits(phone)}`
  return message ? `https://wa.me/${digits}?text=${encodeURIComponent(message)}` : `https://wa.me/${digits}`
}

/**
 * Converts a valid Somalia phone number to its synthetic Supabase Auth email:
 * "252XXXXXXXXX@phone.shahd.app". Returns null if invalid.
 */
export function phoneToAuthEmail(raw: string): string | null {
  if (!isValidSomaliaPhone(raw)) return null
  return `252${normalizeLocalPhoneDigits(raw)}@phone.shahd.app`
}
