import type PocketBase from 'pocketbase'
import {
  emailAssetPublicUrl,
  newEmailAssetPublicToken,
  throwEmailMarketingAssetsSetupError,
  type EmailMarketingAssetRow,
} from '~/server/utils/emailMarketingAssets'

export type CreatedEmailAssetDto = {
  id: string
  name: string
  alt_text: string
  public_token: string
  public_url: string
  source: 'upload' | 'generated'
  created: string
}

export function toEmailAssetDto(row: EmailMarketingAssetRow, appUrl: string): CreatedEmailAssetDto {
  return {
    id: row.id,
    name: row.name,
    alt_text: String(row.alt_text || '').trim(),
    public_token: row.public_token,
    public_url: emailAssetPublicUrl(appUrl, row.public_token),
    source: row.source === 'generated' ? 'generated' : 'upload',
    created: row.created,
  }
}

export async function createEmailMarketingAssetRecord(
  pb: PocketBase,
  opts: {
    userId: string
    name: string
    altText?: string
    source: 'upload' | 'generated'
    file: Blob
    filename: string
  },
): Promise<EmailMarketingAssetRow> {
  const config = useRuntimeConfig()
  const baseUrl = ((config.pbUrl as string) || '').replace(/\/+$/, '')
  if (!baseUrl) throw createError({ statusCode: 503, message: 'PocketBase URL not configured' })

  const publicToken = newEmailAssetPublicToken()
  const formData = new FormData()
  formData.append('created_by', opts.userId)
  formData.append('name', opts.name.slice(0, 200))
  formData.append('alt_text', (opts.altText || opts.name).slice(0, 500))
  formData.append('public_token', publicToken)
  formData.append('source', opts.source)
  formData.append('file', opts.file, opts.filename)

  const token = pb.authStore.token
  let res: Response
  try {
    res = await fetch(`${baseUrl}/api/collections/email_marketing_assets/records`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: formData,
    })
  } catch (e) {
    throwEmailMarketingAssetsSetupError(e)
  }

  const text = await res.text()
  if (!res.ok) {
    let parsed: unknown = text
    try {
      parsed = JSON.parse(text)
    } catch {
      // keep text
    }
    throwEmailMarketingAssetsSetupError(parsed)
  }

  try {
    return JSON.parse(text) as EmailMarketingAssetRow
  } catch {
    throw createError({ statusCode: 502, message: 'Invalid PocketBase response when saving image' })
  }
}