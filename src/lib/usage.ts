import { dayNumber, usageEvents } from '../../shared/protocol.mjs'

const key='humancheck.visit-day.1'
type EventName = typeof usageEvents[number]

function submit(data: {event:EventName} | {event:'view';gap:number}) {
  if (!/^https?:$/.test(location.protocol)) return
  // Best effort only. Telemetry must never stall a transition or the timers.
  void fetch(new URL('./api/usage',location.href),{
    method:'POST', headers:{'Content-Type':'application/json'},
    body:JSON.stringify(data),credentials:'omit',cache:'no-store',
    referrerPolicy:'no-referrer',keepalive:true,
  }).catch(()=>{})
}

export function track(event:EventName) { submit({event}) }

export function pageView() {
  if (!/^https?:$/.test(location.protocol)) return
  function count() {
    const today=dayNumber(Date.now())
    let gap=-1
    try {
      const prev=localStorage.getItem(key)
      localStorage.setItem(key,String(today))
      gap=prev && /^\d{1,6}$/.test(prev) ? Math.min(90,Math.max(0,today-Number(prev))) : -2
    } catch { /* If storage is blocked, count only the page view. */ }
    submit({event:'view',gap})
  }
  if (navigator.locks) void navigator.locks.request(key,count).catch(count)
  else count()
}

export function clearVisitDay() { localStorage.removeItem(key) }

