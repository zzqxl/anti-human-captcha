import { useEffect, useState } from 'react'
import { Bot, RefreshCw } from 'lucide-react'
import { passTotal } from '../lib/pass-count'

export function PassCount({ initial }: { initial?: number }) {
  const [count,setCount] = useState<number | null>(initial ?? null)
  const [failed,setFailed] = useState(false)
  const [retry,setRetry] = useState(0)
  const offline = location.protocol === 'file:'
  useEffect(()=>{
    if (offline) return
    let live = true
    async function refresh() {
      try {
        const n = await passTotal()
        if (live) { setCount(n); setFailed(false) }
      } catch {
        if (live && initial===undefined) setFailed(true)
      }
    }
    void refresh()
    const foreground = () => { if (!document.hidden) void refresh() }
    document.addEventListener('visibilitychange',foreground)
    return ()=>{ live=false; document.removeEventListener('visibilitychange',foreground) }
  },[offline,retry,initial])
  return <div className="pass-count" role="status" aria-live="polite" aria-atomic="true">
    <Bot aria-hidden="true"/>
    {offline ? '离线挑战 · 不计入全站统计' : failed ?
      <button onClick={()=>{setFailed(false);setRetry(n=>n+1)}}>统计暂不可用，重试<RefreshCw/></button>
    : <>已有 <b>{count===null ? '…' : count.toLocaleString('zh-CN')}</b> 位「人机」通过测试</>}
  </div>
}

