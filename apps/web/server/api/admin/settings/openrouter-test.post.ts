import { requireAdminSettingsAccess } from '~/server/utils/adminSettingsGuard'
import { resolveLlmRoute, llmTextCompletion } from '~/server/utils/llmTextCompletion'

export default defineEventHandler(async (event) => {
  if (getMethod(event) !== 'POST') throw createError({ statusCode: 405, message: 'Method Not Allowed' })
  const { pb } = await requireAdminSettingsAccess(event)

  const body = (await readBody(event).catch(() => ({}))) as { feature?: string }
  const featureRaw = typeof body.feature === 'string' ? body.feature.trim() : 'general'
  const feature =
    featureRaw === 'site_audit' ||
    featureRaw === 'email_marketing' ||
    featureRaw === 'proposals' ||
    featureRaw === 'content' ||
    featureRaw === 'seo_research'
      ? featureRaw
      : 'general'

  const route = await resolveLlmRoute(pb, feature)
  if (!route) {
    throw createError({
      statusCode: 503,
      message: 'No AI route available. Enable OpenRouter with a key, or configure Claude.',
    })
  }

  const text = await llmTextCompletion(pb, feature, {
    max_tokens: 64,
    temperature: 0,
    system: 'Reply with one short sentence only.',
    user: 'Say exactly: OpenRouter routing is working.',
  })

  return {
    ok: true,
    provider: route.provider,
    model: route.model,
    feature,
    sample: text.slice(0, 200),
  }
})