import { getRouterParam } from 'h3'
import { getAdminPb, adminAuth, getUserIdFromRequest } from '~/server/utils/pbServer'
import {
  assertCampaignDeletable,
  getOwnedEmailCampaign,
} from '~/server/utils/emailCampaignAccess'
import { throwEmailCampaignsSetupError } from '~/server/utils/emailCampaignsPb'

export default defineEventHandler(async (event) => {
  if (getMethod(event) !== 'DELETE') throw createError({ statusCode: 405, message: 'Method Not Allowed' })

  const userId = await getUserIdFromRequest(event)
  if (!userId) throw createError({ statusCode: 401, message: 'Unauthorized' })

  const id = getRouterParam(event, 'id')?.trim()
  if (!id) throw createError({ statusCode: 400, message: 'Campaign id required' })

  const pb = getAdminPb()
  await adminAuth(pb)

  const row = await getOwnedEmailCampaign(pb, id, userId)
  assertCampaignDeletable(row)

  try {
    await pb.collection('email_campaigns').delete(id)
  } catch (e) {
    throwEmailCampaignsSetupError(e)
  }

  return { ok: true }
})