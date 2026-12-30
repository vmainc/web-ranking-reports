import { getQuery, getRouterParam } from 'h3'
import { getAdminPb, adminAuth, getUserIdFromRequest } from '~/server/utils/pbServer'
import { assertSiteAccess } from '~/server/utils/workspace'
import { getRankTrackingKeywordLimitContext } from '~/server/utils/rankTrackingLimits'
import { backfillMissingRankKeywordVolumes, getDataForSeoCredentials } from '~/server/utils/dataforseo'
import {
  formatRankContextLabel,
  isResultCurrentForContext,
  parseStoredJsonObject,
  resolveSiteRankContext,
} from '~/server/utils/siteRankContext'
import { formatRankLocationDisplayName } from '~/utils/rankTrackingDisplay'
import { healStuckRankKeywordRefresh } from '~/server/utils/rankTrackingFetch'
import { ensureRankTrackingSchema } from '~/server/utils/ensureRankTrackingSchema'

export interface RankKeywordRecord {
  id: string
  site: string
  keyword: string
  search_volume?: number | null
  last_result_json?: {
    position?: number
    rankAbsolute?: number
    url?: string
    title?: string
    description?: string
    domain?: string
    fetchedAt?: string
    error?: string
    rankingStatus?: string
    contextStale?: boolean
    refreshQueued?: boolean
    location_code?: number
    location_name?: string
    language_code?: string
    device?: string
    search_engine?: string
    changeDirection?: string
    changeSpots?: number | null
  } | null
  created: string
  updated: string
}

export default defineEventHandler(async (event) => {
  const userId = await getUserIdFromRequest(event)
  if (!userId) throw createError({ statusCode: 401, message: 'Unauthorized' })

  const siteId = getRouterParam(event, 'id')
  if (!siteId) throw createError({ statusCode: 400, message: 'Site id required' })
  const pb = getAdminPb()
  await adminAuth(pb)
  try {
    await ensureRankTrackingSchema(pb)
  } catch (e) {
    console.error('[rank-tracking] could not ensure rank tracking schema', e)
  }
  const access = await assertSiteAccess(pb, siteId, userId, false)
  const rankContext = resolveSiteRankContext(access.site as { rank_tracking_config?: unknown })

  let list: RankKeywordRecord[]
  try {
    list = await pb.collection('rank_keywords').getFullList<RankKeywordRecord>({
      filter: `site = "${siteId}"`,
      requestKey: `rank_tracking_list_${siteId}`,
    })
  } catch (e: unknown) {
    const err = e as { status?: number; message?: string }
    if (err?.status === 404 || (err?.message && /requested resource wasn't found|collection.*not found/i.test(err.message))) {
      throw createError({
        statusCode: 503,
        message: 'Rank tracking is not set up. Create the PocketBase collection by running: node scripts/create-collections.mjs from the apps/web directory (with PocketBase running and POCKETBASE_ADMIN_EMAIL / POCKETBASE_ADMIN_PASSWORD set).',
      })
    }
    throw e
  }

  list = list.map((row) => ({
    ...row,
    last_result_json: coerceRankLastResult(row.last_result_json),
  }))

  try {
    await healStuckRankKeywordRefresh(pb, siteId, list)
    list = await pb.collection('rank_keywords').getFullList<RankKeywordRecord>({
      filter: `site = "${siteId}"`,
      requestKey: `rank_tracking_list_${siteId}`,
    })
    list = list.map((row) => ({
      ...row,
      last_result_json: coerceRankLastResult(row.last_result_json),
    }))
  } catch (e) {
    console.warn('[rank-tracking] stuck refresh heal failed', e)
  }

  // Volume Live bills per request — only backfill when explicitly requested (POST …/volumes is preferred).
  const query = getQuery(event)
  let volumeBackfillError: string | undefined
  if (query.backfillVolume === '1') {
    const needsVolume = list.some(
      (r) => typeof r.search_volume !== 'number' || Number.isNaN(r.search_volume) || r.search_volume <= 0,
    )
    if (needsVolume) {
      const creds = await getDataForSeoCredentials(pb)
      if (creds) {
        try {
          const volumeResult = await backfillMissingRankKeywordVolumes(pb, creds, list)
          volumeBackfillError = volumeResult.error
        } catch (e) {
          volumeBackfillError = e instanceof Error ? e.message : String(e)
          console.error('[rank-tracking] volume backfill failed', e)
        }
      }
    }
  }

  const sorted = [...list].sort((a, b) => {
    const currentA = isResultCurrentForContext(a.last_result_json, rankContext)
    const currentB = isResultCurrentForContext(b.last_result_json, rankContext)
    const pa =
      currentA && typeof a.last_result_json?.position === 'number' && a.last_result_json.position > 0
        ? a.last_result_json.position
        : Number.POSITIVE_INFINITY
    const pbPos =
      currentB && typeof b.last_result_json?.position === 'number' && b.last_result_json.position > 0
        ? b.last_result_json.position
        : Number.POSITIVE_INFINITY
    if (pa !== pbPos) return pa - pbPos
    return a.keyword.localeCompare(b.keyword)
  })

  let maxKeywords = Math.min(100, Math.max(sorted.length, 5))
  let plan: Awaited<ReturnType<typeof getRankTrackingKeywordLimitContext>>['plan'] = 'comped'
  try {
    const limits = await getRankTrackingKeywordLimitContext(pb, userId, sorted.length)
    maxKeywords = limits.maxKeywords
    plan = limits.plan
  } catch (e) {
    console.error('[rank-tracking] keyword limit lookup failed', e)
  }
  const creds = await getDataForSeoCredentials(pb)
  const dataForSeoConfigured = !!creds

  const keywords = sorted.map((row) => {
    const last = row.last_result_json
    if (!last) return row
    if (isResultCurrentForContext(last, rankContext)) return row

    const activelyRefreshing =
      last.refreshQueued === true ||
      last.contextStale === true ||
      last.rankingStatus === 'pending'

    if (activelyRefreshing) {
      return {
        ...row,
        last_result_json: {
          ...last,
          contextStale: true,
          rankingStatus: 'pending',
          changeSpots: null,
          changeDirection: 'none',
        },
      }
    }

    return {
      ...row,
      last_result_json: {
        ...last,
        contextStale: true,
        rankingStatus: last.rankingStatus === 'api_error' ? 'api_error' : 'needs_refresh',
        changeSpots: null,
        changeDirection: 'none',
        error:
          typeof last.error === 'string' && last.error.trim()
            ? last.error
            : typeof last.lastFetchError === 'string' && last.lastFetchError.trim()
              ? last.lastFetchError
              : 'Rankings need a refresh for the current tracking location.',
        position: undefined,
      },
    }
  })

  const refreshPending = keywords.some(
    (k) => k.last_result_json?.refreshQueued === true || k.last_result_json?.rankingStatus === 'pending',
  )

  return {
    keywords,
    maxKeywords,
    plan,
    dataForSeoConfigured,
    rankContext: {
      locationCode: rankContext.locationCode,
      locationName: rankContext.locationName,
      locationDisplayName: formatRankLocationDisplayName(rankContext.locationName),
      languageCode: rankContext.languageCode,
      device: rankContext.device,
      os: rankContext.os,
      includeSubdomains: rankContext.includeSubdomains,
      searchEngine: rankContext.searchEngine,
      label: formatRankContextLabel(rankContext),
    },
    refreshPending,
    volumeBackfillError,
  }
})

function coerceRankLastResult(
  raw: RankKeywordRecord['last_result_json'] | unknown,
): RankKeywordRecord['last_result_json'] {
  return parseStoredJsonObject(raw) as RankKeywordRecord['last_result_json']
}
