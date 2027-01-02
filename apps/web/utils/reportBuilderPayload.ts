import type { Report } from '~/types'
import type {
  ReportBuilderModel,
  ReportCoverSettings,
  ReportModule,
  ReportModuleType,
  ReportPage,
  ReportDateRangeSettings,
  GoogleAdsKpiKey,
} from '~/types/reportBuilder'
import { GOOGLE_ADS_KPI_KEYS, REPORT_BUILDER_PAYLOAD_KEY } from '~/types/reportBuilder'
import { coerceReportDateRangePreset } from '~/utils/dateRange'
import { REPORT_SECTION_IDS, type ReportSectionId } from '~/utils/reportLayoutPresets'
import type { ModuleLayoutWidth } from '~/types/reportBuilder'
import {
  emptyBuilderModel,
  defaultSettingsForType,
  newModuleId,
  newReportPageId,
  normalizeModuleOrders,
  normalizePageOrders,
  createModule,
  createDefaultDocumentPages,
  DEFAULT_REPORT_DATE_RANGE,
} from '~/utils/reportBuilderFactory'
import { mergeDeliveryEmailSettings } from '~/utils/reportDeliveryEmail'
import type { ReportDeliveryEmailSettings } from '~/types/reportBuilder'

function modulesFromLegacyReportSections(sections: unknown): ReportModule[] {
  if (!Array.isArray(sections)) return []
  const known = new Set(REPORT_SECTION_IDS as readonly string[])
  const rows = sections
    .filter((row): row is Record<string, unknown> => !!row && typeof row === 'object' && !Array.isArray(row))
    .filter((row) => typeof row.id === 'string' && known.has(row.id))
    .filter((row) => row.enabled !== false)
    .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0))
  return normalizeModuleOrders(
    rows.map((row, idx) =>
      createModule('full_report_section', idx, { sectionId: row.id as ReportSectionId }),
    ),
  )
}

/**
 * Legacy full-report templates stored as `payload_json.sections` were flat.
 * In the page-based builder we place each classic section on its own page
 * so modules don't get crammed into one sheet.
 */
function pagesFromLegacyReportSections(sections: unknown): ReportPage[] {
  const frontMatter = createDefaultDocumentPages('').slice(0, 2)
  const modules = modulesFromLegacyReportSections(sections)
  if (!modules.length) {
    return createDefaultDocumentPages('')
  }
  const bodyPages: ReportPage[] = modules.map((m, idx) => ({
    id: newReportPageId(),
    title: m.title?.trim() || `Section ${idx + 1}`,
    order: idx + frontMatter.length,
    modules: normalizeModuleOrders([{ ...m, order: 0 }]),
  }))
  return normalizePageOrders([...frontMatter, ...bodyPages])
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function sanitizeStringArray(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined
  const out = raw.filter((v): v is string => typeof v === 'string' && v.trim().length > 0).map((v) => v.trim())
  return out.length ? out : undefined
}

function coerceType(t: unknown): ReportModuleType | null {
  const allowed: ReportModuleType[] = [
    'report_cover',
    'table_of_contents',
    'traffic_overview',
    'keyword_rankings',
    'conversions_summary',
    'google_ads_clicks',
    'local_services_ads',
    'meta_ads',
    'facebook_social',
    'facebook_posts',
    'youtube',
    'backlinks',
    'ai_visibility',
    'ai_insights',
    'notes',
    'image_branding',
    'full_report_section',
  ]
  return typeof t === 'string' && (allowed as string[]).includes(t) ? (t as ReportModuleType) : null
}

function coerceSectionId(v: unknown): ReportSectionId {
  if (typeof v === 'string' && (REPORT_SECTION_IDS as readonly string[]).includes(v)) {
    return v as ReportSectionId
  }
  return 'performance-summary'
}

function reviveModule(raw: unknown, fallbackOrder: number): ReportModule | null {
  if (!isRecord(raw)) return null
  const type = coerceType(raw.type)
  if (!type) return null
  const id = typeof raw.id === 'string' && raw.id ? raw.id : newModuleId()
  const title = typeof raw.title === 'string' ? raw.title : 'Module'
  const order = typeof raw.order === 'number' && Number.isFinite(raw.order) ? raw.order : fallbackOrder
  const settingsRaw = raw.settings
  const defaults = defaultSettingsForType(type)
  let settings: ReportModule['settings'] =
    isRecord(settingsRaw) && Object.keys(settingsRaw).length
      ? ({ ...defaults, ...settingsRaw } as ReportModule['settings'])
      : defaults
  if (type === 'full_report_section') {
    const merged = { ...defaults, ...(isRecord(settingsRaw) ? settingsRaw : {}) } as Record<string, unknown>
    const kpRaw = merged.googleAdsKpis
    let googleAdsKpis: Partial<Record<GoogleAdsKpiKey, boolean>> | undefined
    if (isRecord(kpRaw)) {
      const out: Partial<Record<GoogleAdsKpiKey, boolean>> = {}
      for (const k of GOOGLE_ADS_KPI_KEYS) {
        if (typeof kpRaw[k] === 'boolean') out[k] = kpRaw[k] as boolean
      }
      if (Object.keys(out).length) googleAdsKpis = out
    }
    settings = {
      sectionId: coerceSectionId(merged.sectionId),
      rangePreset: coerceReportDateRangePreset(merged.rangePreset, (defaults as { rangePreset: string }).rangePreset as import('~/utils/dateRange').DateRangePreset),
      compareToPrevious: typeof merged.compareToPrevious === 'boolean' ? merged.compareToPrevious : true,
      rankKeywordIncludeIds: sanitizeStringArray(merged.rankKeywordIncludeIds),
      rankKeywordExcludeIds: sanitizeStringArray(merged.rankKeywordExcludeIds),
      ...(googleAdsKpis ? { googleAdsKpis } : {}),
    } as ReportModule['settings']
  }
  if (type === 'backlinks') {
    const merged = { ...defaults, ...(isRecord(settingsRaw) ? settingsRaw : {}) } as Record<string, unknown>
    const d = defaults as { autoRefresh: boolean; maxAgeDays: number }
    const maxAge = Number(merged.maxAgeDays)
    settings = {
      autoRefresh: typeof merged.autoRefresh === 'boolean' ? merged.autoRefresh : d.autoRefresh,
      maxAgeDays: Number.isFinite(maxAge) && maxAge > 0 ? Math.min(365, Math.round(maxAge)) : d.maxAgeDays,
    } as ReportModule['settings']
  }
  if (type === 'ai_visibility') {
    const merged = { ...defaults, ...(isRecord(settingsRaw) ? settingsRaw : {}) } as Record<string, unknown>
    const d = defaults as { autoRefresh: boolean; maxAgeDays: number; maxKeywords: number }
    const maxAge = Number(merged.maxAgeDays)
    const maxKeywords = Number(merged.maxKeywords)
    settings = {
      // Reports never auto-fetch paid DataForSEO data, even if an older layout saved autoRefresh: true.
      autoRefresh: false,
      maxAgeDays: Number.isFinite(maxAge) && maxAge > 0 ? Math.min(365, Math.round(maxAge)) : d.maxAgeDays,
      maxKeywords: Number.isFinite(maxKeywords) && maxKeywords >= 0 ? Math.min(5, Math.round(maxKeywords)) : d.maxKeywords,
    } as ReportModule['settings']
  }
  if (type === 'google_ads_clicks' || type === 'local_services_ads' || type === 'meta_ads' || type === 'facebook_social' || type === 'facebook_posts' || type === 'youtube') {
    const merged = { ...defaults, ...(isRecord(settingsRaw) ? settingsRaw : {}) } as Record<string, unknown>
    const d = defaults as { rangePreset: string; compareToPrevious: boolean; maxPosts?: number }
    const maxPosts = Number(merged.maxPosts)
    settings = {
      rangePreset: coerceReportDateRangePreset(merged.rangePreset, d.rangePreset as import('~/utils/dateRange').DateRangePreset),
      compareToPrevious: typeof merged.compareToPrevious === 'boolean' ? merged.compareToPrevious : d.compareToPrevious,
      ...(type === 'facebook_posts'
        ? { maxPosts: Number.isFinite(maxPosts) && maxPosts > 0 ? Math.min(25, Math.round(maxPosts)) : 8 }
        : {}),
    } as ReportModule['settings']
  }
  if (type === 'report_cover') {
    const merged = { ...defaults, ...(isRecord(settingsRaw) ? settingsRaw : {}) } as Record<string, unknown>
    const d = defaults as ReportCoverSettings
    settings = {
      tagline: typeof merged.tagline === 'string' ? merged.tagline : d.tagline,
      showLogo: typeof merged.showLogo === 'boolean' ? merged.showLogo : true,
      logoOverrideUrl: typeof merged.logoOverrideUrl === 'string' ? merged.logoOverrideUrl : (d.logoOverrideUrl ?? ''),
    } as ReportModule['settings']
  }
  if (type === 'table_of_contents') {
    const merged = { ...defaults, ...(isRecord(settingsRaw) ? settingsRaw : {}) } as Record<string, unknown>
    settings = {
      showPageLabels: typeof merged.showPageLabels === 'boolean' ? merged.showPageLabels : true,
    } as ReportModule['settings']
  }

  const lw = (raw as { layoutWidth?: unknown }).layoutWidth
  const layoutWidth =
    lw === 'full' || lw === 'half' || lw === 'third' ? (lw as ModuleLayoutWidth) : undefined
  const pageBreakBefore =
    typeof (raw as { pageBreakBefore?: unknown }).pageBreakBefore === 'boolean'
      ? (raw as { pageBreakBefore: boolean }).pageBreakBefore
      : undefined

  return { id, type, title, order, layoutWidth, pageBreakBefore, settings } as ReportModule
}

function revivePage(raw: unknown, fallbackOrder: number): ReportPage | null {
  if (!isRecord(raw)) return null
  const id = typeof raw.id === 'string' && raw.id ? raw.id : newReportPageId()
  const title = typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim() : 'Page'
  const order = typeof raw.order === 'number' && Number.isFinite(raw.order) ? raw.order : fallbackOrder
  let modules: ReportModule[] = []
  if (Array.isArray(raw.modules)) {
    modules = raw.modules
      .map((row, i) => reviveModule(row, i))
      .filter((m): m is ReportModule => m !== null)
    modules = normalizeModuleOrders(modules)
  }
  return { id, title, order, modules }
}

function reviveTheme(raw: unknown): ReportBuilderModel['theme'] {
  const base = emptyBuilderModel('', '').theme
  if (!isRecord(raw)) return base
  return {
    primaryColor: typeof raw.primaryColor === 'string' ? raw.primaryColor : base.primaryColor,
    logoUrl: typeof raw.logoUrl === 'string' ? raw.logoUrl : base.logoUrl,
    showCoverHeader: typeof raw.showCoverHeader === 'boolean' ? raw.showCoverHeader : base.showCoverHeader,
  }
}

function reviveDeliveryEmail(raw: unknown): ReportDeliveryEmailSettings {
  return mergeDeliveryEmailSettings(isRecord(raw) ? (raw as Partial<ReportDeliveryEmailSettings>) : null)
}

function inferDateRangeFromPages(pages: ReportPage[]): ReportDateRangeSettings {
  for (const page of pages) {
    for (const m of page.modules) {
      if (m.type === 'full_report_section') {
        return {
          rangePreset: coerceReportDateRangePreset(m.settings.rangePreset),
          compareToPrevious: m.settings.compareToPrevious,
        }
      }
      if (m.type === 'google_ads_clicks' || m.type === 'local_services_ads' || m.type === 'meta_ads' || m.type === 'facebook_social' || m.type === 'facebook_posts' || m.type === 'youtube') {
        return {
          rangePreset: coerceReportDateRangePreset(m.settings.rangePreset),
          compareToPrevious: m.settings.compareToPrevious,
        }
      }
      if (m.type === 'traffic_overview') {
        return {
          rangePreset: coerceReportDateRangePreset(m.settings.dateRange),
          compareToPrevious: m.settings.comparisonEnabled,
        }
      }
      if (m.type === 'conversions_summary') {
        return {
          rangePreset: coerceReportDateRangePreset(m.settings.dateRange),
          compareToPrevious: m.settings.comparisonEnabled,
        }
      }
    }
  }
  return { ...DEFAULT_REPORT_DATE_RANGE }
}

function reviveDateRange(raw: unknown, pages: ReportPage[]): ReportDateRangeSettings {
  if (isRecord(raw)) {
    return {
      rangePreset: coerceReportDateRangePreset(raw.rangePreset),
      compareToPrevious: typeof raw.compareToPrevious === 'boolean' ? raw.compareToPrevious : true,
    }
  }
  return inferDateRangeFromPages(pages)
}

/** Keep persisted module settings aligned with the report-wide date range. */
export function syncModulesToReportDateRange(
  pages: ReportPage[],
  dateRange: ReportDateRangeSettings,
): ReportPage[] {
  return pages.map((page) => ({
    ...page,
    modules: page.modules.map((m) => {
      if (m.type === 'full_report_section') {
        return {
          ...m,
          settings: {
            ...m.settings,
            rangePreset: dateRange.rangePreset,
            compareToPrevious: dateRange.compareToPrevious,
          },
        }
      }
      if (m.type === 'google_ads_clicks' || m.type === 'local_services_ads' || m.type === 'meta_ads' || m.type === 'facebook_social' || m.type === 'facebook_posts' || m.type === 'youtube') {
        return {
          ...m,
          settings: {
            ...m.settings,
            rangePreset: dateRange.rangePreset,
            compareToPrevious: dateRange.compareToPrevious,
          },
        }
      }
      if (m.type === 'traffic_overview') {
        return {
          ...m,
          settings: {
            ...m.settings,
            dateRange: dateRange.rangePreset,
            comparisonEnabled: dateRange.compareToPrevious,
          },
        }
      }
      if (m.type === 'conversions_summary') {
        return {
          ...m,
          settings: {
            ...m.settings,
            dateRange: dateRange.rangePreset,
            comparisonEnabled: dateRange.compareToPrevious,
          },
        }
      }
      return m
    }),
  }))
}

function serializeModule(m: ReportModule): Record<string, unknown> {
  return {
    id: m.id,
    type: m.type,
    title: m.title,
    order: m.order,
    layoutWidth: m.layoutWidth,
    pageBreakBefore: m.pageBreakBefore === true ? true : undefined,
    settings: m.settings,
  }
}

/**
 * Hydrates a persisted `payload_json.reportBuilder` blob (or returns a fresh model).
 */
export function hydrateReportBuilder(report: Report & { payload_json?: Record<string, unknown> }): ReportBuilderModel {
  const nameFromPayload =
    typeof report.payload_json?.name === 'string' ? (report.payload_json.name as string).trim() : ''
  const titleFallback = nameFromPayload || `Report ${report.id.slice(0, 8)}`

  const raw = report.payload_json?.[REPORT_BUILDER_PAYLOAD_KEY]
  if (!isRecord(raw)) {
    const legacy = (report.payload_json as { sections?: unknown } | undefined)?.sections
    if (Array.isArray(legacy) && legacy.length > 0) {
      return {
        id: report.id,
        title: titleFallback,
        subtitle: undefined,
        internalNotes: undefined,
        theme: emptyBuilderModel(report.id, '').theme,
        deliveryEmail: mergeDeliveryEmailSettings(null),
        dateRange: { ...DEFAULT_REPORT_DATE_RANGE },
        pages: pagesFromLegacyReportSections(legacy),
      }
    }
    return emptyBuilderModel(report.id, titleFallback)
  }

  const title = typeof raw.title === 'string' && raw.title.trim() ? raw.title : titleFallback
  const subtitle = typeof raw.subtitle === 'string' ? raw.subtitle : undefined
  const internalNotes = typeof raw.internalNotes === 'string' ? raw.internalNotes : undefined
  const theme = reviveTheme(raw.theme)
  const deliveryEmail = reviveDeliveryEmail(raw.deliveryEmail)

  let pages: ReportPage[] = []
  if (Array.isArray(raw.pages) && raw.pages.length > 0) {
    pages = raw.pages
      .map((row, i) => revivePage(row, i))
      .filter((p): p is ReportPage => p !== null)
    pages = normalizePageOrders(pages)
  }
  if (pages.length === 0 && Array.isArray(raw.modules) && raw.modules.length > 0) {
    const modules = raw.modules
      .map((row, i) => reviveModule(row, i))
      .filter((m): m is ReportModule => m !== null)
    const normalized = normalizeModuleOrders(modules)
    const frontMatter = createDefaultDocumentPages('').slice(0, 2)
    const bodyPages = normalized.map((m, idx) => ({
      id: newReportPageId(),
      title: m.title?.trim() || `Section ${idx + 1}`,
      order: idx + frontMatter.length,
      modules: normalizeModuleOrders([{ ...m, order: 0 }]),
    }))
    pages = normalizePageOrders([...frontMatter, ...bodyPages])
  }
  if (pages.length === 0) {
    pages = createDefaultDocumentPages(title)
  }

  const dateRange = reviveDateRange(raw.dateRange, pages)
  pages = syncModulesToReportDateRange(pages, dateRange)

  pages = pages
    .map((p) => ({
      ...p,
      modules: p.modules.filter((m) => (m.type as string) !== 'cloudflare'),
    }))
    .filter((p) => p.modules.length > 0)
  if (pages.length === 0) {
    pages = createDefaultDocumentPages(title)
  }

  return {
    id: report.id,
    title,
    subtitle,
    internalNotes,
    theme,
    deliveryEmail,
    dateRange,
    pages,
  }
}

/**
 * True when payload has builder pages/modules or legacy enabled sections suitable for scheduled PDFs.
 */
export function reportHasSchedulableLayout(payload: unknown): boolean {
  if (!isRecord(payload)) return false
  const rb = payload[REPORT_BUILDER_PAYLOAD_KEY]
  if (isRecord(rb)) {
    const pages = rb.pages
    if (Array.isArray(pages) && pages.length > 0) {
      return pages.some(
        (page) => isRecord(page) && Array.isArray(page.modules) && page.modules.length > 0,
      )
    }
    const modules = rb.modules
    if (Array.isArray(modules) && modules.length > 0) return true
  }
  const sections = payload.sections
  if (Array.isArray(sections)) {
    return sections.some((s) => isRecord(s) && s.enabled !== false)
  }
  return false
}

/**
 * Serializes builder state for PATCH `payload_json` merge (caller merges with existing payload).
 */
export function serializeReportBuilder(model: ReportBuilderModel): Record<string, unknown> {
  return {
    [REPORT_BUILDER_PAYLOAD_KEY]: {
      title: model.title,
      subtitle: model.subtitle ?? '',
      internalNotes: model.internalNotes ?? '',
      theme: model.theme,
      deliveryEmail: model.deliveryEmail,
      dateRange: model.dateRange,
      pages: model.pages.map((p) => ({
        id: p.id,
        title: p.title,
        order: p.order,
        modules: p.modules.map((m) => serializeModule(m)),
      })),
    },
    /** Keep list + PDF naming in sync with builder title. */
    name: model.title,
  }
}
