import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto'
import {
  REACTION_LIMIT_MS, MATH_LIMIT_MS, TARGET_WAIT_MIN_MS, TARGET_WAIT_MAX_MS,
  boardHeight,boardFromShape,raster,mathMessage,lineMessage,
} from '../shared/protocol.mjs'

const random = () => randomBytes(16).toString('hex')
export const validId = id=>typeof id==='string' && /^[0-9a-f]{32}$/.test(id)
const checksum = (value,proof)=>typeof proof==='string' && /^[0-9a-f]{64}$/.test(proof)
  && timingSafeEqual(createHash('sha256').update(value).digest(),Buffer.from(proof,'hex'))
export const fields = (body,...keys)=>!!body && typeof body==='object' && !Array.isArray(body)
  && Object.keys(body).length===keys.length && keys.every(key=>Object.hasOwn(body,key))

const ROUND_LIFE = 30*60_000
const MODULE_LIFE = 60_000
// Client-side timing limits stay strict. Server wall time includes transport,
// a keyboard transition and browser rendering. It is only a second check.
const TRANSPORT_MARGIN = 5000
const stages = ['reaction','math','precision']

export function createGuard(now = Date.now, capacity = 12_000) {
  // No attempt/session, timing or proof material goes into the database.
  const sessions = new Map()
  const permissions = new Map()
  function add(map,key,value) {
    while (map.size>=capacity) map.delete(map.keys().next().value)
    map.set(key,value)
  }
  function live(map,key) {
    if (!validId(key)) return
    const entry=map.get(key)
    if (entry && entry.expires>now()) return entry
    map.delete(key)
  }
  function start(body) {
    if (!body || typeof body.stage!=='string') return
    const index=stages.indexOf(body.stage)
    if (index<0) return
    let session=body.session
    let round
    if (index===0) {
      if (!fields(body,'stage')) return
      session=random()
      round={expires:now()+ROUND_LIFE,passed:0}
      add(sessions,session,round)
    } else {
      if (!fields(body,'stage','session')) return
      round=live(sessions,session)
      if (!round || round.claim || round.passed<index) return
    }
    const nonce=random()
    const task=index===0
      ? {wait:randomInt(TARGET_WAIT_MIN_MS,TARGET_WAIT_MAX_MS+1),x:randomInt(1_000_001)/1e6,y:randomInt(1_000_001)/1e6}
      : index===1 ? {a:randomInt(100_000_000,1_000_000_000),b:randomInt(100_000_000,1_000_000_000)}
      : {high:randomInt(26,40),low:randomInt(61,75),rising:randomInt(10)<7}
    // Retrying a level revokes its old result and all later levels.
    round.passed=index
    round.grant=undefined
    round.current={index,nonce,task,at:now()}
    return {session,nonce,task}
  }
  function check(body) {
    const round=live(sessions,body?.session)
    if (!round?.current || round.current.nonce!==body.nonce) return
    const {index,nonce,task,at}=round.current
    round.current=undefined
    const age=now()-at
    const timed = (limit)=>Number.isFinite(body.ms) && body.ms>=0 && body.ms<=limit
    if (index===0) {
      if (!fields(body,'session','nonce','ms') || !timed(REACTION_LIMIT_MS)
          || age<task.wait-20 || age>task.wait+REACTION_LIMIT_MS+TRANSPORT_MARGIN) return
    } else if (index===1) {
      const expected=(BigInt(task.a)*BigInt(task.b)).toString()
      if (!fields(body,'session','nonce','ms','proof') || !timed(MATH_LIMIT_MS)
          || age>MATH_LIMIT_MS+TRANSPORT_MARGIN || !checksum(mathMessage(nonce,expected),body.proof)) return
    } else {
      if (!fields(body,'session','nonce','width','proof')
          || !Number.isInteger(body.width) || body.width<124 || body.width>8192) return
      const {a,b}=boardFromShape(body.width,boardHeight(body.width),task)
      if (!checksum(lineMessage(nonce,raster(a,b)),body.proof)) return
      round.grant=random()
    }
    round.passed=index+1
    return round.grant ? {stage:stages[index],grant:round.grant} : {stage:stages[index]}
  }

  function claim(body,register) {
    if (!fields(body,'id','session','grant') || !validId(body.id) || !validId(body.grant)) return
    const round=live(sessions,body.session)
    if (!round || round.passed!==3 || round.grant!==body.grant) return
    // A lost acknowledgement can be retried for the same anonymous browser.
    if (round.claim && round.claim!==body.id) return
    if (!round.claim) {
      register(body.id)
      round.claim=body.id
      round.expires=Math.min(round.expires,now()+2*60_000)
    }
    if (round.permission) permissions.delete(round.permission)
    round.permission=random()
    add(permissions,round.permission,{expires:Math.min(round.expires,now()+MODULE_LIFE)})
    return round.permission
  }
  function consume(permission) {
    if (!live(permissions,permission)) return false
    permissions.delete(permission)
    return true
  }
  function purge() {
    const at=now()
    for (const map of [sessions,permissions]) {
      for (const [key,item] of map) if (item.expires<=at) map.delete(key)
    }
  }
  return {start,check,claim,consume,purge}
}

