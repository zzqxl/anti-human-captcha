// Only exercise the ephemeral loopback test server. Never write test passes to the public ledger.
import { randomBytes } from 'node:crypto'
import { strict as assert } from 'node:assert'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium,firefox,webkit } from '@playwright/test'
import { preview } from 'vite'
import { approvedRequest } from './requests.mjs'
import { chromiumOptions } from './browser.mjs'

const engine=process.env.HC_ENGINE || 'chromium'
const tls=process.argv.includes('--tls')
const staging = tls || process.argv.includes('--staging')
const retryCheck = process.argv.includes('--retry')
if (!staging) process.env.HC_STATS_TOKEN=randomBytes(32).toString('hex')
const service = staging ? null : await preview({preview:{port:4460},logLevel:'error'})
const home = tls ? 'https://127.0.0.1:4463/humantest/' : staging ? 'http://127.0.0.1:4461/humantest/' : 'http://127.0.0.1:4460/'
const address = new URL('./api/pass-count',home).href
const output = '.artifacts/ledger-'+engine+(staging ? '-nginx' : '')+(retryCheck ? '-retry' : '')+'/'
const errors = []
const writes = []
const checks = []
let moduleUrl
let interruptedModule
let browser
async function fixture(width,height) {
  const touch = width<600
  const page = await browser.newPage({ignoreHTTPSErrors:tls,viewport:{width,height},hasTouch:touch,isMobile:touch && engine!=='firefox',
    deviceScaleFactor:touch ? 2:1,locale:'zh-CN'})
  page.setDefaultTimeout(9500)
  await page.route('**/*',async route=>{
    const req = route.request()
    if(!req.url().startsWith(home)) { errors.push('Non-test origin'); return route.abort() }
    if (!approvedRequest(req)) errors.push('Unexpected request '+new URL(req.url()).pathname)
    if (retryCheck && writes.length===4 && req.url().includes('/assets/Member-')) {
      // Drop the first permitted download after the server has consumed its cookie.
      interruptedModule=req.url()
      const response=await route.fetch()
      assert.equal(response.status(),200)
      assert.match(response.headers()['cache-control'],/no-store/)
      return route.abort('connectionreset')
    }
    if(req.url()===address && req.method()==='POST') {
      const json=req.postDataJSON()
      assert.deepEqual(Object.keys(json).sort(),['grant','id','session'])
      assert.match(json.id,/^[a-f0-9]{32}$/)
      writes.push(json.id)
      if (retryCheck && writes.length===3) {
        // Simulate an unreadable acknowledgement after the new pass is stored.
        const response = await route.fetch()
        assert.equal(response.status(),200)
        assert.deepEqual(await response.json(),{count:2})
        return route.fulfill({status:200,contentType:'application/json',body:'{}'})
      }
    }
    return route.continue()
  })
  page.on('response',res=>{
    if(res.status()>=400) errors.push(res.status()+' '+new URL(res.url()).pathname)
    if (res.url().includes('/assets/Member-')) {
      moduleUrl=res.url()
      if(!res.headers()['cache-control']?.includes('no-store')) errors.push('Cacheable member response')
      console.log('Private module',res.status())
    }
  })
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{
    if (m.type()!=='error') return
    if (interruptedModule && m.location().url===interruptedModule && /load resource|CONNECTION_RESET/i.test(m.text())) return
    errors.push(m.text())
  })
  await page.goto(home)
  assert.equal(page.url(),home)
  return page
}

async function play(page,expected,name) {
  const button = text=>page.getByRole('button',{name:text,exact:true}).click()
  await page.getByRole('checkbox').click()
  await button('开始验证')
  // Use each real task's UI. No clocks, verdicts or storage are overwritten.
  await page.evaluate(()=>new Promise((resolve,reject)=>{
    const start=performance.now()
    function scan(){
      if(performance.now()-start>6500) { reject(new Error('Target timed out'));return }
      const target=document.querySelector('.target')
      if (!target) { requestAnimationFrame(scan); return }
      const rect=target.getBoundingClientRect()
      target.dispatchEvent(new PointerEvent('pointerdown',{pointerType:'mouse',pointerId:61,buttons:1,
        bubbles:true,clientX:rect.x+rect.width/2,clientY:rect.y+rect.height/2}))
      resolve(true)
    }
    scan()
  }))
  await page.locator('.has-result .status.good').waitFor()
  await button('继续下一项')
  await page.locator('.math-task .begin').waitFor()
  await button('开始验证')
  await page.locator('.equation:not(.masked)').waitFor()
  const product=await page.locator('.equation').evaluate(el=>{
    const [a,b] = Array.from(el.children,child=>BigInt(child.innerText.replace(/\D/g,'')))
    return String(a*b)
  })
  await page.keyboard.insertText(product)
  await page.keyboard.press('Enter')
  await page.locator('.stage-math .status.good').waitFor()
  await button('继续下一项')
  await page.locator('.pin-B').waitFor()
  await page.waitForTimeout(550)
  await page.evaluate(()=>{
    const area=document.querySelector('.board')
    const [a,b] = Array.from(area.querySelectorAll('.pin-caption'),node=>node.textContent.match(/\d+/g).map(Number))
    const bounds=area.getBoundingClientRect()
    const emit=(event,x,y)=>area.dispatchEvent(new PointerEvent(event,{
      pointerType:'pen',pointerId:62,button:0,buttons:event==='pointerup'?0:1,isPrimary:true,bubbles:true,cancelable:true,
      clientX:bounds.left+x*bounds.width/area.clientWidth,clientY:bounds.top+y*bounds.height/area.clientHeight,
    }))
    emit('pointerdown',...a)
    for(let x=a[0]+1;x<=b[0];x++){
      const y=Math.round(a[1]+(x-a[0])*(b[1]-a[1])/(b[0]-a[0]))
      emit('pointermove',x,y)
    }
    emit('pointerup',...b)
  })
  await page.locator('.stage-precision .status.good').waitFor()
  await button('查看报告')
  if (retryCheck && name==='second') {
    const retry = page.getByRole('button',{name:'重试',exact:true})
    for (const expectedWrites of [3,4]) {
      await retry.waitFor()
      assert.equal(writes.length,expectedWrites)
      assert.equal(await page.locator('.report.allowed,.world').count(),0)
      await retry.click()
    }
  }
  await page.locator('.report.allowed').waitFor()
  async function check(type) {
    await page.locator('.pass-count b').filter({hasText:new RegExp('^'+expected+'$')}).waitFor()
    await page.waitForTimeout(820)
    const info=await page.evaluate(()=>({
      text:document.querySelector('.pass-count').innerText,
      width:innerWidth,height:innerHeight,
      overflowX:document.documentElement.scrollWidth-innerWidth,
      overflowY:document.documentElement.scrollHeight-innerHeight,
    }))
    checks.push({name,type,...info})
    console.log(name,type,info.text,info.overflowX,info.overflowY)
    assert.ok(info.overflowX<=1 && info.overflowY<=1)
  }
  await check('report')
  assert.ok(moduleUrl?.startsWith(home+'assets/Member-'))
  if (retryCheck && name==='second') {
    assert.ok(interruptedModule)
    assert.notEqual(moduleUrl,interruptedModule)
    assert.equal((await page.request.get(interruptedModule)).status(),403)
  }
  assert.equal((await fetch(moduleUrl)).status,403)
  assert.equal((await page.request.get(moduleUrl)).status(),403)
  await button('查看详细报告')
  assert.match(await page.getByRole('dialog').innerText(),/已授予/)
  await button('关闭')
  await button('进入机器人互联网')
  await check('world')
  await button('验证报告')
  await page.locator('.report.allowed .pass-count b').filter({hasText:String(expected)}).waitFor()
}

try {
  await mkdir(output,{recursive:true})
  if (!['chromium','firefox','webkit'].includes(engine)) throw new Error('Unsupported test engine')
  const opts=engine==='chromium' ? chromiumOptions() : engine==='webkit' && process.env.HC_WEBKIT_PATH ? {executablePath:process.env.HC_WEBKIT_PATH} : {}
  browser=await ({chromium,firefox,webkit})[engine].launch(opts)
  const read=async()=>{ const res=await fetch(address);assert.equal(res.status,200);return (await res.json()).count }
  assert.equal(await read(),0)
  const a=await fixture(1366,768)
  await play(a,1,'first')
  await a.reload()
  await play(a,1,'repeat')
  assert.equal(await read(),1)
  assert.equal(writes[0],writes[1])
  const b=await fixture(360,800)
  await play(b,2,'second')
  assert.notEqual(writes[0],writes[2])
  assert.equal(await read(),2)
  await a.getByText('进入机器人互联网').click()
  await a.locator('.world .pass-count b').filter({hasText:'2'}).waitFor()
  await b.getByLabel('返回首页',{exact:true}).click()
  await b.getByText('单关练习').click()
  await b.getByText('清除本地记录').click()
  await b.getByText('确认清除').click()
  assert.equal(await b.evaluate(()=>localStorage.getItem('humancheck.pass-id.1')),null)
  assert.equal(await b.evaluate(()=>localStorage.getItem('humancheck.visit-day.1')),null)
  assert.equal(await read(),2)
  assert.equal(writes.length,retryCheck ? 5 : 3)
  if (retryCheck) {
    assert.equal(writes[2],writes[3])
    assert.equal(writes[2],writes[4])
    console.log('Recovered from an unreadable receipt and a lost protected download. Count stayed at 2.')
  }
  const metricsURL=new URL('./api/stats?days=7',home)
  assert.equal((await fetch(metricsURL)).status,401)
  const metrics=await fetch(metricsURL,{headers:{authorization:'Bearer '+process.env.HC_STATS_TOKEN}})
  assert.equal(metrics.status,200)
  const {total,period,passedBrowsers}=await metrics.json()
  assert.equal(passedBrowsers,2)
  assert.equal(total.pageViews,3)
  assert.equal(total.visitors,2)
  assert.equal(period.visitors,2)
  assert.equal(period.starts,3)
  assert.equal(period.completed,3)
  assert.equal(period.passed,3)
  assert.equal(period.passRate,1)
  for (const item of Object.values(period.levels)) assert.deepEqual(item,{attempts:3,passed:3,passRate:1})
  console.log('Authenticated statistics verified: 3 page views, 2 browsers, 3 verified completions.')
  assert.deepEqual(errors,[])
  console.log('Verified isolated site count 0 -> 1 -> 1 -> 2, including refresh, portal and clear.')
} finally {
  await writeFile(output+'results.json',JSON.stringify({checks,errors,writes:writes.length,interrupted:!!interruptedModule},null,2))
  await browser?.close()
  await service?.close()
}

