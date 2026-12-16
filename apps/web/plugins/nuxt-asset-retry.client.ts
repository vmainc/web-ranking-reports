/**
 * After deploy, an open tab can reference stale hashed `/_nuxt/*` URLs (404/503) and break navigation.
 * Hard-reload with cache-bust up to a few times while the new container comes up.
 */
export default defineNuxtPlugin((nuxtApp) => {
  if (import.meta.dev) return

  const KEY = 'wrr-nuxt-asset-reload-attempts'
  const MAX_ATTEMPTS = 4

  nuxtApp.hook('app:mounted', () => {
    window.setTimeout(() => {
      try {
        sessionStorage.removeItem(KEY)
      } catch {
        /* ignore */
      }
    }, 5000)
  })

  function maybeReload(url: string) {
    if (!url.includes('/_nuxt/')) return
    let attempts = 0
    try {
      attempts = Number.parseInt(sessionStorage.getItem(KEY) || '0', 10) || 0
      if (attempts >= MAX_ATTEMPTS) return
      sessionStorage.setItem(KEY, String(attempts + 1))
    } catch {
      return
    }
    console.warn(
      `[app] Stale or unavailable Nuxt asset (${attempts + 1}/${MAX_ATTEMPTS}). Reloading…`,
      url,
    )
    const params = new URLSearchParams(window.location.search)
    params.set('__r', String(Date.now()))
    const qs = params.toString()
    const hash = window.location.hash
    window.location.replace(`${window.location.pathname}${qs ? `?${qs}` : ''}${hash}`)
  }

  window.addEventListener(
    'error',
    (event) => {
      const t = event.target
      if (!t || !(t instanceof HTMLElement)) return
      if (t.tagName !== 'SCRIPT' && t.tagName !== 'LINK') return
      const url =
        t.tagName === 'SCRIPT' ? (t as HTMLScriptElement).src : (t as HTMLLinkElement).href
      if (url) maybeReload(url)
    },
    true,
  )

  nuxtApp.hook('app:chunkError', ({ url }) => {
    if (url) maybeReload(url)
  })
})