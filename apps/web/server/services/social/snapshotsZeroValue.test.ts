import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { upsertSocialMetricSnapshot, upsertSocialMetricSnapshotsBestEffort } from '~/server/services/social/snapshots'
import type { NormalizedSocialMetric } from '~/server/services/social/types'

function metric(key: string, value: number): NormalizedSocialMetric {
  return {
    key,
    value,
    source: 'meta_graph',
    isExact: true,
    collectedAt: '2027-01-01T00:00:00.000Z',
    periodType: 'day',
    periodStart: '2026-12-31',
    periodEnd: '2026-12-31',
  }
}

function fakePb(opts: { rejectZero?: boolean }) {
  const rows: Array<Record<string, unknown>> = []
  return {
    rows,
    collection() {
      return {
        async getFirstListItem(filter: string) {
          const key = filter.match(/dedupe_key = "([^"]+)"/)?.[1]
          const found = rows.find((r) => r.dedupe_key === key)
          if (!found) throw new Error("The requested resource wasn't found.")
          return found
        },
        async create(payload: Record<string, unknown>) {
          if (opts.rejectZero && payload.value === 0) {
            throw new Error('validation_required: Missing required value.')
          }
          const row = { id: `id${rows.length + 1}`, ...payload }
          rows.push(row)
          return row
        },
        async update(id: string, payload: Record<string, unknown>) {
          if (opts.rejectZero && payload.value === 0) {
            throw new Error('validation_required: Missing required value.')
          }
          const row = rows.find((r) => r.id === id)
          if (!row) throw new Error('missing')
          Object.assign(row, payload)
          return row
        },
      }
    },
  }
}

describe('social_metric_snapshots.value required=false', () => {
  it('migration makes value optional so PocketBase can store 0', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const mig = readFileSync(
      join(here, '../../../../pb/pb_migrations/1798900000_social_metric_value_optional.js'),
      'utf8',
    )
    expect(mig).toContain("findCollectionByNameOrId('social_metric_snapshots')")
    expect(mig).toContain("getFieldByName('value')")
    expect(mig).toContain('field.required = false')
  })

  it('fresh collection script no longer marks value required', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const script = readFileSync(join(here, '../../../scripts/add-social-meta-collections.mjs'), 'utf8')
    expect(script).toMatch(/name: 'value', type: 'number', required: false/)
  })
})

describe('upsertSocialMetricSnapshot zero values', () => {
  it('stores a legitimate 0 instead of skipping it', async () => {
    const pb = fakePb({})
    const res = await upsertSocialMetricSnapshot(pb as never, {
      siteId: 'site1',
      connectionId: 'conn1',
      provider: 'meta',
      platform: 'facebook',
      assetType: 'facebook_page',
      metric: metric('facebook.page.posts_published', 0),
      snapshotDate: '2027-01-01',
    })
    expect(res.id).toBeTruthy()
    expect(pb.rows[0]?.value).toBe(0)
  })

  it('continues later metric writes when one zero write is rejected', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const pb = fakePb({ rejectZero: true })
    const result = await upsertSocialMetricSnapshotsBestEffort(pb as never, {
      siteId: 'site1',
      connectionId: 'conn1',
      provider: 'meta',
      platform: 'facebook',
      assetType: 'facebook_page',
      metrics: [
        metric('facebook.page.daily_unfollows', 0),
        metric('facebook.page.followers', 813),
      ],
      snapshotDate: '2027-01-01',
    })
    warn.mockRestore()
    expect(result.failed).toBe(1)
    expect(result.stored).toBe(1)
    expect(pb.rows).toHaveLength(1)
    expect(pb.rows[0]?.metric_key).toBe('facebook.page.followers')
  })
})
