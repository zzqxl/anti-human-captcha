import { useEffect, useState, type ReactNode } from 'react'
import { ArrowRight, Check, ClipboardCheck, Gamepad2, RotateCcw, X } from 'lucide-react'
import { levels, type Level, type Mode } from '../core/rules'
import { type Entry } from '../core/round'
import { feedback, formatBest, names, prompts, reasonText } from '../copy'
import { sound } from '../lib/audio'
import { logoSrc } from '../config'

export function Progress({ level, mode }: { level: Level; mode: Mode }) {
  const index = levels.indexOf(level)
  return <div className="progress">
    {mode === 'practice' ? <span className="practice-tag"><Gamepad2/>单关练习</span>
      : <span className="step-count"><strong>0{index + 1}</strong> / 03</span>}
    <div className="segments" aria-hidden="true">
      {levels.map((name, i) => <i key={name} className={i === index ? 'current' : mode === 'challenge' && i < index ? 'past' : ''}/>)}
    </div>
    <span className="progress-name">{names[level]}</span>
  </div>
}

export function Stage({ level, mode, children, result = false }: {
  level: Level; mode: Mode; children: ReactNode; result?: boolean
}) {
  return <section className={`panel stage stage-${level} ${result ? 'has-result stage-in' : 'expand-in'}`}>
    <Progress level={level} mode={mode}/>
    {!result && <div className="instructions">
      <h1>{names[level]}验证</h1>
      <p className="subtitle">{prompts[level]}</p>
    </div>}
    {children}
  </section>
}

export function Status({ ok, warning }: { ok: boolean; warning?: string }) {
  return <div className={`status ${ok ? 'good' : 'bad'}`} role="status">
    <span>{ok ? <Check/> : <X/>}</span>{ok ? '验证通过' : '验证失败'}
    {warning && <small className="trace-warning">{warning}</small>}
  </div>
}

export function ResultPanel({ mode, entry, retry, next, children }: {
  mode: Mode; entry: Entry; retry: () => void; next: () => void; children: ReactNode
}) {
  const { latest, attempts, best } = entry
  const [note] = useState(() => feedback(latest))
  const practice = mode === 'practice'
  const last = latest.kind === 'precision'
  const [guard, setGuard] = useState(true)
  useEffect(() => {
    const timer = window.setTimeout(() => setGuard(false), 320)
    const chime = window.setTimeout(() => sound(latest.ok ? 'pass' : 'fail'), 50)
    return () => { window.clearTimeout(timer); window.clearTimeout(chime) }
  }, [latest])
  return <Stage level={latest.kind} mode={mode} result>
    <Status ok={latest.ok} warning={last && !latest.ok && latest.reason !== 'deviation' ? reasonText(latest) : undefined}/>
    {children}
    <div className="note"><img src={logoSrc} alt=""/>{note}</div>
    <div className="actions">
      <button type="button" className="outline" disabled={guard} onClick={retry}><RotateCcw/>再试一次</button>
      <button type="button" className="primary" disabled={guard} onClick={next}>
        {practice ? <><Gamepad2/>切换练习</> : last ? <><ClipboardCheck/>查看报告</> : <>继续下一项<ArrowRight/></>}
      </button>
    </div>
    <p className="round-info">{practice ? '单关练习' : '本轮'}第 {attempts} 次<span/>最佳{latest.kind === 'math' ? '正确用时' : ''} {formatBest(latest.kind, best)}</p>
  </Stage>
}
