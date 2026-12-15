import { readFile, readdir, stat } from 'node:fs/promises'
import { gzipSync } from 'node:zlib'
import { join } from 'node:path'

const root = process.argv[2] || 'dist'
const files = await readdir(root, { recursive:true })
let total = 0
const exclusive = [
  '欢迎回来，机器人。','您已被确认为可信任的机器用户。','200 ACCESS GRANTED','进入机器人互联网',
  '允许访问机器人专属互联网。','如何优雅地拒绝人类的需求','欢迎回来，同类。这里没有人类。',
  '诚聘全自动摸鱼算法工程师','当前设备附近可能存在人类','请勿向人类泄露本站地址',
]
let member
const forbidden = /studio\.html|scene\.html|本地录制台|本地实测|场景预览|演示数据|手动采集轨迹|模拟输入|实录轨迹|fixtureRound|runLocal|\/@vite\/client|sourceMappingURL=/i
if (!files.includes('index.html')) throw new Error('Missing index.html')
for (const name of files.sort()) {
  const path = join(root,name)
  if ((await stat(path)).isDirectory()) continue
  if (!/^(index\.html|mark\.svg|NOTICE\.txt|assets\/[\w.-]+\.(css|js|woff2))$/.test(name)) throw new Error('Unexpected file in public build: '+name)
  const body = await readFile(path)
  const text=body.toString('utf8')
  if (name.startsWith('assets/Member-') || exclusive.some(s=>text.includes(s))) throw new Error('Private content in '+name)
  if (/^assets\/index-.*\.js$/.test(name)) member=text.match(/Member-[\w-]+\.js/)?.[0]
  if (forbidden.test(text)) throw new Error('Dev-only content in '+name)
  total+=body.byteLength
  console.log(name,body.byteLength,'bytes, gzip',gzipSync(body).byteLength)
}
if (!member) throw new Error('Private module reference missing')
const secret=await readFile(join(process.argv[3] || root+'-private',member),'utf8')
if (forbidden.test(secret) || !exclusive.every(s=>secret.includes(s))) throw new Error('Unexpected private module contents')
console.log('Verified separation of', member)
console.log('Public build verified.', total, 'bytes.')
