import { existsSync } from 'node:fs'

// Prefer an explicit override and otherwise support this host's unpacked
// Chromium. Use system Fontconfig so Chinese glyphs are available.
export function chromiumOptions() {
  const args = ['--disable-lcd-text']
  if (process.env.HC_CHROMIUM_PATH) return { executablePath: process.env.HC_CHROMIUM_PATH, args }
  const local = '/opt/business-preview/chromium/chromium'
  if (existsSync(local)) return {
    executablePath: local, args, ignoreDefaultArgs:['--disable-dev-shm-usage'],
    env: { ...process.env, LD_LIBRARY_PATH:'/opt/business-preview/chromium-deps', FONTCONFIG_FILE:'/etc/fonts/fonts.conf' },
  }
  return { args }
}

export const localDev = 'http://127.0.0.1:5296'
export const localDist = 'http://127.0.0.1:4296'
