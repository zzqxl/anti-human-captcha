import { test, expect, assertWidth } from './helpers'

test('desktop viewports have a single complete start screen and no horizontal overflow',async({page,browserName})=>{
  test.skip(browserName!=='chromium','Viewport matrix runs once')
  await page.goto('/')
  for(const [width,height] of [[1366,768],[1920,1080],[2560,1440],[3840,2160]]) {
    await page.setViewportSize({width,height})
    await expect(page.getByRole('checkbox')).toBeInViewport({ratio:1})
    await assertWidth(page)
    expect(await page.evaluate(()=>document.documentElement.scrollHeight-innerHeight)).toBeLessThanOrEqual(1)
  }
})
