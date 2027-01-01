import { describe, expect, it } from 'vitest'
import {
  countNuxtScriptPrefetchTags,
  isNuxtScriptPrefetchLink,
  stripNuxtScriptPrefetchFromHtmlContext,
  stripNuxtScriptPrefetchTags,
} from '~/utils/stripNuxtScriptPrefetch'

const SAMPLE_HEAD = [
  '<meta charset="utf-8">',
  '<link rel="prefetch" as="script" href="/_nuxt/entry.abc.js">',
  '<link href="/_nuxt/page.def.js" rel="prefetch" as="script">',
  "<link rel='prefetch' as='script' href='/_nuxt/chunk.ghi.js'>",
  '<link rel="modulepreload" as="script" href="/_nuxt/entry.abc.js">',
  '<link rel="dns-prefetch" href="https://pb.webrankingreports.com">',
  '<script type="module" src="/_nuxt/entry.abc.js"></script>',
].join('')

describe('stripNuxtScriptPrefetchTags', () => {
  it('detects Nuxt script prefetch tags regardless of attribute order', () => {
    expect(isNuxtScriptPrefetchLink('<link rel="prefetch" as="script" href="/_nuxt/a.js">')).toBe(true)
    expect(isNuxtScriptPrefetchLink('<link href="/_nuxt/a.js" rel="prefetch" as="script">')).toBe(true)
    expect(isNuxtScriptPrefetchLink('<link rel="modulepreload" as="script" href="/_nuxt/a.js">')).toBe(false)
    expect(isNuxtScriptPrefetchLink('<link rel="dns-prefetch" href="https://pb.webrankingreports.com">')).toBe(false)
  })

  it('removes script prefetch tags from a rendered head string and keeps real scripts', () => {
    const out = stripNuxtScriptPrefetchTags(SAMPLE_HEAD)
    expect(countNuxtScriptPrefetchTags(out)).toBe(0)
    expect(out).toContain('rel="modulepreload"')
    expect(out).toContain('rel="dns-prefetch"')
    expect(out).toContain('<script type="module" src="/_nuxt/entry.abc.js">')
    expect(out).not.toContain('rel="prefetch" as="script"')
  })

  it('strips string chunks the way Nuxt 3.21 render:html provides them', () => {
    const html = {
      head: [SAMPLE_HEAD],
      bodyAppend: ['<link rel="prefetch" as="script" href="/_nuxt/late.js">'],
    }
    stripNuxtScriptPrefetchFromHtmlContext(html)
    expect(countNuxtScriptPrefetchTags(html.head.join(''))).toBe(0)
    expect(countNuxtScriptPrefetchTags(html.bodyAppend.join(''))).toBe(0)
    expect(html.head.join('')).toContain('modulepreload')
  })

  it('still handles legacy tag objects if a Nuxt version emits them', () => {
    const html = {
      head: [
        { tag: 'link', attrs: { rel: 'prefetch', as: 'script', href: '/_nuxt/a.js' } },
        { tag: 'script', attrs: { src: '/_nuxt/a.js' } },
      ],
    }
    stripNuxtScriptPrefetchFromHtmlContext(html)
    expect(html.head).toHaveLength(1)
    expect((html.head[0] as { tag: string }).tag).toBe('script')
  })
})
