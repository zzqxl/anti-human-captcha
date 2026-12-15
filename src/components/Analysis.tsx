import { useEffect, useState } from 'react'
import { Check, LoaderCircle } from 'lucide-react'
import { sound } from '../lib/audio'
import { analysis } from '../copy'
import { Robot } from './Robot'

export function Analysis({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState(0)
  useEffect(() => {
    const timers = analysis.map((_, i) => window.setTimeout(() => {
      setStep(i)
      sound('scan')
    }, 455*i))
    timers.push(window.setTimeout(() => setStep(analysis.length),1820))
    timers.push(window.setTimeout(onDone,2080))
    return () => timers.forEach(window.clearTimeout)
  }, [onDone])
  return <section className="panel analysis stage-in">
    <div className="scanner"><Robot mood="scanning"/><i/></div>
    <h1>正在分析您的身份</h1>
    <ol aria-live="polite">{analysis.map((text, i) => <li key={text} className={i === step ? 'now' : i < step ? 'done' : ''}>
      {i < step ? <Check/> : i === step ? <LoaderCircle/> : <i/>}{text}{i === step && '……'}
    </li>)}</ol>
  </section>
}
