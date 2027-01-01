import type PocketBase from 'pocketbase'
import { getDataForSeoCredentials } from '~/server/utils/dataforseo'
import { fetchAiVisibilityProfile, MAX_KEYWORDS_PER_FETCH } from '~/server/utils/dataforseoAiVisibility'
import {
  AI_VISIBILITY_MIGRATION_HINT,
  assertSitesFieldsExist,
  getCollectionFieldNames,
} from '~/server/utils/sitesCollectionFields'
import { appendAiVisibilityHistory, snapshotPersisted } from '~/utils/aiVisibilityHistory'
import { isAiVisibilityProfile } from '~/types/aiVisibility'

type SiteRow = {
  domain?: string
  ai_visibility_snapshot?: unknown
  ai_visibility_history?: unknown
}

export type ResolveAiVisibilitySnapshotOptions = {
  refresh?: boolean
  fetchIfMissing?: boolean
  maxAgeDays?: number
  /** Include up to N tracked keywords (from rank_keywords). */
  maxKeywords?: number
}

async function loadTrackedKeywords(pb: PocketBase, siteId: string, limit: number): Promise<string[]> {
  if (limit <= 0) return []
  try {
    const rows = await pb.collection('rank_keywords').getFullList<{ keyword?: string }>({
      filter: `site = "${siteId}"`,
      sort: '-updated',
    })
    const seen = new Set<string>()
    const out: string[] = []
    for (const row of rows) {
      const k = (row.keyword ?? '').trim()
      if (!k) continue
      const key = k.toLowerCase()
      if (seen.has(key)) continue
      seen.add(key)
      out.push(k)
      if (out.length >= limit) break
    }
    return out
  } catch {
    return []
  }
}

export async function assertAiVisibilitySnapshotField(pb: PocketBase): Promise<void> {
  await assertSitesFieldsExist(
    pb,
    ['ai_visibility_snapshot'],
    AI_VISIBILITY_MIGRATION_HINT,
  )
}

async function persistAiVisibilitySnapshot(
  pb: PocketBase,
  siteId: string,
  data: Record<string, unknown>,
  previousHistory: unknown,
): Promise<void> {
  const fetchedAt = typeof data.fetchedAt === 'string' ? data.fetchedAt : ''
  const patch: Record<string, unknown> = { ai_visibility_snapshot: data }

  const fieldNames = await getCollectionFieldNames(pb, 'sites')
  if (fieldNames.has('ai_visibility_history') && isAiVisibilityProfile(data)) {
    patch.ai_visibility_history = appendAiVisibilityHistory(previousHistory, data)
  }

  try {
    await pb.collection('sites').update(siteId, patch)
  } catch (e) {
    const detail =
      e && typeof e === 'object' && 'message' in e ? String((e as { message?: string }).message) : String(e)
    console.error(`[ai-visibility] failed to persist snapshot for site ${siteId}:`, detail)
    throw createError({
      statusCode: 503,
      message: `AI visibility data was fetched but could not be saved on this site. ${AI_VISIBILITY_MIGRATION_HINT}`,
    })
  }

  const saved = await pb.collection('sites').getOne<{ ai_visibility_snapshot?: unknown }>(siteId)
  if (!snapshotPersisted(saved.ai_visibility_snapshot, fetchedAt)) {
    throw createError({
      statusCode: 503,
      message: `AI visibility data was fetched but did not persist on this site. ${AI_VISIBILITY_MIGRATION_HINT}`,
    })
  }
}

export async function resolveSiteAiVisibilitySnapshot(
  pb: PocketBase,
  siteId: string,
  site: SiteRow,
  opts: ResolveAiVisibilitySnapshotOptions = {},
): Promise<Record<string, unknown> | null> {
  const existing = site.ai_visibility_snapshot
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

  await assertAiVisibilitySnapshotField(pb)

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

  const kwLimit = Math.min(
    MAX_KEYWORDS_PER_FETCH,
    Math.max(0, Math.round(opts.maxKeywords ?? MAX_KEYWORDS_PER_FETCH)),
  )
  const keywords = await loadTrackedKeywords(pb, siteId, kwLimit)
  const data = await fetchAiVisibilityProfile(credentials, domain, keywords)
  const payload = data as unknown as Record<string, unknown>
  await persistAiVisibilitySnapshot(pb, siteId, payload, site.ai_visibility_history)
  return payload
}
