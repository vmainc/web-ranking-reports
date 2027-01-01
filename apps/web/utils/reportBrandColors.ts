/** Shared report color resolution: site overrides fall back to agency branding. */

export type ReportBrandColors = {
  primary: string
  accent: string
  text: string
  surface: string
}

export type SiteReportBranding = {
  primary?: string
  accent?: string
  text?: string
}

export const DEFAULT_REPORT_BRAND_COLORS: ReportBrandColors = {
  primary: '#2563EB',
  accent: '#1D4ED8',
  text: '#0F172A',
  surface: '#FFFFFF',
}

export function normalizeReportHex(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const v = value.trim()
  if (!/^#?[0-9a-fA-F]{6}$/.test(v)) return null
  return `#${v.replace('#', '').toUpperCase()}`
}

export function parseSiteReportBranding(raw: unknown): SiteReportBranding {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const o = raw as Record<string, unknown>
  const out: SiteReportBranding = {}
  const primary = normalizeReportHex(o.primary)
  const accent = normalizeReportHex(o.accent)
  const text = normalizeReportHex(o.text)
  if (primary) out.primary = primary
  if (accent) out.accent = accent
  if (text) out.text = text
  return out
}

export function siteReportBrandingIsEmpty(value: SiteReportBranding | null | undefined): boolean {
  if (!value) return true
  return !value.primary && !value.accent && !value.text
}

export function resolveReportBrandColors(
  agency: Partial<ReportBrandColors> | null | undefined,
  site?: unknown,
): ReportBrandColors {
  const base: ReportBrandColors = {
    primary: normalizeReportHex(agency?.primary) || DEFAULT_REPORT_BRAND_COLORS.primary,
    accent: normalizeReportHex(agency?.accent) || DEFAULT_REPORT_BRAND_COLORS.accent,
    text: normalizeReportHex(agency?.text) || DEFAULT_REPORT_BRAND_COLORS.text,
    surface: normalizeReportHex(agency?.surface) || DEFAULT_REPORT_BRAND_COLORS.surface,
  }
  const overlay = parseSiteReportBranding(site)
  return {
    primary: overlay.primary || base.primary,
    accent: overlay.accent || base.accent,
    text: overlay.text || base.text,
    surface: base.surface,
  }
}

export function reportBrandCssVars(colors: ReportBrandColors): Record<string, string> {
  return {
    '--report-primary': colors.primary,
    '--report-accent': colors.accent,
    '--report-text': colors.text,
    '--report-surface': colors.surface,
  }
}
