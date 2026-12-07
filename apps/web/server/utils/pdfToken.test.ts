import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { createPdfToken, resolvePdfToken } from './pdfToken'

describe('pdfToken', () => {
  const prevSecret = process.env.STATE_SIGNING_SECRET

  beforeEach(() => {
    process.env.STATE_SIGNING_SECRET = 'test-pdf-signing-secret-at-least-32-chars'
  })

  afterEach(() => {
    if (prevSecret === undefined) delete process.env.STATE_SIGNING_SECRET
    else process.env.STATE_SIGNING_SECRET = prevSecret
  })

  it('round-trips signed pdf tokens', () => {
    const token = createPdfToken('user123', 'site456')
    expect(token.startsWith('pdf_')).toBe(true)
    const resolved = resolvePdfToken(token)
    expect(resolved).toEqual({ userId: 'user123', siteId: 'site456' })
  })

  it('rejects tampered tokens', () => {
    const token = createPdfToken('user123', 'site456')
    const bad = `${token}x`
    expect(resolvePdfToken(bad)).toBeNull()
  })
})