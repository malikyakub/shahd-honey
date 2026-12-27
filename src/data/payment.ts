/**
 * Single source of truth for mobile money payment numbers, USSD formats,
 * and Mogadishu delivery fee configuration.
 */

export type MobilePaymentMethod = 'evc' | 'edahab'

export interface PaymentMethodConfig {
  id: MobilePaymentMethod
  label: string
  /** Local 9-digit merchant/recipient number (no +252 prefix) */
  number: string
  /** Display-formatted number (e.g. "613 67 37 34") */
  displayNumber: string
  /** USSD template with NUMBER and AMOUNT placeholders */
  ussdTemplate: string
}

export const PAYMENT_METHODS: Record<MobilePaymentMethod, PaymentMethodConfig> = {
  evc: {
    id: 'evc',
    label: 'EVC Plus',
    number: '613673734',
    displayNumber: '613 67 37 34',
    ussdTemplate: '*712*NUMBER*AMOUNT#',
  },
  edahab: {
    id: 'edahab',
    label: 'eDahab',
    number: '622675734',
    displayNumber: '622 67 57 34',
    ussdTemplate: '*712*NUMBER*AMOUNT#',
  },
}

export const PAYMENT_METHOD_LIST: MobilePaymentMethod[] = ['evc', 'edahab']

/** Flat Mogadishu delivery fee in USD, paid directly to the driver (NOT included in order total). */
export const MOGADISHU_DRIVER_FEE_USD = 2

/** Rounds an amount to whole USD dollars for USSD payment codes. */
export function wholeDollars(amountUSD: number): number {
  return Math.max(0, Math.round(amountUSD))
}

/** Builds the display/copyable USSD string, e.g. "*712*613673734*24#". */
export function formatUssdCode(method: MobilePaymentMethod, amountUSD: number): string {
  const cfg = PAYMENT_METHODS[method]
  const amount = String(wholeDollars(amountUSD))
  return cfg.ussdTemplate.replace('NUMBER', cfg.number).replace('AMOUNT', amount)
}

/** Builds a tel: link with "#" encoded as "%23" for mobile dialers. */
export function formatUssdTelHref(method: MobilePaymentMethod, amountUSD: number): string {
  return `tel:${formatUssdCode(method, amountUSD).replace(/#/g, '%23')}`
}
