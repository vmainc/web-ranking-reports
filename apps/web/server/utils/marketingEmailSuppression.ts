import type PocketBase from 'pocketbase'
import { escPbFilterId } from '~/server/utils/workspace'
import { getAgencyEmailIntegration } from '~/server/services/email/agencyEmailIntegration'

export type MarketingSuppressionRow = {
  id: string
  user: string
  email: string
  unsubscribed_at?: string
  client?: string | null
  source?: string | null
}

export function normalizeMarketingEmail(email: string): string {
  return email.trim().toLowerCase()
}

function escEmailPb(email: string): string {
  return email.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
}

export function maskEmailForDisplay(email: string): string {
  const n = normalizeMarketingEmail(email)
  const at = n.indexOf('@')
  if (at <= 0) return '***'
  const local = n.slice(0, at)
  const domain = n.slice(at + 1)
  const hint = local.length <= 1 ? '*' : `${local[0]}***`
  return `${hint}@${domain}`
}

export async function getAgencyMarketingDisplayName(pb: PocketBase, workspaceOwnerId: string): Promise<string> {
  try {
    const integ = await getAgencyEmailIntegration(pb, workspaceOwnerId)
    if (integ?.sender_name?.trim()) return integ.sender_name.trim()
  } catch {
    // ignore
  }
  try {
    const u = await pb.collection('users').getOne<{ name?: string; email?: string }>(workspaceOwnerId)
    const name = (u.name ?? '').trim()
    if (name) return name
    const em = (u.email ?? '').trim()
    if (em) return em.split('@')[0] || 'this agency'
  } catch {
    // ignore
  }
  return 'this agency'
}

export async function isMarketingEmailSuppressed(
  pb: PocketBase,
  workspaceOwnerId: string,
  email: string,
): Promise<boolean> {
  const em = normalizeMarketingEmail(email)
  if (!em.includes('@')) return false
  try {
    const row = await pb.collection('marketing_email_suppressions').getFirstListItem<MarketingSuppressionRow>(
      `user = "${escPbFilterId(workspaceOwnerId)}" && email = "${escEmailPb(em)}"`,
      { requestKey: `mkt_sup_${workspaceOwnerId}_${em}` },
    )
    return Boolean(row?.id)
  } catch {
    return false
  }
}

/** Load all suppressed emails for a workspace (lowercase). */
export async function loadMarketingSuppressedEmailSet(
  pb: PocketBase,
  workspaceOwnerId: string,
): Promise<Set<string>> {
  const out = new Set<string>()
  try {
    const rows = await pb.collection('marketing_email_suppressions').getFullList<MarketingSuppressionRow>({
      filter: `user = "${escPbFilterId(workspaceOwnerId)}"`,
      batch: 500,
    })
    for (const r of rows) {
      const em = normalizeMarketingEmail(r.email || '')
      if (em.includes('@')) out.add(em)
    }
  } catch {
    // collection missing
  }
  return out
}

export async function recordMarketingUnsubscribe(
  pb: PocketBase,
  opts: {
    workspaceOwnerId: string
    email: string
    clientId?: string | null
    source?: 'link' | 'one_click'
  },
): Promise<{ created: boolean; unsubscribedAt: string }> {
  const workspaceOwnerId = opts.workspaceOwnerId.trim()
  const email = normalizeMarketingEmail(opts.email)
  if (!workspaceOwnerId || !email.includes('@')) {
    throw createError({ statusCode: 400, message: 'Invalid unsubscribe request.' })
  }

  const unsubscribedAt = new Date().toISOString()
  const source = opts.source === 'one_click' ? 'link' : 'link'
  let created = false

  try {
    await pb.collection('marketing_email_suppressions').getFirstListItem(
      `user = "${escPbFilterId(workspaceOwnerId)}" && email = "${escEmailPb(email)}"`,
    )
  } catch {
    const clientId = typeof opts.clientId === 'string' ? opts.clientId.trim() : ''
    try {
      await pb.collection('marketing_email_suppressions').create({
        user: workspaceOwnerId,
        email,
        unsubscribed_at: unsubscribedAt,
        source,
        ...(clientId ? { client: clientId } : {}),
      })
      created = true
    } catch (e) {
      const err = e as { data?: { email?: { code?: string } }; message?: string }
      if (String(err?.message || '').includes('unique') || err?.data?.email?.code === 'validation_not_unique') {
        created = false
      } else {
        throw e
      }
    }
  }

  await logMarketingUnsubscribedOnCrm(pb, {
    workspaceOwnerId,
    email,
    clientId: opts.clientId,
    happenedAt: unsubscribedAt,
    firstTime: created,
  })

  return { created, unsubscribedAt }
}

export async function logMarketingUnsubscribedOnCrm(
  pb: PocketBase,
  opts: {
    workspaceOwnerId: string
    email: string
    clientId?: string | null
    happenedAt: string
    firstTime: boolean
  },
): Promise<void> {
  if (!opts.firstTime) return

  const email = normalizeMarketingEmail(opts.email)
  let clientId = typeof opts.clientId === 'string' ? opts.clientId.trim() : ''

  if (clientId) {
    try {
      const row = await pb.collection('crm_clients').getOne<{ user?: string }>(clientId)
      if (extractClientOwner(row) !== opts.workspaceOwnerId) clientId = ''
    } catch {
      clientId = ''
    }
  }

  if (!clientId) {
    try {
      const list = await pb.collection('crm_clients').getList<{ id: string }>(1, 1, {
        filter: `user = "${escPbFilterId(opts.workspaceOwnerId)}" && email = "${escEmailPb(email)}"`,
      })
      clientId = list.items[0]?.id ?? ''
    } catch {
      clientId = ''
    }
  }

  if (!clientId) return

  const summary = 'Unsubscribed from marketing emails (email campaigns).'
  try {
    await pb.collection('crm_contact_points').create({
      user: opts.workspaceOwnerId,
      client: clientId,
      kind: 'marketing_unsubscribed',
      happened_at: opts.happenedAt,
      summary,
    })
    await pb.collection('crm_clients').update(clientId, { last_activity_at: opts.happenedAt })
  } catch (e) {
    console.warn('[marketing-unsubscribe] CRM timeline log failed', e)
  }
}

function extractClientOwner(row: { user?: string }): string {
  return typeof row.user === 'string' ? row.user : ''
}

/** Agency user removes a suppression so the address can receive campaigns again. */
export async function clearMarketingSuppressionForEmail(
  pb: PocketBase,
  workspaceOwnerId: string,
  email: string,
): Promise<boolean> {
  const em = normalizeMarketingEmail(email)
  if (!em.includes('@')) return false
  try {
    const row = await pb.collection('marketing_email_suppressions').getFirstListItem<{ id: string }>(
      `user = "${escPbFilterId(workspaceOwnerId)}" && email = "${escEmailPb(em)}"`,
    )
    await pb.collection('marketing_email_suppressions').delete(row.id)
    return true
  } catch {
    return false
  }
}

export function publicAppBaseUrl(): string {
  try {
    const config = useRuntimeConfig()
    const url = String(config.public?.appUrl || config.appUrl || '').trim()
    if (url) return url.replace(/\/+$/, '')
  } catch {
    // ignore
  }
  const fromEnv = (process.env.APP_URL || process.env.NUXT_PUBLIC_APP_URL || '').trim()
  if (fromEnv) return fromEnv.replace(/\/+$/, '')
  return 'http://localhost:3000'
}

export function buildMarketingUnsubscribeUrls(token: string): {
  pageUrl: string
  oneClickUrl: string
} {
  const base = publicAppBaseUrl()
  const q = `t=${encodeURIComponent(token)}`
  return {
    pageUrl: `${base}/email/unsubscribe?${q}`,
    /** Mail client one-click (GET ?confirm=1 or POST to same path with ?t=). */
    oneClickUrl: `${base}/api/marketing/unsubscribe?${q}&confirm=1`,
  }
}

export function appendMarketingUnsubscribeBlockHtml(html: string, pageUrl: string): string {
  const body = html.trim()
  const href = pageUrl.replace(/&/g, '&amp;').replace(/"/g, '&quot;')
  const block = `<p style="margin-top:1.25em;font-size:12px;line-height:1.5;color:#6b7280;text-align:center;">You received this marketing email from your agency contact. <a href="${href}" style="color:#6b7280;">Unsubscribe</a> from future campaign emails.</p>`
  if (!body) return block
  if (/unsubscribe/i.test(body) && pageUrl && body.includes(pageUrl)) return body
  return `${body}\n${block}`
}