import { describe, expect, it } from 'vitest'
import {
  trafficSourceLabel,
  youtubePeriodChangePercent,
  weightedAverageDuration,
} from '~/server/services/youtube/metrics'
import { hasStoredGoogleYoutubeScope, buildAuthUrl, YOUTUBE_CONNECT_SCOPES } from '~/server/utils/googleOauth'
import { createModule, defaultSettingsForType } from '~/utils/reportBuilderFactory'
import { moduleTypeLabel } from '~/utils/reportBuilderCatalog'
import { hydrateReportBuilder } from '~/utils/reportBuilderPayload'
import { REPORT_BUILDER_PAYLOAD_KEY } from '~/types/reportBuilder'
import type { Report } from '~/types'

describe('youtubePeriodChangePercent', () => {
  it('returns null when the previous period has no snapshots', () => {
    expect(youtubePeriodChangePercent(120, 0, false)).toBeNull()
    expect(youtubePeriodChangePercent(120, null, false)).toBeNull()
  })

  it('does not report +100% when the previous value is empty/zero', () => {
    expect(youtubePeriodChangePercent(50, 0, true)).toBeNull()
  })

  it('computes a normal percent change', () => {
    expect(youtubePeriodChangePercent(150, 100, true)).toBe(50)
    expect(youtubePeriodChangePercent(80, 100, true)).toBe(-20)
  })
})

describe('YouTube helpers', () => {
  it('labels traffic source types', () => {
    expect(trafficSourceLabel('YT_SEARCH')).toBe('YouTube search')
    expect(trafficSourceLabel('RELATED_VIDEO')).toBe('Suggested videos')
  })

  it('weights average view duration by views', () => {
    expect(
      weightedAverageDuration([
        { views: 100, averageViewDuration: 10 },
        { views: 300, averageViewDuration: 30 },
      ]),
    ).toBe(25)
  })

  it('detects stored YouTube scopes', () => {
    expect(
      hasStoredGoogleYoutubeScope(
        'openid https://www.googleapis.com/auth/youtube.readonly https://www.googleapis.com/auth/yt-analytics.readonly',
      ),
    ).toBe(true)
    expect(hasStoredGoogleYoutubeScope('https://www.googleapis.com/auth/analytics.readonly')).toBe(false)
  })

  it('builds a YouTube authorize URL with incremental scopes and brand-account picker', () => {
    const url = buildAuthUrl({
      clientId: 'client.apps.googleusercontent.com',
      redirectUri: 'https://app.example.com/api/google/callback',
      scopes: [...YOUTUBE_CONNECT_SCOPES],
      state: 'yt-state',
      accessType: 'offline',
      includeGrantedScopes: true,
      prompt: 'select_account consent',
    })
    const parsed = new URL(url)
    expect(parsed.searchParams.get('include_granted_scopes')).toBe('true')
    expect(parsed.searchParams.get('prompt')).toBe('select_account consent')
    const scopes = (parsed.searchParams.get('scope') || '').split(' ')
    expect(scopes).toContain('https://www.googleapis.com/auth/youtube.readonly')
    expect(scopes).toContain('https://www.googleapis.com/auth/yt-analytics.readonly')
    expect(scopes).not.toContain('https://www.googleapis.com/auth/analytics.readonly')
  })
})

describe('youtube report module', () => {
  it('creates a YouTube module', () => {
    const mod = createModule('youtube', 0)
    expect(mod.type).toBe('youtube')
    expect(mod.title).toBe('YouTube')
    expect(moduleTypeLabel('youtube')).toBe('YouTube')
    expect(defaultSettingsForType('youtube')).toMatchObject({ compareToPrevious: true })
  })

  it('revives a saved YouTube module', () => {
    const report: Report = {
      id: 'report01xxxxxxxx',
      site: 'site1',
      type: 'custom',
      period_start: '2026-08-01',
      period_end: '2026-08-28',
      created: '',
      updated: '',
      payload_json: {
        [REPORT_BUILDER_PAYLOAD_KEY]: {
          title: 'Test',
          pages: [
            {
              id: 'p1',
              title: 'Page 1',
              order: 0,
              modules: [{ id: 'm1', type: 'youtube', title: 'YouTube', order: 0, settings: { compareToPrevious: false } }],
            },
          ],
        },
      },
    }
    const revived = hydrateReportBuilder(report)
    const mod = revived.pages[0]?.modules[0]
    expect(mod?.type).toBe('youtube')
    if (mod?.type === 'youtube') expect(mod.settings.compareToPrevious).toBe(false)
  })
})
