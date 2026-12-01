/**
 * Do not let CDNs cache failed `/_nuxt/*` responses (stale 404/503 can block reload for hours).
 */
export default defineNitroPlugin((nitroApp) => {
  nitroApp.hooks.hook('render:response', (response, { event }) => {
    const path = event.path || ''
    if (!path.startsWith('/_nuxt/')) return
    const status = response.statusCode ?? 200
    if (status >= 400) {
      response.headers ??= {}
      response.headers['Cache-Control'] = 'no-store, max-age=0, must-revalidate'
      response.headers['CDN-Cache-Control'] = 'no-store'
    }
  })
})