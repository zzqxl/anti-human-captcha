import { between, REACTION_LIMIT_MS, REACTION_TIMEOUT_MS, TARGET_WAIT_MAX_MS, TARGET_WAIT_MIN_MS } from './rules'

export type Target = { wait: number; x: number; y: number }
export function randomTarget(): Target {
  return { wait: between(TARGET_WAIT_MIN_MS, TARGET_WAIT_MAX_MS), x: Math.random(), y: Math.random() }
}

type Stop = 'early' | 'miss' | 'timeout' | 'interrupted'
export type ReactionResult = {
  kind: 'reaction'
  ok: boolean
  reason: Stop | 'slow' | null
  ms: number | null
  target: Target
}

// A click at the limit counts. Display rounding must never decide a result.
export function judgeReaction(target: Target, elapsed: number | null, stop?: Stop): ReactionResult {
  const valid = elapsed !== null && Number.isFinite(elapsed) && elapsed >= 0
  const reason = stop ?? (!valid ? 'early' : elapsed >= REACTION_TIMEOUT_MS ? 'timeout' : elapsed > REACTION_LIMIT_MS ? 'slow' : null)
  const ms = valid && (reason === null || reason === 'slow') ? elapsed : null
  return { kind: 'reaction', ok: !reason, reason, ms, target }
}

export function visibleMs(ms: number) {
  // Avoid displaying 50.0 ms on the failing side of the boundary.
  return ms > REACTION_LIMIT_MS && ms < REACTION_LIMIT_MS + .1 ? REACTION_LIMIT_MS + .1 : Number(ms.toFixed(1))
}

