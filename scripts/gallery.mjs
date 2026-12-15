import { readdir, writeFile, mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from '@playwright/test'
import { chromiumOptions } from './browser.mjs'

const folder = 'screenshots'
const names = (await readdir(folder)).filter(s=>/^\d\d-.+\.png$/.test(s)).sort()
const cards = ids=>ids.map(id=>{
  const name=names.find(item=>Number(item.slice(0,2))===id)
  if(!name) throw new Error('Missing screenshot '+id)
  return `<a href="${name}"><img src="${name}" alt="${name.slice(3,-4)}"><span><b>${name.slice(0,2)}</b>${name.slice(3,-4)}</span></a>`
}).join('\n')
const details = [22,23,24,25,26,27].every(id=>names.some(name=>name.startsWith(id+'-'))) ? `<section><h2>累计通过与手机算术关</h2>
<p>22 至 25 来自本机独立数据库，自动输入完成正式三关，同一浏览器重试后仍为 1，另一浏览器通过后为 2。26 和 27 是公网 HTTPS 页面同一次点击前后的画面。</p>
<main class="desktop-count">${cards([22,23])}</main>
<main class="mobile-count">${cards([24,25,26,27])}</main>
</section>` : ''
const pageHTML = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>HumanCheck · 浏览器实拍</title>
<style>
*{box-sizing:border-box} body{margin:auto;padding:3vw 4vw;background:#edf3fd;color:#122750;max-width:1720px;font:normal 16px/1.5 "PingFang SC","Microsoft YaHei",sans-serif}
h1,h2,p{margin:0} h1{font-size:clamp(24px,2.6vw,42px);letter-spacing:-.03em} h2{font-size:1.2rem} section{margin-top:2em} p{color:#45618b;margin:5px 0 18px}
main{display:grid;grid-template-columns:repeat(3,1fr);gap:1.4vw}a{overflow:hidden;text-decoration:none;color:inherit;border:1px solid #d9e4f9;background:#fff;border-radius:12px;box-shadow:0 3px 14px #00236a08}
a:hover{border-color:#1863eb}img{display:block;width:100%;height:auto}span{display:block;font-size:15px;padding:10px 15px;font-weight:600} b{font:600 14px monospace;color:#185be5;margin-right:10px}
@media(min-width:801px){.desktop-count{grid-template-columns:repeat(2,1fr)}.mobile-count{grid-template-columns:repeat(4,1fr)}.reports{grid-template-columns:repeat(6,1fr)}.reports a{grid-column:span 2}.reports a:nth-child(-n+2){grid-column:span 3}}
.mobile-count{margin-top:1.4vw;align-items:start}.mobile{grid-template-columns:repeat(3,1fr) 1.625fr;align-items:start}
@media(max-width:800px){main,.mobile{grid-template-columns:1fr 1fr;gap:12px}}@media(max-width:520px){main,.mobile{grid-template-columns:1fr}span{font-size:14px}}
</style></head><body>
<h1>HumanCheck　防人类验证</h1>
<p>是暄 · 我的奇思妙想 EP.01　/　点击任意画面查看原图</p>
<section><h2>访客挑战</h2><p>Chromium 访问生产构建，自动化输入。此轮在目标出现后点击，第二关等待超时，第三关绘制有偏差的轨迹。</p>
<main>${cards([1,2,3,17,18,4,5,6,7,8,9,10])}</main></section>
<section><h2>验证结果与机器人挑战</h2><p>19 是访客的详细报告。其余画面来自开发环境的模拟输入，三关经过相同判定。16 的录制台是独立的一轮。录制台的演示不计入通过总数。</p>
<main class="reports">${cards([19,16,11,12,21])}</main></section>
<section><h2>移动端与成绩报告</h2><p>手机画面使用 390 × 844 触屏视口，14 和 20 为单关练习。15 是从 10 所示报告下载的 PNG 原件。</p>
<main class="mobile">${cards([13,14,20,15])}</main>
</section>
${details}
</body></html>`
await writeFile(folder+'/index.html',pageHTML)
await mkdir('.artifacts',{recursive:true})
const browser=await chromium.launch(chromiumOptions())
try {
  const page=await browser.newPage({viewport:{width:1260,height:840},locale:'zh-CN'})
  await page.goto(pathToFileURL(resolve(folder,'index.html')).href)
  await page.evaluate(()=>Promise.all(Array.from(document.images,img=>img.decode())))
  for(const [i,section] of (await page.locator('section').all()).entries()) {
    await section.screenshot({path:'.artifacts/gallery-'+i+'.png'})
  }
  await page.screenshot({path:'.artifacts/gallery.png',fullPage:true})
} finally {
  await browser.close()
}

