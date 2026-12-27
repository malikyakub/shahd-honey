import type { MogadishuAddress } from './orderApi'
import { requireSupabase } from './supabase'

export interface StampCardResult {
  delivered_ml: number
  pending_ml: number
  rewards_available: number
  rewards_claimed: number
}

export interface ClaimRewardResult {
  order_id: string
  order_no: string
  lookup_token: string
}

export type ClaimRewardErrorCode =
  | 'no_reward_available'
  | 'invalid_address'
  | 'out_of_stock_gift_box'
  | 'unknown'

export function parseClaimRewardError(err: unknown): ClaimRewardErrorCode {
  const raw =
    typeof err === 'string'
      ? err
      : err && typeof err === 'object' && 'message' in err && typeof err.message === 'string'
        ? err.message
        : ''
  const lower = raw.toLowerCase()
  if (lower.includes('no_reward_available')) return 'no_reward_available'
  if (lower.includes('invalid_address')) return 'invalid_address'
  if (lower.includes('out_of_stock:gift-box') || lower.includes('out_of_stock')) {
    return 'out_of_stock_gift_box'
  }
  return 'unknown'
}

function unwrapSingle<T>(data: T | T[] | null): T | null {
  if (data === null || data === undefined) return null
  return Array.isArray(data) ? (data[0] ?? null) : data
}

function toInt(val: unknown): number {
  const n = Number(val)
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0
}

/**
 * Fetches stamp card progress for the currently authenticated customer.
 * Takes no arguments (uses auth.uid() server-side).
 */
export async function getStampCardRpc(): Promise<StampCardResult> {
  const client = requireSupabase()
  const { data, error } = await client.rpc('get_stamp_card')

  if (error) throw error

  const row = unwrapSingle(data as Record<string, unknown> | Record<string, unknown>[] | null)
  return {
    delivered_ml: toInt(row?.delivered_ml),
    pending_ml: toInt(row?.pending_ml),
    rewards_available: toInt(row?.rewards_available),
    rewards_claimed: toInt(row?.rewards_claimed),
  }
}

/**
 * Claims an available free Gift Box reward for the signed-in customer.
 * Calls claim_reward(p_address) -> { order_id, order_no, lookup_token }.
 */
export async function claimRewardRpc(address: MogadishuAddress): Promise<ClaimRewardResult> {
  const client = requireSupabase()
  const { data, error } = await client.rpc('claim_reward', {
    p_address: {
      district: address.district.trim(),
      xaafad: address.xaafad.trim(),
      landmark: address.landmark.trim(),
    },
  })

  if (error) throw error

  const row = unwrapSingle(data as Record<string, unknown> | Record<string, unknown>[] | null)
  if (!row || typeof row.order_id !== 'string' || typeof row.lookup_token !== 'string') {
    throw new Error('Invalid response from claim_reward')
  }

  return {
    order_id: row.order_id,
    order_no: typeof row.order_no === 'string' && row.order_no ? row.order_no : row.order_id,
    lookup_token: row.lookup_token,
  }
}
