import { createError } from 'h3'

const SETUP_HINT =
  'Email campaigns are not set up in PocketBase. On the VPS, from apps/web run: node scripts/add-email-campaigns-collections.mjs (with POCKETBASE_URL and PB admin env). Then restart PocketBase if needed.'

export function isPbCollectionMissingError(e: unknown): boolean {
  const err = e as { status?: number; message?: string; response?: { message?: string } }
  const msg = String(err?.message || err?.response?.message || '')
  return err?.status === 404 || /requested resource wasn't found|collection.*not found/i.test(msg)
}

export function throwEmailCampaignsSetupError(e: unknown): never {
  if (isPbCollectionMissingError(e)) {
    throw createError({ statusCode: 503, message: SETUP_HINT })
  }
  throw e
}

export const emailCampaignsSetupHint = SETUP_HINT