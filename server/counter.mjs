import { createHash, timingSafeEqual } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { createGuard, validId } from './guard.mjs'
import { usageLedger, MAX_DAYS } from './usage.mjs'

export function openLedger(path = ':memory:',clock=Date.now) {
  const db = new DatabaseSync(path)
  db.exec(`PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS passed (
      digest BLOB NOT NULL PRIMARY KEY CHECK (length(digest) = 32)
    ) WITHOUT ROWID;`)
  const usage=usageLedger(db,clock)
  const insert = db.prepare('INSERT INTO passed (digest) VALUES (?) ON CONFLICT(digest) DO NOTHING')
  const count = db.prepare('SELECT COUNT(*) AS n FROM passed')
  const total = () => Number(count.get().n)
  const guard=createGuard(clock)
  const cleanup=setInterval(guard.purge,60_000)
  cleanup.unref()
  return {
    total,guard,record:usage.record,
    stats:days=>usage.report(days,total()),
    register(id) {
      if (!validId(id)) throw new TypeError('Invalid pass ID')
      db.exec('BEGIN IMMEDIATE')
      try {
        insert.run(createHash('sha256').update(id,'ascii').digest())
        usage.recordPass()
        db.exec('COMMIT')
      } catch (err) { db.exec('ROLLBACK');throw err }
      return total()
    },
    close:()=>{clearInterval(cleanup);db.close()},
  }
}

export const privateAsset = /^\/assets\/Member-[\w-]+\.js$/
const routes = new Set(['/api/pass-count','/api/usage','/api/stats','/api/challenge','/api/check'])
const maxBytes = 256
function authorized(header,key) {
  if (!key || key.length<32 || !header) return false
  const expected = Buffer.from('Bearer '+key)
  const given = Buffer.from(header)
  return expected.length===given.length && timingSafeEqual(given,expected)
}

export function counterHandler(ledger, allowedOrigin = '', { statsKey='', privateDir='dist-private' } = {}) {
  return async function handle(req, res) {
    const path = req.url.split('?')[0]
    const read = req.method==='GET' || req.method==='HEAD'
    const asset = privateAsset.test(path)
    const allow = asset || path==='/api/stats' ? 'GET, HEAD' : path==='/api/pass-count' ? 'GET, HEAD, POST' : 'POST'
    const send = (code, value,headers={}) => {
      res.writeHead(code, {
        'Content-Type':'application/json; charset=utf-8',
        'Cache-Control':'no-store',
        'X-Content-Type-Options':'nosniff',
        'Allow':allow,
        ...headers,
      })
      res.end(req.method==='HEAD' || code===204 ? undefined : JSON.stringify(value))
    }
    const reject = () => send(403,{error:'verification_required'})
    const cookie = value=>'hc_module='+value+'; Path=/; Max-Age='+(value ? '60':'0')+
      '; HttpOnly; SameSite=Strict'+(allowedOrigin.startsWith('https:') ? '; Secure':'')
    try {
      if (asset) {
        if (!read) return send(405,{error:'method'})
        const key = req.headers.cookie?.match(/(?:^|;\s*)hc_module=([a-f0-9]{32})(?:;|$)/)?.[1]
        if (!ledger.guard.consume(key)) return reject()
        const code=await readFile(join(privateDir,path.slice('/assets/'.length)))
        res.writeHead(200,{
          'Content-Type':'text/javascript; charset=utf-8',
          'Cache-Control':'private, no-store','Vary':'Cookie',
          'X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin',
          'Set-Cookie':cookie(''),
        })
        res.end(req.method==='HEAD' ? undefined : code)
        return
      }
      if (!routes.has(path)) return send(404,{error:'not_found'})
      if (path==='/api/stats') {
        if (!read) return send(405,{error:'method'})
        if (!authorized(req.headers.authorization,statsKey)) {
          return send(401,{error:'unauthorized'},{'WWW-Authenticate':'Bearer'})
        }
        const query = new URL(req.url,'http://localhost').searchParams
        const param = query.get('days') ?? '7'
        if (![...query.keys()].every(key=>key==='days') || query.getAll('days').length>1 ||
            !/^[1-9]\d?$/.test(param) || Number(param)>MAX_DAYS) return send(400,{error:'days_1_to_90'})
        return send(200,ledger.stats(Number(param)),{'Cache-Control':'private, no-store','Vary':'Authorization'})
      }
      if (path!==req.url) return send(404,{error:'not_found'})
      if (path==='/api/pass-count' && read) return send(200,{count:ledger.total()})
      if (req.method!=='POST') return send(405,{error:'method'})
      if (req.headers.origin !== (allowedOrigin || 'http://'+req.headers.host)) return send(403,{error:'origin'})
      if (req.headers['content-type']?.split(';')[0].trim() !== 'application/json') return send(415,{error:'type'})
      if (Number(req.headers['content-length'])>maxBytes) return send(413,{error:'length'})
      let body = ''
      for await (const chunk of req) {
        if (Buffer.byteLength(body)+chunk.length>maxBytes) return send(413,{error:'length'})
        body += chunk.toString('utf8')
      }
      let payload
      try { payload=JSON.parse(body) } catch { return send(400,{error:'invalid'}) }
      if (path==='/api/usage') {
        return ledger.record(payload) ? send(204) : send(400,{error:'invalid'})
      }
      if (path==='/api/challenge' || path==='/api/check') {
        const result = path==='/api/challenge' ? ledger.guard.start(payload) : ledger.guard.check(payload)
        return result ? send(200,result) : reject()
      }
      if (!validId(payload?.id)) return send(400,{error:'invalid'})
      const key=ledger.guard.claim(payload,ledger.register)
      if (!key) return reject()
      return send(200,{count:ledger.total()},{'Set-Cookie':cookie(key)})
    } catch {
      if (!res.headersSent) send(503,{error:'unavailable'})
    }
  }
}

