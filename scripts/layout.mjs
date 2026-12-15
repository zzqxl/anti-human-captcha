import { approvedRequest } from './requests.mjs'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from '@playwright/test'
import { preview } from 'vite'
import { chromiumOptions } from './browser.mjs'

const offline = process.argv.includes('--offline')
const label = offline ? 'offline' : 'layout'
const sizes = offline ? [[1366,768,1],[390,844,3]] : [
  [1366,768,1],[1920,1080,1],[2560,1440,1],[3840,2160,1],
  [360,800,2],[390,844,3],[393,852,3],[430,932,3],
]
const checks = []
const issues = []
let browser, production, url

async function round([width,height,dpr]) {
  const mobile = width < 600
  const page = await browser.newPage({
    viewport:{width,height}, deviceScaleFactor:dpr, hasTouch:mobile,
    isMobile:mobile, locale:'zh-CN', reducedMotion:'reduce',
  })
  page.setDefaultTimeout(8000)
  page.on('pageerror',e=>issues.push(e.message))
  page.on('console',m=>{ if(m.type()==='error') issues.push(m.text()) })
  page.on('request',req=>{
    const u = new URL(req.url())
    if (u.protocol === 'http:' || u.protocol === 'https:') {
      if (offline || !approvedRequest(req) || u.origin !== new URL(url).origin) issues.push('Unexpected request '+u.host)
    }
    if (offline && u.protocol === 'file:' && u.href !== url) issues.push('Unexpected dependency '+u.pathname)
  })
  const click = name=>page.getByRole('button',{name,exact:true}).click()
  async function measure(state,selector) {
    await page.locator(selector).first().waitFor()
    const result = await page.evaluate(async()=>{
      await document.fonts.ready
      await new Promise(requestAnimationFrame)
      const doc = document.documentElement
      const overflow = []
      for(const el of document.querySelectorAll('h1,.equation span,.report-line b,.primary,.outline,.big-measure,.check-label,.answer,.math-entry, .trace-warning')) {
        const r=el.getBoundingClientRect()
        if (r.width && (r.left < -1 || r.right > innerWidth+1 || el.scrollWidth>el.clientWidth+2 && el.clientWidth>0)) overflow.push(el.outerHTML.slice(0,85))
      }
      return {dx:doc.scrollWidth-innerWidth,dy:doc.scrollHeight-innerHeight,overflow}
    })
    const check={width,height,dpr,state,...result}
    checks.push(check)
    if (result.dx>1 || result.dy>1 || result.overflow.length>0) {
      issues.push(check)
      await page.screenshot({path:`.artifacts/${label}/${width}-${state}.png`,fullPage:true})
    }
  }
  await page.goto(url)
  await measure('home','.check-box')
  await page.getByRole('checkbox').click()
  await measure('checking','.checking')
  await measure('reaction','.dial')
  await click('开始验证')
  await measure('waiting','.target-area')
  await page.locator('.target-area').click()
  await measure('early','.invalid-reaction')
  await click('继续下一项')
  await measure('math','.math-task')
  await click('开始验证')
  await measure('running','.equation:not(.masked)')
  await measure('timeout','.answer')
  await click('继续下一项')
  await measure('precision','.pin-B')
  await page.locator('.pin-B').click({force:true})
  await measure('hint','.draw-instruction.bad')
  await page.locator('.pin-A').click({force:true})
  await measure('invalid','.trace-warning')
  await click('再试一次')
  await page.locator('.pin-B').waitFor()
  const [a,b] = await page.locator('.pin').evaluateAll(nodes=>nodes.map(n=>{
    const r=n.getBoundingClientRect()
    return {x:r.x+r.width/2,y:r.y+r.height/2}
  }))
  await page.mouse.move(a.x,a.y)
  await page.mouse.down()
  for(let i=1;i<=32;i++){
    const f=i/32
    await page.mouse.move(a.x+(b.x-a.x)*f,a.y+(b.y-a.y)*f+9*Math.sin(f*Math.PI*3))
  }
  await page.mouse.up()
  await measure('lens','.lens')
  await click('查看报告')
  await measure('analysis','.analysis')
  await measure('report','.report.denied')
  if (offline) {
    if (await page.getByText('分享挑战').count()) issues.push('Do not expose file URLs')
    await click('保存验证报告')
    const anchor = page.locator('.poster a')
    await anchor.waitFor()
    const downloading = page.waitForEvent('download')
    await anchor.click()
    const download=await downloading
    if (await download.failure()) issues.push('Offline report download failed')
    await download.delete()
    await click('关闭')
    await click('重新验证')
    await page.getByRole('checkbox').waitFor()
  }
  console.log(`${width}x${height} DPR ${dpr} checked. Total issues so far ${issues.length}`)
  await page.close()
}
try {
  await mkdir('.artifacts/'+label,{recursive:true})
  if (offline) url = pathToFileURL(resolve('offline/HumanCheck.html')).href
  else {
    production = await preview({preview:{port:4456},logLevel:'error'})
    url = production.resolvedUrls.local[0]
  }
  browser = await chromium.launch(chromiumOptions())
  for (const size of sizes) await round(size)
  console.log('Checks',checks.length)
  if (issues.length) throw new Error(JSON.stringify(issues,null,2))
} finally {
  await writeFile('.artifacts/'+label+'/matrix.json',JSON.stringify({checks,issues},null,2))
  await browser?.close()
  await production?.close()
}

