import { useEffect, useRef, useState, type ComponentProps } from 'react'
import type { OnlineRound } from '../lib/challenge'
import type { Member } from '../members/Member'

async function load(online?:OnlineRound) {
  const count=await online?.unlock()
  // This output chunk is kept outside the static deployment. The API requires
  // a single-use, HttpOnly permission issued only by the final round check.
  const {Member:View}=await import('../members/Member')
  return {View,count}
}

type Props = ComponentProps<typeof Member> & {online?:OnlineRound}

export function MemberGate({online,...props}:Props) {
  const pending = useRef<ReturnType<typeof load> | null>(null)
  const [attempt,setAttempt]=useState(0)
  const [failed,setFailed]=useState(false)
  const [access,setAccess]=useState<Awaited<ReturnType<typeof load>>>()
  useEffect(()=>{
    let live=true
    pending.current ??= load(online)
    pending.current.then(result=>{ if (live) setAccess(result) },()=>{ if (live) setFailed(true) })
    return ()=>{ live=false }
  },[online,attempt])
  if (access) return <access.View {...props} count={access.count}/>
  return <section className="panel analysis stage-in" aria-live="polite">
    <h1>{failed ? '暂时无法确认本轮结果' : '正在核对本轮结果'}</h1>
    {failed && <>
      <p className="subtitle">请检查网络后重试。若本轮已过期，请重新验证。</p>
      <div className="actions">
        <button className="primary" onClick={()=>{
          pending.current=null
          setFailed(false)
          setAttempt(n=>n+1)
        }}>重试</button>
        <button className="outline" onClick={props.reset}>重新验证</button>
      </div>
    </>}
  </section>
}

