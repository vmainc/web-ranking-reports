import { readBody } from 'h3'
import { getAdminPb, adminAuth, getUserIdFromRequest } from '~/server/utils/pbServer'
import { createEmailMarketingAssetRecord, toEmailAssetDto } from '~/server/utils/emailMarketingAssetCreate'
import { generateOpenAiMarketingImage } from '~/server/utils/openaiImageGenerate'
import { assertRateLimit } from '~/server/utils/emailSendingRateLimit'

export default defineEventHandler(async (event) => {
  if (getMethod(event) !== 'POST') throw createError({ statusCode: 405, message: 'Method Not Allowed' })

  const userId = await getUserIdFromRequest(event)
  if (!userId) throw createError({ statusCode: 401, message: 'Unauthorized' })

  assertRateLimit({
    key: `email-asset-generate:${userId}`,
    limit: 8,
    windowMs: 60 * 60 * 1000,
    message: 'Too many AI image generations this hour. Try again later or upload an image.',
  })

  const config = useRuntimeConfig()
  const apiKey = String(config.openaiApiKey || process.env.OPENAI_API_KEY || '').trim()
  if (!apiKey) {
    throw createError({
      statusCode: 503,
      message:
        'AI image generation is not configured. Set OPENAI_API_KEY on the server, or upload images from your computer. (Gemini / other providers can be added later.)',
    })
  }

  const body = (await readBody(event).catch(() => ({}))) as { prompt?: string; name?: string; alt_text?: string }
  const prompt = (body.prompt ?? '').trim()
  if (!prompt) throw createError({ statusCode: 400, message: 'Describe the image you want.' })

  const { pngBuffer, revisedPrompt } = await generateOpenAiMarketingImage(apiKey, prompt)
  const name = (body.name ?? 'AI email image').trim().slice(0, 200) || 'AI email image'
  const altText = (body.alt_text ?? revisedPrompt ?? prompt).trim().slice(0, 500)

  const pb = getAdminPb()
  await adminAuth(pb)

  const blob = new Blob([pngBuffer], { type: 'image/png' })
  const row = await createEmailMarketingAssetRecord(pb, {
    userId,
    name,
    altText,
    source: 'generated',
    file: blob,
    filename: `email-ai-${Date.now()}.png`,
  })

  const appUrl = String(config.public?.appUrl || config.appUrl || 'http://localhost:3000').replace(/\/+$/, '')

  return { asset: toEmailAssetDto(row, appUrl) }
})