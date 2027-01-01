import { describe, expect, it } from 'vitest'
import { graphUnixRange, postCreatedInRange } from '~/server/services/social/graphTimeRange'
import { publicSocialConnection } from '~/server/services/social/socialConnections'

describe('graphUnixRange', () => {
  it('uses inclusive start and exclusive end so the last report day is kept', () => {
    const unix = graphUnixRange({ start: '2026-12-01', end: '2026-12-31' })
    expect(unix.since).toBe(String(Math.floor(Date.parse('2026-12-01T00:00:00.000Z') / 1000)))
    expect(unix.until).toBe(String(Math.floor(Date.parse('2027-01-01T00:00:00.000Z') / 1000)))
  })
})

describe('postCreatedInRange', () => {
  it('keeps posts created on the report end date', () => {
    expect(postCreatedInRange('2026-12-31T18:22:00+0000', { start: '2026-12-01', end: '2026-12-31' })).toBe(true)
    expect(postCreatedInRange('2027-01-01T00:00:01+0000', { start: '2026-12-01', end: '2026-12-31' })).toBe(false)
  })
})

describe('connectedThroughMeta', () => {
  it('stays true when an authenticated Page sync is in error', () => {
    const dto = publicSocialConnection({
      id: 'c1',
      site: 's1',
      provider: 'meta',
      platform: 'facebook',
      asset_type: 'facebook_page',
      access_type: 'authenticated',
      external_asset_id: '111',
      status: 'error',
    })
    expect(dto.connectedThroughMeta).toBe(true)
  })

  it('is false for public tracking', () => {
    const dto = publicSocialConnection({
      id: 'c1',
      site: 's1',
      provider: 'meta',
      platform: 'facebook',
      asset_type: 'facebook_page',
      access_type: 'public',
      external_asset_id: 'fb_url:kc',
      status: 'metrics_unavailable',
    })
    expect(dto.connectedThroughMeta).toBe(false)
  })
})
