import { useState } from 'react'
import { Calculator, ChevronRight, MoveUpRight, Trash2, Zap } from 'lucide-react'
import { formatBest, names, practiceNotes } from '../copy'
import { levels, type Level, type Mode } from '../core/rules'
import type { RecordBook } from '../core/round'

const icons = { reaction: Zap, math: Calculator, precision: MoveUpRight }
export function Practice({ history, choose, clear, saved }: {
  history: RecordBook; choose: (level: Level) => void; clear: () => void; saved: boolean
}) {
  const [tab, setTab] = useState<Mode>('practice')
  const [confirm, setConfirm] = useState(false)
  const [cleared, setCleared] = useState(false)
  const any = levels.some(l => history.challenge[l] || history.practice[l])
  if (confirm) return <div className="prose clear-records">
    <h3>清除本地记录？</h3>
    <p>将清除本机挑战、练习记录、上次访问日期和匿名计数编号。已汇总的数量会保留，清除后再次通关会被视为新的「人机」。</p>
    <div className="actions">
      <button className="outline" onClick={() => setConfirm(false)}>取消</button>
      <button className="primary" onClick={() => { clear(); setCleared(true); setConfirm(false) }}>确认清除</button>
    </div>
  </div>
  return <>
    <p className="practice-intro">选择一项直接开始。练习成绩单独记录。</p>
    <div className="picker">
      {levels.map(level => {
        const Icon = icons[level]
        return <button type="button" key={level} onClick={() => choose(level)}>
          <span><Icon/></span><strong>{names[level]}<small>{practiceNotes[level]}</small></strong><ChevronRight/>
        </button>
      })}
    </div>
    <div className="records-heading"><h3>本机最佳</h3>
      <div className="switch">{(['practice','challenge'] as const).map(mode =>
        <button type="button" key={mode} aria-pressed={tab === mode} onClick={() => setTab(mode)}>{mode === 'challenge' ? '正式' : '练习'}</button>)}
      </div>
    </div>
    <dl className="records">
      {levels.map(level => {
        const score = history[tab][level]
        return <div key={level}><dt>{names[level]}</dt><dd>{score?.attempts ?? 0} 次</dd>
          <dd>{score ? formatBest(level, score.best) : '暂无'}</dd>
        </div>
      })}
    </dl>
    <div className="record-bottom" role="status">
      {any && <button className="text-btn" type="button" onClick={() => setConfirm(true)}><Trash2/>清除本地记录</button>}
      {!saved ? <span>浏览器禁止存储，记录仅限本次使用。</span> : cleared && <span>本地记录已清除</span>}
    </div>
  </>
}
