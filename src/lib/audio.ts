type Beep = [frequency: number, start: number, duration: number, volume?: number]

const voices = {
  click: [[620, 0, .055, .045]],
  start: [[458, 0, .12], [688, .085, .16]],
  target: [[1080, 0, .085]],
  tick: [[790, 0, .07, .035]],
  fail: [[370, 0, .14], [278, .125, .21]],
  pass: [[587, 0, .115], [740, .1, .115], [880, .19, .23]],
  scan: [[740, 0, .13, .038]],
  enter: [[440, 0, .18], [659, .1, .21], [880, .2, .24], [1174, .32, .34]],
} satisfies Record<string, Beep[]>

let context: AudioContext | undefined
let enabled = false

export function soundEnabled(on: boolean) {
  enabled = on
  try {
    if (on) {
      context ??= new AudioContext()
      void context.resume().catch(() => {})
      sound('start')
    } else if (context) {
      void context.close().catch(() => {})
      context = undefined
    }
  } catch { enabled = false }
  return enabled
}

export function sound(cue: keyof typeof voices) {
  const ctx = context
  if (!ctx || !enabled || document.hidden) return
  const notes: Beep[] = voices[cue]
  for (const [frequency, start, duration, volume = .065] of notes) {
    const oscillator = ctx.createOscillator()
    const envelope = ctx.createGain()
    const time = ctx.currentTime + start
    oscillator.frequency.value = frequency
    envelope.gain.setValueAtTime(0, time)
    envelope.gain.linearRampToValueAtTime(volume, time + .008)
    envelope.gain.exponentialRampToValueAtTime(.0001, time + duration)
    oscillator.connect(envelope).connect(ctx.destination)
    oscillator.start(time)
    oscillator.stop(time + duration + .01)
  }
}
