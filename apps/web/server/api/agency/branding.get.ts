import { getAdminPb, adminAuth, getUserIdFromRequest } from '~/server/utils/pbServer'
import { BRANDING_KEY, DEFAULT_BRANDING, normalizeHex, brandingKeyForOwner } from '~/server/utils/branding'
import { resolveTimeZoneFromAddress, isValidIanaTimeZone } from '~/server/utils/timezoneByAddress'
import { getWorkspaceContext, assertSiteAccess } from '~/server/utils/workspace'
import { userCanUseAgencyWhiteLabel } from '~/server/services/subscriptions'
import { loadResolvedReportBrandColors } from '~/server/utils/reportBrandColors'

interface BrandingColors {
  primary: string
  accent: string
  text: string
  surface: string
  name?: string
  address?: string
  phone?: string
  timezone?: string
}

export default defineEventHandler(async (event) => {
  const pb = getAdminPb()
  await adminAuth(pb)
  let ownerId = ''

  let hasCustomLogo = false
  let userId: string | null = null
  try {
    userId = await getUserIdFromRequest(event).catch(() => null)
    if (userId) {
      const ctx = await getWorkspaceContext(pb, userId).catch(() => null)
      ownerId = ctx?.ownerId || userId
      if (await userCanUseAgencyWhiteLabel(pb, userId)) {
        const agencyRows = await pb.collection('agency').getFullList<{ logo?: string | string[] }>({ limit: 1 }).catch(() => [])
        const logo = agencyRows[0]?.logo
        if (typeof logo === 'string' && logo.trim()) hasCustomLogo = true
        if (Array.isArray(logo) && logo.length > 0 && String(logo[0] || '').trim()) hasCustomLogo = true
      }
    }
  } catch {
    hasCustomLogo = false
  }

  const query = getQuery(event)
  const siteId = typeof query.siteId === 'string' ? query.siteId.trim() : ''
  if (siteId && userId) {
    await assertSiteAccess(pb, siteId, userId, false, { skipBillingCheck: true })
  }

  try {
    const key = ownerId ? brandingKeyForOwner(ownerId) : BRANDING_KEY
    const row = await pb.collection('app_settings').getFirstListItem<{ value?: Partial<BrandingColors> }>(`key="${key}"`)
    const value = row?.value ?? {}
    const address = typeof value.address === 'string' ? value.address.trim() : ''
    const timezoneRaw = typeof value.timezone === 'string' ? value.timezone.trim() : ''
    const timezone = isValidIanaTimeZone(timezoneRaw)
      ? timezoneRaw
      : await resolveTimeZoneFromAddress(address)
    const agencyColors = {
      primary: normalizeHex(value.primary) || DEFAULT_BRANDING.primary,
      accent: normalizeHex(value.accent) || DEFAULT_BRANDING.accent,
      text: normalizeHex(value.text) || DEFAULT_BRANDING.text,
      surface: normalizeHex(value.surface) || DEFAULT_BRANDING.surface,
    }
    const resolved = siteId && userId
      ? (await loadResolvedReportBrandColors(pb, { ownerId, siteId })).colors
      : agencyColors
    return {
      name: typeof value.name === 'string' ? value.name.trim() : '',
      hasCustomLogo,
      address,
      phone: typeof value.phone === 'string' ? value.phone.trim() : '',
      timezone,
      colors: resolved,
    }
  } catch {
    const resolved = siteId && userId
      ? (await loadResolvedReportBrandColors(pb, { ownerId, siteId })).colors
      : DEFAULT_BRANDING
    return { name: '', hasCustomLogo, address: '', phone: '', timezone: 'America/Chicago', colors: resolved }
  }
})
