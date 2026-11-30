import { getRouterParam } from 'h3'
import { getAdminPb, adminAuth, getUserIdFromRequest, assertSiteOwnership } from '~/server/utils/pbServer'
import { backfillMissingRankKeywordVolumes, getDataForSeoCredentials } from '~/server/utils/dataforseo'

/**
 * One batched Google Ads search_volume Live call for keywords missing volume on this site.
 * Use this intentionally — do not trigger on every list load (DataForSEO bills per Live request).
 */
export default defineEventHandler(async (event) => {
  if (getMethod(event) !== 'POST') throw createError({ statusCode: 405, message: 'Method Not Allowed' })

  const userId = await getUserIdFromRequest(event)
  if (!userId) throw createError({ statusCode: 401, message: 'Unauthorized' })

  const siteId = getRouterParam(event, 'id')
  if (!siteId) throw createError({ statusCode: 400, message: 'Site id required' })

  const pb = getAdminPb()
  await adminAuth(pb)
  await assertSiteOwnership(pb, siteId, userId)

  const creds = await getDataForSeoCredentials(pb)
  if (!creds) {
    throw createError({
      statusCode: 503,
      message: 'DataForSEO is not configured. Add credentials under Admin → Integrations.',
    })
  }

  const rows = await pb.collection('rank_keywords').getFullList<{
    id: string
    keyword: string
    search_volume?: number | null
  }>({
    filter: `site = "${siteId.replace(/"/g, '\\"')}"`,
    requestKey: `rank_volume_backfill_${siteId}`,
  })

  const missingBefore = rows.filter((r) => typeof r.search_volume !== 'number' || Number.isNaN(r.search_volume)).length
  if (!missingBefore) {
    return { updated: 0, message: 'All keywords already have US monthly volume.' }
  }

  const updated = await backfillMissingRankKeywordVolumes(pb, creds, rows)
  return {
    updated,
    message:
      updated > 0
        ? `Updated US monthly volume for ${updated} keyword${updated === 1 ? '' : 's'}.`
        : 'DataForSEO returned no volume data for the missing keywords (try again later).',
  }
})