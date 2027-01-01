import type { AiVisibilityProfile } from '~/types/aiVisibility'
import { isAiVisibilityProfile } from '~/types/aiVisibility'

export const AI_VISIBILITY_HISTORY_LIMIT = 12

export type AiVisibilityHistoryPoint = {
  fetchedAt: string
  domainMentions: number
  googleMentions: number
  chatGptMentions: number
}

function asNumber(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : 0
}

export function parseAiVisibilityHistory(v: unknown): AiVisibilityHistoryPoint[] {
  if (!Array.isArray(v)) return []
  const out: AiVisibilityHistoryPoint[] = []
  for (const row of v) {
    if (!row || typeof row !== 'object') continue
    const fetchedAt = (row as { fetchedAt?: unknown }).fetchedAt
    if (typeof fetchedAt !== 'string' || !fetchedAt.trim()) continue
    out.push({
      fetchedAt,
      domainMentions: asNumber((row as { domainMentions?: unknown }).domainMentions),
      googleMentions: asNumber((row as { googleMentions?: unknown }).googleMentions),
      chatGptMentions: asNumber((row as { chatGptMentions?: unknown }).chatGptMentions),
    })
  }
  return out
}

export function historyPointFromProfile(profile: AiVisibilityProfile): AiVisibilityHistoryPoint {
  return {
    fetchedAt: profile.fetchedAt,
    domainMentions: asNumber(profile.domain?.total?.mentions),
    googleMentions: asNumber(profile.domain?.google?.mentions),
    chatGptMentions: asNumber(profile.domain?.chatGpt?.mentions),
  }
}

/** Keep the newest `limit` snapshots. Replaces a point with the same fetchedAt. */
export function appendAiVisibilityHistory(
  existing: unknown,
  profile: unknown,
  limit = AI_VISIBILITY_HISTORY_LIMIT,
): AiVisibilityHistoryPoint[] {
  const prev = parseAiVisibilityHistory(existing)
  if (!isAiVisibilityProfile(profile)) return prev.slice(-limit)
  const point = historyPointFromProfile(profile)
  const withoutDup = prev.filter((p) => p.fetchedAt !== point.fetchedAt)
  withoutDup.push(point)
  withoutDup.sort((a, b) => a.fetchedAt.localeCompare(b.fetchedAt))
  return withoutDup.slice(-Math.max(1, limit))
}

export function snapshotPersisted(saved: unknown, expectedFetchedAt: string): boolean {
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return false
  const fetchedAt = (saved as { fetchedAt?: unknown }).fetchedAt
  return typeof fetchedAt === 'string' && fetchedAt === expectedFetchedAt
}
