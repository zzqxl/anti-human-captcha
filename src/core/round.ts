import { levels, type Level, type Mode } from './rules'
import type { ReactionResult } from './reaction'
import type { MathResult } from './math'
import type { PrecisionResult } from './precision'

export type Result = ReactionResult | MathResult | PrecisionResult
export type Score = { attempts: number; passed: number; best: number | null }
export type Entry = Score & { latest: Result }
export type Round = Partial<Record<Level, Entry>>
export type RecordBook = Record<Mode, Partial<Record<Level, Score>>>
export type Phase = 'home' | 'checking' | 'level' | 'result' | 'analysis' | 'report' | 'world'
export type State = {
  phase: Phase
  level: Level
  mode: Mode
  round: Round
  history: RecordBook
  completedAt?: number
}
export type Action =
  | { type: 'start' | 'ready' | 'retry' | 'next' | 'report' | 'enter' | 'back' | 'reset' | 'clear' }
  | { type: 'practice'; level: Level }
  | { type: 'finish'; result: Result; now: number }

export const emptyHistory = (): RecordBook => ({ challenge: {}, practice: {} })
export const initial = (history = emptyHistory()): State => ({
  phase: 'home', mode: 'challenge', level: 'reaction', round: {}, history,
})

export function value(result: Result): number | null {
  switch (result.kind) {
    case 'reaction': return result.ms
    case 'math': return result.ok ? result.ms : null
    case 'precision': return result.ok || result.reason === 'deviation' ? result.max : null
  }
}

function updateScore(entry: Score | undefined, result: Result): Score {
  const current = value(result)
  const best = entry?.best ?? null
  return {
    attempts: (entry?.attempts ?? 0) + 1,
    passed: (entry?.passed ?? 0) + Number(result.ok),
    best: current === null ? best : best === null ? current : Math.min(best, current),
  }
}

export const complete = (round: Round) => levels.every(level => round[level]?.latest.kind === level)
export const allPassed = (round: Round) => complete(round) && levels.every(level => round[level]!.latest.ok)

export function reduce(state: State, action: Action): State {
  const { phase, mode, level, round, history } = state
  switch (action.type) {
    case 'reset': return initial(history)
    case 'clear': return { ...state, history: emptyHistory() }
    case 'start': return phase === 'home' ? { ...initial(history), phase: 'checking' } : state
    case 'ready': return phase === 'checking' ? { ...state, phase: 'level' } : state
    case 'practice':
      return phase === 'home' || (mode === 'practice' && phase === 'result')
        ? { ...initial(history), phase: 'level', mode: 'practice', level: action.level } : state
    case 'finish': {
      if (phase !== 'level' || action.result.kind !== level) return state
      const { result } = action
      const score = updateScore(history[mode][level], result)
      return {
        ...state, phase: 'result', completedAt: action.now,
        round: { ...round, [level]: { ...updateScore(round[level], result), latest: result } },
        history: { ...history, [mode]: { ...history[mode], [level]: score } },
      }
    }
    case 'retry': return phase === 'result' ? { ...state, phase: 'level' } : state
    case 'next': {
      if (phase !== 'result' || mode !== 'challenge') return state
      const next = levels[levels.indexOf(level) + 1]
      if (next) return { ...state, level: next, phase: 'level' }
      return complete(round) ? { ...state, phase: 'analysis' } : state
    }
    case 'report': return phase === 'analysis' && complete(round) ? { ...state, phase: 'report' } : state
    case 'enter': return phase === 'report' && mode === 'challenge' && allPassed(round) ? { ...state, phase: 'world' } : state
    case 'back': return phase === 'world' ? { ...state, phase: 'report' } : state
  }
}
