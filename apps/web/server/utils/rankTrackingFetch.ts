/**
 * Shared SERP rank fetch for rank_keywords (DataForSEO + PocketBase updates).
 * Used by the manual API route, post-add hook, weekly cron, and location-change refresh.
 */

import type PocketBase from 'pocketbase'
import {
  backfillMissingRankKeywordVolumes,
  fetchSerpRank,
  getDataForSeoCredentials,
  MIN_ORGANIC_FOR_CONFIDENT_ABSENCE,
  type SerpRankResult,
} from '~/server/utils/dataforseo'
import { ensureRankTrackingSchema } from '~/server/utils/ensureRankTrackingSchema'
import { computeRankMovement, computeKeywordRankingEntry } from '~/server/utils/rankTrackingChange'
import { isTransientRankingFailure, resolveStoredRankingStatus } from '~/server/utils/rankingStatus'
import {
  extractRankingIdentity,
  isResultCurrentForContext,
  parseStoredJsonObject,
  rankingContextPersistFields,
  rankingIdentitiesEqual,
  rankingIdentityFromContext,
  resolveSiteRankContext,
  type SiteRankContext,
} from '~/server/utils/siteRankContext'
import {
  logicalRankFromStorage,
  storageRankForHistory,
} from '~/utils/rankPositionStorage'

function coerceLastResultJson(raw: unknown): RankKeywordRow['last_result_json'] {
  return (parseStoredJsonObject(raw) as RankKeywordRow['last_result_json']) ?? null
}

function serpResultQualityScore(result: SerpRankResult): number {
  switch (result.rankingStatus) {
    case 'ranked':
      return 4
    case 'not_ranked_within_tracked_depth':
      return 3
    case 'incomplete':
    case 'pending':
      return 2
    case 'parsing_error':
    case 'api_error':
      return 1
    default:
      return 0
  }
}

function pickBetterSerpResult(current: SerpRankResult, retry: SerpRankResult): SerpRankResult {
  return serpResultQualityScore(retry) > serpResultQualityScore(current) ? retry : current
}

/** One or more Live SERP retries to reduce flaky not-ranked and transient DFS failures. */
function shouldRetrySerpResult(result: SerpRankResult): boolean {
  if (result.rankingStatus === 'incomplete') return true
  const err = String(result.error || '').toLowerCase()
  if (result.rankingStatus === 'api_error') {
    return /rate limit|too many|4020[29]|429|internal se server|partial results|4010[16]|could not be retrieved/.test(
      err,
    )
  }
  if (result.rankingStatus === 'not_ranked_within_tracked_depth') {
    const organic = result.serpSummary?.organicCount ?? 0
    return organic >= MIN_ORGANIC_FOR_CONFIDENT_ABSENCE
  }
  return false
}

export interface RankKeywordRow {
  id: string
  site: string
  keyword: string
  last_result_json?: {
    position?: number
    fetchedAt?: string
    error?: string
    rankingStatus?: string
    errorType?: string
    contextStale?: boolean
    refreshQueued?: boolean
    location_code?: number
    language_code?: string
    device?: string
    search_engine?: string
    [key: string]: unknown
  } | null
}

async function tryInsertSnapshot(
  pb: PocketBase,
  rankKeywordId: string,
  position: number,
  fetchedAtIso: string,
  url: string,
  ctx: SiteRankContext,
  conclusiveNotRanked = false,
): Promise<void> {
  const storedPosition = storageRankForHistory(position, conclusiveNotRanked)
  try {
    await pb.collection('rank_keyword_snapshots').create({
      rank_keyword: rankKeywordId,
      position: storedPosition,
      fetched_at: fetchedAtIso,
      url: url ? String(url).slice(0, 2000) : '',
      location_code: ctx.locationCode,
      location_name: ctx.locationName,
      language_code: ctx.languageCode,
      device: ctx.device,
      os: ctx.os,
      search_engine: ctx.searchEngine,
    })
  } catch (e) {
    console.warn('[rank-tracking] rank_keyword_snapshots create failed', e instanceof Error ? e.message : e)
  }
}

function escapePbFilterString(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
}

async function getLastKeywordRankingRank(
  pb: PocketBase,
  siteId: string,
  keyword: string,
  ctx: SiteRankContext,
): Promise<{ rank: number; sameIdentity: boolean } | null> {
  try {
    // Prefer identity-scoped history when fields exist; fall back to latest row.
    let res
    try {
      res = await pb.collection('keyword_rankings').getList(1, 1, {
        filter: `site = "${siteId}" && keyword = "${escapePbFilterString(keyword)}" && location_code = ${ctx.locationCode} && language_code = "${escapePbFilterString(ctx.languageCode)}" && device = "${ctx.device}" && search_engine = "${ctx.searchEngine}"`,
        sort: '-checked_at',
      })
    } catch {
      res = await pb.collection('keyword_rankings').getList(1, 1, {
        filter: `site = "${siteId}" && keyword = "${escapePbFilterString(keyword)}"`,
        sort: '-checked_at',
      })
    }
    const row = res.items[0] as {
      rank?: number
      location_code?: number
      language_code?: string
      device?: string
      search_engine?: string
    } | undefined
    if (!row || typeof row.rank !== 'number') return null
    const id = extractRankingIdentity(row)
    const sameIdentity = id
      ? rankingIdentitiesEqual(id, rankingIdentityFromContext(ctx))
      : // Legacy rows without identity columns: still comparable to the current series.
        true
    return { rank: logicalRankFromStorage(row.rank), sameIdentity }
  } catch {
    return null
  }
}

async function tryInsertKeywordRanking(
  pb: PocketBase,
  siteId: string,
  keyword: string,
  currentRank: number,
  checkedAtIso: string,
  ctx: SiteRankContext,
): Promise<{
  currentRank: number
  previousRank: number | null
  change: number | null
  direction: string
}> {
  const last = await getLastKeywordRankingRank(pb, siteId, keyword, ctx)
  const entry = computeKeywordRankingEntry(last?.rank ?? null, currentRank, last?.sameIdentity !== false && !!last)
  const notRanked = currentRank <= 0
  try {
    await pb.collection('keyword_rankings').create({
      site: siteId,
      keyword,
      rank: storageRankForHistory(entry.rank, notRanked),
      previous_rank:
        typeof entry.previous_rank === 'number'
          ? storageRankForHistory(entry.previous_rank, entry.previous_rank <= 0)
          : null,
      change: entry.change,
      direction: entry.direction,
      checked_at: checkedAtIso,
      location_code: ctx.locationCode,
      location_name: ctx.locationName,
      language_code: ctx.languageCode,
      device: ctx.device,
      os: ctx.os,
      search_engine: ctx.searchEngine,
    })
  } catch (e) {
    console.warn('[rank-tracking] keyword_rankings create failed', e instanceof Error ? e.message : e)
  }
  return {
    currentRank: entry.rank,
    previousRank: entry.previous_rank,
    change: entry.change,
    direction: entry.direction.toUpperCase(),
  }
}

/** Persistable last_result_json — strips debug/raw blobs; stamps ranking identity. */
function buildLastResultPayload(
  result: SerpRankResult,
  row: RankKeywordRow,
  ctx: SiteRankContext,
): Record<string, unknown> {
  const prior = row.last_result_json
  const priorIdentity = extractRankingIdentity(prior ?? undefined)
  const currentIdentity = rankingIdentityFromContext(ctx)
  const sameIdentity = priorIdentity
    ? rankingIdentitiesEqual(priorIdentity, currentIdentity)
    : isResultCurrentForContext(prior, ctx) && !prior?.contextStale

  const hadPriorFetch = !!(
    prior &&
    typeof prior.fetchedAt === 'string' &&
    prior.fetchedAt.length > 0 &&
    sameIdentity &&
    !prior.contextStale
  )
  const prevPos = typeof prior?.position === 'number' ? prior.position : null
  const movement = computeRankMovement(prevPos, result.position, hadPriorFetch, sameIdentity)

  const payload: Record<string, unknown> = {
    position: result.position,
    rankAbsolute: result.rankAbsolute,
    url: result.url,
    title: result.title,
    description: result.description,
    domain: result.domain,
    fetchedAt: result.fetchedAt,
    serpType: result.serpType ?? 'organic',
    rankingStatus: result.rankingStatus,
    previousPosition: movement.previousPosition,
    changeSpots: movement.changeSpots,
    changeDirection: movement.changeDirection,
    ...rankingContextPersistFields(ctx),
    contextStale: false,
    refreshQueued: false,
  }

  if (result.additionalMatches?.length) {
    payload.additionalMatches = result.additionalMatches
  }
  if (result.serpSummary) {
    payload.serpSummary = result.serpSummary
  }

  if (result.rankingStatus === 'not_ranked_within_tracked_depth') {
    // no error field
  } else if (result.error) {
    payload.error = result.error
    payload.errorType = result.errorType
  }

  return payload
}

function priorHasRanking(prior: RankKeywordRow['last_result_json'], ctx: SiteRankContext): boolean {
  if (!prior || prior.contextStale) return false
  if (!isResultCurrentForContext(prior, ctx)) return false
  const status = resolveStoredRankingStatus(prior)
  if (status === 'ranked') return typeof prior.position === 'number' && prior.position > 0
  return typeof prior.position === 'number' && prior.position > 0 && !prior.error
}

function shouldPreservePrior(result: SerpRankResult): boolean {
  return isTransientRankingFailure(result.rankingStatus)
}

function buildPreservedPayload(
  prior: RankKeywordRow['last_result_json'],
  errorMsg: string,
  errorAtIso: string,
  rankingStatus: SerpRankResult['rankingStatus'],
): Record<string, unknown> {
  return {
    ...(prior ?? {}),
    lastFetchError: errorMsg,
    lastFetchErrorAt: errorAtIso,
    rankingStatus,
    refreshQueued: false,
  }
}

async function preserveRowOnError(
  pb: PocketBase,
  row: RankKeywordRow,
  errorMsg: string,
  errorAtIso: string,
  rankingStatus: SerpRankResult['rankingStatus'],
  results: RankFetchRowResult[],
): Promise<void> {
  const prior = row.last_result_json
  const priorPosition = typeof prior?.position === 'number' ? prior.position : 0
  const preserved = buildPreservedPayload(prior, errorMsg, errorAtIso, rankingStatus)
  try {
    await pb.collection('rank_keywords').update(row.id, { last_result_json: preserved })
  } catch {
    // leave existing good row untouched
  }
  results.push({
    id: row.id,
    keyword: row.keyword,
    result: {
      position: priorPosition,
      rankAbsolute: typeof prior?.rankAbsolute === 'number' ? prior.rankAbsolute : 0,
      url: typeof prior?.url === 'string' ? prior.url : '',
      title: typeof prior?.title === 'string' ? prior.title : '',
      description: typeof prior?.description === 'string' ? prior.description : null,
      domain: typeof prior?.domain === 'string' ? prior.domain : '',
      fetchedAt: typeof prior?.fetchedAt === 'string' ? prior.fetchedAt : errorAtIso,
      error: errorMsg,
      errorType: 'api',
      rankingStatus,
    },
    comparison: {
      keyword: row.keyword,
      currentRank: priorPosition,
      previousRank: null,
      change: null,
      direction: 'PRESERVED',
    },
  })
}

export interface RankFetchComparison {
  keyword: string
  currentRank: number
  previousRank: number | null
  change: number | null
  direction: string
}

export interface RankFetchRowResult {
  id: string
  keyword: string
  result: SerpRankResult
  comparison: RankFetchComparison
}

export interface RunRankFetchOptions {
  keywordIds?: string[]
  credentials?: { login: string; password: string } | null
  /** Override site context (rare; prefer loading from site). */
  rankContext?: SiteRankContext
  /** Site record or partial with rank_tracking_config. */
  siteRecord?: { rank_tracking_config?: unknown; domain?: string; [key: string]: unknown } | null
}

/**
 * Fetch SERP ranks for a site’s keywords and update PocketBase.
 */
export async function runRankFetchForSite(
  pb: PocketBase,
  siteId: string,
  domain: string,
  options?: RunRankFetchOptions,
): Promise<{ updated: number; results: RankFetchRowResult[]; skipReason?: string; context?: SiteRankContext }> {
  try {
    await ensureRankTrackingSchema(pb)
  } catch (e) {
    console.error('[rank-tracking] could not ensure rank tracking schema', e)
  }

  const credentials =
    options?.credentials !== undefined ? options.credentials : await getDataForSeoCredentials(pb)
  if (!credentials) {
    await releaseStuckRankKeywordRefresh(pb, siteId, {
      message: 'DataForSEO is not configured. Add credentials in Admin → Integrations.',
    })
    return { updated: 0, results: [], skipReason: 'no_dataforseo' }
  }

  const dom = domain.trim()
  if (!dom) {
    await releaseStuckRankKeywordRefresh(pb, siteId, {
      message: 'This site has no domain — add one in site settings before tracking ranks.',
    })
    return { updated: 0, results: [], skipReason: 'no_domain' }
  }

  let siteRecord = options?.siteRecord
  if (!siteRecord) {
    try {
      siteRecord = await pb.collection('sites').getOne(siteId)
    } catch {
      siteRecord = null
    }
  }
  const ctx = options?.rankContext ?? resolveSiteRankContext(siteRecord)

  let keywords: RankKeywordRow[]
  try {
    const idFilter =
      options?.keywordIds?.length &&
      options.keywordIds.map((id) => `id = "${escapePbFilterString(id)}"`).join(' || ')
    const filter = idFilter ? `site = "${escapePbFilterString(siteId)}" && (${idFilter})` : `site = "${escapePbFilterString(siteId)}"`
    keywords = await pb.collection('rank_keywords').getFullList<RankKeywordRow>({
      filter,
      sort: 'keyword',
    })
    keywords = keywords.map((row) => ({
      ...row,
      last_result_json: coerceLastResultJson(row.last_result_json),
    }))
  } catch {
    await releaseStuckRankKeywordRefresh(pb, siteId, {
      message: 'Rank tracking storage is unavailable on the server.',
    })
    return { updated: 0, results: [], skipReason: 'rank_keywords_unavailable', context: ctx }
  }

  if (keywords.length === 0) {
    return { updated: 0, results: [], context: ctx }
  }

  /** DataForSEO Live SERP: ~12/min typical; 3s gap reduces api_error on bulk refresh. */
  const SERP_REQUEST_GAP_MS = 3000
  const SERP_RETRY_GAP_MS = 4500

  const results: RankFetchRowResult[] = []
  for (const row of keywords) {
    try {
      const fetchOpts = {
        locationCode: ctx.locationCode,
        locationLabel: ctx.locationName,
        languageCode: ctx.languageCode,
        device: ctx.device,
        os: ctx.os,
        includeSubdomains: ctx.includeSubdomains,
        useApiTargetFilter: false as const,
      }
      let result = await fetchSerpRank(credentials, row.keyword, dom, fetchOpts)
      const allowSerpRetry = process.env.RANK_TRACKING_SERP_RETRY !== 'false'
      if (allowSerpRetry) {
        const maxSerpRetries = 2
        for (let attempt = 0; attempt < maxSerpRetries && shouldRetrySerpResult(result); attempt += 1) {
          console.warn(
            '[rank-tracking] retrying SERP check',
            JSON.stringify({
              keyword: row.keyword,
              attempt: attempt + 1,
              status: result.rankingStatus,
              error: result.error || null,
            }),
          )
          await new Promise((r) => setTimeout(r, SERP_RETRY_GAP_MS))
          const retry = await fetchSerpRank(credentials, row.keyword, dom, fetchOpts)
          result = pickBetterSerpResult(result, retry)
          if (result.rankingStatus === 'ranked') break
        }
      }
      if (isTransientRankingFailure(result.rankingStatus)) {
        console.error(
          '[rank-tracking] SERP check failed',
          JSON.stringify({
            keyword: row.keyword,
            site: siteId,
            domain: dom,
            status: result.rankingStatus,
            error: result.error || null,
          }),
        )
      }

      if (shouldPreservePrior(result) && priorHasRanking(row.last_result_json, ctx)) {
        await preserveRowOnError(
          pb,
          row,
          result.error || 'Rank fetch failed',
          result.fetchedAt,
          result.rankingStatus,
          results,
        )
        await new Promise((r) => setTimeout(r, SERP_REQUEST_GAP_MS))
        continue
      }

      const last_result_json = buildLastResultPayload(result, row, ctx)
      await pb.collection('rank_keywords').update(row.id, {
        last_result_json,
      })

      const conclusive =
        result.rankingStatus === 'ranked' || result.rankingStatus === 'not_ranked_within_tracked_depth'
      if (conclusive) {
        const notRanked = result.rankingStatus === 'not_ranked_within_tracked_depth'
        await tryInsertSnapshot(pb, row.id, result.position, result.fetchedAt, result.url || '', ctx, notRanked)
        const comparison = await tryInsertKeywordRanking(
          pb,
          siteId,
          row.keyword,
          result.position,
          result.fetchedAt,
          ctx,
        )
        results.push({
          id: row.id,
          keyword: row.keyword,
          result,
          comparison: { keyword: row.keyword, ...comparison },
        })
      } else {
        results.push({
          id: row.id,
          keyword: row.keyword,
          result,
          comparison: {
            keyword: row.keyword,
            currentRank: result.position,
            previousRank: null,
            change: null,
            direction: 'ERROR',
          },
        })
      }
      await new Promise((r) => setTimeout(r, SERP_REQUEST_GAP_MS))
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      const fetchedAt = new Date().toISOString()

      if (priorHasRanking(row.last_result_json, ctx)) {
        await preserveRowOnError(pb, row, msg, fetchedAt, 'api_error', results)
        continue
      }

      const errResult: SerpRankResult = {
        position: 0,
        rankAbsolute: 0,
        url: '',
        title: '',
        description: null,
        domain: dom,
        fetchedAt,
        error: msg,
        errorType: 'api',
        rankingStatus: 'api_error',
      }
      const last_result_json = buildLastResultPayload(errResult, row, ctx)
      await pb.collection('rank_keywords').update(row.id, {
        last_result_json,
      })
      results.push({
        id: row.id,
        keyword: row.keyword,
        result: errResult,
        comparison: {
          keyword: row.keyword,
          currentRank: 0,
          previousRank: null,
          change: null,
          direction: 'ERROR',
        },
      })
    }
  }

  try {
    await ensureRankTrackingSchema(pb)
    const volumeRows = await pb.collection('rank_keywords').getFullList<{
      id: string
      keyword: string
      search_volume?: number | null
    }>({
      filter: `site = "${escapePbFilterString(siteId)}"`,
    })
    const volumeResult = await backfillMissingRankKeywordVolumes(pb, credentials, volumeRows)
    if (volumeResult.error) {
      console.error('[rank-tracking] volume backfill after SERP fetch failed', volumeResult.error)
    }
  } catch (e) {
    console.error('[rank-tracking] volume backfill after SERP fetch failed', e)
  }

  await clearRankKeywordsRefreshQueued(pb, siteId)
  return { updated: results.length, results, context: ctx }
}

/**
 * When a refresh was queued (location change / manual) but SERP never ran, stop infinite "pending" in the UI.
 */
export async function releaseStuckRankKeywordRefresh(
  pb: PocketBase,
  siteId: string,
  opts: { message: string; keywordIds?: string[] },
): Promise<number> {
  let keywords: RankKeywordRow[] = []
  try {
    keywords = await pb.collection('rank_keywords').getFullList<RankKeywordRow>({
      filter: `site = "${escapePbFilterString(siteId)}"`,
    })
  } catch {
    return 0
  }
  let n = 0
  const at = new Date().toISOString()
  for (const row of keywords) {
    if (!rowMatchesKeywordIds(row, opts.keywordIds)) continue
    const prior = coerceLastResultJson(row.last_result_json) ?? {}
    if (!(prior.refreshQueued || prior.contextStale || prior.rankingStatus === 'pending')) continue
    try {
      await pb.collection('rank_keywords').update(row.id, {
        last_result_json: {
          ...prior,
          contextStale: false,
          refreshQueued: false,
          rankingStatus: 'api_error',
          lastFetchError: opts.message,
          lastFetchErrorAt: at,
          error: opts.message,
          errorType: 'api',
        },
      })
      n += 1
    } catch {
      // continue
    }
  }
  return n
}

/**
 * After ranking location/config change: mark current results stale and refresh in background.
 * Does not delete history.
 */
export async function markRankKeywordsContextStale(pb: PocketBase, siteId: string): Promise<number> {
  let keywords: RankKeywordRow[] = []
  try {
    keywords = await pb.collection('rank_keywords').getFullList<RankKeywordRow>({
      filter: `site = "${escapePbFilterString(siteId)}"`,
    })
  } catch {
    return 0
  }
  let n = 0
  for (const row of keywords) {
    const prior = coerceLastResultJson(row.last_result_json) ?? {}
    try {
      await pb.collection('rank_keywords').update(row.id, {
        last_result_json: {
          ...prior,
          contextStale: true,
          changeSpots: null,
          changeDirection: 'none',
          previousPosition: null,
          rankingStatus: 'pending',
          refreshQueued: true,
        },
      })
      n += 1
    } catch {
      // continue
    }
  }
  return n
}

const STUCK_REFRESH_MS = 45 * 60 * 1000

function rowMatchesKeywordIds(row: RankKeywordRow, keywordIds?: string[]): boolean {
  if (!keywordIds?.length) return true
  return keywordIds.includes(row.id)
}

/**
 * Clear refresh flags after a failed/crashed background job so the UI does not poll forever.
 * Optional `keywordIds` limits updates (e.g. keywords just added).
 */
export async function failRankKeywordRefresh(
  pb: PocketBase,
  siteId: string,
  message: string,
  options?: { keywordIds?: string[] },
): Promise<number> {
  return releaseStuckRankKeywordRefresh(pb, siteId, { message, keywordIds: options?.keywordIds })
}

/** Heal rows left refreshQueued after a container restart or killed background task. */
export async function healStuckRankKeywordRefresh(
  pb: PocketBase,
  siteId: string,
  rows: Array<RankKeywordRow & { updated?: string }>,
): Promise<number> {
  const now = Date.now()
  const staleIds = rows
    .filter((row) => {
      if (!row.last_result_json?.refreshQueued) return false
      const updatedMs = row.updated ? new Date(row.updated).getTime() : 0
      if (!updatedMs || Number.isNaN(updatedMs)) return false
      return now - updatedMs > STUCK_REFRESH_MS
    })
    .map((r) => r.id)
  if (!staleIds.length) return 0
  return releaseStuckRankKeywordRefresh(pb, siteId, {
    message: 'Rank refresh timed out or was interrupted. Click Refresh rankings to try again.',
    keywordIds: staleIds,
  })
}

/** Flag keywords so list.get reports refreshPending while a manual/background SERP run is in flight. */
export async function markRankKeywordsRefreshQueued(
  pb: PocketBase,
  siteId: string,
  keywordIds?: string[],
): Promise<number> {
  let keywords: RankKeywordRow[] = []
  try {
    keywords = await pb.collection('rank_keywords').getFullList<RankKeywordRow>({
      filter: `site = "${escapePbFilterString(siteId)}"`,
    })
  } catch {
    return 0
  }
  let n = 0
  for (const row of keywords) {
    if (!rowMatchesKeywordIds(row, keywordIds)) continue
    const prior = coerceLastResultJson(row.last_result_json) ?? {}
    try {
      await pb.collection('rank_keywords').update(row.id, {
        last_result_json: {
          ...prior,
          refreshQueued: true,
          rankingStatus: prior.rankingStatus === 'ranked' ? prior.rankingStatus : 'pending',
          contextStale: prior.rankingStatus === 'ranked' ? prior.contextStale : true,
        },
      })
      n += 1
    } catch {
      // continue
    }
  }
  return n
}

/** Clear refreshQueued after a failed background job so the UI does not poll forever. */
export async function clearRankKeywordsRefreshQueued(pb: PocketBase, siteId: string): Promise<number> {
  let keywords: RankKeywordRow[] = []
  try {
    keywords = await pb.collection('rank_keywords').getFullList<RankKeywordRow>({
      filter: `site = "${escapePbFilterString(siteId)}"`,
    })
  } catch {
    return 0
  }
  let n = 0
  for (const row of keywords) {
    if (!row.last_result_json?.refreshQueued) continue
    const prior = coerceLastResultJson(row.last_result_json) ?? {}
    try {
      await pb.collection('rank_keywords').update(row.id, {
        last_result_json: {
          ...prior,
          refreshQueued: false,
        },
      })
      n += 1
    } catch {
      // continue
    }
  }
  return n
}

/** Sites that have at least one rank_keyword (distinct site ids). */
export async function getSiteIdsWithRankKeywords(pb: PocketBase): Promise<string[]> {
  try {
    const rows = await pb.collection('rank_keywords').getFullList<{ site: string }>({})
    return [...new Set(rows.map((r) => r.site).filter(Boolean))]
  } catch {
    return []
  }
}
