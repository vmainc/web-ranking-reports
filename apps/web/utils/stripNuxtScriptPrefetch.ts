/**
 * Nuxt 3.21+ `render:html` passes `html.head` as HTML strings, not tag objects.
 * Cloudflare answers `<link rel="prefetch" as="script" href="/_nuxt/...">` with 503.
 * Keep real module scripts, modulepreload, and dns-prefetch.
 */

const LINK_TAG_RE = /<link\b[^>]*>/gi

function attrValue(tagHtml: string, name: string): string {
  const re = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i')
  const m = re.exec(tagHtml)
  return (m?.[1] ?? m?.[2] ?? m?.[3] ?? '').trim()
}

export function isNuxtScriptPrefetchLink(tagHtml: string): boolean {
  if (!/^<link\b/i.test(tagHtml.trim())) return false
  const rel = attrValue(tagHtml, 'rel').toLowerCase()
  if (rel !== 'prefetch') return false
  const asAttr = attrValue(tagHtml, 'as').toLowerCase()
  if (asAttr && asAttr !== 'script') return false
  const href = attrValue(tagHtml, 'href')
  return href.includes('/_nuxt/') || asAttr === 'script'
}

export function stripNuxtScriptPrefetchTags(html: string): string {
  if (!html || !html.includes('prefetch')) return html
  return html.replace(LINK_TAG_RE, (tag) => (isNuxtScriptPrefetchLink(tag) ? '' : tag))
}

type HtmlChunk = unknown

function stripHtmlChunk(chunk: HtmlChunk): HtmlChunk | null {
  if (typeof chunk === 'string') {
    const next = stripNuxtScriptPrefetchTags(chunk)
    return next
  }
  if (chunk && typeof chunk === 'object' && 'tag' in chunk) {
    const tag = chunk as { tag?: string; attrs?: Record<string, unknown> }
    if (tag.tag === 'link') {
      const rel = String(tag.attrs?.rel ?? '')
      const href = String(tag.attrs?.href ?? '')
      const asAttr = String(tag.attrs?.as ?? '')
      if (rel === 'prefetch' && (!asAttr || asAttr === 'script') && (href.includes('/_nuxt/') || asAttr === 'script')) {
        return null
      }
    }
  }
  return chunk
}

export function stripNuxtScriptPrefetchFromHtmlContext(html: {
  head?: HtmlChunk[]
  bodyPrepend?: HtmlChunk[]
  bodyAppend?: HtmlChunk[]
}): void {
  for (const key of ['head', 'bodyPrepend', 'bodyAppend'] as const) {
    const chunks = html[key]
    if (!Array.isArray(chunks)) continue
    html[key] = chunks.map(stripHtmlChunk).filter((chunk) => chunk != null && chunk !== '')
  }
}

export function countNuxtScriptPrefetchTags(html: string): number {
  const tags = html.match(LINK_TAG_RE) || []
  return tags.filter(isNuxtScriptPrefetchLink).length
}
