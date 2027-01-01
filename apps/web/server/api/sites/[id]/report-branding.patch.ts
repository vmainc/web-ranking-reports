import { readBody } from 'h3'
import { getAdminPb, adminAuth, getUserIdFromRequest } from '~/server/utils/pbServer'
import { assertSiteAccess } from '~/server/utils/workspace'
import {
  loadResolvedReportBrandColors,
  saveSiteReportBranding,
} from '~/server/utils/reportBrandColors'
import { normalizeReportHex, parseSiteReportBranding } from '~/utils/reportBrandColors'

export default defineEventHandler(async (event) => {
  if (getMethod(event) !== 'PATCH') throw createError({ statusCode: 405, message: 'Method Not Allowed' })

  const userId = await getUserIdFromRequest(event)
  if (!userId) throw createError({ statusCode: 401, message: 'Unauthorized' })

  const siteId = event.context.params?.id
  if (!siteId) throw createError({ statusCode: 400, message: 'Missing site id' })

  const body = (await readBody(event).catch(() => ({}))) as {
    primary?: unknown
    accent?: unknown
    text?: unknown
    reset?: unknown
  }

  const pb = getAdminPb()
  await adminAuth(pb)
  await assertSiteAccess(pb, siteId, userId, true)

  if (body.reset === true) {
    await saveSiteReportBranding(pb, siteId, {})
    const resolved = await loadResolvedReportBrandColors(pb, { siteId })
    return { ok: true, site: resolved.site, agency: resolved.agency, colors: resolved.colors }
  }

  const next = parseSiteReportBranding({
    primary: typeof body.primary === 'string' ? body.primary : '',
    accent: typeof body.accent === 'string' ? body.accent : '',
    text: typeof body.text === 'string' ? body.text : '',
  })

  for (const key of ['primary', 'accent', 'text'] as const) {
    const raw = body[key]
    if (raw == null) continue
    if (typeof raw !== 'string') {
      throw createError({ statusCode: 400, message: `${key} must be a hex color or empty.` })
    }
    if (raw.trim() && !normalizeReportHex(raw)) {
      throw createError({ statusCode: 400, message: `${key} must be a 6-digit hex color.` })
    }
  }

  await saveSiteReportBranding(pb, siteId, next)
  const resolved = await loadResolvedReportBrandColors(pb, { siteId })
  return { ok: true, site: resolved.site, agency: resolved.agency, colors: resolved.colors }
})
