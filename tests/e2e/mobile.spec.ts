import { test, expect, click, practice, endpoints, assertWidth } from './helpers'

test.use({ viewport:{width:390,height:844},hasTouch:true,deviceScaleFactor:3 })

test('one tap starts arithmetic and keeps the field and submit visible above the keyboard',async({ page })=>{
  await practice(page,'计算能力')
  await page.evaluate(()=>{
    const root=document.querySelector('.math-task')!
    const controls: string[]=[]
    const read=()=>{ controls.push(...Array.from(root.querySelectorAll('button'),button=>button.textContent!)) }
    read()
    new MutationObserver(read).observe(root,{childList:true,subtree:true})
    Object.assign(window,{mathControls:controls})
  })
  await page.getByText('开始验证').tap()
  await page.setViewportSize({width:390,height:425})
  // Inspect all the conditions in the same browser frame. Multiple locator
  // round trips and screenshot tracing can consume the one-second window.
  const snapshot = await page.waitForFunction(() => {
    const eq = document.querySelector('.equation:not(.masked)')
    const submit = document.querySelector('.math-entry button')
    if (!eq || !submit || submit.hasAttribute('disabled')) return false
    const { x, y, bottom, right } = submit.getBoundingClientRect()
    const operands = Array.from(eq.children, el=>BigInt(el.textContent!.replace(/\D/g,'')))
    return {
      answer:String(operands[0]*operands[1]),
      visible:x>=0 && y>=0 && bottom<=innerHeight && right<=innerWidth,
      focused:document.activeElement === document.querySelector('.math-entry input'),
    }
  })
  const result = await snapshot.jsonValue()
  if (!result) throw new Error('No active arithmetic task')
  const { answer, visible, focused } = result
  expect(visible).toBe(true)
  expect(focused).toBe(true)
  await page.keyboard.insertText(answer)
  await page.keyboard.press('Enter')
  await page.setViewportSize({width:390,height:844})
  await expect(page.locator('.status')).toHaveText('验证通过')
  await expect(page.locator('.answer')).toHaveText(answer)
  const seen = await page.evaluate(()=>Array.from(new Set((window as Window & {mathControls?:string[]}).mathControls)))
  expect(seen).toEqual(['开始验证','提交'])
  await assertWidth(page)
})

test('touch, rotation and real pointer cancellation',async({page,browserName,context})=>{
  test.skip(browserName!=='chromium','Native multi-point touch events via Chromium CDP')
  await practice(page,'精准控制')
  const cdp = await context.newCDPSession(page)
  const emit = async (type:'touchStart'|'touchMove'|'touchEnd'|'touchCancel', x?:number,y?:number)=>{
    await cdp.send('Input.dispatchTouchEvent',{type,touchPoints: x===undefined ? [] : [{x,y:y!,id:1}]})
  }
  const [a,b] = await endpoints(page)
  await emit('touchStart',a.x,a.y)
  for(let i=1;i<=28;i++) {
    const f=i/28
    await emit('touchMove',a.x+(b.x-a.x)*f,a.y+(b.y-a.y)*f+8*Math.sin(f*Math.PI))
  }
  await emit('touchEnd')
  await expect(page.locator('.lens')).toBeVisible()
  await expect(page.locator('.trace-warning')).toHaveCount(0)
  expect(await page.evaluate(()=>scrollY)).toBe(0)
  await page.locator('.lens button').tap()
  await page.setViewportSize({width:844,height:390})
  await assertWidth(page)
  await page.setViewportSize({width:390,height:844})
  await click(page,'再试一次')
  const [start] = await endpoints(page)
  await emit('touchStart',start.x,start.y)
  await emit('touchMove',start.x+6,start.y)
  await emit('touchCancel')
  await expect(page.locator('.trace-warning')).toHaveText('验证中断')
  await click(page,'再试一次')
  const [other] = await endpoints(page)
  await emit('touchStart',other.x,other.y)
  await page.setViewportSize({width:430,height:932})
  await expect(page.locator('.trace-warning')).toHaveText('验证中断')
  await emit('touchEnd')
})

test('mobile viewports have a single complete start screen and no horizontal overflow',async({page,browserName})=>{
  test.skip(browserName!=='chromium','Viewport matrix runs once')
  await page.goto('/')
  for(const [width,height] of [[360,800],[390,844],[393,852],[430,932]]) {
    await page.setViewportSize({width,height})
    await expect(page.getByRole('checkbox')).toBeInViewport({ratio:1})
    await assertWidth(page)
    expect(await page.evaluate(()=>document.documentElement.scrollHeight-innerHeight)).toBeLessThanOrEqual(1)
  }
})
