import type { Trace } from '../src/core/precision'

export const scenes = {
  home: '初始验证组件',
  checking: '勾选与验证展开',
  reaction: '反应速度 · 初始',
  waiting: '反应速度 · 等待与目标出现',
  reactionResult: '反应速度 · 计时结果',
  math: '计算能力 · 初始',
  countdown: '计算能力 · 倒计时',
  mathResult: '计算能力 · 超时结果',
  precision: '精准控制 · 手动采集轨迹',
  drawing: '精准控制 · 轨迹回放',
  captured: '精准控制 · 本次实录回放',
  pixels: '精准控制 · 像素放大',
  analysis: '最终身份分析',
  denied: '验证失败',
  allowed: '验证成功',
  world: '机器人互联网',
  robot: '机器人实测',
  play: '手动完整挑战',
} as const
export type Scene = keyof typeof scenes
export const initialScene = () => {
  const page = new URL(location.href).searchParams.get('scene') ?? 'home'
  return Object.prototype.hasOwnProperty.call(scenes,page) ? page as Scene : 'home'
}
export function localOnly() {
  if (!import.meta.env.DEV || !['127.0.0.1','localhost','[::1]'].includes(location.hostname)) {
    throw new Error('录制台仅支持本机开发环境')
  }
}
export type Step = { title: string; detail: string; verdict?: string; ok?: boolean }
export type RecordEvent =
  | { type: 'navigate'; scene: Scene }
  | { type: 'key'; key: string }
  | { type: 'trace'; trace: Trace }
  | { type: 'log'; index: number; step: Step }
  | { type: 'ready' }
  | { type: 'error'; message: string }

export function tell(event: RecordEvent) {
  if (parent !== window) parent.postMessage(event,location.origin)
}

export function go(scene: Scene) {
  if (parent !== window) tell({type:'navigate',scene})
  else location.href = './scene.html?scene=' + scene
}

export function channel(event: MessageEvent, other: Window | null) {
  return event.origin === location.origin && event.source === other
}

export const badge = (scene: Scene) => {
  if (scene === 'robot') return '本地实测 · 模拟输入'
  if (scene === 'play' || scene === 'precision') return '手动操作 · 本地测试'
  if (scene === 'captured') return '实录轨迹 · 原速回放'
  return '场景预览 · 演示数据'
}
