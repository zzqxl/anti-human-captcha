import { approvedRequest } from './requests.mjs'
import { strict as assert } from 'node:assert'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { build, loadEnv, preview } from 'vite'
import { chromium } from '@playwright/test'
import jsQR from 'jsqr'
import { PNG } from 'pngjs'
import { chromiumOptions } from './browser.mjs'

// Reserved test host. Check output content without navigating to any public site.
const mode = process.argv[2] || 'fixture'
assert.ok(['fixture','local','https','http'].includes(mode))
const fixture = mode === 'fixture'
const env = loadEnv('production',process.cwd())
const site = fixture ? 'https://example.test/ep01/' : env.VITE_SITE_URL
const author = fixture ? 'https://example.test/creator' : env.VITE_AUTHOR_URL || null
const outDir = '.artifacts/configured'
const options = {
  build:{outDir},
  define:{
    'import.meta.env.VITE_SITE_URL':JSON.stringify(site),
    'import.meta.env.VITE_AUTHOR_URL':JSON.stringify(author),
  },
  logLevel:'error',
}
await mkdir('.artifacts',{recursive:true})
if (fixture) await build(options)
const server = fixture ? await preview({...options,preview:{port:4457}}) : undefined
let browser
try {
  const errors = []
  const host = fixture ? server.resolvedUrls.local[0]
    : mode === 'local' ? 'http://127.0.0.1:4319/humantest/'
    : mode === 'https' ? site : site.replace('https:','http:')
  browser = await chromium.launch(chromiumOptions())
  const page = await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:'zh-CN'})
  page.setDefaultTimeout(8000)
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{ if(m.type()==='error') errors.push(m.text()) })
  page.on('request',r=>{ if(r.url().startsWith('http') && (!r.url().startsWith(host) || !approvedRequest(r))) errors.push(r.url()) })
  // Do not add operator smoke checks to live usage statistics.
  if (!fixture) await page.route('**/api/usage',route=>route.fulfill({status:204}))
  const click=name=>page.getByRole('button',{name,exact:true}).click()
  await page.goto(host+'?scene=world#hidden')
  await page.locator('.check-box').waitFor()
  if (author) assert.equal(await page.locator('footer a').getAttribute('href'),author)
  else assert.equal(await page.locator('footer a').count(),0)
  if (!fixture && process.env.HC_CAPTURE) {
    await page.evaluate(()=>document.fonts.ready)
    await page.waitForTimeout(800)
    await page.screenshot({path:'.artifacts/site-'+mode+'.png'})
  }
  await page.getByRole('checkbox').click()
  await click('开始验证')
  await page.locator('.target-area').click()
  await click('继续下一项')
  await page.locator('.math-task .begin').waitFor()
  if (!fixture && process.env.HC_CAPTURE) {
    await page.waitForTimeout(570)
    await page.screenshot({path:'.artifacts/start-math-'+mode+'.png'})
  }
  await page.locator('.math-task .begin').tap()
  await page.locator('.equation:not(.masked)').waitFor()
  if (!fixture && process.env.HC_CAPTURE) await page.screenshot({path:'.artifacts/running-math-'+mode+'.png'})
  await click('继续下一项')
  await page.locator('.pin-A').waitFor()
  await page.waitForTimeout(560)
  const [a,b]=await page.locator('.pin').evaluateAll(nodes=>nodes.map(node=>{
    const r=node.getBoundingClientRect()
    return {x:r.x+r.width/2,y:r.y+r.height/2}
  }))
  await page.mouse.move(a.x,a.y)
  await page.mouse.down()
  for(let i=1;i<=40;i++){
    const f=i/40
    await page.mouse.move(a.x+(b.x-a.x)*f,a.y+(b.y-a.y)*f+7*Math.sin(f*Math.PI*2))
  }
  await page.mouse.up()
  await page.locator('.lens').waitFor()
  await click('查看报告')
  await page.locator('.report.denied').waitFor()
  await click('分享挑战')
  assert.equal(await page.getByLabel('挑战链接').inputValue(),site)
  await click('关闭')
  await click('保存验证报告')
  const pending = page.waitForEvent('download')
  await page.locator('.poster a').click()
  const file = await pending
  await file.saveAs('.artifacts/qr-'+mode+'.png')
  const {width,height,data} = PNG.sync.read(await readFile('.artifacts/qr-'+mode+'.png'))
  assert.deepEqual([width,height],[1080,1440])
  const decoded = jsQR(new Uint8ClampedArray(data),width,height,{inversionAttempts:'dontInvert'})
  assert.equal(decoded?.data,site)
  assert.deepEqual(errors,[])
  const output = {width,height,QR:decoded.data,author,errors}
  await writeFile('.artifacts/qr-'+mode+'.json',JSON.stringify(output,null,2))
  console.log('Share URL, creator link and QR decoded from production PNG match test configuration.',output)
} finally {
  await browser?.close()
  await server?.close()
}

