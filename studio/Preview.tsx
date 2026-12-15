import { Member } from '../src/members/Member'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Keyboard, MousePointer2 } from 'lucide-react'
import { Details } from '../src/App'
import { Frame, Dialog } from '../src/components/Frame'
import { Home, About } from '../src/components/Home'
import { ResultPanel, Stage } from '../src/components/Stage'
import { Report } from '../src/components/Report'
import { World } from '../src/components/World'
import { Analysis } from '../src/components/Analysis'
import { TargetField, Reaction } from '../src/levels/Reaction'
import { Arithmetic, Formula } from '../src/levels/Arithmetic'
import { Precision } from '../src/levels/Precision'
import { BoardView } from '../src/levels/BoardView'
import { judgePrecision, type Trace } from '../src/core/precision'
import { allPassed, value, type Result } from '../src/core/round'
import { seconds } from '../src/core/math'
import { MATH_LIMIT_MS } from '../src/core/rules'
import { fixtureRound, question, sampleTrace, target } from './fixtures'
import { badge, go, tell, type Scene } from './contract'

function ResultView({ result }: { result: Result }) {
  return <ResultPanel mode="challenge" entry={{ latest:result, best:value(result), attempts:1, passed:Number(result.ok) }}
    retry={() => go(result.kind)}
    next={() => go(result.kind === 'reaction' ? 'math' : result.kind === 'math' ? 'precision' : 'analysis')}>
    <Details result={result}/>
  </ResultPanel>
}

function DrawReplay({ trace }: { trace: Trace }) {
  const [index,setIndex] = useState(0)
  const [ended,setEnded] = useState(false)
  useEffect(() => {
    let frame = 0
    const start = performance.now()+400
    let cursor = 0
    function play() {
      const now = performance.now()-start
      while (cursor<trace.samples.length && trace.samples[cursor].t <= now) cursor++
      setIndex(cursor)
      if (cursor < trace.samples.length || now < (trace.samples[cursor-1]?.t ?? 0) + 300) frame = requestAnimationFrame(play)
      else setEnded(true)
    }
    play()
    return () => cancelAnimationFrame(frame)
  },[trace])
  if (ended) return <ResultView result={judgePrecision(trace)}/>
  return <Stage mode="challenge" level="precision">
    <BoardView board={trace.board} samples={trace.samples.slice(0,index)}/>
    <div className="draw-instruction"><MousePointer2/>保持按住，到达 B 点后松开</div>
  </Stage>
}

function WaitReplay() {
  const [shown,setShown] = useState(false)
  useEffect(() => {
    const id = setTimeout(() => setShown(true),target.wait)
    return () => clearTimeout(id)
  },[])
  return <Stage mode="challenge" level="reaction">
    <div className="reaction-task" onClick={() => go('reactionResult')}>
      <TargetField target={target} shown={shown}/>
      <p className="task-hint"><MousePointer2/>目标出现前点击将被判定为抢跑</p>
    </div>
  </Stage>
}

function Countdown() {
  const counter = useRef<HTMLOutputElement>(null)
  const bar = useRef<HTMLElement>(null)
  const [stop, setStop] = useState(false)
  useEffect(() => {
    const start = performance.now()
    let frame = 0
    function show() {
      const left = Math.max(0, MATH_LIMIT_MS - (performance.now()-start))
      counter.current!.textContent = seconds(left)
      bar.current!.style.transform = `scaleX(${left/MATH_LIMIT_MS})`
      if (left < 300) bar.current!.style.background = 'var(--bad)'
      if (left > 0) frame = requestAnimationFrame(show)
      else setStop(true)
    }
    frame = requestAnimationFrame(show)
    return () => cancelAnimationFrame(frame)
  },[])
  return <Stage mode="challenge" level="math">
    <div className="math-task">
      <Formula question={question} counter={counter} bar={bar}/>
      <div className="math-entry"><input readOnly value={stop ? '计算超时' : ''} placeholder="输入计算结果" aria-label="计算倒计时回放"/>
        <button className="primary" onClick={() => go('mathResult')}>{stop ? '结果' : '提交'}</button>
      </div>
      <p className="math-help"><Keyboard/>支持粘贴，按回车提交</p>
    </div>
  </Stage>
}

function HomePreview({ auto }: { auto: boolean }) {
  const [checking,start] = useState(false)
  const [expanded,expand] = useState(false)
  const [about,explain] = useState(false)
  const ready = useCallback(() => expand(true),[])
  useEffect(() => {
    if (!auto) return
    const check = document.querySelector<HTMLButtonElement>('.check-box')!
    const id = setTimeout(() => {
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
        check.animate([{ transform:'scale(1)' },{transform:'scale(.96)'},{transform:'scale(1)'}],{duration:200})
      check.click()
    },520)
    return () => clearTimeout(id)
  },[auto])
  if (expanded) return <Stage mode="challenge" level="reaction"><Reaction finish={() => go('reactionResult')}/></Stage>
  return <>
    <Home checking={checking} onStart={() => start(true)} onReady={ready} onAbout={() => explain(true)}/>
    {about && <Dialog title="为什么需要验证？" onClose={() => explain(false)}><About/></Dialog>}
  </>
}

export function Preview({ scene, trace }: { scene: Scene; trace?: Trace }) {
  const [result,setResult] = useState<Result>()
  const [time] = useState(Date.now)
  const input = useMemo(() => sampleTrace(), [])
  const round = useMemo(() => fixtureRound(scene === 'allowed' || scene === 'world'),[scene])
  const next = useCallback(() => go('denied'),[])
  const home = () => go('home')
  function show() {
    if (result) return <ResultView result={result}/>
    switch (scene) {
      case 'home': case 'checking': return <HomePreview auto={scene === 'checking'}/>
      case 'reaction': return <Stage mode="challenge" level="reaction"><Reaction finish={setResult}/></Stage>
      case 'waiting': return <WaitReplay/>
      case 'reactionResult': return <ResultView result={round.reaction!.latest}/>
      case 'math': return <Stage mode="challenge" level="math"><Arithmetic finish={setResult}/></Stage>
      case 'countdown': return <Countdown/>
      case 'mathResult': return <ResultView result={round.math!.latest}/>
      case 'precision': return <Stage mode="challenge" level="precision"><Precision finish={r=>{
        setResult(r)
        if (r.trace.samples.length > 1) tell({ type:'trace', trace:r.trace })
      }}/></Stage>
      case 'drawing': return <DrawReplay trace={input}/>
      case 'captured': return trace ? <DrawReplay trace={trace}/> : <button className="outline" onClick={() => go('precision')}>先手动画一条轨迹</button>
      case 'pixels': return <ResultView result={round.precision!.latest}/>
      case 'analysis': return <Analysis onDone={next}/>
      case 'denied': return <Report caption={badge(scene)} time={time} round={round} reset={home}/>
      case 'allowed': return <Member world={false} caption={badge(scene)} time={time} round={round} reset={home} enter={() => go('world')} back={home}/>
      case 'world': return allPassed(round) && <World logout={home} back={() => go('allowed')}/>
      case 'robot': case 'play': return null
    }
  }
  return <Frame onHome={scene === 'home' ? undefined : home}>{show()}</Frame>
}
