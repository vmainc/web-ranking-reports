import { getRouterParam } from 'h3'
import { getAdminPb, adminAuth, getUserIdFromRequest } from '~/server/utils/pbServer'
import { crmRowOwnedByUser, requireCrmOwnerId } from '~/server/utils/workspace'
import { isMarketingEmailSuppressed } from '~/server/utils/marketingEmailSuppression'

export default defineEventHandler(async (event) => {
  const userId = await getUserIdFromRequest(event)
  if (!userId) throw createError({ statusCode: 401, message: 'Unauthorized' })
  const id = getRouterParam(event, 'id')
  if (!id) throw createError({ statusCode: 400, message: 'Client id required' })
  const pb = getAdminPb()
  await adminAuth(pb)
  const crmOwnerId = await requireCrmOwnerId(pb, userId)
  const record = await pb.collection('crm_clients').getOne(id, { expand: 'site' })
  if (!crmRowOwnedByUser(record as { user?: unknown }, crmOwnerId)) throw createError({ statusCode: 403, message: 'Forbidden' })
  const email = typeof (record as { email?: string }).email === 'string' ? (record as { email?: string }).email! : ''
  const marketingUnsubscribed = email
    ? await isMarketingEmailSuppressed(pb, crmOwnerId, email)
    : false
  return { ...record, marketingUnsubscribed }
})
