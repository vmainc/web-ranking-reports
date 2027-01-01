import { stripNuxtScriptPrefetchTags } from '~/utils/stripNuxtScriptPrefetch'

/**
 * Belt-and-suspenders: Nuxt `render:html` head chunks are strings, and some
 * responses may skip that hook. Strip leftover `/_nuxt` script prefetch tags
 * from HTML bodies so Cloudflare does not answer them with 503.
 */
export default defineNitroPlugin((nitroApp) => {
  nitroApp.hooks.hook('render:response', (response) => {
    const body = response.body
    if (typeof body !== 'string' || !body.includes('prefetch')) return
    const contentType = String(response.headers?.['content-type'] || response.headers?.['Content-Type'] || '')
    if (contentType && !contentType.includes('text/html') && !body.includes('<html')) return
    response.body = stripNuxtScriptPrefetchTags(body)
  })
})
