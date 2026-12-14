import { getAdminPb, adminAuth } from '~/server/utils/pbServer'
import { verifyMarketingUnsubscribeToken } from '~/server/utils/marketingUnsubscribeToken'
import {
  getAgencyMarketingDisplayName,
  isMarketingEmailSuppressed,
  maskEmailForDisplay,
  recordMarketingUnsubscribe,
} from '~/server/utils/marketingEmailSuppression'

/** Public: confirm marketing unsubscribe (page form or RFC 8058 List-Unsubscribe-Post). */
export default defineEventHandler(async (event) => {
  if (getMethod(event) !== 'POST') throw createError({ statusCode: 405, message: 'Method Not Allowed' })

  const query = getQuery(event)
  const body = (await readBody(event).catch(() => ({}))) as { token?: string }
  let token = typeof body.token === 'string' ? body.token.trim() : ''
  if (!token && typeof query.t === 'string') token = query.t.trim()
  if (!token) throw createError({ statusCode: 400, message: 'Missing unsubscribe token.' })

  const payload = verifyMarketingUnsubscribeToken(token)
  if (!payload) throw createError({ statusCode: 400, message: 'This unsubscribe link is invalid.' })

  const pb = getAdminPb()
  await adminAuth(pb)

  const agencyName = await getAgencyMarketingDisplayName(pb, payload.w)
  const emailHint = maskEmailForDisplay(payload.e)
  const already = await isMarketingEmailSuppressed(pb, payload.w, payload.e)
  if (already) {
    return { ok: true, agencyName, emailHint, alreadyUnsubscribed: true }
  }

  const result = await recordMarketingUnsubscribe(pb, {
    workspaceOwnerId: payload.w,
    email: payload.e,
    clientId: payload.c,
    source: 'link',
  })

  return {
    ok: true,
    agencyName,
    emailHint,
    alreadyUnsubscribed: false,
    unsubscribedAt: result.unsubscribedAt,
  }
})