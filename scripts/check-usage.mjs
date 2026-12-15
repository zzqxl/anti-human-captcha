import { strict as assert } from 'node:assert'
import { randomBytes } from 'node:crypto'
import { readdir,writeFile,mkdir } from 'node:fs/promises'
import { chromium } from '@playwright/test'
import { preview } from 'vite'
import { chromiumOptions } from './browser.mjs'
import { approvedRequest } from './requests.mjs'

process.env.HC_STATS_TOKEN=randomBytes(32).toString('hex')
const server=await preview({preview:{port:4462},logLevel:'error'})
const home=server.resolvedUrls.local[0]
const stats=new URL('api/stats?days=7',home)
const member=(await readdir('dist-private')).find(f=>f.startsWith('Member-'))
const privateURL=new URL('assets/'+member,home)
const errors=[]
let browser
async function read() {
  const response=await fetch(stats,{headers:{Authorization:'Bearer '+process.env.HC_STATS_TOKEN}})
  assert.equal(response.status,200)
  return response.json()
}
try {
  assert.equal((await fetch(stats)).status,401)
  assert.equal((await fetch(privateURL)).status,403)
  const initial=await read()
  assert.equal(initial.total.pageViews,0)
  browser=await chromium.launch(chromiumOptions())
  const tab=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,locale:'zh-CN'})
  tab.setDefaultTimeout(8500)
  tab.on('request',r=>{
    if (r.method()==='GET' && r.url().startsWith('blob:'+home)) return
    if (!r.url().startsWith(home) || !approvedRequest(r)) errors.push(r.method()+' '+new URL(r.url()).pathname)
    const path=new URL(r.url()).pathname
    if (path===privateURL.pathname || path.endsWith('/pass-count')) errors.push('Requested members-only data')
  })
  tab.on('pageerror',e=>errors.push(e.message))
  tab.on('console',m=>{ if(m.type()==='error') errors.push(m.text()) })
  const button=name=>tab.getByRole('button',{name,exact:true}).click()
  await tab.goto(home+'?scene=allowed#world',{waitUntil:'networkidle'})
  assert.equal(await tab.locator('.report.allowed,.world').count(),0)
  await tab.reload({waitUntil:'networkidle'})
  await button('单关练习')
  await tab.locator('.picker button').filter({hasText:'反应速度'}).click()
  await button('开始验证')
  await tab.locator('.target-area').click()
  await tab.locator('.invalid-reaction').waitFor()
  await tab.getByLabel('返回首页',{exact:true}).click()
  await tab.getByRole('checkbox').click()
  await button('开始验证')
  await tab.locator('.target-area').tap()
  await tab.locator('.invalid-reaction').waitFor()
  await button('再试一次')
  await button('开始验证')
  await tab.locator('.target-area').tap()
  await button('继续下一项')
  await tab.getByText('开始验证').tap()
  await tab.locator('.equation:not(.masked)').waitFor()
  await tab.locator('.math-result').waitFor()
  await button('继续下一项')
  await tab.locator('.pin-B').waitFor()
  await tab.waitForTimeout(480)
  const [a,b]=await tab.locator('.pin').evaluateAll(nodes=>nodes.map(node=>{
    const rect=node.getBoundingClientRect()
    return [rect.x+rect.width/2,rect.y+rect.height/2]
  }))
  await tab.mouse.move(...a)
  await tab.mouse.down()
  await tab.mouse.move(...b)
  await tab.mouse.up()
  await button('查看报告')
  await tab.locator('.report.denied').waitFor()
  await button('分享挑战')
  await button('关闭')
  await button('保存验证报告')
  await tab.locator('.poster a').waitFor()
  await button('关闭')
  await button('重新验证')
  await tab.waitForLoadState('networkidle')
  const {period,passedBrowsers}=await read()
  assert.equal(period.pageViews,2)
  assert.equal(period.visitors,1)
  assert.equal(period.practiceAttempts,1)
  assert.equal(period.starts,1)
  assert.equal(period.completed,1)
  assert.equal(period.denied,1)
  assert.equal(period.passed,0)
  assert.equal(period.shareOpens,1)
  assert.equal(period.posterOpens,1)
  assert.equal(period.levels.reaction.attempts,2)
  assert.equal(period.levels.math.attempts,1)
  assert.equal(period.levels.precision.attempts,1)
  assert.equal(passedBrowsers,0)
  assert.equal((await tab.request.get(privateURL.href)).status(),403)
  assert.deepEqual(errors,[])
  await mkdir('.artifacts',{recursive:true})
  await writeFile('.artifacts/usage-check.json',JSON.stringify({period,passedBrowsers,errors},null,2))
  console.log('Verified distinct page views, practice, retries, denial, report actions and restricted access.')
} finally {
  await browser?.close()
  await server.close()
}

