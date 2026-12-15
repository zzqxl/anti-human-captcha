const key='humancheck.pass-id.1'
let fallback: string | undefined

function randomId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)),byte=>byte.toString(16).padStart(2,'0')).join('')
}

function readOrCreate() {
  try {
    const current=localStorage.getItem(key)
    if (current && /^[a-f0-9]{32}$/.test(current)) return current
    const value=randomId()
    localStorage.setItem(key,value)
    return value
  } catch {
    return fallback ??= randomId()
  }
}
export function passId() {
  return navigator.locks ? navigator.locks.request(key,readOrCreate) : readOrCreate()
}
export function clearPassId() {
  fallback=undefined
  localStorage.removeItem(key)
}

export async function api(endpoint:string, payload?:object, timeoutMs=5500) {
  const abort=new AbortController()
  const timer=window.setTimeout(()=>abort.abort(),timeoutMs)
  try {
    const url=new URL('./api/'+endpoint,location.href)
    const response=await fetch(url,{
      method:payload ? 'POST':'GET',credentials:endpoint==='pass-count' && payload ? 'same-origin':'omit',
      headers:payload ? {'Content-Type':'application/json'} : undefined,
      body:payload ? JSON.stringify(payload) : undefined,
      cache:'no-store',referrerPolicy:'no-referrer',signal:abort.signal,
    })
    if (!response.ok) throw new Error('Request failed')
    return await response.json()
  } finally { clearTimeout(timer) }
}
export async function passTotal() {
  const {count}=await api('pass-count')
  if (!Number.isSafeInteger(count) || count<0) throw new Error('Invalid counter')
  return count as number
}

