function publicLink(input: string | undefined) {
  if (!input) return
  try {
    const url = new URL(input)
    if (/^https?:$/.test(url.protocol) && !url.username && !url.password) return url.href
  } catch { /* Ignore an incomplete deployment setting. */ }
  return undefined
}

export const author = "是暄 · It's Xuan"
export const authorLink = publicLink(import.meta.env.VITE_AUTHOR_URL)
export const siteLink = () => publicLink(import.meta.env.VITE_SITE_URL)
  ?? (/^https?:$/.test(location.protocol) ? new URL('./', location.href).href : '')
export const logoSrc = import.meta.env.HC_INLINE_MARK ?? (import.meta.env.BASE_URL + 'mark.svg')

