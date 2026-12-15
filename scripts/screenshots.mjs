import { chromium } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import { createServer, preview } from 'vite'
import { chromiumOptions } from './browser.mjs'

const directory = 'screenshots/'
const events = []
let production, dev, browser
const faults = []
async function screen(w,h,mobile=false) {
  const page = await browser.newPage({
    viewport:{width:w,height:h}, deviceScaleFactor:mobile ? 2 : 1,
    locale:'zh-CN',isMobile:mobile,hasTouch:mobile,
  })
  page.setDefaultTimeout(8500)
  page.on('pageerror',e=>faults.push(e.message))
  page.on('console',m=>{if(m.type()==='error') faults.push(m.text())})
  return page
}

async function picture(page,name,settle=0) {
  if (settle) await page.waitForTimeout(settle)
  const size = await page.evaluate(()=>({
    w:innerWidth,h:innerHeight,scrollW:document.documentElement.scrollWidth,
    scrollH:document.documentElement.scrollHeight,dpr:devicePixelRatio,
  }))
  if (size.scrollW>size.w+1 || size.scrollH>size.h+1) throw new Error(name+' overflows '+JSON.stringify(size))
  await page.screenshot({path:directory+name+'.png'})
  events.push({name,...size,source:page.url().includes('scene.html') ? 'local simulated input' : 'production browser test'})
  console.log('Captured',name)
}
async function draw(page,amplitude) {
  const box = await page.locator('.pin').evaluateAll(nodes=>nodes.map(n=>{
    const rect = n.getBoundingClientRect()
    return {x:rect.x+rect.width/2,y:rect.y+rect.height/2}
  }))
  const [a,b]=box
  await page.mouse.move(a.x,a.y)
  await page.mouse.down()
  for(let i=1;i<=80;i++){
    const t=i/80
    const bend = Math.sin(t*Math.PI*2)*amplitude+1.45*Math.sin(t*Math.PI*9)+Math.sin(t*Math.PI*15)*.48
    await page.mouse.move(a.x+t*(b.x-a.x),a.y+t*(b.y-a.y)+bend)
  }
  await page.mouse.up()
  await page.locator('.lens').waitFor()
}

async function visitor() {
  const page = await screen(1920,1080)
  const action = name=>page.getByRole('button',{name,exact:true}).click()
  await page.goto(production.resolvedUrls.local[0],{waitUntil:'networkidle'})
  await picture(page,'01-首页',220)
  await page.getByRole('checkbox').click()
  await page.getByText('检测到可疑的生物特征').waitFor()
  await picture(page,'02-验证初始化',270)
  await page.locator('.dial').waitFor()
  await picture(page,'03-反应速度',880)
  await action('开始验证')
  await picture(page,'17-目标等待',370)
  await page.locator('.target').waitFor()
  await picture(page,'18-目标出现',110)
  await page.locator('.target').click()
  await page.locator('.reaction-result').waitFor()
  await picture(page,'04-反应速度失败',820)
  await action('继续下一项')
  await action('开始验证')
  await page.locator('.equation:not(.masked)').waitFor()
  await picture(page,'05-计算能力',250)
  await page.locator('.answer').waitFor()
  await picture(page,'06-计算能力失败',910)
  await action('继续下一项')
  await page.locator('.pin-B').waitFor()
  await picture(page,'07-精准控制',650)
  await draw(page,6.25)
  await picture(page,'08-像素误差分析',1040)
  await action('查看报告')
  await page.locator('.analysis').waitFor()
  await picture(page,'09-最终身份分析',1410)
  await page.locator('.report.denied').waitFor()
  await picture(page,'10-验证失败',1050)
  const summary = await page.locator('.report-list').innerText()
  await action('查看详细报告')
  await picture(page,'19-详细报告',550)
  await action('关闭')
  await action('保存验证报告')
  await page.locator('.poster a').waitFor()
  const start = page.waitForEvent('download')
  await page.locator('.poster a').click()
  const download = await start
  await download.saveAs(directory+'15-成绩分享卡片.png')
  events.push({name:'15-成绩分享卡片',w:1080,h:1440,source:'download from 10',summary})
  await page.close()
}

async function phone() {
  const page = await screen(390,844,true)
  await page.goto(production.resolvedUrls.local[0],{waitUntil:'networkidle'})
  await picture(page,'13-移动端首页',250)
  await page.getByText('单关练习').click()
  await page.locator('.picker button').filter({hasText:'计算能力'}).tap()
  await page.getByText('开始验证').tap()
  await page.locator('.equation:not(.masked)').waitFor()
  await picture(page,'14-移动端挑战',260)
  await page.getByText('切换练习').click()
  await page.locator('.picker button').filter({hasText:'精准控制'}).tap()
  await page.locator('.pin-A').waitFor()
  await page.waitForTimeout(660)
  await draw(page,6.35)
  await picture(page,'20-手机像素分析',910)
  await page.close()
}

async function robot() {
  const page = await screen(1920,1080)
  const url = new URL('scene.html?scene=robot',dev.resolvedUrls.local[0])
  await page.goto(url.href)
  await page.locator('.report,.run-error').waitFor({timeout:35000})
  if (!await page.locator('.report.allowed').count()) {
    throw new Error('Local input did not qualify. No successful report captured. '+await page.locator('body').innerText())
  }
  await picture(page,'11-验证成功',1160)
  events.at(-1).summary = await page.locator('.report-list').innerText()
  await page.getByText('进入机器人互联网').click()
  await picture(page,'12-机器人互联网',800)
  await page.getByText('退出登录').click()
  await picture(page,'21-退出彩蛋',430)
  await page.close()

  const studio = await screen(1600,900)
  await studio.goto(new URL('studio.html?scene=robot',dev.resolvedUrls.local[0]).href)
  await studio.locator('.runner output').nth(3).waitFor({timeout:35000})
  await picture(studio,'16-本地机器人实测',1100)
  events.at(-1).source='independent local simulated input'
  events.at(-1).summary = await studio.locator('.runner').innerText()
  await studio.close()
}

try {
  await mkdir(directory,{recursive:true})
  await mkdir('.artifacts',{recursive:true})
  // Preview and dev run in one Node process. Keep React's dev runtime consistent.
  process.env.NODE_ENV = 'development'
  production = await preview({preview:{port:4396},logLevel:'error'})
  dev = await createServer({server:{port:5397},cacheDir:'.artifacts/vite-capture',logLevel:'error'})
  await dev.listen()
  browser = await chromium.launch(chromiumOptions())
  await visitor()
  await phone()
  await robot()
  if(faults.length) throw new Error(faults.join('\n'))
  await writeFile('.artifacts/screenshots.json',JSON.stringify({browser:browser.version(),events},null,2))
} finally {
  await browser?.close()
  await dev?.close()
  await production?.close()
}
