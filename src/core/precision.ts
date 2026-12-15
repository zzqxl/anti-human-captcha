import { boardFromShape, raster } from '../../shared/protocol.mjs'
export { raster }
import { between, clamp, PRECISION_TOLERANCE_PX, SAMPLE_LIMIT, START_RADIUS } from './rules'

export type Pixel = { x: number; y: number }
export type Sample = Pixel & { t: number }
export type Board = { width: number; height: number; a: Pixel; b: Pixel }
export type Break = 'interrupted' | 'outside' | 'overflow'
export type Trace = { board: Board; samples: Sample[]; stop?: Break }
type Failure = Break | 'invalid' | 'start' | 'end' | 'jump' | 'missing' | 'reverse' | 'deviation'

export type PrecisionResult = {
  kind: 'precision'
  ok: boolean
  reason: Failure | null
  trace: Trace
  peak: Pixel
  max: number
  mean: number
  ideal: Pixel[]
  actual: Pixel[]
}

export const distance = (p: Pixel, q: Pixel) => Math.hypot(p.x - q.x, p.y - q.y)
export const samePixel = (p: Pixel, q: Pixel) => p.x === q.x && p.y === q.y
export const contains = (board: Board, p: Pixel) => Number.isInteger(p.x) && Number.isInteger(p.y)
  && p.x >= 0 && p.y >= 0 && p.x < board.width && p.y < board.height

export type Shape = {high:number;low:number;rising:boolean}
export function makeBoard(width: number, height: number, shape?: Shape): Board {
  return boardFromShape(width,height,shape ?? {
    high:between(26,39),low:between(61,74),rising:Math.random()<.7,
  })
}

// CSS pixels are logical sample centres. The backing-store DPR affects paint only.
export function localPixel(client: Pixel, rect: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>, board: Board): Pixel {
  return {
    x: Math.round((client.x - rect.left) * board.width / rect.width),
    y: Math.round((client.y - rect.top) * board.height / rect.height),
  }
}

export function closest(p: Pixel, pixels: Pixel[]) {
  let point = pixels[0]
  let squared = Infinity
  for (const q of pixels) {
    const d = (p.x - q.x) ** 2 + (p.y - q.y) ** 2
    if (d < squared) {
      point = q
      squared = d
      if (!d) break
    }
  }
  return { point, distance: Math.sqrt(squared) }
}

export const maxJump = (board: Board) => clamp(Math.ceil(distance(board.a, board.b) * .14), 22, 72)

// A gap is never "repaired" by drawing one long perfect segment. Empty,
// non-monotonic and cancelled streams cannot count as successful traces.
export function judgePrecision(trace: Trace): PrecisionResult {
  const { board, samples, stop } = trace
  const { width, height, a, b } = board
  const validBoard = Number.isInteger(width) && Number.isInteger(height) && width <= 8192 && height <= 8192
    && contains(board, a) && contains(board, b) && b.x - a.x >= 64
  const ideal = validBoard ? raster(a, b) : []
  const actual: Pixel[] = []
  let failure: Failure | null = stop ?? null
  let peak = a
  let max = 0
  let sum = 0
  function result(reason: Failure | null): PrecisionResult {
    return { kind: 'precision', trace, ok: reason === null, reason, max, peak, ideal, actual,
      mean: actual.length ? sum / actual.length : 0 }
  }
  if (!validBoard || samples.length < 2 || samples.length > SAMPLE_LIMIT) return result(failure ?? 'invalid')
  const first = samples[0]
  const last = samples[samples.length - 1]
  if (distance(a, first) > START_RADIUS) failure ??= 'start'
  const jump = maxJump(board)
  const covered = new Set<number>()
  for (let i = 0; i < samples.length; i++) {
    const sample = samples[i]
    const previous = i ? samples[i - 1] : sample
    if (!contains(board, sample) || !Number.isFinite(sample.t) || sample.t < 0 || sample.t < previous.t) return result(failure ?? 'invalid')
    if (i && samePixel(previous, sample)) continue
    const gap = distance(previous, sample) > jump
    if (gap) failure ??= 'jump'
    if (sample.x < previous.x) failure ??= 'reverse'
    const points = !i || gap ? [sample] : raster(previous, sample).slice(1)
    for (const pixel of points) {
      if (actual.length >= Math.min(24_000, 28 * ideal.length)) return result('overflow')
      const error = closest(pixel, ideal).distance
      if (error > max) { peak = pixel; max = error }
      sum += error
      actual.push(pixel)
      covered.add(pixel.y * width + pixel.x)
    }
  }
  if (distance(b, last) > START_RADIUS) failure ??= 'end'
  if (!failure && max > PRECISION_TOLERANCE_PX) failure = 'deviation'
  if (!failure && ideal.some(p => !covered.has(p.y * width + p.x))) failure = 'missing'
  if (!max && actual.length) peak = actual[Math.floor(actual.length / 2)]
  return result(failure)
}
