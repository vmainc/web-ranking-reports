import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { runEmailMarketingAi } from './emailMarketingAi'
import * as llm from './llmTextCompletion'

const pb = {} as import('pocketbase').default

describe('runEmailMarketingAi', () => {
  beforeEach(() => {
    vi.spyOn(llm, 'llmTextCompletion')
  })
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('parses ideas JSON from Claude', async () => {
    vi.mocked(llm.llmTextCompletion).mockResolvedValue('{"ideas":["Q2 SEO wins","Re-engage past clients"]}')
    const r = await runEmailMarketingAi(pb, {
      task: 'ideas',
      campaignName: 'Spring',
      subject: '',
      bodyHtml: '',
    })
    expect(r.ideas).toEqual(['Q2 SEO wins', 'Re-engage past clients'])
  })

  it('extracts bodyHtml when JSON has escaped quotes', async () => {
    vi.mocked(llm.llmTextCompletion).mockResolvedValue(
      String.raw`{"bodyHtml":"<p>Hi {{first_name}},</p><p><a href='https://example.com'>Click</a></p>"}`,
    )
    const r = await runEmailMarketingAi(pb, {
      task: 'compose',
      campaignName: 'Test',
      subject: '',
      bodyHtml: '',
      brief: 'Short invite',
    })
    expect(r.bodyHtml).toContain('{{first_name}}')
  })
})