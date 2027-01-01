import { getMethod, getRouterParam } from 'h3'
import { getAdminPb, adminAuth, getUserIdFromRequest } from '~/server/utils/pbServer'
import { assertSiteAccess } from '~/server/utils/workspace'
import { resolveSiteAiVisibilitySnapshot } from '~/server/utils/siteAiVisibilitySnapshot'

/**
 * Cached AI visibility snapshot from the site record.
 * Never calls DataForSEO. Paid refreshes use POST /fetch or the monthly opt-in job.
 */
export default defineEventHandler(async (event) => {
  if (getMethod(event) !== 'GET') throw createError({ statusCode: 405, message: 'Method Not Allowed' })

  const userId = await getUserIdFromRequest(event)
  if (!userId) throw createError({ statusCode: 401, message: 'Unauthorized' })

  const siteId = getRouterParam(event, 'id')
  if (!siteId) throw createError({ statusCode: 400, message: 'Site id required' })

  const pb = getAdminPb()
  await adminAuth(pb)
  await assertSiteAccess(pb, siteId, userId, false)

  const row = await pb.collection('sites').getOne(siteId)
  return await resolveSiteAiVisibilitySnapshot(pb, siteId, row, {})
})
