import { build } from 'vite'
import { mkdir, readFile, writeFile } from 'node:fs/promises'

// A single offline file from the public entry point, without file: module,
// font or image requests. A portable copy never publishes the operator's
// environment settings or offers to share a local file path.
const mark = 'data:image/svg+xml;base64,'+(await readFile('public/mark.svg')).toString('base64')
const result = await build({
  logLevel:'error',
  define:{
    'import.meta.env.HC_INLINE_MARK':JSON.stringify(mark),
    'import.meta.env.VITE_SITE_URL':'""',
    'import.meta.env.VITE_AUTHOR_URL':'""',
  },
  build:{
    write:false, assetsInlineLimit:250_000, cssCodeSplit:false, modulePreload:false,
    rolldownOptions:{output:{codeSplitting:false}},
  },
})
const files = (Array.isArray(result) ? result : [result]).flatMap(output=>output.output)
const chunks = files.filter(file=>file.type==='chunk')
const assets = files.filter(file=>file.type==='asset')
if (chunks.length!==1 || assets.length!==2) throw new Error('Offline build must have exactly one chunk, a stylesheet and index.html')
const css = assets.find(file=>file.fileName.endsWith('.css')).source
const template = String(assets.find(file=>file.fileName==='index.html').source)
const notice = await readFile('public/NOTICE.txt','utf8')
const html = template
  .replace(/<link [^>]*rel="icon"[^>]*>/,()=>`<link rel="icon" href="${mark}">`)
  .replace(/<link [^>]*rel="stylesheet"[^>]*>/,()=>`<style>${css}</style>`)
  .replace(/<script [^>]*src="[^"]+"[^>]*><\/script>/,()=>'')
  .replace('</body>',()=>`<script type="text/plain" id="third-party-notices">${notice}</script>\n<script type="module">${chunks[0].code.replace(/<\/script/gi,'<\\/script')}</script>\n</body>`)
if (!html.includes('<style>') || !html.includes('data:font/woff2') || !html.includes(mark) ||
    /(?:src|href)="\.\/assets\/|studio\.html|scene\.html|演示数据|场景预览|本地实测|录制台|\/@vite\/client/.test(html)) {
  throw new Error('Unexpected external asset or development content in offline HTML')
}
await mkdir('offline',{recursive:true})
await writeFile('offline/HumanCheck.html',html)
console.log('offline/HumanCheck.html',Buffer.byteLength(html),'bytes')

