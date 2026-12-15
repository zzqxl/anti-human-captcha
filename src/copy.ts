import type { Level } from './core/rules'
import type { Result } from './core/round'
import { seconds } from './core/math'
import { visibleMs } from './core/reaction'

export const names = { reaction: '反应速度', math: '计算能力', precision: '精准控制' } as const
export const prompts = {
  reaction: '请在目标出现后的 50 毫秒内点击它。',
  math: '请在 1 秒内完成以下计算并提交答案。',
  precision: '按住 A 点，沿直线拖至 B 点后松开。允许偏差 0 px。',
}
export const practiceNotes = { reaction: '在 50 ms 内点击目标', math: '1 秒内完成九位数乘法', precision: '画一条零误差直线' }
export const reasons = {
  early: '抢跑', miss: '未点中目标', slow: '反应超时', timeout: '等待超时', incorrect: '答案错误',
  interrupted: '验证中断', outside: '画笔移出网格', overflow: '轨迹过长', invalid: '轨迹无效',
  start: '未从 A 点出发', end: '未到达 B 点', jump: '检测到轨迹跳跃', missing: '路径不完整',
  reverse: '检测到折返', deviation: '轨迹偏离',
}
const notes = {
  reaction: ['您似乎在看到按钮之后才进行点击。','检测到疑似生物神经传导延迟。','建议更换为电子神经系统。','您的反应速度符合人类特征。','暂不支持肉体设备。'],
  math: ['您似乎正在尝试心算。','建议升级您的算术逻辑单元。','未检测到有效的并行计算能力。','很遗憾，本网站不提供草稿纸。','检测到疑似人类思考行为。'],
  precision: ['您的输入设备可能连接了一双手。','建议卸载肌肉驱动程序。','您的机械臂似乎需要重新校准。','您的轨迹中包含过多的人性。','检测到不稳定的生物机械结构。'],
}

const passes = {
  reaction: '响应延迟正常，未检测到神经传导。',
  math: '运算结果正确，算术逻辑单元工作正常。',
  precision: '轨迹完全重合，机械臂校准完成。',
}
export function reasonText(r: Result): string {
  return r.ok ? '验证通过' : r.kind === 'math' && r.reason === 'timeout' ? '计算超时' : reasons[r.reason!]
}
export function feedback(result: Result) {
  if (result.ok) return passes[result.kind]
  switch (result.reason) {
    case 'early': return '目标尚未出现。请关闭您的预判模块。'
    case 'miss': return '请点击蓝色目标，空白区域不接受验证。'
    case 'interrupted': return '窗口或输入状态发生变化，请重新验证。'
    case 'timeout': if (result.kind === 'reaction') return '目标已等候 12 秒。您的设备可能已休眠。'
  }
  if (result.kind === 'precision' && result.reason !== 'deviation') return '请从 A 点中心连续画到 B 点中心。'
  const list = notes[result.kind]
  return list[Math.floor(Math.random() * list.length)]
}

export function formatBest(level: Level, score: number | null) {
  if (score === null) return '暂无'
  switch (level) {
    case 'reaction': return visibleMs(score) + ' ms'
    case 'math': return seconds(score) + ' s'
    case 'precision': return score.toFixed(2) + ' px'
  }
}

export function summary(r: Result) {
  switch (r.kind) {
    case 'reaction': return r.ms === null ? reasonText(r) : visibleMs(r.ms) + ' ms'
    case 'math': return r.ok ? seconds(r.ms) + ' s' : reasonText(r)
    case 'precision': return r.ok || r.reason === 'deviation' ? '偏差 ' + r.max.toFixed(2) + ' px' : reasonText(r)
  }
}

export const analysis = ['正在分析反应速度', '正在检查计算能力', '正在校验运动轨迹', '正在确认物种']
export const denied = { title: '您是人类。', tag: '验证失败', code: '403 HUMAN DETECTED', note: '很抱歉，本网站仅允许机器人访问。', review: '您的身体具有过多的生物学特征。' }
export type Verdict = typeof denied
