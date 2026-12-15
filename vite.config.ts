import { mkdirSync, renameSync, readdirSync, unlinkSync } from 'node:fs'
import { resolve, basename } from 'node:path'
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { attachCounter } from './server/preview.mjs'

export default defineConfig({
  base: './',
  appType: 'mpa',
  plugins: [react(), {
    name:'humancheck-private-chunk',
    apply:'build',
    renderChunk(code,chunk) {
      // Browsers also cache *failed* imports in the document's module map.
      // Give each authorized load a fresh URL, before hashes are calculated.
      // The timestamp has no authority. The server still consumes the cookie.
      const member = chunk.dynamicImports.find(name=>name.startsWith('assets/Member-'))
      if (!member) return null
      const url = JSON.stringify('./'+basename(member))
      const target = 'import('+url+')'
      if (!code.includes(target)) throw new Error('Protected import could not be made retryable')
      return {code:code.replace(target,'import('+url+' + "?load=" + Date.now())'),map:null}
    },
    writeBundle(options,bundle) {
      const chunks=Object.keys(bundle).filter(file=>/^assets\/Member-[\w-]+\.js$/.test(file))
      if (!options.dir || chunks.length!==1) throw new Error('Expected a single protected member chunk')
      const dir=resolve(options.dir)+'-private'
      mkdirSync(dir,{recursive:true})
      renameSync(resolve(options.dir,chunks[0]),resolve(dir,basename(chunks[0])))
      for (const name of readdirSync(dir)) {
        if (/^Member-[\w-]+\.js$/.test(name) && name!==basename(chunks[0])) unlinkSync(resolve(dir,name))
      }
    },
  }, {
    name:'humancheck-local-counter',
    configureServer:attachCounter,
    configurePreviewServer:attachCounter,
  }],
  optimizeDeps: { include: ['qrcode-generator'] },
  server: {
    host: '127.0.0.1', port: 5196, strictPort: true, cors: false,
    fs: { strict: true, allow: ['.'] },
  },
  preview: { host: '127.0.0.1', port: 4196, strictPort: true },
  build: { target: ['es2020', 'safari15'], sourcemap: false },
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
})
