import 'server-only'

import type { CosmeticRewardId } from './types'

/**
 * Rewarded advertising adapter contract.
 *
 * Rewarded ads are OPTIONAL and only exist when the configured provider and
 * platform genuinely support server-verified completion. SideQuest ships no
 * rewarded provider, so `getRewardedAdapter()` returns null and the rewarded
 * flow stays dormant. Requirements for any future adapter:
 *
 *   - the user explicitly opts in and sees the reward before playback;
 *   - rewards come from COSMETIC_REWARD_IDS only (never XP, streaks, core
 *     features or private data access);
 *   - completion is verified server-side with the provider (SSV callback or
 *     server-to-server verification token) before any reward is granted;
 *   - the core app stays fully usable without ever watching an ad.
 */

export interface RewardedProof {
  providerId: string
  /** Opaque token/callback payload issued by the provider after a valid view. */
  token: string
}

export interface RewardedVerification {
  valid: boolean
  rewardId?: CosmeticRewardId
  reason: string
}

export interface RewardedAdAdapter {
  id: string
  label: string
  isSupported(env: Record<string, string | undefined>): boolean
  verifyCompletion(
    proof: RewardedProof,
    env: Record<string, string | undefined>,
  ): Promise<RewardedVerification>
}

const REWARDED_ADAPTERS: RewardedAdAdapter[] = []

/**
 * Returns the active rewarded adapter, or null when none is configured.
 * Register a real adapter here after its credentials and server-side
 * verification are in place; until then this always returns null.
 */
export function getRewardedAdapter(
  env: Record<string, string | undefined> = process.env,
): RewardedAdAdapter | null {
  return REWARDED_ADAPTERS.find((adapter) => adapter.isSupported(env)) ?? null
}
