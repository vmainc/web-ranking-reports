import type PocketBase from 'pocketbase'
import { createError } from 'h3'
import { formatPocketBaseError, isPocketBaseMissingCollection } from '~/server/utils/pocketBaseError'

export const emailMarketingAssetsSetupHint =
  'Email image library is not set up in PocketBase. On the VPS run: ./infra/run-email-campaigns-collections.sh (includes assets) — then rebuild web.'

export type EmailMarketingAssetRow = {
  id: string
  name: string
  alt_text?: string
  file: string
  public_token: string
  source?: string
  created_by: string
  created: string
}

export function newEmailAssetPublicToken(): string {
  return `easset_${crypto.randomUUID().replace(/-/g, '')}`
}

export function emailAssetPublicPath(publicToken: string): string {
  return `/api/email-assets/public/${encodeURIComponent(publicToken)}`
}

export function emailAssetPublicUrl(appUrl: string, publicToken: string): string {
  const base = appUrl.replace(/\/+$/, '')
  return `${base}${emailAssetPublicPath(publicToken)}`
}

export function throwEmailMarketingAssetsSetupError(e: unknown): never {
  if (isPocketBaseMissingCollection(e)) {
    throw createError({ statusCode: 503, message: emailMarketingAssetsSetupHint })
  }
  const msg = formatPocketBaseError(e)
  throw createError({
    statusCode: 400,
    message: msg.length > 600 ? `${msg.slice(0, 597)}…` : msg,
  })
}

export async function getEmailMarketingAssetsCollectionId(pb: PocketBase): Promise<string> {
  const list = await pb.collections.getFullList()
  const col = list.find((c: { name?: string }) => c.name === 'email_marketing_assets') as { id: string } | undefined
  return col?.id ?? 'email_marketing_assets'
}

export function buildEmailImageHtml(publicUrl: string, altText: string): string {
  const alt = (altText || 'Image').replace(/"/g, '&quot;')
  return `<p style="margin:16px 0;text-align:center;"><img src="${publicUrl}" alt="${alt}" width="560" style="max-width:100%;height:auto;display:inline-block;border:0;" /></p>`
}