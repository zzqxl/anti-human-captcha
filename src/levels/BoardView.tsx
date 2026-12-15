import { useLayoutEffect, useRef, type HTMLAttributes } from 'react'
import type { Pixel, Board, PrecisionResult } from '../core/precision'
import { paintBoard } from '../lib/drawing'

function Pin({ at, name, board }: { at: Pixel; name: 'A' | 'B'; board: Board }) {
  const high = at.y < board.height / 2
  return <span className={`pin pin-${name} ${high ? 'high' : 'low'}`}
    style={{left: at.x / board.width * 100 + '%', top: at.y / board.height * 100 + '%'}}>
    <span className="pin-caption"><b>{name}</b>({at.x}, {at.y})</span>
  </span>
}

export function BoardView({ board, samples, result, focus, bindings = {} }: {
  board: Board; samples: Pixel[]; result?: PrecisionResult; focus?: Pixel; bindings?: HTMLAttributes<HTMLDivElement>
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const draw = useRef<() => void>(() => {})
  useLayoutEffect(() => {
    draw.current = () => paintBoard(canvas.current!, board, samples, result, focus)
    draw.current()
  }, [board, samples, result, focus])
  useLayoutEffect(() => {
    const repaint = () => draw.current()
    const observer = new ResizeObserver(repaint)
    observer.observe(canvas.current!)
    window.addEventListener('resize', repaint)
    return () => { observer.disconnect(); window.removeEventListener('resize', repaint) }
  }, [])
  return <div className={`board ${result ? 'review' : samples.length ? 'drawing' : 'ready'}`}
    style={{ aspectRatio: board.width + ' / ' + board.height }} {...bindings}>
    <canvas aria-label="逻辑像素绘图区" ref={canvas}/>
    <Pin at={board.a} name="A" board={board}/>
    <Pin at={board.b} name="B" board={board}/>
  </div>
}
