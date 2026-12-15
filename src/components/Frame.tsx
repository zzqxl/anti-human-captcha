import { memo, useEffect, useRef, useState, type ReactNode } from 'react'
import { Gamepad2, ShieldCheck, Volume2, VolumeX, X } from 'lucide-react'
import { author, authorLink, logoSrc } from '../config'
import { sound, soundEnabled } from '../lib/audio'

const Backdrop = memo(function Backdrop() {
  return <div className="sky" aria-hidden="true">
    <svg viewBox="0 0 1440 860" preserveAspectRatio="none">
      <defs>
        <linearGradient id="wire" x1="0" x2="1" y1="0" y2="0">
          <stop stopColor="#77afff" stopOpacity=".32"/><stop offset=".45" stopColor="#78b5ff" stopOpacity=".07"/>
          <stop offset=".96" stopColor="#79acfa" stopOpacity=".34"/>
        </linearGradient>
      </defs>
      <g stroke="url(#wire)" fill="none" strokeWidth=".95">
        {Array.from({ length: 21 }, (_, i) => <path key={i} d={`M-20 ${407+i*10.5} C280 ${411+i*13}, 302 ${829-i*14}, 715 ${574-i*3} S1164 ${357+i*17}, 1460 ${605-i*10}`}/>)}
      </g>
      {[[105,295,3], [298,536,4], [369,342,3], [1120,561,3.5], [1301,327,4], [1212,674,2.5], [179,690,2.5]].map(([x,y,r]) =>
        <circle key={x} cx={x} cy={y} r={r} fill="#83b6ff" opacity=".55"/>)}
    </svg>
  </div>
})

export function Frame({ children, onHome, onPractice, busy = false }: {
  children: ReactNode
  onHome?: () => void
  onPractice?: () => void
  busy?: boolean
}) {
  const [audio, setAudio] = useState(false)
  const [unsupported, setUnsupported] = useState(false)
  const label = unsupported ? '设备不支持声音' : audio ? '关闭声音' : '开启声音'
  const brand = <><img src={logoSrc} alt=""/>HumanCheck</>
  return <div className="frame">
    <Backdrop/>
    <header className="site-header">
      {onHome ? <button type="button" className="brand" aria-label="返回首页" onClick={onHome}>{brand}</button> : <div className="brand">{brand}</div>}
      <div className="header-actions secondary">
        {onPractice && !busy && <button type="button" className="practice-btn" onClick={onPractice}><Gamepad2/>单关练习</button>}
        <button className="audio-btn" type="button" title={label} aria-label={label} aria-pressed={audio} disabled={unsupported} onClick={() => {
          const active = soundEnabled(!audio)
          setUnsupported(!active && !audio)
          setAudio(active)
        }}>{audio ? <Volume2/> : <VolumeX/>}</button>
      </div>
    </header>
    <main className="content">{children}</main>
    <footer className="site-footer">
      <span><ShieldCheck/>由 HumanCheck 提供保护</span>
      <i/>
      <span>Made by {authorLink ? <a href={authorLink} target="_blank" rel="noopener noreferrer">{author}</a> : author}</span>
    </footer>
  </div>
}

export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return <dialog className="modal" aria-labelledby="dialog-title" ref={ref}
    onClick={e => { if (e.target === ref.current) onClose() }}
    onCancel={e => { e.preventDefault(); onClose() }}>
    <div className="modal-inner">
      <div className="modal-line">
        <h2 id="dialog-title">{title}</h2>
        <button type="button" aria-label="关闭" className="icon-btn" onClick={onClose}><X/></button>
      </div>
      {children}
    </div>
  </dialog>
}

export function confirmAction(action: () => void) {
  sound('click')
  action()
}
