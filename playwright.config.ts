import { defineConfig } from '@playwright/test'
import { chromiumOptions, localDev, localDist } from './scripts/browser.mjs'

const browsers = (process.env.HC_BROWSERS || 'chromium').split(',') as ('firefox' | 'chromium' | 'webkit')[]
export default defineConfig({
  testDir:'./tests/e2e',
  outputDir:'.artifacts/results',
  workers:1, retries:0, timeout:45_000, expect:{timeout:6500},
  reporter:[['list'],['json',{outputFile:'.artifacts/e2e.json'}]],
  use:{
    baseURL:localDist, viewport:{width:1366,height:768}, locale:'zh-CN',
    screenshot:'only-on-failure', trace:process.env.HC_TRACE ? 'retain-on-failure' : 'off', actionTimeout:8000,
  },
  projects:browsers.map(browserName => ({name:browserName,use:{
    browserName,
    launchOptions:browserName==='chromium' ? chromiumOptions()
      : browserName==='webkit' && process.env.HC_WEBKIT_PATH ? { executablePath:process.env.HC_WEBKIT_PATH } : {},
  }})),
  webServer:[
    {command:'node scripts/testing-server.mjs preview',url:localDist,reuseExistingServer:false},
    {command:'node scripts/testing-server.mjs dev',url:localDev,reuseExistingServer:false},
  ],
})
