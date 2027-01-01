import type PocketBase from 'pocketbase'
import { getAdminPb, adminAuth } from '~/server/utils/pbServer'
import { getDataForSeoCredentials } from '~/server/utils/dataforseo'
import { resolveSiteAiVisibilitySnapshot, assertAiVisibilitySnapshotField } from '~/server/utils/siteAiVisibilitySnapshot'
import { isSiteBillingLocked } from '~/server/utils/siteBilling'
import { getCollectionFieldNames } from '~/server/utils/sitesCollectionFields'

const JOB_SETTINGS_KEY = 'ai_visibility_monthly_job'

export type AiVisibilityMonthlyJobMeta = {
  lastMonthlyRunAt?: string
  lastRunProcessed?: number
  lastRunOk?: number
  lastRunFailed?: number
  lastRunSkippedOptOut?: number
}

export type AiVisibilityMonthlyRunResult = {
  siteCount: number
  processed: number
  ok: number
  failed: number
  skippedLocked: number
  skippedNoDomain: number
  skippedOptOut: number
}

function siteDelayMs(): number {
  const n = Number(process.env.AI_VISIBILITY_SITE_DELAY_MS ?? 3000)
  return Number.isFinite(n) && n >= 0 ? n : 3000
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function getOptedInSiteIds(pb: PocketBase): Promise<string[]> {
  const fields = await getCollectionFieldNames(pb, 'sites')
  if (!fields.has('ai_visibility_monthly_refresh') || !fields.has('ai_visibility_snapshot')) {
    console.warn('[ai-visibility-cron] snapshot or monthly-refresh field missing; skipping run')
    return []
  }

  const sites = await pb.collection('sites').getFullList<{
    id: string
    domain?: string
    ai_visibility_monthly_refresh?: boolean
  }>({
    fields: 'id,domain,ai_visibility_monthly_refresh',
    batch: 100,
  })
  return sites
    .filter((s) => s.ai_visibility_monthly_refresh === true)
    .filter((s) => typeof s.domain === 'string' && s.domain.trim())
    .map((s) => s.id)
}

export async function getAiVisibilityMonthlyJobMeta(pb: PocketBase): Promise<AiVisibilityMonthlyJobMeta> {
  try {
    const row = await pb.collection('app_settings').getFirstListItem<{ value?: AiVisibilityMonthlyJobMeta }>(
      `key="${JOB_SETTINGS_KEY}"`,
    )
    return row.value && typeof row.value === 'object' ? row.value : {}
  } catch {
    return {}
  }
}

async function saveJobMeta(pb: PocketBase, patch: AiVisibilityMonthlyJobMeta): Promise<void> {
  const prev = await getAiVisibilityMonthlyJobMeta(pb)
  const value = { ...prev, ...patch }
  try {
    const list = await pb.collection('app_settings').getFullList<{ id: string }>({
      filter: `key="${JOB_SETTINGS_KEY}"`,
    })
    if (list[0]) {
      await pb.collection('app_settings').update(list[0].id, { value })
    } else {
      await pb.collection('app_settings').create({ key: JOB_SETTINGS_KEY, value })
    }
  } catch (e) {
    console.warn('[ai-visibility-cron] could not save job metadata to app_settings', e)
  }
}

/**
 * Refresh AI visibility for sites that opted into monthly updates.
 * Sites default to off, so a run with no opted-in sites is a no-op (no DataForSEO spend).
 */
export async function runAiVisibilityMonthlyJob(): Promise<AiVisibilityMonthlyRunResult> {
  const started = Date.now()
  console.info('[ai-visibility-cron] monthly run started')

  const empty: AiVisibilityMonthlyRunResult = {
    siteCount: 0,
    processed: 0,
    ok: 0,
    failed: 0,
    skippedLocked: 0,
    skippedNoDomain: 0,
    skippedOptOut: 0,
  }

  const pb = getAdminPb()
  try {
    await adminAuth(pb)
  } catch (e) {
    console.error('[ai-visibility-cron] PocketBase admin auth failed', e)
    return empty
  }

  try {
    await assertAiVisibilitySnapshotField(pb)
  } catch (e) {
    console.error('[ai-visibility-cron] snapshot field missing; skipping paid fetches', e)
    return empty
  }

  const creds = await getDataForSeoCredentials(pb)
  if (!creds) {
    console.warn('[ai-visibility-cron] DataForSEO not configured; skipping run')
    return empty
  }

  const allSites = await pb.collection('sites').getFullList<{ id: string }>({ fields: 'id', batch: 100 })
  const siteIds = await getOptedInSiteIds(pb)
  const delay = siteDelayMs()
  let processed = 0
  let ok = 0
  let failed = 0
  let skippedLocked = 0
  let skippedNoDomain = 0

  for (let i = 0; i < siteIds.length; i++) {
    const siteId = siteIds[i]!
    if (i > 0 && delay > 0) await sleep(delay)

    try {
      const site = await pb.collection('sites').getOne<{
        domain?: string
        ai_visibility_snapshot?: unknown
        ai_visibility_history?: unknown
        ai_visibility_monthly_refresh?: boolean
      }>(siteId)
      if (site.ai_visibility_monthly_refresh !== true) continue
      if (isSiteBillingLocked(site as Record<string, unknown>)) {
        skippedLocked += 1
        continue
      }
      if (!site.domain?.trim()) {
        skippedNoDomain += 1
        continue
      }

      await resolveSiteAiVisibilitySnapshot(pb, siteId, site, { refresh: true })
      ok += 1
      processed += 1
      console.info(`[ai-visibility-cron] site ${siteId}: saved`)
    } catch (e) {
      failed += 1
      processed += 1
      console.error(`[ai-visibility-cron] site ${siteId} failed`, e)
    }
  }

  const result: AiVisibilityMonthlyRunResult = {
    siteCount: siteIds.length,
    processed,
    ok,
    failed,
    skippedLocked,
    skippedNoDomain,
    skippedOptOut: Math.max(0, allSites.length - siteIds.length),
  }

  await saveJobMeta(pb, {
    lastMonthlyRunAt: new Date().toISOString(),
    lastRunProcessed: processed,
    lastRunOk: ok,
    lastRunFailed: failed,
    lastRunSkippedOptOut: result.skippedOptOut,
  })

  console.info(
    `[ai-visibility-cron] monthly run finished in ${Date.now() - started}ms (${ok} ok, ${failed} failed, ${siteIds.length} opted in)`,
  )
  return result
}
