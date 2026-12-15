import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { openLedger, counterHandler } from './counter.mjs'

const port = Number(process.env.HC_PORT || 14319)
const path = process.env.HC_DB
const origin = process.env.HC_ORIGIN
if (!path || !origin || new URL(origin).origin !== origin) throw new Error('Configure HC_DB and HC_ORIGIN')
const creds=process.env.CREDENTIALS_DIRECTORY
const statsKey=creds ? readFileSync(join(creds,'stats.key'),'utf8').trim() : process.env.HC_STATS_TOKEN
if (statsKey && statsKey.length<32) throw new Error('HC_STATS_TOKEN must be at least 32 characters')
process.umask(0o077)
const ledger = openLedger(path)
const handler=counterHandler(ledger,origin,{statsKey,privateDir:process.env.HC_PRIVATE_DIR})
const http = createServer({requestTimeout:5000,headersTimeout:5000,maxHeaderSize:8192},handler)
http.listen(port,'127.0.0.1',()=>console.log('HumanCheck API ready on loopback port '+port))
function shutdown() {
  http.close(()=>ledger.close())
  http.closeIdleConnections()
}
process.once('SIGTERM',shutdown)
process.once('SIGINT',shutdown)

