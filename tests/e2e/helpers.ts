import { approvedRequest } from '../../scripts/requests.mjs'
import { test as base, expect, type Page } from '@playwright/test'
import { localDev, localDist } from '../../scripts/browser.mjs'

export const test = base.extend<{ cleanConsole: void }>({
  cleanConsole: [async ({ page }, use) => {
    const errors: string[] = []
    page.on('pageerror', e => errors.push(e.message))
    page.on('console', message => {
      if (message.type() === 'error') errors.push(message.text())
    })
    page.on('request', request => {
      const url = new URL(request.url())
      if (url.protocol.startsWith('http') && ![localDev,localDist].includes(url.origin)) errors.push('External request '+url.host)
      if (!approvedRequest(request)) errors.push(request.method()+' '+url.pathname)
    })
    await use()
    expect(errors).toEqual([])
  }, { auto:true }],
})
export { expect, localDev }

export function click(p: Page,name: string) {
  return p.getByRole('button',{name,exact:true}).click()
}

export async function practice(page: Page,name: string) {
  await page.goto('/')
  await click(page,'单关练习')
  await page.locator('.picker button').filter({hasText:name}).click()
  await expect(page.locator('h1')).toHaveText(name+'验证')
}

export async function beginMath(p: Page) {
  await click(p,'开始验证')
  await p.locator('.equation:not(.masked)').waitFor()
}

export async function productText(page: Page) {
  return page.evaluate(()=>{
    const el = document.querySelector('.equation')!
    const numbers = Array.from(el.children,v=>BigInt((v.textContent||'').replace(/\D/g,'')))
    return String(numbers[0]*numbers[1])
  })
}

export async function endpoints(page: Page) {
  await page.locator('.pin-B').waitFor()
  await page.waitForTimeout(520)
  return page.locator('.pin').evaluateAll(nodes => nodes.map(n=>{
    const r = n.getBoundingClientRect()
    return {x:Math.ceil(r.x+r.width/2-.5), y:Math.ceil(r.y+r.height/2-.5)}
  }))
}

export async function draw(page: Page, amp = 7) {
  const [a,b] = await endpoints(page)
  await page.mouse.move(a.x,a.y)
  await page.mouse.down()
  for(let i=1;i<=32;i++){
    const f=i/32
    await page.mouse.move(a.x+f*(b.x-a.x),a.y+f*(b.y-a.y)+Math.sin(f*Math.PI*3)*amp)
  }
  await page.mouse.up()
  await page.locator('.has-result').waitFor()
}

export async function assertWidth(page: Page) {
  expect(await page.evaluate(()=>document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1)
}
