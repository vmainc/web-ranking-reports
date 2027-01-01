import { describe, expect, it } from 'vitest'
import { classifyMetaGraphError } from '~/server/utils/metaClient'
import { formatSocialSyncFailure, SocialErrorCode } from '~/server/services/social/errors'

describe('Meta Graph error capture', () => {
  it('keeps Graph message, code, subcode, and fbtrace_id on the classified error', () => {
    const err = classifyMetaGraphError(
      {
        message: '(#100) The value must be a valid insights metric',
        code: 100,
        error_subcode: 1504016,
        type: 'OAuthException',
        fbtrace_id: 'AbCdEf',
      },
      { endpoint: 'https://graph.facebook.com/v25.0/123/insights', fields: 'page_follows' },
    )
    expect(err.code).toBe(SocialErrorCode.META_API_ERROR)
    expect(err.message).toContain('valid insights metric')
    expect(err.details?.fbtraceId).toBe('AbCdEf')
    expect(err.details?.fields).toBe('page_follows')
  })

  it('formats a stored last_error without dropping Graph diagnostics', () => {
    const err = classifyMetaGraphError({
      message: 'Invalid OAuth access token.',
      code: 190,
      error_subcode: 463,
      fbtrace_id: 'trace123',
    })
    const formatted = formatSocialSyncFailure(err)
    expect(formatted.code).toBe(SocialErrorCode.META_AUTH_EXPIRED)
    expect(formatted.lastError).toContain('Invalid OAuth access token')
    expect(formatted.lastError).toContain('fbtrace_id=trace123')
    expect(formatted.lastError).not.toMatch(/access_token=/)
  })

  it('stores the real Error message for non-Graph failures instead of a generic string', () => {
    const formatted = formatSocialSyncFailure(new Error('PocketBase rejected last_error'))
    expect(formatted.code).toBe(SocialErrorCode.SOCIAL_SYNC_ERROR)
    expect(formatted.lastError).toBe('PocketBase rejected last_error')
  })
})
