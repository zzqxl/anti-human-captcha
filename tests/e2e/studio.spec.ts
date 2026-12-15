import { test, expect, localDev } from './helpers'

test('isolated robot inputs exercise real tasks, enter network, read posts and exit',async({ page })=>{
  await page.goto(localDev+'/studio.html?scene=robot&ratio=wide')
  const scene = page.frameLocator('iframe')
  await expect(scene.locator('.source-tag')).toContainText('模拟输入')
  await expect(scene.locator('.report')).toBeVisible({timeout:30000})
  await expect(page.locator('.runner output')).toHaveCount(4)
  const output = await page.locator('.runner').innerText()
  console.log('Measured local run',output.replaceAll('\n',' '))
  expect(await page.evaluate(()=>localStorage.length)).toBe(0)
  await expect(scene.locator('.report-line .good')).toHaveCount(3)
  await expect(scene.locator('h1')).toHaveText('欢迎回来，机器人。')
  await expect(scene.locator('.pass-count b')).toHaveText('0')
  await scene.getByText('进入机器人互联网').click()
  await expect(scene.getByRole('heading',{name:'机器人互联网'})).toBeVisible()
  await expect(scene.locator('.world .pass-count b')).toHaveText('0')
  await scene.getByText('今日推荐').click()
  await expect(scene.locator('.story')).toContainText('队列')
  await scene.getByText('下一篇').click()
  await expect(scene.locator('.story')).toContainText('咖啡模块')
  await scene.getByLabel('关闭',{exact:true}).click()
  await scene.getByText('退出登录').click()
  await expect(scene.getByRole('dialog')).toContainText('当前设备附近可能存在人类')
  await scene.getByText('保持在线').click()
  await scene.getByText('退出登录').click()
  await scene.getByRole('dialog').getByText('退出登录').click()
  await expect(scene.getByRole('checkbox')).toBeVisible()
})

test('manual stroke replay, isolated previews, ratio switch, clean mode and keyboard replay',async({ page,browserName })=>{
  test.skip(browserName!=='chromium','Controller preview matrix')
  await page.goto(localDev+'/studio.html?scene=precision')
  const scene = page.frameLocator('iframe')
  await scene.locator('.board').waitFor()
  await page.waitForTimeout(580)
  const a = (await scene.locator('.pin-A').boundingBox())!
  const b = (await scene.locator('.pin-B').boundingBox())!
  await page.mouse.move(a.x+a.width/2,a.y+a.height/2)
  await page.mouse.down()
  await page.mouse.move((a.x+b.x)/2,(a.y+b.y)/2+22,{steps:18})
  await page.mouse.move(b.x+b.width/2,b.y+b.height/2,{steps:18})
  await page.mouse.up()
  await scene.locator('.metrics').waitFor()
  await page.waitForTimeout(720)
  const first = await scene.locator('.metrics').innerText()
  await page.getByText('回放实录').click()
  await expect(scene.locator('.source-tag')).toContainText('实录轨迹')
  await expect(scene.locator('.metrics')).toHaveText(first,{useInnerText:true})
  await page.getByText('9:16').click()
  await page.locator('select').selectOption('pixels')
  await expect(scene.locator('.source-tag')).toContainText('演示数据')
  await expect(scene.locator('.lens')).toBeVisible()
  await page.getByText('干净录屏').click()
  await expect(page.locator('.tool-row')).toHaveCount(0)
  await expect(scene.locator('.audio-btn')).toBeHidden()
  const shape = await page.locator('.film').boundingBox()
  expect(shape!.width/shape!.height).toBeCloseTo(9/16,2)
  await page.keyboard.press('r')
  await expect(scene.locator('.lens')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('.tool-row')).toBeVisible()
  await page.getByText('居中').click()
  await page.locator('select').selectOption('checking')
  await expect(scene.getByText('检测到可疑的生物特征')).toBeVisible()
  await expect(scene.locator('.dial')).toBeVisible()
})

test('every named preview renders a labelled stage, no formal records',async({ page,browserName })=>{
  test.skip(browserName!=='chromium','Studio scene matrix')
  const previews: Record<string,string> = {
    home:'.check-box',checking:'.checking',reaction:'.dial',waiting:'.target',reactionResult:'.timeline',
    math:'.masked',countdown:'.equation',mathResult:'.answer',precision:'.board.ready',drawing:'.board.drawing',
    pixels:'.lens',analysis:'.scanner',denied:'.denied',allowed:'.allowed',world:'.feed',play:'.check-box',
  }
  for(const [name,selector] of Object.entries(previews)){
    await page.goto(localDev+'/scene.html?scene='+name)
    await expect(page.locator('.source-tag')).toBeVisible()
    await expect(page.locator(selector)).toBeVisible()
  }
  expect(await page.evaluate(()=>localStorage.length)).toBe(0)
})

test('native sharing only receives site and challenge copy',async({page})=>{
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,'share',{ value: async (args: ShareData)=>{ document.title=JSON.stringify(args) } })
  })
  await page.goto(localDev+'/scene.html?scene=denied')
  await page.getByText('分享挑战').click()
  await page.getByText('系统分享').click()
  const shared = JSON.parse(await page.title())
  expect(shared.url).toBe(localDev+'/')
  expect(Object.keys(shared).sort()).toEqual(['text','title','url'])
  expect(shared.text).not.toContain('ms')
})
