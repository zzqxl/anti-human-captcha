import type { OnlineRound } from '../lib/challenge'
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { flushSync } from 'react-dom'
import { Crosshair, MousePointer2, Play, Zap } from 'lucide-react'
import { REACTION_LIMIT_MS, REACTION_TIMEOUT_MS } from '../core/rules'
import { judgeReaction, randomTarget, visibleMs, type ReactionResult, type Target } from '../core/reaction'
import { reasonText } from '../copy'
import { sound } from '../lib/audio'
import { eventTime, useCount, useInterruption } from '../lib/timing'

export function Dial() {
  return <div className="dial">
    <svg viewBox="0 0 360 210" className="dial-face" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="meter" x1="0" y1="0" x2="1" y2=".15">
          <stop stopColor="#a4d5ff"/><stop offset=".4" stopColor="#489bff"/><stop offset="1" stopColor="#1859f4"/>
        </linearGradient>
      </defs>
      <path d="M40 164a140 140 0 0 1 280 0" stroke="#e2ebfd" strokeWidth="9" strokeLinecap="round"/>
      <path d="M40 164a140 140 0 0 1 280 0" pathLength="100" strokeDasharray="100" strokeDashoffset="10" stroke="url(#meter)" strokeWidth="9" strokeLinecap="round" className="dial-arc"/>
      {Array.from({length: 51}, (_, i) => <path key={i} d={`M58 164h${i % 5 ? 5 : 11}`} transform={`rotate(${i*3.6} 180 164)`}
        stroke={i > 45 ? '#cbd9f5' : i%5 ? '#a4c7ff' : '#5088f2'} strokeWidth={i%5 ? 1.45 : 2.4} strokeLinecap="round"/>)}
      <circle cx="313.15" cy="120.74" r="13.5" fill="#286aff" opacity=".13"/>
      <circle cx="313.15" cy="120.74" r="7" fill="#2565f6" stroke="white" strokeWidth="3"/>
    </svg>
    <div className="dial-content">
      <Zap fill="currentColor"/>
      <span className="big-measure">{REACTION_LIMIT_MS}<small>ms</small></span>
      <span>反应时限</span>
    </div>
  </div>
}

export function TargetField({ shown, target, onPress }: {
  shown: boolean; target: Target; onPress?: (e: PointerEvent<HTMLDivElement>) => void
}) {
  return <div className="instrument target-area" onPointerDown={onPress} onContextMenu={e => e.preventDefault()}>
    {shown ? <div className="target-inset">
      <button type="button" className="target" aria-label="点击目标"
        style={{left: target.x * 100 + '%', top: target.y * 100 + '%'}}><Crosshair/>点击</button>
    </div> : <div className="waiting" role="status"><span className="ping"><Crosshair/></span>等待目标出现……</div>}
  </div>
}

export function Reaction({ finish, online }: { online?: OnlineRound; finish: (result: ReactionResult) => void }) {
  const [phase, setPhase] = useState<'idle'|'waiting'|'target'>('idle')
  const active = useRef(false)
  const target = useRef<Target | null>(null)
  const startTime = useRef<number | null>(null)
  const timer = useRef<number>(0)
  const frame = useRef<number>(0)
  const arena = useRef<HTMLDivElement>(null)

  function stop() {
    active.current = false
    clearTimeout(timer.current)
    cancelAnimationFrame(frame.current)
  }
  useEffect(() => stop, [])
  useInterruption(() => {
    if (active.current) {
      stop()
      finish(judgeReaction(target.current!, null, 'interrupted'))
    }
  })

  async function begin() {
    if (active.current) return
    active.current = true
    target.current = randomTarget()
    setPhase('waiting')
    arena.current?.focus({ preventScroll: true })
    sound('start')
    const offered = await online?.task('reaction')
    if (!active.current) return
    const chosen = offered ?? target.current!
    target.current = chosen
    timer.current = window.setTimeout(() => {
      frame.current = requestAnimationFrame(() => {
        if (!active.current) return
        // The target has no entrance transition. Commit it on this paint,
        // not at the start of the unpredictable timer or after a React render.
        flushSync(() => setPhase('target'))
        startTime.current = performance.now()
        sound('target')
        timer.current = window.setTimeout(() => {
          stop()
          finish(judgeReaction(chosen, null, 'timeout'))
        }, REACTION_TIMEOUT_MS)
      })
    }, chosen.wait)
  }

  function respond(time: number, hit: boolean) {
    if (!active.current) return
    stop()
    const start = startTime.current
    const elapsed = start === null ? null : time - start
    const reason = elapsed === null || elapsed < 0 ? 'early' : hit ? undefined : 'miss'
    finish(judgeReaction(target.current!, elapsed, reason))
  }

  return <div className="reaction-task" ref={arena} tabIndex={-1} onKeyDown={e => {
    if (phase !== 'idle' && (e.key === ' ' || e.key === 'Enter')) {
      e.preventDefault()
      if (!e.repeat) respond(eventTime(e.timeStamp), true)
    }
  }}>
    {phase === 'idle' ? <>
      <div className="instrument"><Dial/></div>
      <button type="button" className="primary begin" onClick={begin}><Play fill="currentColor"/>开始验证</button>
    </> : <>
      <TargetField shown={phase === 'target'} target={target.current!} onPress={e => {
        if (e.button !== 0) return
        e.preventDefault()
        respond(eventTime(e.timeStamp), !!(e.target as Element).closest('.target'))
      }}/>
      <p className="task-hint"><MousePointer2/>目标出现前点击将被判定为抢跑</p>
    </>}
  </div>
}

export function ReactionDetails({ result }: { result: ReactionResult }) {
  const { ms } = result
  const time = ms === null ? 0 : visibleMs(ms)
  const number = useCount(time)
  const max = Math.max(160, time * 1.17)
  const delta = Math.abs(time - REACTION_LIMIT_MS)
  if (ms === null) return <div className="instrument invalid-reaction"><Crosshair/><h2>{reasonText(result)}</h2><p>本次未记录有效反应时间</p></div>
  return <div className={`reaction-result ${result.ok ? 'good' : 'bad'}`}>
    <div className="measure-label">您的反应时间</div>
    <span className="big-measure">{Number(number.toFixed(1))}<small>ms</small></span>
    <div className="timeline" style={{ '--limit': REACTION_LIMIT_MS / max * 100 + '%', '--point': time / max * 100 + '%' } as CSSProperties}>
      <i/><b/><span>0</span><span>{REACTION_LIMIT_MS} ms</span>
    </div>
    <div className="limits">
      <span>允许时间 <strong>{REACTION_LIMIT_MS} ms</strong></span>
      <span>{result.ok ? '剩余' : '超出'}时间 <strong>{Number(delta.toFixed(1))} ms</strong></span>
    </div>
  </div>
}
