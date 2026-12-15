import { createError } from 'h3'
import { formatPocketBaseError, isPocketBaseMissingCollection } from '~/server/utils/pocketBaseError'

export const emailCampaignsSetupHint =
  'Email campaigns are not set up in PocketBase. On the VPS run: chmod +x infra/run-email-campaigns-collections.sh && ./infra/run-email-campaigns-collections.sh — then rebuild web (docker compose up -d --build web).'

export function isPbCollectionMissingError(e: unknown): boolean {
  return isPocketBaseMissingCollection(e)
}

function formatCampaignPocketBaseError(e: unknown): string {
  if (isPocketBaseMissingCollection(e)) return emailCampaignsSetupHint
  const base = formatPocketBaseError(e)
  if (/proposal pocketbase|proposal_items/i.test(base)) {
    return `PocketBase save failed: ${base.replace(/proposal[^\n]*/gi, emailCampaignsSetupHint)}`
  }
  return base
}

/** Map PocketBase errors to API responses (503 setup, 400 validation). */
export function throwEmailCampaignsSetupError(e: unknown): never {
  if (isPocketBaseMissingCollection(e)) {
    throw createError({ statusCode: 503, message: emailCampaignsSetupHint })
  }
  const msg = formatCampaignPocketBaseError(e)
  throw createError({
    statusCode: 400,
    message: msg.length > 600 ? `${msg.slice(0, 597)}…` : msg,
  })
}