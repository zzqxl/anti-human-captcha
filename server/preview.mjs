import { resolve } from 'node:path'
import { openLedger, counterHandler, privateAsset } from './counter.mjs'

// Never forward local development, preview or test writes to the public site.
export function attachCounter(server) {
  const ledger = openLedger()
  const privateDir = resolve(server.config.root,server.config.build.outDir+'-private')
  const handle = counterHandler(ledger,'',{privateDir,statsKey:process.env.HC_STATS_TOKEN})
  server.httpServer?.once('close',()=>ledger.close())
  server.middlewares.use((req,res,next)=>{
    const path = req.url?.split('?')[0] || ''
    if (!path.startsWith('/api/') && !privateAsset.test(path)) return next()
    void handle(req,res)
  })
}

