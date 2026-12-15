// Reject unrecognised browser writes, including raw answers or stroke samples.
export function approvedRequest(request) {
  if (request.method()==='GET') return true
  if (request.method()!=='POST') return false
  const {pathname,search}=new URL(request.url())
  const raw=request.postData() || ''
  if (search || raw.length>256) return false
  let body
  try { body=JSON.parse(raw) } catch { return false }
  const keys=Object.keys(body).sort().join(',')
  switch(pathname.replace(/^\/humantest\//,'/')) {
    case '/api/usage': return keys==='event' || (body.event==='view' && keys==='event,gap')
    case '/api/challenge': return keys==='stage' || keys==='session,stage'
    case '/api/check': return ['ms,nonce,session','ms,nonce,proof,session','nonce,proof,session,width'].includes(keys)
    case '/api/pass-count': return keys==='grant,id,session'
    default: return false
  }
}

