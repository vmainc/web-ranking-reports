/**
 * Domain / URL normalization and host matching for keyword rank tracking.
 *
 * Site model: each site has one `domain` representing the tracked property.
 * Default match mode includes www equivalence and subdomains of that host
 * (blog.example.com matches example.com), but never parent/sibling hosts
 * (example.wordpress.com does NOT match wordpress.com).
 */

export type HostMatchMode = 'exact_hostname' | 'www_equivalent' | 'include_subdomains'

export interface HostMatchOptions {
  /** Default: include_subdomains (www + apex + child hosts of tracked domain). */
  mode?: HostMatchMode
}

/** SERP breadcrumbs often look like `https://example.com › services › seo`. */
const SERP_DISPLAY_SPLIT = /[\s\u00a0\u203a\u00bb\u2026]+/

/**
 * Pull a parseable URL or bare host out of DataForSEO breadcrumb / display text.
 * Leaves ordinary URLs unchanged.
 */
export function extractSerpHintHostCandidate(input: string): string {
  const s = String(input || '').trim()
  if (!s) return ''
  const leading = (s.split(SERP_DISPLAY_SPLIT)[0] || s).replace(/[.,;:]+$/, '')
  return leading
}

/**
 * Normalize a site domain or URL into a bare lowercase hostname suitable for matching.
 * Strips protocol, credentials, path, query, fragment, trailing dots, and leading www.
 * Attempts punycode via URL parsing when possible.
 */
export function normalizeRankingHostname(input: string): string {
  let raw = extractSerpHintHostCandidate(input)
  if (!raw) return ''

  // Bare host or host/path without scheme — give URL a scheme so URL() parses.
  if (!/^https?:\/\//i.test(raw) && !raw.includes('://')) {
    raw = `https://${raw}`
  }

  try {
    const u = new URL(raw)
    let host = (u.hostname || '').trim().toLowerCase()
    // Strip trailing dots (DNS absolute form) and brackets from IPv6.
    host = host.replace(/\.+$/, '').replace(/^\[|\]$/g, '')
    if (host.startsWith('www.')) host = host.slice(4)
    // Drop default-looking ports already excluded by hostname; reject empty.
    return host
  } catch {
    // Fallback for odd inputs URL() rejects.
    let d = extractSerpHintHostCandidate(input)
      .toLowerCase()
      .replace(/^https?:\/\//i, '')
      .replace(/^\/\//, '')
      .split('/')[0]
      ?.split('?')[0]
      ?.split('#')[0]
      ?.split(':')[0]
      ?.replace(/\.+$/, '')
      .trim() || ''
    if (d.startsWith('www.')) d = d.slice(4)
    return d
  }
}

/** Extract hostname from a SERP result URL (keeps www stripped via normalize). */
export function hostnameFromUrl(url: string): string | null {
  const host = normalizeRankingHostname(url)
  return host || null
}

/**
 * Does `candidateHostOrUrl` belong to the tracked site domain?
 *
 * - exact_hostname: identical host only (after normalize, so www already stripped → apex only)
 * - www_equivalent: same as exact after www strip (default normalize already strips www)
 * - include_subdomains: candidate === tracked OR candidate ends with `.${tracked}`
 */
export function hostsMatch(
  candidateHostOrUrl: string,
  trackedDomain: string,
  options?: HostMatchOptions,
): boolean {
  const mode = options?.mode ?? 'include_subdomains'
  const tracked = normalizeRankingHostname(trackedDomain)
  const candidate = normalizeRankingHostname(candidateHostOrUrl)
  if (!tracked || !candidate) return false

  if (mode === 'exact_hostname' || mode === 'www_equivalent') {
    return candidate === tracked
  }

  // include_subdomains
  if (candidate === tracked) return true
  return candidate.endsWith(`.${tracked}`)
}

/**
 * Build DataForSEO `target` wildcard for Google Organic Live Advanced.
 *
 * Per DataForSEO docs:
 * - `example.com` → homepage URLs only (WRONG for rank tracking)
 * - `example.com*` → all pages on that host
 * - `*example.com*` → all pages including subdomains
 *
 * We never send bare `example.com` for rank checks.
 */
export function buildDataForSeoTarget(
  domain: string,
  options?: { includeSubdomains?: boolean },
): string {
  const host = normalizeRankingHostname(domain)
  if (!host) return ''
  const includeSubdomains = options?.includeSubdomains !== false
  return includeSubdomains ? `*${host}*` : `${host}*`
}

type OrganicSerpItem = {
  type?: string
  rank_group?: number
  rank_absolute?: number
  domain?: string
  url?: string
  breadcrumb?: string
  website_name?: string
  title?: string
  description?: string
  related_result?: OrganicSerpItem[]
}

const ORGANIC_RANK_ITEM_TYPES = new Set(['organic', 'featured_snippet'])

/**
 * DataForSEO can nest indented results under `related_result` on a parent organic row.
 * Flatten those rows so domain matching sees the same URLs the SERP shows.
 */
export function flattenOrganicRankItems(items: OrganicSerpItem[]): OrganicSerpItem[] {
  const out: OrganicSerpItem[] = []
  for (const item of items) {
    const type = typeof item.type === 'string' ? item.type : ''
    if (ORGANIC_RANK_ITEM_TYPES.has(type)) {
      out.push(item)
    }
    const nested = item.related_result
    if (!Array.isArray(nested)) continue
    for (const child of nested) {
      if (!child || typeof child !== 'object') continue
      const childType = typeof child.type === 'string' ? child.type : 'organic'
      if (ORGANIC_RANK_ITEM_TYPES.has(childType) || childType === 'related_result') {
        out.push({ ...child, type: childType === 'related_result' ? 'organic' : childType })
      }
    }
  }
  return out
}

/**
 * Host hints for one organic row. DataForSEO often wraps results in google.com/goto URLs;
 * the destination host usually appears in breadcrumb / website_name.
 */
function isGoogleSerpRedirectUrl(url: string): boolean {
  try {
    const u = new URL(url.startsWith('http') ? url : `https://${url}`)
    const host = u.hostname.replace(/^www\./, '').toLowerCase()
    if (host !== 'google.com' && !host.endsWith('.google.com')) return false
    return (
      u.pathname === '/url' ||
      u.pathname.startsWith('/url/') ||
      u.pathname === '/goto' ||
      u.pathname.startsWith('/goto/')
    )
  } catch {
    return false
  }
}

/**
 * DataForSEO often stores organic links as google.com/goto?url= or /url?q= wrappers.
 * If the query param is a real destination URL, return it; opaque tokens stay unresolved.
 */
export function unwrapGoogleSerpRedirectUrl(url: string): string {
  const raw = String(url || '').trim()
  if (!raw || !isGoogleSerpRedirectUrl(raw)) return ''
  try {
    const u = new URL(raw.startsWith('http') ? raw : `https://${raw}`)
    for (const key of ['q', 'url', 'u', 'imgurl']) {
      const value = u.searchParams.get(key)
      if (!value) continue
      let decoded = value
      try {
        decoded = decodeURIComponent(value)
      } catch {
        decoded = value
      }
      const candidate = decoded.trim()
      if (/^https?:\/\//i.test(candidate) && !isGoogleSerpRedirectUrl(candidate)) {
        return candidate
      }
    }
  } catch {
    return ''
  }
  return ''
}

/** True when the string is a parseable http(s) URL without SERP breadcrumb junk. */
export function isValidLandingHttpUrl(url: string): boolean {
  const s = url.trim()
  if (!s.startsWith('http://') && !s.startsWith('https://')) return false
  if (isGoogleSerpRedirectUrl(s)) return false
  if (/[\s\u00a0\u203a\u00bb\u2026]/.test(s)) return false
  try {
    const u = new URL(s)
    return u.hostname.includes('.')
  } catch {
    return false
  }
}

/**
 * DataForSEO sometimes returns breadcrumb as `https://example.com › page-title…`
 * (display text, not a fetchable URL). Pull a real landing URL when possible.
 */
export function landingUrlFromSerpHint(hint: string): string {
  const s = hint.trim()
  if (!s) return ''
  if (isValidLandingHttpUrl(s)) return s
  const candidate = extractSerpHintHostCandidate(s)
  if (!candidate) return ''
  if (isValidLandingHttpUrl(candidate)) return candidate
  if (/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(candidate)) {
    const bare = `https://${candidate}`
    return isValidLandingHttpUrl(bare) ? bare : ''
  }
  return ''
}

/** Prefer a real landing URL when DataForSEO returns a google.com redirect wrapper. */
export function canonicalOrganicResultUrl(item: OrganicSerpItem): string {
  const raw = typeof item.url === 'string' ? item.url.trim() : ''
  const unwrapped = raw ? unwrapGoogleSerpRedirectUrl(raw) : ''
  if (unwrapped && isValidLandingHttpUrl(unwrapped)) return unwrapped
  if (raw && isValidLandingHttpUrl(raw)) return raw

  for (const hint of [item.breadcrumb, item.website_name, raw]) {
    const resolved = typeof hint === 'string' ? landingUrlFromSerpHint(hint) : ''
    if (resolved) return resolved
  }

  const fromDomain = typeof item.domain === 'string' ? item.domain.trim() : ''
  if (fromDomain && !isGoogleSerpRedirectUrl(fromDomain)) {
    const host = normalizeRankingHostname(fromDomain)
    if (host && host !== 'google.com') return `https://${host}/`
  }

  return isValidLandingHttpUrl(raw) ? raw : ''
}

export function organicSerpItemHostHints(item: OrganicSerpItem): string[] {
  const unwrapped = typeof item.url === 'string' ? unwrapGoogleSerpRedirectUrl(item.url) : ''
  const candidates = [unwrapped, item.url, item.breadcrumb, item.website_name, item.domain]
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of candidates) {
    const s = typeof raw === 'string' ? raw.trim() : ''
    if (!s || seen.has(s)) continue
    seen.add(s)
    out.push(s)
  }
  return out
}

export function serpItemMatchesTrackedDomain(
  item: OrganicSerpItem,
  trackedDomain: string,
  options?: HostMatchOptions,
): { matched: boolean; matchHost: string } {
  for (const hint of organicSerpItemHostHints(item)) {
    const candidates = [hint, landingUrlFromSerpHint(hint), extractSerpHintHostCandidate(hint)]
    for (const candidate of candidates) {
      if (!candidate) continue
      if (hostsMatch(candidate, trackedDomain, options)) {
        return { matched: true, matchHost: normalizeRankingHostname(candidate) }
      }
    }
  }
  return { matched: false, matchHost: '' }
}

/**
 * Pick organic SERP items whose URL/domain belongs to the tracked site,
 * sorted best-first by organic rank_group (then rank_absolute).
 */
export function selectOrganicDomainMatches<T extends OrganicSerpItem>(
  items: T[],
  trackedDomain: string,
  options?: HostMatchOptions,
): Array<
  T & {
    matchHost: string
    organicPosition: number
  }
> {
  const matches: Array<T & { matchHost: string; organicPosition: number }> = []
  for (const item of flattenOrganicRankItems(items)) {
    const type = typeof item.type === 'string' ? item.type : ''
    if (!ORGANIC_RANK_ITEM_TYPES.has(type)) continue
    const { matched, matchHost } = serpItemMatchesTrackedDomain(item, trackedDomain, options)
    if (!matched) continue
    const organicPosition =
      typeof item.rank_group === 'number' && item.rank_group > 0
        ? item.rank_group
        : typeof item.rank_absolute === 'number' && item.rank_absolute > 0
          ? item.rank_absolute
          : 0
    if (organicPosition <= 0) continue
    matches.push({
      ...item,
      matchHost,
      organicPosition,
    })
  }
  matches.sort((a, b) => {
    if (a.organicPosition !== b.organicPosition) return a.organicPosition - b.organicPosition
    const aa = a.rank_absolute ?? Number.POSITIVE_INFINITY
    const ba = b.rank_absolute ?? Number.POSITIVE_INFINITY
    return aa - ba
  })
  return matches
}
