import { createHmac, timingSafeEqual } from 'node:crypto'

export type MarketingUnsubscribePayload = {
  v: 1
  /** Workspace owner id (CRM `user`). */
  w: string
  /** Normalized recipient email. */
  e: string
  /** Optional CRM contact id for timeline logging. */
  c?: string
}

function envTrim(key: string): string {
  if (typeof process === 'undefined' || !process.env) return ''
  return (process.env[key] ?? '').trim()
}

export function getMarketingSigningSecret(): string | null {
  const fromEnv = (envTrim('STATE_SIGNING_SECRET') || envTrim('NUXT_STATE_SIGNING_SECRET')).trim()
  if (fromEnv) return fromEnv
  try {
    const config = useRuntimeConfig()
    const s = String(config.stateSigningSecret || '').trim()
    return s || null
  } catch {
    return null
  }
}

function signPayload(payload: MarketingUnsubscribePayload): string {
  const secret = getMarketingSigningSecret()
  if (!secret) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('STATE_SIGNING_SECRET required for marketing unsubscribe links')
    }
    /** Dev-only fallback so local campaign footers still get links. */
    const devSecret = 'dev-marketing-unsub-not-for-production'
    const body = Buffer.from(JSON.stringify(payload)).toString('base64url')
    const sig = createHmac('sha256', devSecret).update(body).digest('base64url')
    return `munsub_${body}.${sig}`
  }
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url')
  const sig = createHmac('sha256', secret).update(body).digest('base64url')
  return `munsub_${body}.${sig}`
}

export function verifyMarketingUnsubscribeToken(token: string): MarketingUnsubscribePayload | null {
  if (!token.startsWith('munsub_')) return null
  const raw = token.slice(7)
  const i = raw.lastIndexOf('.')
  if (i <= 0) return null
  const body = raw.slice(0, i)
  const sig = raw.slice(i + 1)
  if (!body || !sig) return null

  const secret = getMarketingSigningSecret()
  const verifySecret =
    secret ||
    (process.env.NODE_ENV === 'production' ? null : 'dev-marketing-unsub-not-for-production')
  if (!verifySecret) return null

  const expected = createHmac('sha256', verifySecret).update(body).digest('base64url')
  const a = Buffer.from(expected, 'utf8')
  const b = Buffer.from(sig, 'utf8')
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null

  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as MarketingUnsubscribePayload
    if (payload.v !== 1 || typeof payload.w !== 'string' || typeof payload.e !== 'string') return null
    if (payload.c != null && typeof payload.c !== 'string') return null
    return payload
  } catch {
    return null
  }
}

export function createMarketingUnsubscribeToken(
  workspaceOwnerId: string,
  email: string,
  clientId?: string | null,
): string {
  const w = workspaceOwnerId.trim()
  const e = email.trim().toLowerCase()
  if (!w || !e.includes('@')) throw new Error('Invalid unsubscribe token inputs')
  const payload: MarketingUnsubscribePayload = { v: 1, w, e }
  const cid = typeof clientId === 'string' ? clientId.trim() : ''
  if (cid) payload.c = cid
  return signPayload(payload)
}