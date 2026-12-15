export { REACTION_LIMIT_MS, MATH_LIMIT_MS, TARGET_WAIT_MIN_MS, TARGET_WAIT_MAX_MS } from '../../shared/protocol.mjs'
export const REACTION_TIMEOUT_MS = 12_000
export const MATH_DIGITS = 9
export const PRECISION_TOLERANCE_PX = 0
export const START_RADIUS = 18
export const SAMPLE_LIMIT = 8192

export const levels = ['reaction', 'math', 'precision'] as const
export type Level = typeof levels[number]
export type Mode = 'challenge' | 'practice'
export const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))
export const between = (min: number, max: number) => min + Math.floor(Math.random() * (max - min + 1))

