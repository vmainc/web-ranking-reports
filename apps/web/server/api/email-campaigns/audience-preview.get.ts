import { getQuery } from 'h3'
import { getAdminPb, adminAuth, getUserIdFromRequest } from '~/server/utils/pbServer'
import { requireCrmOwnerId } from '~/server/utils/workspace'
import {
  dedupeRecipientsByEmail,
  resolveCampaignRecipients,
  type RecipientResolutionMode,
} from '~/server/utils/emailCampaignRecipients'
import { throwEmailCampaignsSetupError } from '~/server/utils/emailCampaignsPb'

export default defineEventHandler(async (event) => {
  const userId = await getUserIdFromRequest(event)
  if (!userId) throw createError({ statusCode: 401, message: 'Unauthorized' })

  const query = getQuery(event)
  const mode = (query.mode ?? 'all') as RecipientResolutionMode
  if (!['all', 'site', 'tag'].includes(mode)) {
    throw createError({ statusCode: 400, message: 'Invalid recipient mode' })
  }
  const siteId = typeof query.siteId === 'string' ? query.siteId.trim() : ''
  const tag = typeof query.tag === 'string' ? query.tag.trim() : ''
  if (mode === 'site' && !siteId) throw createError({ statusCode: 400, message: 'siteId is required' })
  if (mode === 'tag' && !tag) throw createError({ statusCode: 400, message: 'tag is required' })

  const pb = getAdminPb()
  await adminAuth(pb)
  const crmOwnerId = await requireCrmOwnerId(pb, userId)

  try {
    const raw = await resolveCampaignRecipients(pb, crmOwnerId, { mode, siteId, tag })
    const contacts = dedupeRecipientsByEmail(raw)
    return { recipientCount: contacts.length }
  } catch (e) {
    throwEmailCampaignsSetupError(e)
  }
})