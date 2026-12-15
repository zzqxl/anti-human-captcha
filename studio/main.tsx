import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Bot, CheckCircle2, CircleX, Clapperboard, Expand, EyeOff, Fullscreen, Hand, PanelTopOpen, RefreshCw, ScanLine, Smartphone, Monitor } from 'lucide-react'
import { logoSrc } from '../src/config'
import type { Trace } from '../src/core/precision'
import { channel, initialScene, localOnly, scenes, type Scene, type RecordEvent, type Step } from './contract'
import '../src/styles/base.css'
import './studio.css'

localOnly()

const layouts = { wide:'16:9', portrait:'9:16', center:'居中' } as const
type Ratio = keyof typeof layouts
const defaultScene = initialScene()
const initialOptions = new URL(location.href).searchParams
const scripted = initialOptions.get('input') === 'simulated'
const readRatio = (): Ratio => {
  const name = new URL(location.href).searchParams.get('ratio') ?? ''
  if (Object.hasOwn(layouts,name)) return name as Ratio
  return window.innerWidth < 680 ? 'portrait' : 'wide'
}

function Runner({ steps, error }: { steps: Step[]; error: string }) {
  return <aside className="runner" aria-live="polite">
    <h2><Bot/>模拟输入</h2>
    <p>本机浏览器实时运行，使用正式判定。</p>
    {['反应速度','计算能力','精准控制','最终报告'].map((name,i) => {
      const step = steps[i]
      return <div className={`run-step ${step && !step.verdict ? 'running' : ''}`} key={i}>
        <strong><b>0{i+1}</b>{name}</strong>
        <p>{step?.detail || '等待执行'}</p>
        {step?.verdict && <output className={step.ok ? 'success' : 'failure'}>
          {step.ok ? <CheckCircle2/> : <CircleX/>}{step.verdict}
        </output>}
      </div>
    })}
    {error && <p className="error">{error}</p>}
  </aside>
}

function captureSize(space: {width: number; height: number}, ratio: Ratio) {
  // Portrait uses a real narrow viewport so the app switches to its mobile layout.
  const aspect = ratio === 'wide' ? 16/9 : ratio === 'portrait' ? 9/16 : space.width / space.height
  let width = Math.min(space.width,space.height*aspect)
  let height = width/aspect
  const natural = ratio === 'portrait' || (ratio === 'center' && aspect < .78)
    ? 844 : ratio === 'wide' ? Math.max(height,810) : Math.max(height,800)
  const factor = height/natural
  width = Math.round(width/factor)
  height = Math.round(height/factor)
  return {width,height,factor}
}

function Studio() {
  const [scene,setScene] = useState<Scene>(defaultScene === 'captured' ? 'precision' : defaultScene)
  const [ratio,setRatio] = useState(readRatio)
  const [take,rerun] = useState(1)
  const [clean,setClean] = useState(initialOptions.get('clean') === '1')
  const [trace,saveTrace] = useState<Trace>()
  const [space,resize] = useState({width:0,height:0})
  const [steps,log] = useState<Step[]>([])
  const [error,setError] = useState('')
  const [hint,setHint] = useState('')
  const preview = useRef<HTMLIFrameElement>(null)
  const area = useRef<HTMLDivElement>(null)
  const live = scene === 'robot'
  const custom = scene === 'play'
  const { width,height,factor } = captureSize(space,ratio)
  const navigate = useCallback((target: Scene) => {
    setScene(target)
    rerun(n => n+1)
    log([])
    setError('')
  },[])
  const controls = useCallback(() => {
    preview.current?.contentWindow?.postMessage({
      type:'controls',clean,trace:scene==='captured' ? trace : undefined,
    },location.origin)
  },[clean,trace,scene])
  const fullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch { setHint('浏览器未允许全屏，可使用浏览器的全屏快捷键。') }
  },[])
  const keys = useCallback((key:string) => {
    if (key === 'r') navigate(scene)
    if (key === 'c') setClean(c=> !c)
    if (key === 'f') void fullscreen()
    if (key === 'escape') setClean(false)
  },[navigate,scene,fullscreen])

  useLayoutEffect(() => {
    const box = area.current!
    const update = () => resize({width:box.clientWidth,height:box.clientHeight})
    update()
    const observer = new ResizeObserver(update)
    observer.observe(box)
    return () => observer.disconnect()
  },[])
  useEffect(() => {
    const url = new URL(location.href)
    url.searchParams.set('scene',scene)
    url.searchParams.set('ratio',ratio)
    if (clean) url.searchParams.set('clean','1')
    else url.searchParams.delete('clean')
    history.replaceState(null,'',url.href)
  },[scene,ratio,clean])
  useEffect(() => {
    function message(event: MessageEvent<RecordEvent>) {
      if (!channel(event,preview.current?.contentWindow ?? null)) return
      const data = event.data
      switch (data.type) {
        case 'ready': controls(); break
        case 'trace': saveTrace(data.trace); break
        case 'key': keys(data.key); break
        case 'navigate': navigate(data.scene); break
        case 'log': log(previous => { const next=previous.slice(); next[data.index]=data.step; return next }); break
        case 'error': setError(data.message); break
      }
    }
    function keydown(event: KeyboardEvent) {
      if (event.target instanceof HTMLSelectElement || event.ctrlKey || event.altKey || event.metaKey || event.repeat) return
      keys(event.key.toLowerCase())
    }
    controls()
    window.addEventListener('message',message)
    window.addEventListener('keydown',keydown)
    return () => {
      window.removeEventListener('message',message)
      window.removeEventListener('keydown',keydown)
    }
  },[controls,navigate,keys])

  return <div className={`studio ${clean ? 'is-clean' : ''}`}>
    {!clean && <header className="studio-bar">
      <div className="studio-name"><img src={logoSrc} alt=""/>HumanCheck<span>录制台</span></div>
      <div className="studio-tabs">
        <button aria-pressed={!live && !custom} onClick={()=>navigate('home')}><Clapperboard/>场景预览</button>
        <button aria-pressed={live} onClick={()=>navigate('robot')}><Bot/>机器人实测</button>
        <button aria-pressed={custom} onClick={()=>navigate('play')}><Hand/>手动挑战</button>
      </div>
      <button className="studio-full" title="全屏 · F" aria-label="切换全屏" onClick={fullscreen}><Fullscreen/></button>
    </header>}
    {!clean && <div className="tool-row">
      {!live && !custom && <select aria-label="选择场景" value={scene} onChange={e=>navigate(e.target.value as Scene)}>
        {(Object.keys(scenes) as Scene[]).filter(id=>id!=='robot' && id!=='play' && (id!=='captured' || trace)).map(id=><option key={id} value={id}>{scenes[id]}</option>)}
      </select>}
      <button className="replay" onClick={()=>navigate(scene)} title="快捷键 R"><RefreshCw/>{live ? '重新实测' : custom ? '重新开始' : '重播'}</button>
      {trace && !live && !custom && <button className="real-trace" onClick={()=>navigate('captured')}><ScanLine/>回放实录</button>}
      <div className="ratios">
        {(Object.keys(layouts) as Ratio[]).map(id=><button key={id} aria-pressed={ratio===id} onClick={()=>setRatio(id)}>
          {id==='portrait' ? <Smartphone/> : id==='wide' ? <Monitor/> : <Expand/>}{layouts[id]}
        </button>)}
      </div>
      <button className="clean-start" onClick={()=>setClean(true)} title="快捷键 C"><EyeOff/>干净录屏</button>
    </div>}
    <main className="workspace">
      <div className="monitor" ref={area}>
        {width>0 && height>0 && <div className="film" style={{width:width*factor,height:height*factor}}>
          <iframe title="录制画面" ref={preview} key={take} onLoad={controls} src={`./scene.html?scene=${scene}${scripted && custom ? '&input=simulated' : ''}`}
            style={{width,height,transform:`scale(${factor})`}}/>
        </div>}
      </div>
      {live && !clean && <Runner steps={steps} error={error}/>}
    </main>
    {!clean && <footer className="studio-foot">
      <span>{hint || (scene==='precision' && trace ? `已记录 ${trace.samples.length} 个采样点，仅在本页内存中保留。` : '本地开发环境 · 独立于正式记录')}</span>
      <span>R 重播　 C 隐藏或显示工具栏　 F 全屏　 Esc 退出干净模式</span>
    </footer>}
    {clean && <button className="restore" aria-label="显示工具栏" title="显示工具栏 · C" onClick={()=>setClean(false)}><PanelTopOpen/></button>}
  </div>
}

createRoot(document.getElementById('root')!).render(<Studio/>)
