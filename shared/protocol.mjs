// Inputs shared by the browser's local judges and the server's independent checks.
export const REACTION_LIMIT_MS = 50
export const MATH_LIMIT_MS = 1000
export const TARGET_WAIT_MIN_MS = 1500
export const TARGET_WAIT_MAX_MS = 4000

/** @param {number} width */
export function boardHeight(width) {
  return Math.round(Math.max(width * .42, Math.min(width * .72, 208)))
}

/**
 * @param {number} width
 * @param {number} height
 * @param {{high:number,low:number,rising:boolean}} shape
 */
export function boardFromShape(width,height,shape) {
  const inset = Math.round(Math.max(30,Math.min(width*.105,78)))
  const high = Math.round(height*shape.high/100)
  const low = Math.round(height*shape.low/100)
  return {
    width,height,
    a: {x:inset,y:shape.rising ? low : high},
    b: {x:width-inset,y:shape.rising ? high : low},
  }
}

/** @param {{x:number,y:number}} a @param {{x:number,y:number}} b */
export function raster(a,b) {
  const dx=b.x-a.x, dy=b.y-a.y
  const steps=Math.max(Math.abs(dx),Math.abs(dy))
  if (!steps) return [{x:a.x,y:a.y}]
  return Array.from({length:steps+1},(_,i)=>({
    x:Math.round(a.x+i*dx/steps), y:Math.round(a.y+i*dy/steps),
  }))
}

/** @param {string} nonce @param {string} digits */
export function mathMessage(nonce,digits) {
  return 'math:'+nonce+':'+digits
}

/** @param {string} nonce @param {{x:number,y:number}[]} pixels */
export function lineMessage(nonce,pixels) {
  return 'line:'+nonce+':'+pixels.map(p=>p.x+','+p.y).join(';')
}

export const DAY_MS = 86_400_000
/** @param {number} ms */
export function dayNumber(ms) {
  // UTC+8, including visits around local midnight.
  return Math.floor((ms+8*3600_000)/DAY_MS)
}
export const usageEvents = /** @type {const} */ ([
  'start','denied','practice','share','poster',
  'reaction.ok','reaction.fail','math.ok','math.fail','precision.ok','precision.fail',
])

