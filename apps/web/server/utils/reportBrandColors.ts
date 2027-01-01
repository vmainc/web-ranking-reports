import type PocketBase from 'pocketbase'
import {
  BRANDING_KEY,
  DEFAULT_BRANDING,
  brandingKeyForOwner,
  normalizeHex,
} from '~/server/utils/branding'
import { extractPocketBaseRelationId } from '~/server/utils/workspace'
import {
  parseSiteReportBranding,
  resolveReportBrandColors,
  siteReportBrandingIsEmpty,
  type ReportBrandColors,
  type SiteReportBranding,
} from '~/utils/reportBrandColors'

export const SITE_REPORT_BRANDING_MIGRATION = '1799000000_sites_report_branding.js'

type AgencyBrandingRow = {
  primary?: string
  accent?: string
  text?: string
  surface?: string
}

export async function loadAgencyBrandColors(
  pb: PocketBase,
  ownerId?: string,
): Promise<ReportBrandColors> {
  const key = ownerId ? brandingKeyForOwner(ownerId) : BRANDING_KEY
  try {
    const row = await pb.collection('app_settings').getFirstListItem<{ value?: AgencyBrandingRow }>(
      `key="${key}"`,
    )
    const value = row?.value ?? {}
    return {
      primary: normalizeHex(value.primary) || DEFAULT_BRANDING.primary,
      accent: normalizeHex(value.accent) || DEFAULT_BRANDING.accent,
      text: normalizeHex(value.text) || DEFAULT_BRANDING.text,
      surface: normalizeHex(value.surface) || DEFAULT_BRANDING.surface,
    }
  } catch {
    return { ...DEFAULT_BRANDING }
  }
}

export async function loadSiteReportBranding(
  pb: PocketBase,
  siteId: string,
): Promise<{ ownerId: string; branding: SiteReportBranding }> {
  try {
    const site = await pb.collection('sites').getOne<{ user?: unknown; report_branding?: unknown }>(siteId, {
      fields: 'user,report_branding',
    })
    return {
      ownerId: extractPocketBaseRelationId(site.user),
      branding: parseSiteReportBranding(site.report_branding),
    }
  } catch {
    // Field may be missing until the migration is applied; treat as no site override.
    try {
      const site = await pb.collection('sites').getOne<{ user?: unknown }>(siteId, { fields: 'user' })
      return { ownerId: extractPocketBaseRelationId(site.user), branding: {} }
    } catch {
      return { ownerId: '', branding: {} }
    }
  }
}

export async function loadResolvedReportBrandColors(
  pb: PocketBase,
  opts: { ownerId?: string; siteId?: string },
): Promise<{
  colors: ReportBrandColors
  agency: ReportBrandColors
  site: SiteReportBranding
  ownerId: string
}> {
  let ownerId = opts.ownerId || ''
  let siteBranding: SiteReportBranding = {}
  if (opts.siteId) {
    const loaded = await loadSiteReportBranding(pb, opts.siteId)
    if (loaded.ownerId) ownerId = loaded.ownerId
    siteBranding = loaded.branding
  }
  const agency = await loadAgencyBrandColors(pb, ownerId || undefined)
  return {
    colors: resolveReportBrandColors(agency, siteBranding),
    agency,
    site: siteBranding,
    ownerId,
  }
}

export async function saveSiteReportBranding(
  pb: PocketBase,
  siteId: string,
  branding: SiteReportBranding,
): Promise<SiteReportBranding> {
  const next = siteReportBrandingIsEmpty(branding) ? null : branding
  try {
    await pb.collection('sites').update(siteId, { report_branding: next })
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e ?? '')
    throw createError({
      statusCode: 503,
      message:
        `Could not save site report colors. Apply PocketBase migration ${SITE_REPORT_BRANDING_MIGRATION} ` +
        `(./infra/run-pb-migration.sh ${SITE_REPORT_BRANDING_MIGRATION}) and retry. ${msg}`.trim(),
    })
  }
  return parseSiteReportBranding(next)
}
