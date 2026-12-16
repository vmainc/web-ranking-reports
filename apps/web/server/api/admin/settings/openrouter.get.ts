import { OPENROUTER_SETTINGS_KEY, normalizeOpenRouterSettings } from '~/server/utils/openRouterConfig'
import { requireAdminSettingsAccess } from '~/server/utils/adminSettingsGuard'

export default defineEventHandler(async (event) => {
  const { pb } = await requireAdminSettingsAccess(event)

  try {
    const row = await pb
      .collection('app_settings')
      .getFirstListItem<{ value: unknown }>(`key="${OPENROUTER_SETTINGS_KEY}"`)
    const settings = normalizeOpenRouterSettings(row?.value)
    if (!settings) {
      return {
        api_key: '',
        enabled: false,
        default_model: '',
        models: {},
        has_stored_key: false,
      }
    }
    return {
      api_key: '',
      enabled: settings.enabled,
      default_model: settings.default_model,
      models: settings.models,
      has_stored_key: Boolean(settings.api_key),
    }
  } catch {
    return {
      api_key: '',
      enabled: false,
      default_model: '',
      models: {},
      has_stored_key: false,
    }
  }
})