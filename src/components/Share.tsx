import type { Verdict } from '../copy'
import { useEffect, useRef, useState } from 'react'
import { Copy, Download, LoaderCircle, Share2 } from 'lucide-react'
import { siteLink } from '../config'
import type { Round } from '../core/round'
import { Dialog } from './Frame'

export function Share({ type, round, time, caption, onClose, text }: {
  text:Verdict; type: 'image'|'share'; round: Round; time: number; caption?: string; onClose: () => void
}) {
  const [image, setImage] = useState('')
  const [failed, setFailed] = useState(false)
  const [message, setMessage] = useState('')
  const link = useRef<HTMLInputElement>(null)
  const url = siteLink()
  const share = type === 'share'
  const native = !!navigator.share
  useEffect(() => {
    if (share) return
    let open = true
    let href = ''
    async function create() {
      const { poster } = await import('../lib/poster')
      if (!open) return
      const robot = document.querySelector<SVGSVGElement>('.report-panel .robot')!
      const blob = await poster(round,time,robot,text,caption)
      if (open) { href = URL.createObjectURL(blob); setImage(href) }
    }
    create().catch(() => { if (open) setFailed(true) })
    return () => { open = false; if (href) URL.revokeObjectURL(href) }
  }, [round,time,share,caption,text])
  async function copy() {
    try { await navigator.clipboard.writeText(url); setMessage('挑战链接已复制') }
    catch {
      link.current?.focus()
      link.current?.select()
      let copied = false
      try { copied = document.execCommand('copy') } catch { /* keep selected */ }
      setMessage(copied ? '挑战链接已复制' : '已选中链接，请长按或按 Ctrl+C 复制')
    }
  }
  async function send() {
    try { await navigator.share({ title: 'HumanCheck · 防人类验证', text: '你能证明自己不是人类吗？', url }) }
    catch (e) { if (!(e instanceof Error && e.name === 'AbortError')) await copy() }
  }
  return <Dialog title={share ? '分享挑战' : '保存验证报告'} onClose={onClose}>
    {share ? <div className="share-link">
      <p>邀请朋友证明自己不是人类。链接仅包含网站地址。</p>
      <input ref={link} readOnly value={url} aria-label="挑战链接" onClick={e => e.currentTarget.select()}/>
      <div className="actions">
        <button type="button" className={native ? 'outline' : 'primary'} onClick={copy}><Copy/>复制链接</button>
        {native && <button type="button" className="primary" onClick={send}><Share2/>系统分享</button>}
      </div>
      {message && <p role="status">{message}</p>}
    </div> : <div className="poster">
      {image ? <>
        <img src={image} alt="我的防人类验证报告"/>
        <p>手机也可以长按图片保存</p>
        <a className="primary" href={image} download={`HumanCheck-${time}.png`}><Download/>下载 PNG 图片</a>
      </> : failed ? <p role="alert">图片生成失败，请关闭后重试。</p> : <LoaderCircle aria-label="正在绘制报告"/>}
    </div>}
  </Dialog>
}
