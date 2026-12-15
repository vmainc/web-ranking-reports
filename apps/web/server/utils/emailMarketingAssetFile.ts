import type PocketBase from 'pocketbase'
import { getEmailMarketingAssetsCollectionId } from '~/server/utils/emailMarketingAssets'

export async function fetchEmailMarketingAssetFile(
  pb: PocketBase,
  recordId: string,
  filename: string,
): Promise<{ buffer: ArrayBuffer; contentType: string }> {
  const config = useRuntimeConfig()
  const internalUrl = ((config.pbUrl as string) || '').replace(/\/+$/, '')
  const publicPbUrl = ((config.public?.pocketbaseUrl as string) || internalUrl || '').replace(/\/+$/, '')
  const authHeader = { Authorization: `Bearer ${pb.authStore.token}` }
  const collectionId = await getEmailMarketingAssetsCollectionId(pb)
  const filePath = `/api/files/${collectionId}/${recordId}/${encodeURIComponent(filename)}`

  const basesToTry = internalUrl ? [internalUrl] : []
  if (publicPbUrl && publicPbUrl !== internalUrl) basesToTry.push(publicPbUrl)

  let lastError = ''
  for (const base of basesToTry) {
    try {
      const res = await fetch(`${base}${filePath}`, { headers: authHeader })
      if (!res.ok) {
        lastError = await res.text().catch(() => res.statusText)
        continue
      }
      const buffer = await res.arrayBuffer()
      if (buffer.byteLength < 50) continue
      const contentType = (res.headers.get('content-type') || 'image/jpeg').split(';')[0].trim()
      return { buffer, contentType }
    } catch (e) {
      lastError = e instanceof Error ? e.message : String(e)
    }
  }
  throw createError({ statusCode: 502, message: lastError || 'Could not load image file' })
}