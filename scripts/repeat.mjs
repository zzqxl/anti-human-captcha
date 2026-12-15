import { approvedRequest } from './requests.mjs'
import { strict as assert } from 'node:assert'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium } from '@playwright/test'
import { loadEnv, preview } from 'vite'
import { chromiumOptions } from './browser.mjs'

const server = await preview({preview:{port:4458},logLevel:'error'})
let browser
const results = [], errors = []
try {
  const home = server.resolvedUrls.local[0]
  const site = new URL(loadEnv('production',process.cwd()).VITE_SITE_URL || '/',home).href
  browser = await chromium.launch(chromiumOptions())
  const page = await browser.newPage({viewport:{width:1366,height:768},locale:'zh-CN'})
  page.setDefaultTimeout(8000)
  const session = await page.context().newCDPSession(page)
  const click = name=>page.getByRole('button',{name,exact:true}).click()
  page.on('console',message=>{ if(message.type()==='error') errors.push(message.text()) })
  page.on('pageerror',error=>errors.push(error.message))
  page.on('request',req=>{
    if (req.url().startsWith('http') && (!req.url().startsWith(home) || !approvedRequest(req))) errors.push(req.url())
  })
  await page.addInitScript(()=>{
    // Never pass a challenge or result to an external share sheet in a test.
    window.sent = []
    Object.defineProperty(navigator,'share',{value:async payload=>{
      window.sent.push(payload)
      if (window.sent.length===2) throw new DOMException('cancelled','AbortError')
      if (window.sent.length===3) throw new DOMException('blocked','NotAllowedError')
    }})
    window.copied = []
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copied.push(text)}}})
    window.measure = ()=>{
      const gaps = [], longTasks=[]
      let previous, frame, observer
      function update(now) {
        if(previous!==undefined) gaps.push(now-previous)
        previous=now
        frame=requestAnimationFrame(update)
      }
      if(PerformanceObserver.supportedEntryTypes.includes('longtask')){
        observer=new PerformanceObserver(list=>longTasks.push(...list.getEntries().map(e=>e.duration)))
        observer.observe({type:'longtask'})
      }
      frame=requestAnimationFrame(update)
      window.stopMeasuring=()=>{
        cancelAnimationFrame(frame)
        observer?.disconnect()
        const n=gaps.length
        const fps=1000*n/gaps.reduce((a,b)=>a+b,0)
        gaps.sort((a,b)=>a-b)
        return {frames:n,meanFPS:+fps.toFixed(2),medianMs:+gaps[Math.floor(n*.5)].toFixed(2),
          p95Ms:+gaps[Math.floor(n*.95)].toFixed(2),maxMs:+gaps[n-1].toFixed(2),
          slowerThan25ms:gaps.filter(g=>g>25).length,longTasks}
      }
    }
  })
  await page.goto(home+'?refer=private#details',{waitUntil:'networkidle'})
  for (let i=1;i<=3;i++) {
    await page.evaluate(()=>window.measure())
    await page.getByRole('checkbox').click()
    await click('开始验证')
    await page.locator('.target-area').click()
    await page.locator('.invalid-reaction').waitFor()
    assert.match(await page.locator('.round-info').innerText(),/本轮第 1 次/)
    await click('继续下一项')
    await click('开始验证')
    await page.locator('.equation:not(.masked)').waitFor()
    await page.keyboard.insertText('375')
    await page.locator('.answer').waitFor()
    await page.waitForTimeout(580)
    await click('继续下一项')
    await page.locator('.pin-B').waitFor()
    await page.waitForTimeout(570)
    const [a,b]=await page.locator('.pin').evaluateAll(nodes=>nodes.map(node=>{
      const r=node.getBoundingClientRect()
      return {x:r.x+r.width/2,y:r.y+r.height/2}
    }))
    await page.mouse.move(a.x,a.y)
    await page.mouse.down()
    for(let j=1;j<=54;j++){
      const f=j/54
      await page.mouse.move(a.x+(b.x-a.x)*f,a.y+(b.y-a.y)*f+(6+i)*Math.sin(f*Math.PI*2))
    }
    await page.mouse.up()
    await page.locator('.lens').waitFor()
    await page.waitForTimeout(810)
    await click('查看报告')
    await page.locator('.report.denied').waitFor()
    await page.waitForTimeout(730)
    const animation=await page.evaluate(()=>window.stopMeasuring())
    assert.equal(await page.locator('.report-line .bad').count(),3)
    await click('分享挑战')
    await click('系统分享')
    if (i===3) await page.getByText('挑战链接已复制').waitFor()
    const {payload,copied} = await page.evaluate(()=>({payload:window.sent.at(-1),copied:window.copied}))
    assert.equal(payload.url,site)
    assert.deepEqual(Object.keys(payload).sort(),['text','title','url'])
    assert.deepEqual(copied,i<3 ? [] : [site])
    await click('关闭')
    await click('重新验证')
    await page.locator('.check-box').waitFor()
    await page.waitForTimeout(500)
    const records=await page.evaluate(()=>JSON.parse(localStorage.getItem('humancheck.scores.1')))
    for(const level of ['reaction','math','precision']) {
      assert.equal(records.challenge[level].attempts,i)
      assert.equal(records.challenge[level].passed,0)
    }
    assert.deepEqual(records.practice,{})
    await session.send('HeapProfiler.collectGarbage')
    const memory=await session.send('Memory.getDOMCounters')
    const result={round:i,animation,memory}
    console.log(result)
    results.push(result)
  }
  assert.deepEqual(errors,[])
  assert.equal(results[2].memory.documents,results[1].memory.documents)
  assert.ok(results[2].memory.jsEventListeners<=results[1].memory.jsEventListeners+1)
  await page.reload()
  await page.locator('.check-box').waitFor()
  await click('单关练习')
  await click('正式')
  assert.equal(await page.locator('.records dd').count(),6)
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('humancheck.scores.1')).challenge.precision.attempts),3)
  console.log('3 rounds, share completion / cancellation / fallback, records after refresh passed.')
} finally {
  await mkdir('.artifacts',{recursive:true})
  await writeFile('.artifacts/repeat.json',JSON.stringify({results,errors},null,2))
  await browser?.close()
  await server.close()
}

