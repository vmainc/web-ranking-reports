import type PocketBase from 'pocketbase'
import { getClaudeConfig, type ClaudeConfig } from '~/server/utils/claude'
import {
  getOpenRouterConfig,
  modelForFeature,
  type LlmFeature,
  type OpenRouterAppSettings,
} from '~/server/utils/openRouterConfig'

export type LlmTextCompletionParams = {
  max_tokens: number
  temperature: number
  system?: string
  user: string
}

export type LlmRoute =
  | { provider: 'openrouter'; api_key: string; model: string }
  | { provider: 'claude'; api_key: string; model: string }

export async function resolveLlmRoute(pb: PocketBase, feature: LlmFeature): Promise<LlmRoute | null> {
  const openRouter = await getOpenRouterConfig(pb)
  if (openRouter?.enabled && openRouter.api_key) {
    return {
      provider: 'openrouter',
      api_key: openRouter.api_key,
      model: modelForFeature(openRouter, feature),
    }
  }
  const claude = await getClaudeConfig(pb)
  if (claude?.api_key) {
    return { provider: 'claude', api_key: claude.api_key, model: claude.model }
  }
  return null
}

export async function isAnyLlmConfigured(pb: PocketBase): Promise<boolean> {
  return Boolean(await resolveLlmRoute(pb, 'general'))
}

async function callClaudeDirect(config: ClaudeConfig, params: LlmTextCompletionParams): Promise<string> {
  const endpoint = process.env.CLAUDE_API_URL || 'https://api.anthropic.com/v1/messages'
  const body: Record<string, unknown> = {
    model: config.model,
    max_tokens: params.max_tokens,
    temperature: params.temperature,
    messages: [{ role: 'user', content: params.user }],
  }
  if (params.system) body.system = params.system

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': config.api_key,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify(body),
  })

  if (!res.ok) {
    const text = await res.text()
    throw new Error(`Claude API error: ${res.status} ${text.slice(0, 300)}`)
  }

  const data = (await res.json()) as { content?: Array<{ type?: string; text?: string }> }
  return (data.content ?? [])
    .filter((c) => c?.type === 'text' && c?.text)
    .map((c) => c.text as string)
    .join('\n')
    .trim()
}

async function callOpenRouterChat(
  settings: Pick<OpenRouterAppSettings, 'api_key'> & { model: string },
  params: LlmTextCompletionParams,
): Promise<string> {
  const config = useRuntimeConfig()
  const appUrl = String(config.public?.appUrl || config.appUrl || 'https://webrankingreports.com').replace(
    /\/+$/,
    '',
  )

  const messages: Array<{ role: string; content: string }> = []
  if (params.system?.trim()) messages.push({ role: 'system', content: params.system.trim() })
  messages.push({ role: 'user', content: params.user })

  const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${settings.api_key}`,
      'HTTP-Referer': appUrl,
      'X-Title': 'Web Ranking Reports',
    },
    body: JSON.stringify({
      model: settings.model,
      max_tokens: params.max_tokens,
      temperature: params.temperature,
      messages,
    }),
  })

  const text = await res.text()
  if (!res.ok) {
    let detail = text.slice(0, 400)
    try {
      const j = JSON.parse(text) as { error?: { message?: string } }
      if (j.error?.message) detail = j.error.message
    } catch {
      // keep raw
    }
    throw new Error(`OpenRouter API error: ${res.status} ${detail}`)
  }

  let data: { choices?: Array<{ message?: { content?: string } }> }
  try {
    data = JSON.parse(text) as typeof data
  } catch {
    throw new Error('OpenRouter returned invalid JSON')
  }

  const content = data.choices?.[0]?.message?.content
  if (typeof content !== 'string' || !content.trim()) {
    throw new Error('OpenRouter returned an empty response')
  }
  return content.trim()
}

/** Feature-aware completion: OpenRouter when enabled in Admin, else direct Claude. */
export async function llmTextCompletion(
  pb: PocketBase,
  feature: LlmFeature,
  params: LlmTextCompletionParams,
): Promise<string> {
  const route = await resolveLlmRoute(pb, feature)
  if (!route) {
    throw createError({
      statusCode: 503,
      message:
        'No AI provider configured. Add OpenRouter or Claude under Admin → Integrations (enable OpenRouter to route different models per feature).',
    })
  }

  if (route.provider === 'openrouter') {
    return await callOpenRouterChat({ api_key: route.api_key, model: route.model }, params)
  }

  return await callClaudeDirect({ api_key: route.api_key, model: route.model }, params)
}