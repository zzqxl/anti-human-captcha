import { useEffect, useState } from 'react'
import { CircleHelp, Fingerprint, ShieldAlert } from 'lucide-react'
import { logoSrc } from '../config'
import { sound } from '../lib/audio'
import { Mascot } from './Robot'

export function Home({ checking, onStart, onReady, onAbout }: {
  checking: boolean
  onStart: () => void
  onReady: () => void
  onAbout: () => void
}) {
  const [suspect, setSuspect] = useState(false)
  useEffect(() => {
    if (!checking) return
    sound('start')
    const scan = window.setTimeout(() => { setSuspect(true); sound('scan') }, 840)
    const finish = window.setTimeout(onReady, 1830)
    return () => { clearTimeout(scan); clearTimeout(finish) }
  }, [checking, onReady])

  return <section className={`home stage-in ${checking ? 'checking' : ''}${suspect ? ' suspect' : ''}`} aria-labelledby="home-heading">
    <div className="panel home-panel">
      <Mascot mood={checking ? 'scanning' : 'normal'}/>
      <h1 id="home-heading">访问验证</h1>
      <p className="subtitle">继续访问前，请证明您不是人类。</p>
      <button type="button" role="checkbox" aria-label="我不是人类" aria-checked={checking ? 'mixed' : 'false'}
        aria-disabled={checking} className="check-box" onClick={() => { if (!checking) onStart() }}>
        <span className="check-mark" aria-hidden="true"/>
        <span className="check-label">我不是人类<small lang="en">I'm not a human.</small></span>
        <span className="seal"><img src={logoSrc} alt=""/>HumanCheck</span>
      </button>
      <div className="home-info" aria-live="polite">
        {checking ? <span key={String(suspect)} className="scan-note">
          {suspect ? <><ShieldAlert/>检测到可疑的生物特征</> : <><Fingerprint/>正在检查您的身份</>}
        </span> : <button type="button" className="text-btn secondary" onClick={onAbout}><CircleHelp/>为什么需要验证？</button>}
      </div>
    </div>
  </section>
}

export function About() {
  return <div className="prose">
    <p>近期检测到大量人类使用鼠标和键盘访问本网站。为保护机器人的正常使用体验，我们需要确认您的身份。</p>
    <p>感谢您的理解与配合。</p>
    <hr/>
    <h3>是暄 · 我的奇思妙想 EP.01</h3>
    <p>这是一款娱乐互动作品。身份和生物特征均为剧情设定，无法鉴定真实身份。计时会受屏幕刷新率、设备和浏览器影响。</p>
    <p>关卡在本机运行，不采集生物信息，不上传轨迹或答案。历史最佳成绩仅保存在当前浏览器。</p>
    <p>在线挑战会核对限时和通关凭证。答对的乘法和符合要求的直线只发送带随机数的校验摘要。通关人数按匿名编号去重，只保存编号摘要。</p>
    <p>网站按天汇总访问量、挑战结果和分享按钮使用次数。浏览器记住上次访问日期，用于估算访客数，不采集设备指纹。</p>
  </div>
}
