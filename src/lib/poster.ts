import qrcode from 'qrcode-generator'
import { logoSrc, siteLink } from '../config'
import { allPassed, type Round } from '../core/round'
import { levels } from '../core/rules'
import { names, summary, type Verdict } from '../copy'

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve,reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('无法绘制品牌图案'))
    image.src = src
  })
}

async function mascotImage(source: SVGSVGElement) {
  const svg = source.cloneNode(true) as SVGSVGElement
  svg.setAttribute('width','780')
  svg.setAttribute('height','726')
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], {type:'image/svg+xml;charset=utf-8'}))
  try { return await loadImage(url) } finally { URL.revokeObjectURL(url) }
}

function drawCode(ctx: CanvasRenderingContext2D, link: string, x: number, y: number) {
  const code = qrcode(0,'M')
  code.addData(link)
  code.make()
  const n = code.getModuleCount()
  const size = Math.floor(188 / (n+8))
  const offset = Math.floor((188 - size*n)/2)
  ctx.fillStyle = 'white'
  ctx.fillRect(x,y,188,188)
  ctx.fillStyle = '#101f3b'
  for (let i=0;i<n;i++) for (let j=0;j<n;j++) {
    if (code.isDark(i,j)) ctx.fillRect(x+offset+j*size,y+offset+i*size,size,size)
  }
}

export async function poster(round: Round, time: number, robot: SVGSVGElement, text: Verdict, caption?: string) {
  const ok = allPassed(round)
  const [logo,bot] = await Promise.all([loadImage(logoSrc),mascotImage(robot)])
  await document.fonts.ready
  const canvas = document.createElement('canvas')
  canvas.width = 1080
  canvas.height = 1440
  const ctx = canvas.getContext('2d')!
  const ink = '#13213d', gray = '#5a7091', blue = '#1e61ef'
  const sans = 'Manrope, "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif'
  const mono = '"JetBrains Mono", ' + sans
  const tone = ok ? '#008861' : '#d93642'
  function label(str: string,x: number,y: number,size: number,weight: number, color: string,align: CanvasTextAlign = 'left',font = sans, maxWidth = 950) {
    ctx.textAlign = align
    ctx.fillStyle = color
    ctx.font = `${weight} ${size}px ${font}`
    ctx.fillText(str,x,y,maxWidth)
  }
  function rectangle(x: number,y: number,w: number,h: number,r: number,color: string) {
    ctx.beginPath()
    ctx.moveTo(x+r,y)
    ctx.arcTo(x+w,y,x+w,y+h,r); ctx.arcTo(x+w,y+h,x,y+h,r)
    ctx.arcTo(x,y+h,x,y,r); ctx.arcTo(x,y,x+w,y,r)
    ctx.closePath()
    ctx.fillStyle = color
    ctx.fill()
  }
  const gradient = ctx.createLinearGradient(0,0,100,1440)
  gradient.addColorStop(0, '#f6faff')
  gradient.addColorStop(.56, '#dfedff')
  gradient.addColorStop(1, '#eef5ff')
  ctx.fillStyle = gradient
  ctx.fillRect(0,0,1080,1440)
  ctx.fillStyle = '#c0d7fc'
  for (let x=0;x<1080;x+=32) for (let y=162;y<1180;y+=32) ctx.fillRect(x,y,2,2)
  ctx.strokeStyle = '#bcd5ff'
  ctx.lineWidth = 1.5
  for (let i=0;i<21;i++) {
    ctx.beginPath()
    ctx.moveTo(0,226+i*11)
    ctx.bezierCurveTo(420,245+i*14,654,671-i*20,1080,240+i*11)
    ctx.stroke()
  }
  ctx.drawImage(logo,68,62,74,79)
  label('HumanCheck',160,118,49,800,ink)
  label('防人类验证报告',1005,114,37,700,ink,'right')
  ctx.save()
  ctx.shadowBlur = 50
  ctx.shadowColor = '#194e9a20'
  ctx.shadowOffsetY = 20
  rectangle(64,302,952,872,48,'white')
  ctx.restore()
  ctx.drawImage(bot,414,155,252,235)
  label(text.tag,540,441,42,700,tone,'center')
  label(text.title,540,545,78,800,ink,'center')
  label(text.code,540,607,30,600,gray,'center',mono)
  levels.forEach((level, index) => {
    const row = round[level]!.latest
    const y = 721+index*106
    ctx.fillStyle = '#e6edf7'
    ctx.fillRect(122,y-70,836,2)
    label('0'+(index+1),124,y,29,600,blue,'left',mono)
    label(names[level],196,y,38,700,ink)
    label(summary(row),782,y,38,650,ink,'right',mono,392)
    rectangle(818,y-43,140,57,28,row.ok ? '#e6f8f2' : '#fff0f1')
    label(row.ok ? '已通过' : '未通过',888,y-4,29,700,row.ok ? '#008861' : '#d93642','center')
  })
  rectangle(118,1005,844,108,24,'#f1f6ff')
  label('系统评价',151,1072,30,700,blue)
  label(text.review,307,1072,33,600,ink,'left',sans,623)
  const address = siteLink()
  const url = address ? new URL(address) : null
  const date = new Date(time)
  const fmt = (n: number) => String(n).padStart(2,'0')
  const dt = `${date.getFullYear()}.${fmt(date.getMonth()+1)}.${fmt(date.getDate())}`
  label(caption || `挑战日期  ${dt}`,82,1253,30,600,gray)
  label('是暄 · 我的奇思妙想 EP.01',82,1324,36,750,ink)
  const local = !url || ['localhost','127.0.0.1','[::1]'].includes(url.hostname)
  const display = url ? (url.host + url.pathname).replace(/\/$/,'') : ''
  label(url ? (local ? '本地预览  ' : '接受挑战  ') + display : 'HumanCheck  ·  离线挑战',82,1382,29,650,blue,'left',sans,705)
  if (url && !local && url.href.length < 500) drawCode(ctx,url.href,826,1207)
  else {
    ctx.save()
    ctx.globalAlpha = .13
    ctx.drawImage(logo,840,1226,152,162)
    ctx.restore()
  }
  return new Promise<Blob>((resolve,reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('PNG 编码失败')), 'image/png'))
}
