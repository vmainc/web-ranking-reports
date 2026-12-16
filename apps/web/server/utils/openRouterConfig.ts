import type PocketBase from 'pocketbase'

export const OPENROUTER_SETTINGS_KEY = 'openrouter_api'

/** PocketBase `app_settings` value for OpenRouter routing. */
export type OpenRouterAppSettings = {
  api_key: string
  /** When true, prefer OpenRouter over direct Anthropic when both are configured. */
  enabled: boolean
  default_model: string
  models: Partial<Record<LlmFeature, string>>
}

export type LlmFeature =
  | 'general'
  | 'site_audit'
  | 'email_marketing'
  | 'proposals'
  | 'content'
  | 'seo_research'

export const LLM_FEATURE_LABELS: Record<LlmFeature, string> = {
  general: 'Default / fallback',
  site_audit: 'Site audit (technical SEO)',
  email_marketing: 'Email campaign AI',
  proposals: 'Proposal assist',
  content: 'Content ideas & articles',
  seo_research: 'Site research & competitors',
}

export const OPENROUTER_DEFAULT_MODEL = 'anthropic/claude-haiku-4.5'

export function normalizeOpenRouterSettings(raw: unknown): OpenRouterAppSettings | null {
  if (!raw || typeof raw !== 'object') return null
  const v = raw as Record<string, unknown>
  const api_key = typeof v.api_key === 'string' ? v.api_key.trim() : ''
  const enabled = v.enabled === true
  const default_model =
    typeof v.default_model === 'string' && v.default_model.trim()
      ? v.default_model.trim()
      : OPENROUTER_DEFAULT_MODEL
  const models: Partial<Record<LlmFeature, string>> = {}
  const m = v.models
  if (m && typeof m === 'object') {
    for (const key of Object.keys(LLM_FEATURE_LABELS) as LlmFeature[]) {
      const val = (m as Record<string, unknown>)[key]
      if (typeof val === 'string' && val.trim()) models[key] = val.trim()
    }
  }
  if (!api_key) return null
  return { api_key, enabled, default_model, models }
}

export async function getOpenRouterConfig(pb: PocketBase): Promise<OpenRouterAppSettings | null> {
  const envKey = (process.env.OPENROUTER_API_KEY || process.env.NUXT_OPENROUTER_API_KEY || '').trim()
  const envEnabled = process.env.OPENROUTER_ENABLED === 'true'
  const envDefault = (process.env.OPENROUTER_DEFAULT_MODEL || '').trim()

  try {
    const row = await pb
      .collection('app_settings')
      .getFirstListItem<{ value: unknown }>(`key="${OPENROUTER_SETTINGS_KEY}"`)
    const fromDb = normalizeOpenRouterSettings(row?.value)
    if (fromDb) return fromDb
  } catch {
    // no row
  }

  if (envKey) {
    return {
      api_key: envKey,
      enabled: envEnabled || true,
      default_model: envDefault || OPENROUTER_DEFAULT_MODEL,
      models: {},
    }
  }
  return null
}

export function modelForFeature(settings: OpenRouterAppSettings, feature: LlmFeature): string {
  return settings.models[feature]?.trim() || settings.default_model
}