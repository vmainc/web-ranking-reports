import { getAdminPb, adminAuth, getUserIdFromRequest, getAdminEmails } from '~/server/utils/pbServer'
import {
  getDataForSeoCredentials,
  normalizeDataForSeoCredentialPair,
  verifyDataForSeoCredentials,
} from '~/server/utils/dataforseo'

/**
 * Admin-only: verify DataForSEO HTTP Basic auth (free appendix/user_data call).
 * Body may include { login, password } or omit password to use stored credentials.
 */
export default defineEventHandler(async (event) => {
  if (getMethod(event) !== 'POST') throw createError({ statusCode: 405, message: 'Method Not Allowed' })

  const userId = await getUserIdFromRequest(event)
  if (!userId) throw createError({ statusCode: 401, message: 'Unauthorized' })

  const adminEmails = getAdminEmails()
  const pb = getAdminPb()
  await adminAuth(pb)
  const userRecord = await pb.collection('users').getOne<{ email?: string }>(userId)
  const userEmail = userRecord?.email?.toLowerCase?.()
  if (!userEmail || !adminEmails.map((e: string) => e.toLowerCase()).includes(userEmail)) {
    throw createError({ statusCode: 403, message: 'Forbidden' })
  }

  const body = (await readBody(event).catch(() => ({}))) as { login?: string; password?: string; useSaved?: boolean }

  let login = typeof body.login === 'string' ? body.login.trim() : ''
  let password = typeof body.password === 'string' ? body.password.trim() : ''

  if (!password || body.useSaved === true) {
    const stored = await getDataForSeoCredentials(pb)
    if (stored) {
      if (!login) login = stored.login
      if (!password) password = stored.password
    }
  }

  const pair = normalizeDataForSeoCredentialPair(login, password)
  if (!pair) {
    throw createError({ statusCode: 400, message: 'Enter API login and API code, or save credentials first.' })
  }

  const result = await verifyDataForSeoCredentials(pair)
  if (!result.ok) {
    throw createError({ statusCode: 502, message: result.message })
  }

  return {
    ok: true,
    message: result.message,
    balanceUsd: result.balanceUsd,
    apiLogin: result.apiLogin,
  }
})