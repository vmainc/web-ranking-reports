import type PocketBase from 'pocketbase'
import { getDataForSeoCredentials } from '~/server/utils/dataforseo'
import { fetchBacklinksProfile } from '~/server/utils/dataforseoBacklinks'
import {
  AI_VISIBILITY_MIGRATION_HINT,
  assertSitesFieldsExist,
} from '~/server/utils/sitesCollectionFields'
import { snapshotPersisted } from '~/utils/aiVisibilityHistory'

type SiteRow = { domain?: string; backlinks_snapshot?: unknown }

export type ResolveBacklinksSnapshotOptions = {
  refresh?: boolean
  fetchIfMissing?: boolean
  /** When set with fetchIfMissing, refresh if snapshot is older than this many days. */
  maxAgeDays?: number
}

async function persistBacklinksSnapshot(
  pb: PocketBase,
  siteId: string,
  data: Record<string, unknown>,
): Promise<void> {
  const fetchedAt = typeof data.fetchedAt === 'string' ? data.fetchedAt : ''
  try {
    await pb.collection('sites').update(siteId, { backlinks_snapshot: data })
  } catch (e) {
    const detail =
      e && typeof e === 'object' && 'message' in e ? String((e as { message?: string }).message) : String(e)
    console.error(`[backlinks] failed to persist snapshot for site ${siteId}:`, detail)
    throw createError({
      statusCode: 503,
      message: `Backlink data was fetched but could not be saved on this site. ${AI_VISIBILITY_MIGRATION_HINT}`,
    })
  }

  const saved = await pb.collection('sites').getOne<{ backlinks_snapshot?: unknown }>(siteId)
  if (fetchedAt && !snapshotPersisted(saved.backlinks_snapshot, fetchedAt)) {
    throw createError({
      statusCode: 503,
      message: `Backlink data was fetched but did not persist on this site. ${AI_VISIBILITY_MIGRATION_HINT}`,
    })
  }
  if (!fetchedAt && (saved.backlinks_snapshot == null || typeof saved.backlinks_snapshot !== 'object')) {
    throw createError({
      statusCode: 503,
      message: `Backlink data was fetched but did not persist on this site. ${AI_VISIBILITY_MIGRATION_HINT}`,
    })
  }
}

export async function resolveSiteBacklinksSnapshot(
  pb: PocketBase,
  siteId: string,
  site: SiteRow,
  opts: ResolveBacklinksSnapshotOptions = {},
): Promise<Record<string, unknown> | null> {
  const existing = site.backlinks_snapshot
  const hasSnap = existing && typeof existing === 'object' && !Array.isArray(existing)

  let needsFetch = !!opts.refresh
  if (!needsFetch && opts.fetchIfMissing) {
    if (!hasSnap) {
      needsFetch = true
    } else if (opts.maxAgeDays && opts.maxAgeDays > 0) {
      const fetchedAt = (existing as { fetchedAt?: string }).fetchedAt
      if (fetchedAt) {
        const ageMs = Date.now() - new Date(fetchedAt).getTime()
        if (!Number.isNaN(ageMs) && ageMs > opts.maxAgeDays * 86_400_000) needsFetch = true
      }
    }
  }

  if (!needsFetch) {
    return hasSnap ? (existing as Record<string, unknown>) : null
  }

  await assertSitesFieldsExist(pb, ['backlinks_snapshot'], AI_VISIBILITY_MIGRATION_HINT)

  const domain = site.domain?.trim()
  if (!domain) {
    throw createError({ statusCode: 400, message: 'Site has no domain' })
  }

  const credentials = await getDataForSeoCredentials(pb)
  if (!credentials) {
    throw createError({
      statusCode: 503,
      message: 'DataForSEO is not configured. An admin can add credentials in Admin → Integrations.',
    })
  }

  const data = await fetchBacklinksProfile(credentials, domain)
  const payload = data as unknown as Record<string, unknown>
  await persistBacklinksSnapshot(pb, siteId, payload)
  return payload
}
