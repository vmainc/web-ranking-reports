import { getMethod, getRouterParam, readBody } from 'h3'
import { getAdminPb, adminAuth, getUserIdFromRequest } from '~/server/utils/pbServer'
import { assertSiteAccess } from '~/server/utils/workspace'
import {
  AI_VISIBILITY_MIGRATION_HINT,
  assertSitesFieldsExist,
} from '~/server/utils/sitesCollectionFields'

/**
 * Opt a site into (or out of) the monthly AI visibility refresh.
 * Off unless the site owner/member turns it on.
 */
export default defineEventHandler(async (event) => {
  if (getMethod(event) !== 'PATCH') throw createError({ statusCode: 405, message: 'Method Not Allowed' })

  const userId = await getUserIdFromRequest(event)
  if (!userId) throw createError({ statusCode: 401, message: 'Unauthorized' })

  const siteId = getRouterParam(event, 'id')
  if (!siteId) throw createError({ statusCode: 400, message: 'Site id required' })

  const body = (await readBody(event).catch(() => ({}))) as { monthlyRefresh?: unknown }
  if (typeof body.monthlyRefresh !== 'boolean') {
    throw createError({ statusCode: 400, message: 'monthlyRefresh must be true or false.' })
  }

  const pb = getAdminPb()
  await adminAuth(pb)
  await assertSiteAccess(pb, siteId, userId, true)
  await assertSitesFieldsExist(pb, ['ai_visibility_monthly_refresh'], AI_VISIBILITY_MIGRATION_HINT)

  await pb.collection('sites').update(siteId, { ai_visibility_monthly_refresh: body.monthlyRefresh })
  const saved = await pb.collection('sites').getOne<{ ai_visibility_monthly_refresh?: boolean }>(siteId)
  if (Boolean(saved.ai_visibility_monthly_refresh) !== body.monthlyRefresh) {
    throw createError({
      statusCode: 503,
      message: `Could not save the monthly refresh setting. ${AI_VISIBILITY_MIGRATION_HINT}`,
    })
  }

  return { monthlyRefresh: Boolean(saved.ai_visibility_monthly_refresh) }
})
