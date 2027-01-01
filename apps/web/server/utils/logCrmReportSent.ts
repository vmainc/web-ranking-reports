import type PocketBase from 'pocketbase'
import { formatPocketBaseError } from '~/server/utils/pocketBaseError'
import { extractPocketBaseRelationId } from '~/server/utils/workspace'

type CrmClientRow = {
  id: string
  email?: string | null
  site?: unknown
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase()
}

function clientEmail(client: CrmClientRow): string {
  return typeof client.email === 'string' ? normalizeEmail(client.email) : ''
}

function clientSiteId(client: CrmClientRow): string {
  return extractPocketBaseRelationId(client.site)
}

/** PocketBase date fields accept ISO strings; keep a stable UTC value. */
export function crmHappenedAt(iso?: string): string {
  const d = iso ? new Date(iso) : new Date()
  if (Number.isNaN(d.getTime())) return new Date().toISOString()
  return d.toISOString()
}

/**
 * After a report email is delivered, append a CRM timeline entry when we can match a client
 * by linked site and/or recipient email.
 */
export async function logCrmReportSent(
  pb: PocketBase,
  opts: {
    crmOwnerId: string
    siteId: string
    recipientEmail: string
    reportLabel: string
    happenedAt?: string
  },
): Promise<void> {
  const { crmOwnerId, siteId, reportLabel } = opts
  const recipient = normalizeEmail(opts.recipientEmail)
  if (!recipient || !recipient.includes('@')) return

  const happenedAt = crmHappenedAt(opts.happenedAt)

  let clients: CrmClientRow[] = []
  try {
    clients = await pb.collection('crm_clients').getFullList<CrmClientRow>({
      filter: `user = ${JSON.stringify(crmOwnerId)}`,
      fields: 'id,email,site',
    })
  } catch (e) {
    console.warn('[crm] log report_sent client lookup failed', {
      siteId,
      recipient,
      error: formatPocketBaseError(e),
    })
    return
  }

  const bySite = clients.find((c) => clientSiteId(c) === siteId)
  const byEmail = clients.find((c) => clientEmail(c) === recipient)
  const client = bySite ?? byEmail
  if (!client) {
    console.info('[crm] log report_sent skipped; no CRM client matched', { siteId, recipient })
    return
  }

  const summary = (reportLabel.trim() || 'Report emailed').slice(0, 5000)

  try {
    await pb.collection('crm_contact_points').create({
      user: crmOwnerId,
      client: client.id,
      kind: 'report_sent',
      happened_at: happenedAt,
      summary,
    })
  } catch (e) {
    console.warn('[crm] log report_sent failed', {
      clientId: client.id,
      siteId,
      recipient,
      kind: 'report_sent',
      error: formatPocketBaseError(e),
    })
    return
  }

  try {
    await pb.collection('crm_clients').update(client.id, { last_activity_at: happenedAt })
  } catch (e) {
    console.warn('[crm] log report_sent saved, but last_activity_at update failed', {
      clientId: client.id,
      error: formatPocketBaseError(e),
    })
  }
}
