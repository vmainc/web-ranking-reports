import { describe, expect, it } from 'vitest'
import { parseGoogleAdsSearchVolumeResponse } from '~/server/utils/dataforseo'

describe('parseGoogleAdsSearchVolumeResponse', () => {
  it('maps numeric volumes by lowercase keyword', () => {
    const parsed = parseGoogleAdsSearchVolumeResponse({
      status_code: 20000,
      tasks: [
        {
          status_code: 20000,
          result: [
            { keyword: 'Kansas City SEO', search_volume: 1300 },
            { keyword: 'virtual advantage', search_volume: 0 },
            { keyword: 'no data', search_volume: null },
          ],
        },
      ],
    })
    expect(parsed.error).toBeUndefined()
    expect(parsed.volumes.get('kansas city seo')).toBe(1300)
    expect(parsed.volumes.get('virtual advantage')).toBe(0)
    expect(parsed.volumes.has('no data')).toBe(false)
  })

  it('returns the DataForSEO error instead of an empty silent map', () => {
    const parsed = parseGoogleAdsSearchVolumeResponse({
      status_code: 40200,
      status_message: 'Payment Required.',
      tasks: [],
    })
    expect(parsed.volumes.size).toBe(0)
    expect(parsed.error).toMatch(/Payment Required/)
  })

  it('returns the task error when the envelope succeeded', () => {
    const parsed = parseGoogleAdsSearchVolumeResponse({
      status_code: 20000,
      tasks: [{ status_code: 40501, status_message: 'Invalid Field: keywords.', result: [] }],
    })
    expect(parsed.error).toMatch(/Invalid Field/)
  })
})
