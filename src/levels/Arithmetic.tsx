import type { OnlineRound } from '../lib/challenge'
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type RefObject } from 'react'
import { flushSync } from 'react-dom'
import { CornerDownLeft, Keyboard, Play, Timer } from 'lucide-react'
import { MATH_LIMIT_MS } from '../core/rules'
import { judgeMath, newQuestion, operand, seconds, type MathResult, type Question } from '../core/math'
import { reasonText } from '../copy'
import { sound } from '../lib/audio'
import { useInterruption } from '../lib/timing'

export function Formula({ question, counter, bar }: {
  question: Question | null
  counter?: RefObject<HTMLOutputElement | null>
  bar?: RefObject<HTMLElement | null>
}) {
  return <div className="formula">
    <div className="counter">
      <Timer/><output aria-live="off" ref={counter}>{seconds(MATH_LIMIT_MS)}</output><span>s</span>
    </div>
    <div className="countdown"><i ref={bar}/></div>
    <div className="instrument math-paper">
      {question ? <div className="equation" aria-label="乘法题">
        <span>{operand(question.a)}</span>
        <span><b>×</b>{operand(question.b)}</span>
      </div> : <div className="equation masked" aria-label="计时开始时揭晓题目">
        <span>•••,•••,•••</span><span><b>×</b>•••,•••,•••</span>
      </div>}
    </div>
  </div>
}

type Phase = 'idle' | 'starting' | 'running'
export function Arithmetic({ finish, online }: { online?: OnlineRound; finish: (result: MathResult) => void }) {
  const [phase, setPhase] = useState<Phase>('idle')
  const generation = useRef(0)
  const problem = useRef<Question | null>(null)
  const started = useRef<number | null>(null)
  const state = useRef<'ready' | 'starting' | 'running' | 'done'>('ready')
  const answer = useRef<HTMLInputElement>(null)
  const latest = useRef('')
  const counter = useRef<HTMLOutputElement>(null)
  const bar = useRef<HTMLElement>(null)
  const frame = useRef(0)
  const tick = useRef(false)
  const timer = useRef(0)

  // iOS and many embedded browsers resize only the visual viewport.
  // Keep the equation, field and submit control inside that visible space.
  const editing = phase !== 'idle'
  useLayoutEffect(() => {
    const root = answer.current?.closest<HTMLElement>('.frame')
    if (!root) return
    const viewport = window.visualViewport
    function fit() {
      const h = Math.floor(viewport?.height ?? window.innerHeight)
      const short = h <= 630 && (viewport?.scale ?? 1) <= 1.01
      root!.classList.toggle('keyboard-open', short)
      root!.style.setProperty('--visible-height',h+'px')
      if (short && editing && window.scrollY) window.scrollTo(0,0)
    }
    fit()
    viewport?.addEventListener('resize',fit)
    window.addEventListener('resize',fit)
    return () => {
      viewport?.removeEventListener('resize',fit)
      window.removeEventListener('resize',fit)
      root.classList.remove('keyboard-open')
      root.style.removeProperty('--visible-height')
    }
  }, [editing])

  function cancel() {
    generation.current++
    cancelAnimationFrame(frame.current)
    clearTimeout(timer.current)
  }
  useEffect(() => cancel, [])
  function complete(stop?: 'interrupted' | 'timeout') {
    if (state.current !== 'running' || !problem.current || started.current === null) return
    const elapsed = performance.now() - started.current
    state.current = 'done'
    cancel()
    if (answer.current) {
      answer.current.readOnly = true
      answer.current.blur()
    }
    finish(judgeMath(problem.current, latest.current, elapsed, stop))
  }
  useInterruption(() => {
    if (state.current === 'starting') {
      cancel()
      state.current = 'ready'
      setPhase('idle')
    } else complete('interrupted')
  })
  // The clock is monotonic. Paint rate changes the readout, never the deadline.
  function paint() {
    if (state.current !== 'running') return
    const rest = Math.max(0, MATH_LIMIT_MS - (performance.now() - started.current!))
    if (counter.current) counter.current.textContent = seconds(rest)
    if (bar.current) {
      bar.current.style.transform = `scaleX(${rest / MATH_LIMIT_MS})`
      if (rest < 300) bar.current.style.background = 'var(--bad)'
    }
    if (rest <= 0) { complete('timeout'); return }
    if (rest < 300 && !tick.current) { sound('tick'); tick.current = true }
    frame.current = requestAnimationFrame(paint)
  }
  function start() {
    state.current = 'starting'
    flushSync(() => setPhase('starting'))
    const touch = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0
    const height = () => window.visualViewport?.height ?? window.innerHeight
    const initialHeight = height()
    let lastHeight = initialHeight
    const requested = performance.now()
    let changed = requested
    // Focus in the original user gesture. Reveal automatically after the
    // keyboard animation settles, with a fallback for overlay keyboards.
    answer.current?.focus({ preventScroll: true })
    const attempt = ++generation.current
    let ready = !online
    let offered: Question | null = null
    if (online) void online.task('math').then(task => { offered=task; ready=true })
    function reveal() {
      if (state.current !== 'starting' || attempt !== generation.current) return
      const now = performance.now()
      const visible = height()
      if (lastHeight !== visible) { changed=now; lastHeight=visible }
      const moved = initialHeight-visible > 70
      if (!ready || (touch && now-requested < 850 && (moved ? now-changed < 90 : now-requested < 420))) {
        frame.current = requestAnimationFrame(reveal)
        return
      }
      problem.current = offered ?? newQuestion()
      flushSync(() => setPhase('running'))
      started.current = performance.now()
      state.current = 'running'
      sound('start')
      paint()
      timer.current = window.setTimeout(paint, MATH_LIMIT_MS + 5)
    }
    frame.current = requestAnimationFrame(reveal)
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (state.current === 'running') { complete(); return }
    if (state.current !== 'ready') return
    start()
  }

  const running = phase === 'running'
  return <form className="math-task" onSubmit={submit} autoComplete="off">
    <Formula question={problem.current} counter={counter} bar={bar}/>
    <div className="math-entry">
      <input ref={answer} type="text" inputMode="numeric" maxLength={36} aria-label="计算答案" autoComplete="off" spellCheck={false}
        readOnly={phase === 'idle'} tabIndex={phase === 'idle' ? -1 : 0} enterKeyHint="done"
        placeholder="输入计算结果"
        onInput={e => {
          if (state.current !== 'running' || started.current === null) { e.currentTarget.value = ''; return }
          if (performance.now() - started.current > MATH_LIMIT_MS) { complete('timeout'); return }
          latest.current = e.currentTarget.value
        }}/>
      {editing && <button type="submit" disabled={!running} className="primary">提交<CornerDownLeft/></button>}
    </div>
    {editing ? <p className="math-help"><Keyboard/>支持粘贴，按回车提交</p>
      : <button type="submit" className="primary begin">
        <Play fill="currentColor"/>开始验证
      </button>}
  </form>
}

export function MathDetails({ result }: { result: MathResult }) {
  const { question, input, ms, answer, ok } = result
  return <div className="math-result">
    <div className="math-summary">
      <strong className={ok ? 'good' : 'bad'}>{ok ? '计算正确' : reasonText(result)}</strong>
      <span>用时 <b>{seconds(ms)} s</b></span>
    </div>
    <div className="solution">
      <p>{operand(question.a)} × {operand(question.b)}</p>
      <dl>
        <div><dt>您的答案</dt><dd dir="ltr">{input.trim() || '未作答'}</dd></div>
        <div><dt>正确答案</dt><dd className="answer">{answer.split('').map((n, i) => <span key={i} style={{animationDelay: i * 24 + 'ms'}}>{n}</span>)}</dd></div>
      </dl>
    </div>
  </div>
}
