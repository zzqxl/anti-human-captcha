import { closest, distance, maxJump, samePixel, type Board, type Pixel, type PrecisionResult } from '../core/precision'

export function prepare(canvas: HTMLCanvasElement, width: number, height: number) {
  const ratio = Math.min(window.devicePixelRatio || 1, 3)
  const w = Math.round(canvas.clientWidth * ratio)
  const h = Math.round(canvas.clientHeight * ratio)
  const ctx = canvas.getContext('2d')
  if (!ctx || !width || !height || !w || !h) return
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h }
  ctx.setTransform(w / width, 0, 0, h / height, 0, 0)
  ctx.clearRect(0, 0, width, height)
  return ctx
}

const blue = '#2567f9'
const red = '#f14c36'
const green = '#049877'

function path(ctx: CanvasRenderingContext2D, pixels: Pixel[], jump = Infinity) {
  ctx.beginPath()
  pixels.forEach((p, i) => {
    if (!i || distance(p, pixels[i-1]) > jump) ctx.moveTo(p.x, p.y)
    else ctx.lineTo(p.x, p.y)
  })
  ctx.stroke()
}

export function paintBoard(canvas: HTMLCanvasElement, board: Board, samples: Pixel[], result?: PrecisionResult, focus?: Pixel) {
  const { width, height, a, b } = board
  const ctx = prepare(canvas, width, height)
  if (!ctx) return
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  if (result) {
    ctx.lineWidth = 2.5
    ctx.strokeStyle = blue
    path(ctx, [a,b])
  }
  if (samples.length) {
    ctx.lineWidth = 2.65
    ctx.strokeStyle = result ? result.ok ? green : red : '#1a59db'
    path(ctx, samples, maxJump(board))
  }
  if (focus && result?.actual.length) {
    const foot = closest(focus, result.ideal).point
    ctx.lineWidth = 1.6
    ctx.strokeStyle = '#203758'
    ctx.setLineDash([3,3])
    path(ctx, [focus,foot])
    ctx.setLineDash([])
    ctx.beginPath()
    ctx.arc(focus.x, focus.y, 10, 0, Math.PI*2)
    ctx.strokeStyle = '#fff'
    ctx.lineWidth = 5
    ctx.stroke()
    ctx.lineWidth = 2.4
    ctx.strokeStyle = result.ok ? green : red
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(focus.x, focus.y, 3.8, 0, Math.PI * 2)
    ctx.fillStyle = ctx.strokeStyle
    ctx.fill()
  }
  ctx.restore()
}

function magnify(ctx: CanvasRenderingContext2D, result: PrecisionResult, center: Pixel, zoom: number,
  x: number, y: number, w: number, h: number) {
  ctx.save()
  ctx.beginPath()
  ctx.rect(x, y, w, h)
  ctx.clip()
  const ox = Math.floor(x + w/2) - zoom/2
  const oy = Math.floor(y + h/2) - zoom/2
  ctx.beginPath()
  for (let i = ox % zoom; i <= x+w; i+=zoom) {
    ctx.moveTo(i+.5,y); ctx.lineTo(i+.5,y+h)
  }
  for (let i = oy % zoom; i <= y+h; i+=zoom) {
    ctx.moveTo(x,i+.5); ctx.lineTo(x+w,i+.5)
  }
  ctx.strokeStyle = '#dde6f2'
  ctx.lineWidth = .8
  ctx.stroke()
  const seen = new Set<number>()
  for (const pixels of [result.ideal, result.actual]) {
    const reference = pixels === result.ideal
    ctx.fillStyle = reference ? blue : result.ok ? green : red
    for (const p of pixels) {
      const px = ox+(p.x-center.x)*zoom
      const py = oy+(p.y-center.y)*zoom
      if (px+zoom<x || py+zoom<y || px>x+w || py>y+h) continue
      const key = p.y*result.trace.board.width + p.x
      const inset = !reference && seen.has(key) ? zoom*.23 : .5
      if (reference) seen.add(key)
      ctx.fillRect(px+inset,py+inset,zoom-inset*2,zoom-inset*2)
    }
  }
  ctx.restore()
  return (p: Pixel) => ({x:ox+(p.x-center.x+.5)*zoom, y:oy+(p.y-center.y+.5)*zoom})
}

export function paintLens(canvas: HTMLCanvasElement, result: PrecisionResult, focus: Pixel, zoom: number) {
  const w = canvas.clientWidth, h = canvas.clientHeight
  const ctx = prepare(canvas, w, h)
  if (!ctx || !result.ideal.length || !result.actual.length) return
  const { point: foot, distance: error } = closest(focus,result.ideal)
  const split = Math.abs(focus.x-foot.x)*zoom > w - 2*zoom || Math.abs(focus.y-foot.y)*zoom > h - 2*zoom
  if (split) {
    // Two separate crops keep both real pixel neighbourhoods visible, even
    // for offsets that could not fit at 8×. No stretching across the break.
    const left = magnify(ctx,result,foot,zoom,0,0,w/2-3,h)
    const right = magnify(ctx,result,focus,zoom,w/2+3,0,w/2-3,h)
    ctx.fillStyle = '#ced9eb'
    ctx.fillRect(w/2-1,0,2,h)
    ctx.strokeStyle = '#0e244c'
    ctx.lineWidth = 1.5
    for (const point of [left(foot),right(focus)]) ctx.strokeRect(point.x-zoom/2,point.y-zoom/2,zoom,zoom)
  } else {
    const middle = {x: Math.round((focus.x+foot.x)/2), y: Math.round((focus.y+foot.y)/2)}
    const pos = magnify(ctx,result,middle,zoom,0,0,w,h)
    const a = pos(foot), b = pos(focus)
    ctx.strokeStyle = '#142d55'
    ctx.lineWidth = 1.5
    if (error > 1) {
      ctx.setLineDash([3,2])
      path(ctx, [a,b])
      ctx.setLineDash([])
    }
    for (const p of [a,b]) {
      ctx.strokeStyle = '#102547'
      ctx.strokeRect(p.x-zoom/2,p.y-zoom/2,zoom,zoom)
      ctx.fillStyle = 'white'
      ctx.beginPath()
      ctx.arc(p.x,p.y,zoom*.16,0,Math.PI*2)
      ctx.fill()
      if (samePixel(focus,foot)) break
    }
  }
  return split
}
