import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto'

type PdfTokenPayload = { v: 1; uid: string; sid: string; exp: number }

const LEGACY_TTL_MS = 5 * 60 * 1000
const SIGNED_TTL_SEC = 5 * 60

/** Legacy in-memory tokens (single-process only); superseded by signed tokens when STATE_SIGNING_SECRET is set. */
const legacyStore = new Map<string, { userId: string; siteId: string; expires: number }>()

function envTrim(key: string): string {
  if (typeof process === 'undefined' || !process.env) return ''
  return (typeof process.env[key] === 'string' ? process.env[key] : '')?.trim() ?? ''
}

function getPdfSigningSecret(): string | null {
  const fromEnv = (
    envTrim('STATE_SIGNING_SECRET') ||
    envTrim('NUXT_STATE_SIGNING_SECRET') ||
    envTrim('INVITE_PASSWORD_TOKEN_SECRET') ||
    envTrim('NUXT_INVITE_PASSWORD_TOKEN_SECRET')
  ).trim()
  if (fromEnv) return fromEnv
  try {
    const config = useRuntimeConfig()
    const s = String(config.stateSigningSecret || config.invitePasswordTokenSecret || '').trim()
    return s || null
  } catch {
    return null
  }
}

function signPdfPayload(payload: PdfTokenPayload): string {
  const secret = getPdfSigningSecret()
  if (!secret) {
    const token = `pdf_${randomUUID().replace(/-/g, '')}`
    legacyStore.set(token, {
      userId: payload.uid,
      siteId: payload.sid,
      expires: Date.now() + LEGACY_TTL_MS,
    })
    return token
  }
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url')
  const sig = createHmac('sha256', secret).update(body).digest('base64url')
  return `pdf_${body}.${sig}`
}

function verifySignedPdfToken(token: string): { userId: string; siteId: string } | null {
  const secret = getPdfSigningSecret()
  if (!secret) return null
  const rest = token.startsWith('pdf_') ? token.slice(4) : ''
  const dot = rest.lastIndexOf('.')
  if (dot <= 0) return null
  const body = rest.slice(0, dot)
  const sig = rest.slice(dot + 1)
  if (!body || !sig) return null
  const expected = createHmac('sha256', secret).update(body).digest('base64url')
  const a = Buffer.from(expected, 'utf8')
  const b = Buffer.from(sig, 'utf8')
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as PdfTokenPayload
    if (payload.v !== 1 || typeof payload.uid !== 'string' || typeof payload.sid !== 'string') return null
    if (payload.exp < Math.floor(Date.now() / 1000)) return null
    return { userId: payload.uid, siteId: payload.sid }
  } catch {
    return null
  }
}

function resolveLegacyPdfToken(token: string): { userId: string; siteId: string } | null {
  const entry = legacyStore.get(token)
  if (!entry || Date.now() > entry.expires) {
    if (entry) legacyStore.delete(token)
    return null
  }
  return { userId: entry.userId, siteId: entry.siteId }
}

export function createPdfToken(userId: string, siteId: string): string {
  const exp = Math.floor(Date.now() / 1000) + SIGNED_TTL_SEC
  const payload: PdfTokenPayload = { v: 1, uid: userId.trim(), sid: siteId.trim(), exp }
  return signPdfPayload(payload)
}

export function resolvePdfToken(token: string): { userId: string; siteId: string } | null {
  const t = String(token || '').trim()
  if (!t.startsWith('pdf_')) return null
  return verifySignedPdfToken(t) ?? resolveLegacyPdfToken(t)
}