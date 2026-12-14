import { getQuery } from 'h3'
import { getAdminPb, adminAuth } from '~/server/utils/pbServer'
import { verifyMarketingUnsubscribeToken } from '~/server/utils/marketingUnsubscribeToken'
import {
  getAgencyMarketingDisplayName,
  isMarketingEmailSuppressed,
  maskEmailForDisplay,
  recordMarketingUnsubscribe,
} from '~/server/utils/marketingEmailSuppression'

/**
 * Public: preview or confirm marketing unsubscribe (confirm=1 for one-click / mail clients).
 * GET /api/marketing/unsubscribe?t=TOKEN&confirm=1
 */
export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const token = typeof query.t === 'string' ? query.t.trim() : ''
  if (!token) throw createError({ statusCode: 400, message: 'Missing unsubscribe token.' })

  const payload = verifyMarketingUnsubscribeToken(token)
  if (!payload) throw createError({ statusCode: 400, message: 'This unsubscribe link is invalid or expired.' })

  const pb = getAdminPb()
  await adminAuth(pb)

  const agencyName = await getAgencyMarketingDisplayName(pb, payload.w)
  const emailHint = maskEmailForDisplay(payload.e)
  const already = await isMarketingEmailSuppressed(pb, payload.w, payload.e)

  const confirm = query.confirm === '1' || query.confirm === 1 || query.confirm === true
  if (!confirm) {
    return { agencyName, emailHint, alreadyUnsubscribed: already }
  }

  if (already) {
    return { ok: true, agencyName, emailHint, alreadyUnsubscribed: true }
  }

  const result = await recordMarketingUnsubscribe(pb, {
    workspaceOwnerId: payload.w,
    email: payload.e,
    clientId: payload.c,
    source: 'one_click',
  })

  return {
    ok: true,
    agencyName,
    emailHint,
    alreadyUnsubscribed: false,
    unsubscribedAt: result.unsubscribedAt,
  }
})