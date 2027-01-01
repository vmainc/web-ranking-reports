/**
 * Report builder / preview CSS variables — Agency → Report branding colors,
 * optionally overlaid with Site settings → Report brand colors.
 */
import {
  DEFAULT_REPORT_BRAND_COLORS,
  reportBrandCssVars,
  type ReportBrandColors,
} from '~/utils/reportBrandColors'

export type AgencyReportColors = ReportBrandColors

const FALLBACK: AgencyReportColors = { ...DEFAULT_REPORT_BRAND_COLORS }

export function useAgencyReportBranding() {
  const colors = ref<AgencyReportColors | null>(null)

  async function load(opts?: { headers?: Record<string, string>; siteId?: string | null }) {
    try {
      const siteId = opts?.siteId?.trim() || ''
      const url = siteId
        ? `/api/agency/branding?siteId=${encodeURIComponent(siteId)}`
        : '/api/agency/branding'
      const res = await $fetch<{
        colors?: { primary?: string; accent?: string; text?: string; surface?: string }
      }>(url, opts?.headers ? { headers: opts.headers } : undefined)
      const c = res?.colors
      colors.value = {
        primary: (c?.primary || FALLBACK.primary).trim(),
        accent: (c?.accent || FALLBACK.accent).trim(),
        text: (c?.text || FALLBACK.text).trim(),
        surface: (c?.surface || FALLBACK.surface).trim(),
      }
    } catch {
      colors.value = { ...FALLBACK }
    }
  }

  const cssVars = computed(() => reportBrandCssVars(colors.value ?? FALLBACK))

  return { colors, load, cssVars }
}
