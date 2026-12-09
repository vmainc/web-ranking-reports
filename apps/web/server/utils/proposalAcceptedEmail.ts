import type PocketBase from 'pocketbase'
import { getAdminEmails } from '~/server/utils/pbServer'
import { sendTransactionalEmail } from '~/server/utils/sendTransactionalEmail'
import type { Proposal } from '~/types'

function formatMoney(n: number | null | undefined, currency = 'USD') {
  const v = Number(n)
  if (!Number.isFinite(v)) return '—'
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: currency || 'USD' }).format(v)
  } catch {
    return `$${v.toLocaleString('en-US')}`
  }
}

/** Notify agency owner and platform admins when a proposal is accepted. */
export async function sendProposalAcceptedNotificationEmails(
  pb: PocketBase,
  opts: {
    ownerId: string
    proposal: Proposal
    clientName?: string
    acceptedByName: string
    acceptedByEmail?: string | null
    publicToken?: string | null
  },
): Promise<void> {
  const { ownerId, proposal, acceptedByName, acceptedByEmail } = opts
  const config = useRuntimeConfig()
  const appUrl = String(config.public?.appUrl || config.appUrl || 'http://localhost:3000').replace(/\/+$/, '')
  let appName = 'Web Ranking Reports'
  try {
    const s = (await pb.settings.getAll()) as { meta?: { appName?: string } }
    if (s.meta?.appName) appName = s.meta.appName
  } catch {
    // ignore
  }

  const owner = await pb.collection('users').getOne<{ email?: string; name?: string }>(ownerId).catch(() => null)
  const ownerEmail = typeof owner?.email === 'string' ? owner.email.trim().toLowerCase() : ''
  const agencyName =
    (typeof owner?.name === 'string' && owner.name.trim()) ||
    (ownerEmail ? ownerEmail.split('@')[0] : 'Agency')

  const recipients = new Set<string>()
  if (ownerEmail) recipients.add(ownerEmail)
  for (const admin of getAdminEmails()) {
    const e = admin.trim().toLowerCase()
    if (e) recipients.add(e)
  }
  if (!recipients.size) return

  const token = opts.publicToken || proposal.public_token || ''
  const publicUrl = token ? `${appUrl}/p/${token}` : ''
  const crmUrl = `${appUrl}/crm/proposals/${proposal.id}`
  const clientName = opts.clientName?.trim() || 'Client'
  const vars: Record<string, string> = {
    APP_NAME: appName,
    APP_URL: appUrl,
    AGENCY_NAME: agencyName,
    PROPOSAL_TITLE: proposal.title || 'Proposal',
    CLIENT_NAME: clientName,
    ACCEPTED_BY_NAME: acceptedByName,
    ACCEPTED_BY_EMAIL: acceptedByEmail?.trim() || '—',
    PROPOSAL_TOTAL: formatMoney(proposal.total, proposal.currency || 'USD'),
    CRM_URL: crmUrl,
    PUBLIC_URL: publicUrl || crmUrl,
  }

  for (const to of recipients) {
    try {
      await sendTransactionalEmail(pb, 'proposal_accepted_notify', to, vars, { agencyOwnerId: ownerId })
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e)
      console.warn(`[proposal-accepted-email] failed to=${to}:`, msg.slice(0, 240))
    }
  }
}