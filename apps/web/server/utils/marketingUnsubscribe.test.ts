import { describe, expect, it } from 'vitest'
import {
  createMarketingUnsubscribeToken,
  verifyMarketingUnsubscribeToken,
} from '~/server/utils/marketingUnsubscribeToken'
import { appendMarketingUnsubscribeBlockHtml } from '~/server/utils/marketingEmailSuppression'
import { dedupeRecipientsByEmail, resolveCampaignRecipients } from '~/server/utils/emailCampaignRecipients'
import type { CrmClient } from '~/types'

describe('marketingUnsubscribeToken', () => {
  it('round-trips signed payload', () => {
    const token = createMarketingUnsubscribeToken('owner_1', 'User@Example.com', 'client_9')
    const payload = verifyMarketingUnsubscribeToken(token)
    expect(payload).toEqual({
      v: 1,
      w: 'owner_1',
      e: 'user@example.com',
      c: 'client_9',
    })
  })

  it('rejects tampered tokens', () => {
    const token = createMarketingUnsubscribeToken('owner_1', 'a@b.com')
    const bad = `${token}x`
    expect(verifyMarketingUnsubscribeToken(bad)).toBeNull()
  })
})

describe('appendMarketingUnsubscribeBlockHtml', () => {
  it('appends unsubscribe link', () => {
    const html = appendMarketingUnsubscribeBlockHtml('<p>Hi</p>', 'https://app.test/email/unsubscribe?t=abc')
    expect(html).toContain('Unsubscribe')
    expect(html).toContain('https://app.test/email/unsubscribe?t=abc')
  })
})

describe('resolveCampaignRecipients suppression filter', () => {
  it('excludes suppressed emails when collection returns rows', async () => {
    const contacts: CrmClient[] = [
      { id: '1', user: 'o', name: 'A', email: 'ok@test.com', status: 'lead', created: '', updated: '' },
      { id: '2', user: 'o', name: 'B', email: 'blocked@test.com', status: 'lead', created: '', updated: '' },
    ]
    const pb = {
      collection(name: string) {
        if (name === 'crm_clients') {
          return {
            getFullList: async () => contacts,
          }
        }
        if (name === 'marketing_email_suppressions') {
          return {
            getFullList: async () => [{ email: 'blocked@test.com' }],
          }
        }
        throw new Error(`unexpected ${name}`)
      },
    }
    const out = await resolveCampaignRecipients(pb as never, 'o', { mode: 'all' })
    expect(out.map((c) => c.email)).toEqual(['ok@test.com'])
    expect(dedupeRecipientsByEmail(out)).toHaveLength(1)
  })
})