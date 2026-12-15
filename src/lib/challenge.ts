import { lineMessage,mathMessage } from '../../shared/protocol.mjs'
import type { Result } from '../core/round'
import type { Target } from '../core/reaction'
import type { Question } from '../core/math'
import type { Shape } from '../core/precision'
import type { Level } from '../core/rules'
import { api,passId } from './pass-count'

type Tasks = {reaction:Target;math:Question;precision:Shape}
type Issue = {session:string;nonce:string}
type Receipt = {stage:Level;grant?:string;session:string}

async function digest(text:string) {
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))
  return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')
}

async function verify(issue:Issue,result:Result): Promise<Receipt|null> {
  let data:object
  if (result.kind==='reaction') data={ms:result.ms}
  else if (result.kind==='math') {
    const digits=BigInt(result.input.normalize('NFKC').replace(/[,\s]/g,'')).toString()
    data={ms:result.ms,proof:await digest(mathMessage(issue.nonce,digits))}
  } else {
    data={width:result.trace.board.width,proof:await digest(lineMessage(issue.nonce,result.actual))}
  }
  const response=await api('check',{...issue,...data})
  return response.stage===result.kind ? {...response,session:issue.session} : null
}

// One controller per formal round. An unsuccessful attempt never sends an
// answer or a trace. Later tasks in a failed round remain playable locally.
export class OnlineRound {
  private issued:Partial<Record<Level,Issue>>={}
  private receipts:Partial<Record<Level,Promise<Receipt|null>>>={}

  async task<T extends Level>(stage:T):Promise<Tasks[T] | null> {
    delete this.issued[stage]
    delete this.receipts[stage]
    const prior=stage==='reaction' ? undefined : await this.receipts[stage==='math' ? 'reaction':'math']
    if (stage!=='reaction' && !prior) return null
    try {
      const {session,nonce,task}=await api('challenge',prior ? {stage,session:prior.session} : {stage},3500)
      if (!task || !session || !nonce) return null
      this.issued[stage]={session,nonce}
      return task
    } catch { return null }
  }

  finish(result:Result) {
    const issue=this.issued[result.kind]
    delete this.issued[result.kind]
    this.receipts[result.kind]=issue && result.ok
      ? verify(issue,result).catch(()=>null) : Promise.resolve(null)
  }

  async unlock() {
    const receipt=await this.receipts.precision
    if (!receipt?.grant) throw new Error('Verification incomplete')
    const {count}=await api('pass-count',{id:await passId(),session:receipt.session,grant:receipt.grant})
    if (!Number.isSafeInteger(count) || count<1) throw new Error('Invalid counter')
    return count as number
  }
}

