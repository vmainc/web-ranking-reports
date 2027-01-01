import { describe, expect, it } from 'vitest'
import type { AiVisibilityProfile } from '~/types/aiVisibility'
import {
  appendAiVisibilityHistory,
  parseAiVisibilityHistory,
  snapshotPersisted,
} from '~/utils/aiVisibilityHistory'

function profile(fetchedAt: string, mentions: number): AiVisibilityProfile {
  return {
    target: 'example.com',
    fetchedAt,
    domain: {
      total: { mentions, aiSearchVolume: mentions * 10 },
      google: { mentions: Math.max(0, mentions - 1), aiSearchVolume: 1 },
      chatGpt: { mentions: 1, aiSearchVolume: 1 },
      topSourceDomains: [],
    },
    keywords: [],
  }
}

describe('ai visibility history', () => {
  it('keeps the last 12 snapshots and replaces a duplicate fetchedAt', () => {
    let history: unknown = []
    for (let i = 1; i <= 13; i++) {
      history = appendAiVisibilityHistory(history, profile(`2026-01-${String(i).padStart(2, '0')}T00:00:00.000Z`, i))
    }
    const parsed = parseAiVisibilityHistory(history)
    expect(parsed).toHaveLength(12)
    expect(parsed[0]?.domainMentions).toBe(2)
    expect(parsed[11]?.domainMentions).toBe(13)

    const replaced = appendAiVisibilityHistory(parsed, profile('2026-01-13T00:00:00.000Z', 99))
    expect(replaced).toHaveLength(12)
    expect(replaced[11]?.domainMentions).toBe(99)
  })

  it('detects a persisted snapshot by fetchedAt', () => {
    expect(snapshotPersisted({ fetchedAt: '2026-09-18T00:00:00.000Z' }, '2026-09-18T00:00:00.000Z')).toBe(true)
    expect(snapshotPersisted(null, '2026-09-18T00:00:00.000Z')).toBe(false)
    expect(snapshotPersisted({ fetchedAt: 'other' }, '2026-09-18T00:00:00.000Z')).toBe(false)
  })
})
