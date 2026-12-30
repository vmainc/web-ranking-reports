/** Display helpers for rank-tracking rows on site pages and in reports. */

export interface RankResultJson {
  position?: number
  url?: string
  title?: string
  changeDirection?: 'up' | 'down' | 'same' | 'new' | 'lost' | 'none'
  changeSpots?: number | null
  error?: string
  rankingStatus?: string
  lastFetchError?: string
  errorType?: string
  contextStale?: boolean
  refreshQueued?: boolean
}

const TRACKED_DEPTH = 100

/** DataForSEO names look like "Kansas City,Missouri,United States". */
export function formatRankLocationDisplayName(name: string | null | undefined): string {
  const parts = String(name || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  if (parts.length >= 2 && /^(united states|usa|us)$/i.test(parts[parts.length - 1] || '')) {
    parts.pop()
  }
  return parts.join(', ') || 'United States'
}

/**
 * Position cell label. Distinguishes ranked / not-in-top-N / transient errors.
 * Never treats position 0 as falsy-hidden when status is conclusive not-ranked.
 */
export function rankPositionDisplay(
  result: RankResultJson | null | undefined,
  trackedDepth = TRACKED_DEPTH,
): { kind: 'ranked' | 'not_ranked' | 'error' | 'empty' | 'pending'; label: string; title?: string } {
  if (!result) return { kind: 'empty', label: '—' }

  if (result.rankingStatus === 'pending' || result.refreshQueued === true) {
    return {
      kind: 'pending',
      label: '…',
      title: 'Refreshing rankings for the current tracking location…',
    }
  }

  if (result.rankingStatus === 'needs_refresh') {
    return {
      kind: 'error',
      label: 'Refresh',
      title: result.error || 'Rankings need a refresh for the current tracking location.',
    }
  }

  const status = result.rankingStatus
  const hasPositivePosition = typeof result.position === 'number' && result.position > 0

  // Prefer showing a known-good position (including rows preserved after a transient failure).
  if (hasPositivePosition && (status === 'ranked' || status == null || status === 'api_error' || status === 'incomplete' || status === 'parsing_error')) {
    if (status === 'ranked' || !result.error || result.lastFetchError) {
      const title = result.lastFetchError
        ? `Last check failed (${result.lastFetchError}); showing previous rank`
        : undefined
      return { kind: 'ranked', label: `#${result.position}`, title }
    }
  }

  if (status === 'ranked' && hasPositivePosition) {
    return { kind: 'ranked', label: `#${result.position}` }
  }

  if (
    status === 'not_ranked_within_tracked_depth' ||
    result.errorType === 'not_ranked' ||
    (typeof result.position === 'number' &&
      result.position === 0 &&
      !result.error &&
      status !== 'api_error' &&
      status !== 'incomplete' &&
      status !== 'parsing_error')
  ) {
    return {
      kind: 'not_ranked',
      label: `${trackedDepth}+`,
      title: `Not found in top ${trackedDepth} organic results`,
    }
  }

  // Legacy rows stored not-ranked as an error string — do not show as check failure.
  if (
    result.error &&
    /not found in top|not in top/i.test(result.error) &&
    (result.position === 0 || result.position == null)
  ) {
    return {
      kind: 'not_ranked',
      label: `${trackedDepth}+`,
      title: `Not found in top ${trackedDepth} organic results`,
    }
  }

  if (status === 'incomplete') {
    const msg =
      result.error ||
      result.lastFetchError ||
      'SERP returned too few organic results — use Refresh rankings to check again.'
    return {
      kind: 'error',
      label: truncateRankErrorLabel(msg, 'Incomplete'),
      title: msg,
    }
  }

  if (
    status === 'api_error' ||
    status === 'parsing_error' ||
    result.error ||
    result.lastFetchError
  ) {
    const msg = result.lastFetchError || result.error || 'Ranking check failed'
    return { kind: 'error', label: truncateRankErrorLabel(msg, 'Check failed'), title: msg }
  }

  if (hasPositivePosition) {
    return { kind: 'ranked', label: `#${result.position}` }
  }

  return { kind: 'empty', label: '—' }
}

export function rankChangeLabel(result: RankResultJson | null | undefined): string {
  const dir = result?.changeDirection
  const spots = result?.changeSpots
  if (dir === 'up' && typeof spots === 'number') return `▲ +${spots}`
  if (dir === 'down' && typeof spots === 'number') return `▼ -${spots}`
  if (dir === 'new') return 'New ranking'
  if (dir === 'lost') return 'Lost ranking'
  if (dir === 'same' && spots === 0) return 'No change'
  return '—'
}

export function rankChangeClass(result: RankResultJson | null | undefined): string {
  const dir = result?.changeDirection
  if (dir === 'up' || dir === 'new') return 'font-medium text-emerald-700'
  if (dir === 'down' || dir === 'lost') return 'font-medium text-red-700'
  return 'text-surface-500'
}

export function truncateRankErrorLabel(message: string, fallback = 'Check failed', maxLen = 42): string {
  const cleaned = String(message || '')
    .replace(/\s+/g, ' ')
    .trim()
  if (!cleaned) return fallback
  if (cleaned.length <= maxLen) return cleaned
  return `${cleaned.slice(0, Math.max(1, maxLen - 1)).trimEnd()}…`
}

/** Strip SERP breadcrumb junk so :href is always a real origin when we show a link. */
export function safeRankingHref(url: string | null | undefined): string | null {
  const trimmed = String(url || '').trim()
  if (!trimmed) return null
  if (/[\s\u203a\u00bb\u2026]/.test(trimmed)) {
    const hostMatch = trimmed.match(/^(https?:\/\/[^\s\u203a\u00bb\u2026]+)/i)
    const candidate = hostMatch?.[1] ?? ''
    if (!candidate) return null
    try {
      const u = new URL(candidate)
      return u.hostname.includes('.') ? candidate : null
    } catch {
      return null
    }
  }
  try {
    const u = new URL(trimmed)
    if (!u.hostname.includes('.')) return null
    if (u.hostname.replace(/^www\./, '') === 'google.com' && (u.pathname === '/goto' || u.pathname.startsWith('/goto/') || u.pathname === '/url' || u.pathname.startsWith('/url/'))) {
      return null
    }
    return trimmed
  } catch {
    return null
  }
}

export function rankUrlPath(url: string): string {
  const href = safeRankingHref(url) || String(url || '').trim()
  try {
    const u = new URL(href)
    return `${u.pathname}${u.search || ''}` || '/'
  } catch {
    return href
  }
}
