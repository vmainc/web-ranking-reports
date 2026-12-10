import { describe, expect, it } from 'vitest'
import { appendCampaignFooterHtml, htmlToPlainText } from '~/server/utils/campaignEmail'

describe('appendCampaignFooterHtml', () => {
  it('returns body unchanged when footer is empty', () => {
    expect(appendCampaignFooterHtml('<p>Hi</p>', '')).toBe('<p>Hi</p>')
  })

  it('appends footer HTML', () => {
    expect(appendCampaignFooterHtml('<p>Hi</p>', '<p>Footer</p>')).toBe('<p>Hi</p>\n<p>Footer</p>')
  })
})

describe('htmlToPlainText', () => {
  it('keeps anchor URLs in the plain-text part', () => {
    const html =
      '<p>Hi</p><p><a href="https://virtualmarketadvantage.com/review/google/">Leave us a Google review</a></p>'
    const text = htmlToPlainText(html)
    expect(text).toContain('https://virtualmarketadvantage.com/review/google/')
    expect(text).toContain('Leave us a Google review')
  })
})