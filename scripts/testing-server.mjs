// Separate programmatic servers allow testing while the operator keeps
// the interactive development and preview ports open.
import { createServer, preview } from 'vite'
import { localDev, localDist } from './browser.mjs'

const mode = process.argv[2]
const instance = mode === 'dev'
  ? await createServer({ cacheDir:'.artifacts/vite-tests',server:{port:Number(new URL(localDev).port)},logLevel:'error' })
  : await preview({ preview:{port:Number(new URL(localDist).port)}, logLevel:'error' })
if (mode === 'dev') await instance.listen()
process.on('SIGTERM',()=>{ void instance.close() })
process.on('SIGINT',()=>{ void instance.close() })

