import { useEffect, useLayoutEffect, useRef, useState } from 'react'

// A queued pointer event may predate a target even if its handler runs later.
export function eventTime(timeStamp: number) {
  const now = performance.now()
  return timeStamp > 0 && timeStamp <= now && now - timeStamp < 60_000 ? timeStamp : now
}

export function useInterruption(callback: () => void) {
  const latest = useRef(callback)
  useLayoutEffect(() => { latest.current = callback })
  useEffect(() => {
    function stop() { latest.current() }
    function visibility() { if (document.hidden) stop() }
    document.addEventListener('visibilitychange', visibility)
    window.addEventListener('pagehide', stop)
    window.addEventListener('blur', stop)
    return () => {
      document.removeEventListener('visibilitychange', visibility)
      window.removeEventListener('pagehide', stop)
      window.removeEventListener('blur', stop)
    }
  }, [])
}

export function useCount(to: number, duration = 560) {
  const [value, setValue] = useState(0)
  useLayoutEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setValue(to)
      return
    }
    const start = performance.now()
    let frame: number
    function update() {
      const p = Math.min((performance.now() - start) / duration, 1)
      setValue(p === 1 ? to : to * (1 - (1 - p) ** 4))
      if (p < 1) frame = requestAnimationFrame(update)
    }
    update()
    return () => cancelAnimationFrame(frame)
  }, [duration, to])
  return value
}
