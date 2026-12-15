import { raster, type Pixel } from '../src/core/precision'
import { localOnly, tell, type Step } from './contract'

const wait = (ms: number) => new Promise<void>(resolve => setTimeout(resolve,ms))
const paint = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
const ms = (start: number) => {
  const elapsed = performance.now()-start
  return elapsed ? elapsed.toFixed(2) + ' ms' : '低于时钟分辨率'
}
const log = (index: number,step: Step) => tell({type:'log',index,step})

// Only the local scene document hosts this driver. All data comes from
// visible components. The driver has no reference to dispatch or scores.
export async function runLocal(signal: AbortSignal) {
  localOnly()
  if (location.pathname !== '/scene.html' || !document.querySelector('.local-run')) return
  function guard() {
    if (signal.aborted) throw new Error('本次运行已结束')
    if (document.hidden) throw new Error('页面已进入后台，请回到前台后重跑。')
  }
  async function find<T extends HTMLElement = HTMLElement>(selector: string): Promise<T> {
    const start = performance.now()
    while (performance.now()-start < 17_000) {
      guard()
      const node = document.querySelector<T>(selector)
      if (node) return node
      await paint()
    }
    throw new Error('未在限时内等到关卡画面，请重新运行。')
  }
  async function submitStep(index: number, title: string, detail: string, selector: string) {
    await find('.has-result')
    await wait(720)
    const ok = !!document.querySelector('.status.good')
    const verdict = document.querySelector(selector)?.textContent?.replace(/(ms|s|px)$/,' $1').trim()
      ?? document.querySelector('.has-result h2')?.textContent ?? '无有效成绩'
    log(index,{title, detail, verdict, ok})
    await wait(580)
    const next = await find<HTMLButtonElement>('.has-result .actions .primary')
    next.click()
  }

  const check = await find('.check-box')
  await wait(1300)
  guard()
  const total = performance.now()
  check.click()
  log(0,{title:'反应速度',detail:'等待验证组件初始化'})
  const begin = await find('.reaction-task .begin')
  await wait(800)
  guard()
  begin.click()
  log(0,{title:'反应速度',detail:'目标出现后，在后续绘制帧提交指针输入'})
  const target = await find('.target-area .target')
  const box = target.getBoundingClientRect()
  const center = { x: box.left + box.width/2, y: box.top + box.height/2 }
  target.dispatchEvent(new PointerEvent('pointerdown',{ bubbles:true, pointerId:71, pointerType:'mouse', isPrimary:true,
    button:0, buttons:1, clientX:center.x, clientY:center.y }))
  await submitStep(0,'反应速度',`点击 (${Math.round(center.x)}, ${Math.round(center.y)}) · 限时 50 ms`,'.reaction-result .big-measure')

  log(1,{title:'计算能力',detail:'读取随机九位数并相乘'})
  const startMath = await find('.math-task .begin')
  await wait(620)
  guard()
  startMath.click()
  const formula = await find('.math-task .equation:not(.masked)')
  const [first,second] = Array.from(formula.children, node => (node.textContent ?? '').replace(/\D/g,''))
  const before = performance.now()
  const answer = (BigInt(first) * BigInt(second)).toString()
  const computation = ms(before)
  const field = await find<HTMLInputElement>('.math-task input')
  field.value = answer
  field.dispatchEvent(new InputEvent('input',{ bubbles:true,data:answer,inputType:'insertText' }))
  const submit = await find<HTMLButtonElement>('.math-entry button')
  submit.click()
  await submitStep(1,'计算能力',`${first} × ${second}\n= ${answer}\nBigInt 运算 ${computation}`,'.math-summary b')

  log(2,{title:'精准控制',detail:'从画布读取端点坐标'})
  const board = await find('.draw-space .board')
  await wait(720)
  guard()
  const [a,b] = Array.from(board.querySelectorAll('.pin-caption'), el => {
    const [x,y] = (el.textContent ?? '').match(/\d+/g)!.map(Number)
    return {x,y}
  })
  const compute = performance.now()
  const pixels = raster(a,b)
  const generated = ms(compute)
  const rect = board.getBoundingClientRect()
  const width = board.clientWidth, height = board.clientHeight
  function send(type: 'pointerdown'|'pointermove'|'pointerup', p: Pixel) {
    board.dispatchEvent(new PointerEvent(type,{
      bubbles:true, cancelable:true, pointerType:'pen', pointerId:72, isPrimary:true, button:0,
      buttons:type === 'pointerup' ? 0 : 1, // Some engines truncate synthetic pointer coordinates. Use the
      // nearest addressable CSS pixel, including half-pixel layout offsets.
      clientX:Math.ceil(rect.left+p.x*rect.width/width-.5),
      clientY:Math.ceil(rect.top+p.y*rect.height/height-.5),
    }))
  }
  const info = `A (${a.x}, ${a.y}) → B (${b.x}, ${b.y})\n生成 ${pixels.length} 个像素 · ${generated}`
  log(2,{title:'精准控制',detail:info})
  const drawing = performance.now()
  send('pointerdown',a)
  const batch = Math.max(1,Math.ceil(pixels.length/82))
  for (let i=1; i<pixels.length; i++) {
    if (i%batch === 0) { await paint(); guard() }
    send('pointermove',pixels[i])
  }
  send('pointerup',b)
  const sent = ms(drawing)
  await submitStep(2,'精准控制',info + '\n分帧输入 ' + sent,'.metrics strong')
  log(3,{title:'最终报告',detail:'由本轮三项成绩计算身份'})
  const report = await find('.report h1')
  const ok = !!document.querySelector('.report.allowed')
  log(3,{title:'最终报告',detail:'全流程含等候和展示 ' + ((performance.now()-total)/1000).toFixed(2) + ' s',verdict:report.innerText,ok})
}
