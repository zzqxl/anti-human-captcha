// Real-time capture of the local, labelled, simulated-input sessions.
import { strict as assert } from 'node:assert'
import { chromium } from '@playwright/test'
import { createServer } from 'vite'
import { mkdir } from 'node:fs/promises'
import { chromiumOptions } from './browser.mjs'

const portrait = process.argv.includes('--portrait')
const visitor = process.argv.includes('--visitor')
const size = portrait ? {width:1080,height:1920} : {width:1600,height:900}
const name = (visitor ? 'visitor' : 'robot') + (portrait ? '-portrait' : '-wide')
const dest = 'recordings/'+name+'.webm'
const dev = await createServer({server:{port:5396,open:false},cacheDir:'.artifacts/vite-record',logLevel:'error'})
let browser

async function visitorInputs(page,frame) {
  const button = name=>frame.getByRole('button',{name,exact:true}).click()
  await frame.locator('.check-box').waitFor()
  await page.waitForTimeout(1800)
  await frame.getByRole('checkbox').click()
  await frame.locator('.dial').waitFor()
  await page.waitForTimeout(1500)
  await button('开始验证')
  await frame.locator('.target').waitFor()
  await page.waitForTimeout(280)
  await frame.locator('.target').click()
  await frame.locator('.reaction-result').waitFor()
  await page.waitForTimeout(1920)
  await button('继续下一项')
  await frame.locator('.math-task').waitFor()
  await page.waitForTimeout(930)
  await button('开始验证')
  await frame.locator('.answer').waitFor()
  await page.waitForTimeout(1850)
  await button('继续下一项')
  await frame.locator('.pin-B').waitFor()
  await page.waitForTimeout(1400)
  const [a,b] = await Promise.all(['A','B'].map(async pin=>{
    const box=await frame.locator('.pin-'+pin).boundingBox()
    return {x:box.x+box.width/2,y:box.y+box.height/2}
  }))
  await page.mouse.move(a.x,a.y)
  await page.mouse.down()
  for(let i=1;i<=87;i++){
    const f=i/87
    const dy=(b.x-a.x)/380 * (7*Math.sin(f*Math.PI*2)+1.3*Math.sin(f*Math.PI*9)+.62*Math.sin(f*Math.PI*18))
    await page.mouse.move(a.x+f*(b.x-a.x),a.y+f*(b.y-a.y)+dy)
  }
  await page.mouse.up()
  await frame.locator('.lens').waitFor()
  await page.waitForTimeout(2390)
  await button('查看报告')
}

try {
  await dev.listen()
  await mkdir('recordings',{recursive:true})
  browser = await chromium.launch(chromiumOptions())
  const warmup = await browser.newPage({viewport:size})
  await warmup.goto(new URL('studio.html',dev.resolvedUrls.local[0]).href,{waitUntil:'networkidle'})
  await warmup.close()
  const context = await browser.newContext({viewport:size,recordVideo:{dir:'.artifacts/videos',size},locale:'zh-CN'})
  const page = await context.newPage()
  page.setDefaultTimeout(8500)
  const faults = []
  page.on('pageerror',e=>faults.push(e.message))
  page.on('console',m=>{if(m.type()==='error') faults.push(m.text())})
  const video = page.video()
  const url = new URL('studio.html',dev.resolvedUrls.local[0])
  url.searchParams.set('scene',visitor ? 'play' : 'robot')
  url.searchParams.set('ratio',portrait ? 'portrait' : 'wide')
  if (visitor) url.searchParams.set('input','simulated')
  if (portrait || visitor) url.searchParams.set('clean','1')
  await page.goto(url.href,{waitUntil:'domcontentloaded'})
  const frame = page.frameLocator('iframe')
  assert.match(await frame.locator('.source-tag').innerText(),/模拟输入/)
  if(visitor) await visitorInputs(page,frame)
  await frame.locator('.report,.run-error').waitFor({timeout:40_000})
  await page.waitForTimeout(visitor ? 3200 : 2120)
  console.log(await frame.locator('body').innerText())
  if (!portrait && !visitor) console.log(await page.locator('.runner').innerText())
  const passed = await frame.locator('.allowed').count()
  const complete = await frame.locator('.report').count()
  if (passed) {
    await frame.getByText('进入机器人互联网').click()
    await page.waitForTimeout(2650)
    if (!portrait) await frame.getByText('退出登录').click()
    await page.waitForTimeout(1800)
  }
  await context.close()
  assert.deepEqual(faults,[])
  assert.equal(complete,1,'An interrupted run cannot replace the previous take.')
  await video.saveAs(dest)
  await video.delete()
  console.log('Video:',dest)
  if(!visitor && !passed) console.warn('The robot did not pass this run. The actual outcome was recorded.')
} finally {
  await browser?.close()
  await dev.close()
}

