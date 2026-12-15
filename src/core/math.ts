import { between, MATH_DIGITS, MATH_LIMIT_MS } from './rules'

export type Question = { a: number; b: number }
export type MathResult = {
  kind: 'math'
  ok: boolean
  reason: 'timeout' | 'incorrect' | 'interrupted' | null
  ms: number
  question: Question
  input: string
  answer: string
}
export function newQuestion(): Question {
  const generate = () => between(10 ** (MATH_DIGITS - 1), 10 ** MATH_DIGITS - 1)
  return { a: generate(), b: generate() }
}

export const product = ({ a, b }: Question) => (BigInt(a) * BigInt(b)).toString()
export const operand = (n: number) => n.toLocaleString('en-US')
export const seconds = (ms: number) => (Math.max(0, ms) / 1000).toFixed(3)

export function judgeMath(question: Question, input: string, elapsed: number, stop?: 'timeout' | 'interrupted'): MathResult {
  const answer = product(question)
  const digits = input.normalize('NFKC').replace(/[,\s]/g, '')
  const correct = /^\d{1,36}$/.test(digits) && BigInt(digits).toString() === answer
  const valid = Number.isFinite(elapsed) && elapsed >= 0
  const reason = stop ?? (!valid ? 'interrupted' : elapsed > MATH_LIMIT_MS ? 'timeout' : !correct ? 'incorrect' : null)
  return {
    kind: 'math', ok: !reason, reason, question, input, answer,
    ms: reason === 'timeout' ? MATH_LIMIT_MS : valid ? Math.min(MATH_LIMIT_MS, elapsed) : 0,
  }
}
