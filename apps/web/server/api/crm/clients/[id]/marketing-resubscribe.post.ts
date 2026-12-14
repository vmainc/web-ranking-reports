import { getRouterParam } from 'h3'
import { getAdminPb, adminAuth, getUserIdFromRequest } from '~/server/utils/pbServer'
import { crmRowOwnedByUser, requireCrmOwnerId } from '~/server/utils/workspace'
import {
  clearMarketingSuppressionForEmail,
  normalizeMarketingEmail,
} from '~/server/utils/marketingEmailSuppression'

/** Workspace member re-enables marketing emails for a CRM contact. */
export default defineEventHandler(async (event) => {
  if (getMethod(event) !== 'POST') throw createError({ statusCode: 405, message: 'Method Not Allowed' })

  const userId = await getUserIdFromRequest(event)
  if (!userId) throw createError({ statusCode: 401, message: 'Unauthorized' })

  const id = getRouterParam(event, 'id')
  if (!id) throw createError({ statusCode: 400, message: 'Client id required' })

  const pb = getAdminPb()
  await adminAuth(pb)
  const crmOwnerId = await requireCrmOwnerId(pb, userId)
  const client = await pb.collection('crm_clients').getOne<{ email?: string | null; user?: string }>(id)
  if (!crmRowOwnedByUser(client, crmOwnerId)) throw createError({ statusCode: 403, message: 'Forbidden' })

  const email = normalizeMarketingEmail(client.email ?? '')
  if (!email.includes('@')) {
    throw createError({ statusCode: 400, message: 'This contact has no email address.' })
  }

  const removed = await clearMarketingSuppressionForEmail(pb, crmOwnerId, email)
  const at = new Date().toISOString()

  if (removed) {
    try {
      await pb.collection('crm_contact_points').create({
        user: crmOwnerId,
        client: id,
        kind: 'marketing_resubscribed',
        happened_at: at,
        summary: 'Re-enabled marketing emails (removed unsubscribe).',
      })
      await pb.collection('crm_clients').update(id, { last_activity_at: at })
    } catch (e) {
      console.warn('[crm] marketing resubscribe timeline log failed', e)
    }
  }

  return { ok: true, marketingUnsubscribed: false, changed: removed }
})