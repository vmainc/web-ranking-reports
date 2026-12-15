import type PocketBase from 'pocketbase'
import type { CrmClient } from '~/types'
import { parseContactTags } from '~/utils/crmContactTags'
import {
  loadMarketingSuppressedEmailSet,
  normalizeMarketingEmail,
} from '~/server/utils/marketingEmailSuppression'
import { escPbFilterId } from '~/server/utils/workspace'

export type RecipientResolutionMode = 'all' | 'site' | 'tag'

/**
 * CRM contacts for this user that have a usable email, optionally filtered by site or tag.
 */
export async function resolveCampaignRecipients(
  pb: PocketBase,
  workspaceOwnerId: string,
  opts: { mode: RecipientResolutionMode; siteId?: string; tag?: string },
): Promise<CrmClient[]> {
  const ownerEsc = escPbFilterId(workspaceOwnerId)
  let filter = `user = "${ownerEsc}" && email != null && email != ""`
  if (opts.mode === 'site' && opts.siteId) {
    filter += ` && site = "${escPbFilterId(opts.siteId)}"`
  }

  const rows = await pb.collection('crm_clients').getFullList<CrmClient>({ filter, batch: 500 })

  let filtered = rows
  if (opts.mode === 'tag' && opts.tag?.trim()) {
    const t = opts.tag.trim().toLowerCase()
    filtered = rows.filter((c) => parseContactTags(c.tags_json).some((x) => x.toLowerCase() === t))
  }

  const suppressed = await loadMarketingSuppressedEmailSet(pb, workspaceOwnerId)
  if (!suppressed.size) return filtered

  return filtered.filter((c) => {
    const em = normalizeMarketingEmail(c.email ?? '')
    return em.includes('@') && !suppressed.has(em)
  })
}

/** One row per unique email (first contact wins). */
export function dedupeRecipientsByEmail(contacts: CrmClient[]): CrmClient[] {
  const seen = new Set<string>()
  const out: CrmClient[] = []
  for (const c of contacts) {
    const em = (c.email ?? '').trim().toLowerCase()
    if (!em || seen.has(em)) continue
    seen.add(em)
    out.push(c)
  }
  return out
}
