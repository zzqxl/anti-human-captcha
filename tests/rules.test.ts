import { describe, expect, it } from 'vitest'
import { judgeReaction, randomTarget, visibleMs } from '../src/core/reaction'
import { judgeMath, newQuestion, product } from '../src/core/math'
import { contains, judgePrecision, localPixel, makeBoard, raster, type Board, type Sample } from '../src/core/precision'
import { REACTION_TIMEOUT_MS, SAMPLE_LIMIT } from '../src/core/rules'

describe('reaction', () => {
  const target = randomTarget()
  it.each([[0, true], [49.9, true], [50, true], [50.001, false], [287.6, false], [-1, false], [NaN, false]] as const)('%s ms', (ms, ok) => {
    expect(judgeReaction(target, ms).ok).toBe(ok)
  })
  it('keeps real slow measurements without rounding them into a pass', () => {
    expect(judgeReaction(target, 287.62).ms).toBe(287.62)
    expect(visibleMs(50.001)).toBeGreaterThan(50)
  })
  it.each(['early','miss','interrupted','timeout'] as const)('rejects %s even with short time', reason => {
    expect(judgeReaction(target, 10, reason)).toMatchObject({ ok: false, reason, ms: null })
  })
  it('treats a missing target as a false start, not a zero', () => {
    expect(judgeReaction(target, null).reason).toBe('early')
    expect(judgeReaction(target, REACTION_TIMEOUT_MS).reason).toBe('timeout')
  })
  it('all delays and positions are in range', () => {
    const targets = Array.from({ length: 200 }, randomTarget)
    expect(targets.every(({wait,x,y}) => wait >= 1500 && wait <= 4000 && x >= 0 && x < 1 && y >= 0 && y < 1)).toBe(true)
  })
})

describe('arithmetic', () => {
  const problem = { a: 999999999, b: 999999999 }
  const exact = '999999998000000001'
  it('generates pairs of nine-digit integers', () => {
    const numbers = Array.from({ length: 200 }, newQuestion).flatMap(q => [q.a, q.b])
    expect(numbers.every(n => /^\d{9}$/.test(String(n)))).toBe(true)
    expect(new Set(numbers).size).toBeGreaterThan(1)
  })
  it('uses exact integer multiplication', () => {
    expect(product(problem)).toBe(exact)
    expect(product({ a: 100000000, b: 100000000 })).toBe('10000000000000000')
    expect(judgeMath(problem, String(problem.a * problem.b), 35).ok).toBe(false)
  })
  it.each([0, 327, 999.99, 1000])('accepts the right answer in %s ms', ms => {
    expect(judgeMath(problem, exact, ms).ok).toBe(true)
  })
  it('accepts grouped and full-width decimal paste', () => {
    expect(judgeMath(problem, '９99,999,998,000,000,001 ', 90).ok).toBe(true)
  })
  it.each(['', '2', '999999998000000000', '1e18', 'NaN', '99xx998'])('rejects invalid or wrong answer %s', input => {
    expect(judgeMath(problem, input, 50)).toMatchObject({ ok: false, input, reason: 'incorrect' })
  })
  it('rejects a correct but late or unsubmitted answer', () => {
    expect(judgeMath(problem, exact, 1000.01)).toMatchObject({ ok: false, reason: 'timeout', ms: 1000 })
    expect(judgeMath(problem, exact, 1000, 'timeout').ok).toBe(false)
    expect(judgeMath(problem, exact, 100, 'interrupted').ok).toBe(false)
    expect(judgeMath(problem, exact, NaN).ok).toBe(false)
    expect(judgeMath(problem, exact, -1).ok).toBe(false)
  })
})

describe('logical pixel coverage', () => {
  const board: Board = { width: 360, height: 200, a: { x: 30, y: 100 }, b: { x: 330, y: 100 } }
  const line = (b = board): Sample[] => raster(b.a, b.b).map((p, t) => ({ ...p, t }))
  const judge = (samples: Sample[]) => judgePrecision({ board, samples })
  it('accepts an exact line at different angles and sizes', () => {
    for (const [w, h] of [[256,200],[500,250],[900,380],[240,560]]) {
      const board = makeBoard(w, h)
      expect(judgePrecision({board, samples: line(board)})).toMatchObject({ ok: true, max: 0, mean: 0 })
    }
  })
  it('rejects an offset of exactly one logical pixel', () => {
    const samples = line()
    samples[90].y++
    const r = judge(samples)
    expect(r).toMatchObject({ ok: false, reason: 'deviation', max: 1, peak: { x: 120, y: 101 } })
    expect(r.mean).toBeCloseTo(1 / 301, 12)
  })
  it('maps fractional zoom consistently, independent of canvas backing resolution', () => {
    for (const ratio of [.8, 1, 1.25, 2, 3.1]) {
      const box = { left: .2, top: -38, width: board.width * ratio, height: board.height * ratio }
      const samples = line().map(({x,y,t}) => ({ ...localPixel({ x: box.left + x*ratio, y: box.top + y*ratio }, box, board), t }))
      expect(judge(samples).ok).toBe(true)
    }
  })
  it('interpolates ordinary samples but rejects a jump across the board', () => {
    const samples = line()
    expect(judge(samples.filter((_,i) => i % 10 === 0)).ok).toBe(true)
    expect(judge([samples[0], samples[300]])).toMatchObject({ok:false,reason:'jump'})
  })
  it('requires endpoints and complete coverage', () => {
    expect(judge(line().slice(31)).reason).toBe('start')
    expect(judge(line().slice(0,200)).reason).toBe('end')
    expect(judge(line().slice(1,-1)).reason).toBe('missing')
    expect(judge(line().reverse().map((p,t)=>({...p,t}))).ok).toBe(false)
  })
  it('does not pass an interrupted, non-monotonic, out-of-bounds, bogus or oversized stream', () => {
    for (const stop of ['interrupted','outside','overflow'] as const) {
      expect(judgePrecision({ board, samples: line(), stop }).ok).toBe(false)
    }
    for (const invalid of [{x: NaN}, {y: Infinity}, {t:-1}, {t: NaN}, {t:1}, {x: 3.14}, {x: 390}, {y:-1}]) {
      const samples = line()
      Object.assign(samples[50], invalid)
      expect(judge(samples).ok).toBe(false)
    }
    expect(judge([]).ok).toBe(false)
    expect(judge([line()[0]]).ok).toBe(false)
    expect(judge(Array(SAMPLE_LIMIT+1).fill(line()[0])).ok).toBe(false)
    expect(contains(board, { x: 360, y: 12 })).toBe(false)
    expect(judgePrecision({ board: { ...board, b: board.a }, samples: line() }).ok).toBe(false)
  })
})
