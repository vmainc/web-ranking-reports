import { describe, expect, it } from 'vitest'
import {
  parseSiteReportBranding,
  resolveReportBrandColors,
  siteReportBrandingIsEmpty,
} from '~/utils/reportBrandColors'

const agency = {
  primary: '#A91E5E',
  accent: '#FF6B35',
  text: '#0F172A',
  surface: '#FFFFFF',
}

describe('reportBrandColors', () => {
  it('falls back to agency colors when the site has none', () => {
    expect(resolveReportBrandColors(agency, null)).toEqual(agency)
    expect(resolveReportBrandColors(agency, {})).toEqual(agency)
    expect(siteReportBrandingIsEmpty(parseSiteReportBranding(null))).toBe(true)
  })

  it('overlays only the site fields that are set', () => {
    expect(
      resolveReportBrandColors(agency, { primary: '#116979', text: '0E3E4A' }),
    ).toEqual({
      primary: '#116979',
      accent: '#FF6B35',
      text: '#0E3E4A',
      surface: '#FFFFFF',
    })
  })

  it('ignores invalid site hex values', () => {
    expect(parseSiteReportBranding({ primary: 'teal', accent: '#GGHHII', text: '#0E3E4A' })).toEqual({
      text: '#0E3E4A',
    })
  })
})
