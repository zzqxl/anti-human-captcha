import { createHash, randomBytes } from 'node:crypto'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { describe, expect, it } from 'vitest'
import { openLedger, counterHandler } from '../server/counter.mjs'
import { boardHeight, boardFromShape, raster, lineMessage, mathMessage } from '../shared/protocol.mjs'

const sha=(input:string)=>createHash('sha256').update(input).digest('hex')
const origin='https://example.test'
const id='5'.repeat(32)

async function fixture() {
  let now=Date.parse('2026-12-15T01:00:00Z')
  const folder=mkdtempSync(join(tmpdir(),'hc-api-'))
  writeFileSync(join(folder,'Member-fixture.js'),'export const version=1')
  const ledger=openLedger(':memory:',()=>now)
  const statsKey=randomBytes(32).toString('hex')
  const server=createServer(counterHandler(ledger,origin,{statsKey,privateDir:folder}))
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const address=server.address()
  if (!address || typeof address==='string') throw new Error('No test address')
  const base='http://127.0.0.1:'+address.port
  const url=(path:string)=>base+'/api/'+path
  const post=(path:string,data:unknown,headers={})=>fetch(url(path),{method:'POST',
    headers:{'Content-Type':'application/json',Origin:origin,...headers},
    body:typeof data==='string' ? data : JSON.stringify(data)})
  const task=async(stage:string,session?:string)=>(await post('challenge',{stage,session})).json()
  const advance=(ms:number)=>{now+=ms}
  async function first() {
    const {session,nonce,task:{wait}}=await task('reaction')
    advance(wait+50)
    const data={session,nonce,ms:50}
    expect((await post('check',data)).status).toBe(200)
    expect((await post('check',data)).status).toBe(403)
    return session
  }
  async function second() {
    const session=await first()
    const {nonce,task:{a,b}}=await task('math',session)
    const proof=sha(mathMessage(nonce,String(BigInt(a)*BigInt(b))))
    advance(1000)
    expect((await post('check',{session,nonce,ms:1000,proof})).status).toBe(200)
    return session
  }
  async function complete() {
    const session=await second()
    const {nonce,task:shape}=await task('precision',session)
    const width=500
    const {a,b}=boardFromShape(width,boardHeight(width),shape)
    const proof=sha(lineMessage(nonce,raster(a,b)))
    const response=await post('check',{nonce,session,width,proof})
    expect(response.status).toBe(200)
    return {id,session,grant:(await response.json()).grant}
  }
  return {
    post,url,ledger,task,advance,first,second,complete,headers:{Authorization:'Bearer '+statsKey},
    asset:(cookie='')=>fetch(base+'/assets/Member-fixture.js',{headers:{cookie}}),
    close(){ server.close(); server.closeAllConnections(); ledger.close(); rmSync(folder,{recursive:true,force:true}) },
  }
}

describe('anonymous pass counter',()=>{
  it('keeps unique browsers and separate verified rounds across restarts',()=>{
    const folder=mkdtempSync(join(tmpdir(),'hc-ledger-'))
    const file=join(folder,'test.sqlite')
    const one=openLedger(file)
    try {
      expect(one.total()).toBe(0)
      expect(one.register(id)).toBe(1)
      expect(one.register(id)).toBe(1)
      expect(one.register('a'.repeat(32))).toBe(2)
      expect(()=>one.register('')).toThrow()
    } finally { one.close() }
    expect(readFileSync(file).includes(id)).toBe(false)
    const two=openLedger(file)
    try {
      expect(two.total()).toBe(2)
      expect(two.stats(7).total.passed).toBe(3)
    } finally { two.close(); rmSync(folder,{recursive:true,force:true}) }
  })

  it('accepts only authenticated results and never accepts an anonymous ID alone',async()=>{
    const f=await fixture()
    try {
      expect((await fetch(f.url('pass-count'))).headers.get('cache-control')).toBe('no-store')
      expect(await (await fetch(f.url('pass-count'))).json()).toEqual({count:0})
      expect((await f.post('pass-count','{')).status).toBe(400)
      expect((await f.post('pass-count',{id:'bad'})).status).toBe(400)
      expect((await f.post('pass-count',{id})).status).toBe(403)
      expect((await f.post('pass-count',{id,answer:'1'})).status).toBe(403)
      expect((await f.post('pass-count','1'.repeat(300))).status).toBe(413)
      expect((await f.post('pass-count',{id},{Origin:'https://elsewhere.test'})).status).toBe(403)
      expect((await f.post('pass-count',{id},{'Content-Type':'text/plain'})).status).toBe(415)
      expect((await fetch(f.url('pass-count'),{method:'DELETE'})).status).toBe(405)
      expect((await f.asset()).status).toBe(403)
      expect(f.ledger.total()).toBe(0)
    } finally { f.close() }
  })

  it('requires ordered fresh tasks, rejects early clicks, old nonces and wrong answers',async()=>{
    const f=await fixture()
    try {
      const a=await f.task('reaction')
      expect((await f.post('challenge',{stage:'math',session:a.session})).status).toBe(403)
      expect((await f.post('check',{session:a.session,nonce:a.nonce,ms:2})).status).toBe(403)
      const b=await f.task('reaction')
      f.advance(b.task.wait+50)
      expect((await f.post('check',{session:b.session,nonce:b.nonce,ms:50.001})).status).toBe(403)
      const session=await f.first()
      const old=await f.task('math',session)
      const cur=await f.task('math',session)
      for (const {nonce} of [old,cur]) {
        expect((await f.post('check',{session,nonce,ms:500,proof:sha('wrong')})).status).toBe(403)
      }
      const last=await f.task('math',session)
      const proof=sha(mathMessage(last.nonce,String(BigInt(last.task.a)*BigInt(last.task.b))))
      expect((await f.post('check',{session,nonce:last.nonce,ms:1000.001,proof})).status).toBe(403)
      expect((await f.post('challenge',{session,stage:'precision'})).status).toBe(403)
      f.advance(31*60_000)
      expect((await f.post('challenge',{session,stage:'math'})).status).toBe(403)
    } finally { f.close() }
  })

  it('rejects an incorrect line and does not accept a grant after retrying',async()=>{
    const f=await fixture()
    try {
      const session=await f.second()
      const {nonce,task}=await f.task('precision',session)
      const {a,b}=boardFromShape(500,boardHeight(500),task)
      const actual=raster(a,b)
      actual[50].y++
      const proof=sha(lineMessage(nonce,actual))
      expect((await f.post('check',{nonce,session,width:500,proof})).status).toBe(403)
      const entry=await f.complete()
      await f.task('precision',entry.session)
      expect((await f.post('pass-count',entry)).status).toBe(403)
      expect(f.ledger.total()).toBe(0)
    } finally { f.close() }
  })

  it('counts concurrent retries once and grants one private no-store module response',async()=>{
    const f=await fixture()
    try {
      const entry=await f.complete()
      const outcomes=await Promise.all(Array.from({length:24},async()=> (await f.post('pass-count',entry)).json()))
      expect(outcomes.every(o=>o.count===1)).toBe(true)
      expect((await f.post('pass-count',{...entry,id:'1'.repeat(32)})).status).toBe(403)
      const commit=await f.post('pass-count',entry)
      const raw=commit.headers.get('set-cookie')!
      expect(raw).toContain('HttpOnly')
      expect(raw).toContain('Secure')
      expect(raw).toContain('SameSite=Strict')
      const cookie=raw.split(';')[0]
      const module=await f.asset(cookie)
      expect(module.status).toBe(200)
      expect(module.headers.get('cache-control')).toBe('private, no-store')
      expect(await module.text()).toBe('export const version=1')
      expect((await f.asset(cookie)).status).toBe(403)
      const renewed=(await f.post('pass-count',entry)).headers.get('set-cookie')!.split(';')[0]
      f.advance(61_000)
      expect((await f.asset(renewed)).status).toBe(403)
      f.advance(61_000)
      expect((await f.post('pass-count',entry)).status).toBe(403)
      expect(f.ledger.stats(7).total.passed).toBe(1)
    } finally { f.close() }
  })
})

describe('aggregate usage',()=>{
  it('keeps the report private, bounds the interval and refuses unknown or identifying fields',async()=>{
    const f=await fixture()
    try {
      const read=(query:string,headers={})=>fetch(f.url('stats'+query),{headers})
      expect((await read('')).status).toBe(401)
      expect((await read('',{Authorization:'Bearer bad'})).status).toBe(401)
      for (const q of ['?days=0','?days=91','?days=2.5','?days=2&days=3','?key=test']) {
        expect((await read(q,f.headers)).status).toBe(400)
      }
      for (const data of [{event:'passed'},{event:'view',gap:100},{event:'view',gap:-3},{event:'view'},
        {event:'denied',id},{event:'start',ip:'user'},{event:'math.ok',answer:'12'},{event:'precision.ok',samples:[]}]) {
        expect((await f.post('usage',data)).status).toBe(400)
      }
      expect((await f.post('usage',{event:'view',gap:-2})).status).toBe(204)
      expect((await f.post('usage',{event:'start'})).status).toBe(204)
      const report=await read('',f.headers)
      expect(report.status).toBe(200)
      expect(report.headers.get('cache-control')).toContain('no-store')
      const data=await report.json()
      expect(data.daily).toHaveLength(7)
      expect(data.today).toMatchObject({date:'2026-12-15',pageViews:1,visitors:1,starts:1,passed:0,passRate:null})
      expect(JSON.stringify(data)).not.toContain(id)
    } finally { f.close() }
  })
  it('groups by Shanghai days, including returning browsers, refresh and unavailable storage',()=>{
    let clock=Date.parse('2026-12-15T15:59:59Z')
    const ledger=openLedger(':memory:',()=>clock)
    try {
      const visit=(gap:number)=>ledger.record({event:'view',gap})
      visit(-2);visit(0)
      ledger.record({event:'reaction.ok'})
      ledger.record({event:'reaction.fail'})
      ledger.record({event:'practice'})
      ledger.record({event:'denied'})
      clock+=1500
      visit(1);visit(-2);visit(-1)
      ledger.register(id)
      const r=ledger.stats(2)
      expect(r.period).toMatchObject({visitors:2,newVisitors:2,withoutStorage:1,pageViews:5,from:'2026-12-15',to:'2026-12-16'})
      expect(r.today).toMatchObject({visitors:2,newVisitors:1,withoutStorage:1,pageViews:3})
      expect(r.total).toMatchObject({passed:1,denied:1,completed:2,passRate:.5,practiceAttempts:1})
      expect(r.period.levels.reaction).toEqual({attempts:2,passed:1,passRate:.5})
      expect(ledger.stats(1).period.visitors).toBe(2)
      expect(ledger.stats(90).daily).toHaveLength(90)
    } finally { ledger.close() }
  })
})

