import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto'

const TTL_MS = 5 * 60 * 1000
const TTL_SEC = Math.floor(TTL_MS / 1000)

/** Legacy in-process tokens (dev without signing secret). */
const store = new Map<string, { userId: string; siteId: string; expires: number }>()

type SignedPdfPayload = { v: 1; uid: string; sid: string; exp: number }

function envTrim(key: string): string {
  if (typeof process === 'undefined' || !process.env) return ''
  return (process.env[key] ?? '').trim()
}

function getPdfSigningSecret(): string | null {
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

function signPdfPayload(payload: SignedPdfPayload): string {
  const secret = getPdfSigningSecret()
  if (!secret) {
    throw new Error('STATE_SIGNING_SECRET required for signed PDF tokens')
  }
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url')
  const sig = createHmac('sha256', secret).update(body).digest('base64url')
  return `pdf_${body}.${sig}`
}

function verifySignedPdfToken(token: string): { userId: string; siteId: string } | null {
  const secret = getPdfSigningSecret()
  if (!secret || !token.startsWith('pdf_')) return null
  const raw = token.slice(4)
  const i = raw.lastIndexOf('.')
  if (i <= 0) return null
  const body = raw.slice(0, i)
  const sig = raw.slice(i + 1)
  if (!body || !sig) return null
  const expected = createHmac('sha256', secret).update(body).digest('base64url')
  const a = Buffer.from(expected, 'utf8')
  const b = Buffer.from(sig, 'utf8')
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as SignedPdfPayload
    if (payload.v !== 1 || typeof payload.uid !== 'string' || typeof payload.sid !== 'string') return null
    if (payload.exp < Math.floor(Date.now() / 1000)) return null
    return { userId: payload.uid, siteId: payload.sid }
  } catch {
    return null
  }
}

export function createPdfToken(userId: string, siteId: string): string {
  const secret = getPdfSigningSecret()
  if (secret) {
    const exp = Math.floor(Date.now() / 1000) + TTL_SEC
    return signPdfPayload({ v: 1, uid: userId, sid: siteId, exp })
  }
  const token = `pdf_${randomUUID().replace(/-/g, '')}`
  store.set(token, {
    userId,
    siteId,
    expires: Date.now() + TTL_MS,
  })
  return token
}

export function resolvePdfToken(token: string): { userId: string; siteId: string } | null {
  if (!token.startsWith('pdf_')) return null
  const signed = verifySignedPdfToken(token)
  if (signed) return signed
  const entry = store.get(token)
  if (!entry || Date.now() > entry.expires) {
    if (entry) store.delete(token)
    return null
  }
  return { userId: entry.userId, siteId: entry.siteId }
}