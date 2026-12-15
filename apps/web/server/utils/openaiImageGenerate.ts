/** Generate a PNG via OpenAI Images API (server-only). */
export async function generateOpenAiMarketingImage(
  apiKey: string,
  prompt: string,
): Promise<{ pngBuffer: Buffer; revisedPrompt?: string }> {
  const trimmed = prompt.trim()
  if (!trimmed) throw createError({ statusCode: 400, message: 'Image prompt is required.' })

  const res = await fetch('https://api.openai.com/v1/images/generations', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: 'dall-e-3',
      prompt: trimmed.slice(0, 4000),
      n: 1,
      size: '1024x1024',
      response_format: 'b64_json',
    }),
  })

  const text = await res.text()
  if (!res.ok) {
    let detail = text.slice(0, 400)
    try {
      const j = JSON.parse(text) as { error?: { message?: string } }
      if (j.error?.message) detail = j.error.message
    } catch {
      // keep
    }
    throw createError({ statusCode: 502, message: `Image generation failed: ${detail}` })
  }

  let data: { data?: Array<{ b64_json?: string; revised_prompt?: string }> }
  try {
    data = JSON.parse(text) as typeof data
  } catch {
    throw createError({ statusCode: 502, message: 'Invalid response from image API' })
  }

  const b64 = data.data?.[0]?.b64_json
  if (!b64) {
    throw createError({ statusCode: 502, message: 'Image API returned no image data' })
  }

  const pngBuffer = Buffer.from(b64, 'base64')
  if (pngBuffer.byteLength < 100) {
    throw createError({ statusCode: 502, message: 'Image API returned empty image' })
  }

  return { pngBuffer, revisedPrompt: data.data?.[0]?.revised_prompt }
}