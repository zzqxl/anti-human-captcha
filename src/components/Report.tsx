import { useEffect, useState, type ReactNode } from 'react'
import { Calculator, ChevronRight, CircleCheck, CircleX, Download, MoveUpRight, RotateCcw, Share2, Zap } from 'lucide-react'
import { siteLink } from '../config'
import type { Result, Round } from '../core/round'
import { levels } from '../core/rules'
import { names, summary, denied, type Verdict, formatBest, reasonText } from '../copy'
import { operand, seconds } from '../core/math'
import { sound } from '../lib/audio'
import { Dialog } from './Frame'
import { Mascot } from './Robot'
import { Status } from './Stage'
import { Share } from './Share'
export type ReportProps = {
  round: Round; time: number; reset: () => void; caption?: string
  onUse?: (event:'share'|'poster') => void
}
type Success = { text:Verdict; details:string[]; counter:ReactNode; action:ReactNode }

const icons = { reaction: Zap, math: Calculator, precision: MoveUpRight }

function Extra({ result }: { result: Result }) {
  switch (result.kind) {
    case 'reaction':
      return <p>允许 50 ms。{result.ms === null ? '未获得有效点击。' : '实际用时 ' + summary(result) + '。'}</p>
    case 'math':
      return <>
        <p>{operand(result.question.a)} × {operand(result.question.b)} = {result.answer}</p>
        <p>用时 {seconds(result.ms)} s，您的答案为 {result.input.trim() || '未作答'}。</p>
      </>
    case 'precision':
      return <p>{result.actual.length ? `最大偏差 ${result.max.toFixed(2)} px，平均偏差 ${result.mean.toFixed(2)} px。` : '没有完整轨迹。'}采样点数 {result.trace.samples.length}。</p>
  }
}

function Details({ round, time, success }: { round: Round; time: number; success?:Success }) {
  const labels=success?.details ?? ['人类','已拒绝','碳基生物','更换物种','如果您认为此结果存在错误，请联系您的制造商。','生命形式','建议操作']
  return <div className="prose report-details">
    <p>已完成 3 项验证 · {new Date(time).toLocaleString('zh-CN',{hour12:false})}</p>
    <dl className="identity">
      <div><dt>身份类型</dt><dd>{labels[0]}</dd></div>
      <div><dt>访问权限</dt><dd>{labels[1]}</dd></div>
      <div><dt>{labels[5]}</dt><dd>{labels[2]}</dd></div>
      <div><dt>{labels[6]}</dt><dd>{labels[3]}</dd></div>
    </dl>
    {levels.map(level => {
      const { latest, attempts, best } = round[level]!
      return <section key={level}>
        <h3>{names[level]}<span className={latest.ok ? 'good' : 'bad'}>{reasonText(latest)}</span></h3>
        <Extra result={latest}/>
        <small>共尝试 {attempts} 次 · 本轮最佳 {formatBest(level,best)}</small>
      </section>
    })}
    <p>{labels[4]}</p>
  </div>
}

export function Report({ round, time, reset, caption, success, onUse }: ReportProps & {success?: Success}) {
  const [modal, setModal] = useState<'details'|'image'|'share'>()
  const ok = !!success
  const text = success?.text ?? denied
  useEffect(() => {
    const timer = window.setTimeout(() => sound(ok ? 'pass' : 'fail'), 180)
    return () => clearTimeout(timer)
  }, [ok])
  const close = () => setModal(undefined)
  return <>
    <section className={`report ${ok ? 'allowed' : 'denied'}`}>
      <div className="panel report-panel">
        <Mascot mood={ok ? 'welcome' : 'denied'}/>
        <Status ok={ok}/>
        <h1>{text.title}</h1>
        <p className="subtitle">{text.note}</p>
        {success?.counter}
        <div className="report-list">
          {levels.map(level => {
            const result = round[level]!.latest
            const Icon = icons[level]
            return <div className="report-line" key={level}>
              <span><Icon/>{names[level]}</span>
              <b>{summary(result)}</b>
              <strong className={result.ok ? 'good' : 'bad'}>{result.ok ? <><CircleCheck/>通过</> : <><CircleX/>未通过</>}</strong>
            </div>
          })}
          <div className="report-code">
            <code>{text.code}</code>
            <button className="text-btn" onClick={() => setModal('details')}>查看详细报告<ChevronRight/></button>
          </div>
        </div>
        <div className="actions">
          {success?.action ?? <button className="primary" onClick={reset}><RotateCcw/>重新验证</button>}
        </div>
        <div className="report-links secondary">
          <button className="text-btn" onClick={() => { setModal('image'); onUse?.('poster') }}><Download/>保存验证报告</button>
          {siteLink() && <><i/><button className="text-btn" onClick={() => { setModal('share'); onUse?.('share') }}><Share2/>分享挑战</button></>}
        </div>
      </div>
    </section>
    {modal === 'details' && <Dialog title="详细验证报告" onClose={close}><Details round={round} time={time} success={success}/></Dialog>}
    {(modal === 'share' || modal === 'image') && <Share text={text} type={modal} round={round} time={time} onClose={close} caption={caption}/>}
  </>
}
