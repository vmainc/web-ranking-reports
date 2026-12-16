import {
  OPENROUTER_DEFAULT_MODEL,
  OPENROUTER_SETTINGS_KEY,
  type LlmFeature,
  LLM_FEATURE_LABELS,
} from '~/server/utils/openRouterConfig'
import { requireAdminSettingsAccess } from '~/server/utils/adminSettingsGuard'

const FEATURE_KEYS = Object.keys(LLM_FEATURE_LABELS) as LlmFeature[]

export default defineEventHandler(async (event) => {
  if (getMethod(event) !== 'POST') throw createError({ statusCode: 405, message: 'Method Not Allowed' })
  const { pb } = await requireAdminSettingsAccess(event)

  const body = (await readBody(event).catch(() => ({}))) as {
    api_key?: string
    enabled?: boolean
    default_model?: string
    models?: Record<string, string>
  }

  const api_key = typeof body.api_key === 'string' ? body.api_key.trim() : ''
  let finalKey = api_key
  try {
    const existing = await pb.collection('app_settings').getFirstListItem<{ value: { api_key?: string } }>(
      `key="${OPENROUTER_SETTINGS_KEY}"`,
    )
    if (!finalKey) finalKey = (existing?.value?.api_key ?? '').trim()
  } catch {
    if (!finalKey) finalKey = ''
  }

  const models: Partial<Record<LlmFeature, string>> = {}
  if (body.models && typeof body.models === 'object') {
    for (const key of FEATURE_KEYS) {
      const val = body.models[key]
      if (typeof val === 'string' && val.trim()) models[key] = val.trim()
    }
  }

  if (body.enabled === true && !finalKey) {
    throw createError({ statusCode: 400, message: 'OpenRouter API key is required when routing is enabled.' })
  }

  const value = {
    api_key: finalKey,
    enabled: body.enabled === true,
    default_model:
      typeof body.default_model === 'string' && body.default_model.trim()
        ? body.default_model.trim()
        : OPENROUTER_DEFAULT_MODEL,
    models,
  }

  try {
    const list = await pb.collection('app_settings').getFullList<{ id: string }>({
      filter: `key="${OPENROUTER_SETTINGS_KEY}"`,
    })
    if (list.length > 0) {
      await pb.collection('app_settings').update(list[0].id, { value })
    } else {
      await pb.collection('app_settings').create({ key: OPENROUTER_SETTINGS_KEY, value })
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    throw createError({ statusCode: 500, message: msg })
  }

  return { ok: true }
})