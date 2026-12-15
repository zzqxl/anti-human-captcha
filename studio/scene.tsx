import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from '../src/App'
import type { Trace } from '../src/core/precision'
import { badge, channel, initialScene, localOnly, tell } from './contract'
import { Preview } from './Preview'
import { runLocal } from './run'
import '../src/styles/app.css'
import './scene.css'

localOnly()
const scene = initialScene()
const label = scene === 'play' && new URL(location.href).searchParams.get('input') === 'simulated'
  ? '访客测试 · 模拟输入' : badge(scene)
if (scene === 'robot') document.body.classList.add('local-run')

function Screen() {
  const [trace,setTrace] = useState<Trace>()
  const [error,setError] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    function receive(event: MessageEvent) {
      if (!channel(event,window.parent)) return
      if (event.data.type === 'controls') {
        document.body.classList.toggle('clean',!!event.data.clean)
        if (scene === 'captured' && event.data.trace) setTrace(t => t ?? event.data.trace)
      }
    }
    function keydown(event: KeyboardEvent) {
      if (event.target instanceof HTMLInputElement || event.altKey || event.ctrlKey || event.metaKey) return
      if (['r','c','f','escape'].includes(event.key.toLowerCase())) {
        if (event.key === 'Escape' && document.querySelector('dialog[open]')) return
        tell({type:'key',key:event.key.toLowerCase()})
      }
    }
    window.addEventListener('message',receive)
    window.addEventListener('keydown',keydown)
    tell({ type:'ready' })
    if (scene === 'robot') runLocal(controller.signal).catch(e => {
      if (controller.signal.aborted) return
      const message = e instanceof Error ? e.message : '本地测试已中断'
      setError(message)
      tell({type:'error',message})
    })
    return () => {
      controller.abort()
      window.removeEventListener('message',receive)
      window.removeEventListener('keydown',keydown)
    }
  },[])
  return <>
    {scene === 'robot' || scene === 'play'
      ? <App persistent={false} caption={label}/>
      : <Preview scene={scene} trace={trace}/>}
    <span className="source-tag">{label}</span>
    {error && <div className="run-error" role="alert">{error}</div>}
  </>
}

createRoot(document.getElementById('root')!).render(<Screen/>)
