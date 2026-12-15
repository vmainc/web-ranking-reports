import { readMultipartFormData } from 'h3'
import { getAdminPb, adminAuth, getUserIdFromRequest } from '~/server/utils/pbServer'
import { createEmailMarketingAssetRecord, toEmailAssetDto } from '~/server/utils/emailMarketingAssetCreate'

const MAX_SIZE = 2 * 1024 * 1024
const ALLOWED = new Set(['image/jpeg', 'image/png', 'image/gif', 'image/webp'])

export default defineEventHandler(async (event) => {
  if (getMethod(event) !== 'POST') throw createError({ statusCode: 405, message: 'Method Not Allowed' })

  const userId = await getUserIdFromRequest(event)
  if (!userId) throw createError({ statusCode: 401, message: 'Unauthorized' })

  const parts = await readMultipartFormData(event)
  const filePart = parts?.find((p) => p.name === 'file')
  if (!filePart?.data || !filePart.filename) {
    throw createError({ statusCode: 400, message: 'Missing image file (field name: file).' })
  }

  const size = filePart.data.byteLength ?? (filePart.data as Buffer).length
  if (size > MAX_SIZE) {
    throw createError({ statusCode: 400, message: 'Image must be under 2MB for email deliverability.' })
  }

  const mime = (filePart.type || 'application/octet-stream').toLowerCase()
  if (!ALLOWED.has(mime)) {
    throw createError({ statusCode: 400, message: 'Use JPEG, PNG, GIF, or WebP.' })
  }

  const namePart = parts?.find((p) => p.name === 'name')
  const altPart = parts?.find((p) => p.name === 'alt_text')
  const name =
    (namePart?.data ? Buffer.from(namePart.data).toString('utf8') : '').trim() ||
    filePart.filename.replace(/\.[^.]+$/, '').trim() ||
    'Email image'
  const altText = altPart?.data ? Buffer.from(altPart.data).toString('utf8').trim() : name

  const pb = getAdminPb()
  await adminAuth(pb)

  const blob = new Blob([filePart.data], { type: mime })
  const row = await createEmailMarketingAssetRecord(pb, {
    userId,
    name,
    altText,
    source: 'upload',
    file: blob,
    filename: filePart.filename,
  })

  const config = useRuntimeConfig()
  const appUrl = String(config.public?.appUrl || config.appUrl || 'http://localhost:3000').replace(/\/+$/, '')

  return { asset: toEmailAssetDto(row, appUrl) }
})