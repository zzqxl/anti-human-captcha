import type { OnlineRound } from '../lib/challenge'
import { boardHeight } from '../../shared/protocol.mjs'
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { Crosshair, Hand, MousePointer2, ScanLine, ZoomIn } from 'lucide-react'
import { SAMPLE_LIMIT, START_RADIUS } from '../core/rules'
import {
  closest, contains, distance, judgePrecision, localPixel, makeBoard, samePixel,
  type Shape, type Board, type Break, type Pixel, type PrecisionResult, type Sample,
} from '../core/precision'
import { paintLens } from '../lib/drawing'
import { sound } from '../lib/audio'
import { useCount, useInterruption } from '../lib/timing'
import { BoardView } from './BoardView'

type Stroke = { pointer: number; samples: Sample[]; start: number; board: Board }

export function Precision({ finish, online }: { online?: OnlineRound; finish: (result: PrecisionResult) => void }) {
  const area = useRef<HTMLDivElement>(null)
  const offer = useRef<Promise<Shape|null> | null>(null)
  const [board, setBoard] = useState<Board>()
  const [samples, setSamples] = useState<Sample[]>([])
  const [hint, setHint] = useState(false)
  const stroke = useRef<Stroke | null>(null)
  const frame = useRef(0)
  const ended = useRef(false)

  function end(stop?: Break) {
    const data = stroke.current
    if (!data || ended.current) return
    ended.current = true
    stroke.current = null
    cancelAnimationFrame(frame.current)
    finish(judgePrecision({ board: data.board, samples: data.samples, stop }))
  }
  useInterruption(() => end('interrupted'))
  const endRef = useRef(end)
  useLayoutEffect(() => { endRef.current = end })
  useLayoutEffect(() => {
    const parent = area.current!
    let disposed = false
    let ready = !online
    let shape: Shape | undefined
    let last = 0
    function layout() {
      if (!ready || disposed) return
      const w = parent.clientWidth
      if (w === last || w < 100 || ended.current) return
      last = w
      if (stroke.current) { endRef.current('interrupted'); return }
      setBoard(makeBoard(w,boardHeight(w),shape))
    }
    if (online) {
      offer.current ??= online.task('precision')
      void offer.current.then(value=>{ shape=value ?? undefined; ready=true; layout() })
    } else layout()
    const observer = new ResizeObserver(layout)
    observer.observe(parent)
    return () => { disposed=true; observer.disconnect(); cancelAnimationFrame(frame.current) }
  }, [online])

  function start(e: PointerEvent<HTMLDivElement>) {
    if (!board || ended.current || e.button !== 0) return
    if (stroke.current) { end('interrupted'); return }
    e.preventDefault()
    const first = localPixel({x:e.clientX,y:e.clientY},e.currentTarget.getBoundingClientRect(),board)
    if (distance(first, board.a) > START_RADIUS || !contains(board, first)) { setHint(true); return }
    const samples = [{ ...first, t: 0 }]
    setHint(false)
    stroke.current = { pointer: e.pointerId, samples, start: e.timeStamp, board }
    if (e.currentTarget.hasPointerCapture(e.pointerId) === false) {
      try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* pointerleave handles uncaptured input */ }
    }
    setSamples(samples.slice())
    sound('click')
  }
  function collect(e: PointerEvent<HTMLDivElement>, release = false) {
    const data = stroke.current
    if (!data || data.pointer !== e.pointerId) return
    e.preventDefault()
    if (!release && e.pointerType === 'mouse' && !(e.buttons & 1)) { end('interrupted'); return }
    const rect = e.currentTarget.getBoundingClientRect()
    const coalesced = e.nativeEvent.getCoalescedEvents?.() ?? []
    for (const event of [...coalesced, e.nativeEvent]) {
      const p = localPixel({x:event.clientX, y:event.clientY},rect,data.board)
      const prev = data.samples[data.samples.length - 1]
      if (!contains(data.board, p)) { end('outside'); return }
      if (samePixel(p, prev)) continue
      if (data.samples.length >= SAMPLE_LIMIT) { end('overflow'); return }
      data.samples.push({ ...p, t: Math.max(prev.t, event.timeStamp - data.start) })
    }
    if (release) { end(); return }
    if (!frame.current) frame.current = requestAnimationFrame(() => {
      frame.current = 0
      if (stroke.current) setSamples(stroke.current.samples.slice())
    })
  }

  return <>
    <div ref={area} className="draw-space">
      {board && <BoardView board={board} samples={samples} bindings={{
        onPointerDown: start, onPointerMove: e => collect(e), onPointerUp: e => collect(e, true),
        onPointerCancel: () => end('interrupted'), onLostPointerCapture: () => end('interrupted'),
        onPointerLeave: e => {
          if (e.pointerId === stroke.current?.pointer && !e.currentTarget.hasPointerCapture(e.pointerId)) end('outside')
        },
        onContextMenu: e => e.preventDefault(), onDragStart: e => e.preventDefault(),
      }}/>}
    </div>
    <div className={`draw-instruction ${hint ? 'bad' : ''}`} role="status">
      {!board ? <>正在准备画板……</> : hint ? <><Crosshair/>请从 A 点中心按下</> : samples.length ? <><Hand/>保持按住，到达 B 点后松开</>
        : <><MousePointer2/>从 A 点按下即可开始</>}
    </div>
  </>
}

function Lens({ result, focus }: { result: PrecisionResult; focus: Pixel }) {
  const [zoom, setZoom] = useState(() => result.max >= 6 ? 8 : 12)
  const [split, setSplit] = useState(false)
  const ref = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    const node = ref.current!
    function draw() { setSplit(!!paintLens(node, result, focus, zoom)) }
    draw()
    const observer = new ResizeObserver(draw)
    observer.observe(node)
    return () => observer.disconnect()
  }, [result, focus, zoom])
  const error = closest(focus, result.ideal).distance
  return <div className="lens">
    <canvas ref={ref} aria-label={`局部放大 ${zoom} 倍，偏差 ${error.toFixed(2)} 像素`}/>
    <button type="button" title="切换放大倍率" aria-label={`切换放大倍率，当前 ${zoom} 倍`} onClick={() => setZoom(zoom >= 20 ? 8 : zoom+4)}><ZoomIn/>{zoom}×</button>
    <span>{split ? '分屏 · ' : ''}{error.toFixed(2)} px</span>
  </div>
}

function Metrics({ result }: { result: PrecisionResult }) {
  const max = useCount(result.max)
  const valid = !!result.actual.length
  return <div className="metrics">
    <p>最大偏差</p>
    <strong className={result.ok ? 'good' : 'bad'}>{valid ? max.toFixed(2) : '—'}<small>px</small></strong>
    <dl>
      <div><dt>平均偏差</dt><dd>{valid ? result.mean.toFixed(2) : '—'} px</dd></div>
      <div><dt>允许偏差</dt><dd>0 px</dd></div>
    </dl>
  </div>
}

export function PrecisionDetails({ result }: { result: PrecisionResult }) {
  const { trace, peak, actual } = result
  const [focus, setFocus] = useState(peak)
  const ref = useRef(0)
  useEffect(() => () => cancelAnimationFrame(ref.current), [])

  function inspect(e: PointerEvent<HTMLDivElement>) {
    if (!actual.length || (e.pointerType === 'touch' && !e.buttons)) return
    const p = localPixel({x:e.clientX,y:e.clientY},e.currentTarget.getBoundingClientRect(),trace.board)
    cancelAnimationFrame(ref.current)
    ref.current = requestAnimationFrame(() => setFocus(closest(p, actual).point))
  }
  return <div className={`review-body ${result.ok ? 'matched' : ''}`}>
    <BoardView board={trace.board} samples={trace.samples} focus={focus} result={result} bindings={{
      tabIndex: 0, role: 'group', 'aria-label': '移动指针、触摸拖动或用左右键查看局部像素',
      onPointerMove: inspect, onPointerDown: inspect, onKeyDown: e => {
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          e.preventDefault()
          const index = actual.findIndex(p => samePixel(focus,p))
          setFocus(actual[index + (e.key === 'ArrowRight' ? 1 : -1)] ?? focus)
        }
        if (e.key === 'Home') setFocus(peak)
      },
    }}/>
    <div className="legend">
      <span>理想路径</span><span>实际轨迹</span>
      {actual.length > 0 && <button type="button" className="text-btn" onClick={() => setFocus(peak)}><ScanLine/>定位最大偏差</button>}
    </div>
    <div className="pixel-details">
      {actual.length ? <Lens result={result} focus={focus}/> : <div className="empty-trace"><ScanLine/>未生成连续轨迹</div>}
      <Metrics result={result}/>
    </div>
  </div>
}
