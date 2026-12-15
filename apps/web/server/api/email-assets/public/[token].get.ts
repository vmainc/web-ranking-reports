import { getRouterParam } from 'h3'
import { getAdminPb, adminAuth } from '~/server/utils/pbServer'
import type { EmailMarketingAssetRow } from '~/server/utils/emailMarketingAssets'
import { fetchEmailMarketingAssetFile } from '~/server/utils/emailMarketingAssetFile'

/** Public image URL for email &lt;img src&gt; (unguessable token). */
export default defineEventHandler(async (event) => {
  const token = getRouterParam(event, 'token')?.trim()
  if (!token) throw createError({ statusCode: 400, message: 'Missing token' })

  const pb = getAdminPb()
  await adminAuth(pb)

  const esc = token.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
  let row: EmailMarketingAssetRow
  try {
    row = await pb.collection('email_marketing_assets').getFirstListItem<EmailMarketingAssetRow>(
      `public_token = "${esc}"`,
    )
  } catch {
    throw createError({ statusCode: 404, message: 'Image not found' })
  }

  const filename = typeof row.file === 'string' ? row.file : ''
  if (!filename) throw createError({ statusCode: 404, message: 'Image not found' })

  const { buffer, contentType } = await fetchEmailMarketingAssetFile(pb, row.id, filename)
  setResponseHeaders(event, {
    'Content-Type': contentType,
    'Cache-Control': 'public, max-age=31536000, immutable',
  })
  return buffer
})