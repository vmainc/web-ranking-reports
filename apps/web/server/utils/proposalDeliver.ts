import type PocketBase from 'pocketbase'
import { logCrmEmailSent } from '~/server/utils/logCrmEmailSent'
import { logProposalActivity } from '~/server/utils/proposals'
import { sendProposalLinkToClientEmail } from '~/server/utils/proposalSentEmail'

export type DeliverPublishedProposalResult = {
  contactLogged: boolean
  emailSent: boolean
  emailSkippedReason?: string
}

/**
 * After a proposal is published: attach link + sent time on the CRM contact timeline, optionally email the client.
 */
export async function deliverPublishedProposal(
  pb: PocketBase,
  opts: {
    crmOwnerId: string
    clientId: string
    proposalTitle: string
    publicUrl: string
    sentAt: string
    sendEmail?: boolean
    emailSubject?: string
    /** Set false when resending email only (timeline already has proposal_sent). */
    logToTimeline?: boolean
  },
): Promise<DeliverPublishedProposalResult> {
  const { crmOwnerId, clientId, proposalTitle, publicUrl, sentAt } = opts
  const title = (proposalTitle || 'Proposal').trim()
  const summary = `Proposal sent: ${title}\n${publicUrl}`

  const result: DeliverPublishedProposalResult = { contactLogged: false, emailSent: false }
  if (opts.logToTimeline !== false) {
    await logProposalActivity(pb, crmOwnerId, clientId, 'proposal_sent', summary, sentAt)
    result.contactLogged = true
  }

  if (opts.sendEmail === false) {
    result.emailSkippedReason = 'send_email disabled'
    return result
  }

  let client: { email?: string; name?: string; company?: string; first_name?: string; last_name?: string }
  try {
    client = await pb.collection('crm_clients').getOne(clientId)
  } catch {
    result.emailSkippedReason = 'client not found'
    return result
  }

  const toEmail = String(client.email || '').trim()
  if (!toEmail) {
    result.emailSkippedReason = 'no client email on file'
    return result
  }

  const clientName =
    String(client.company || '').trim() ||
    [client.first_name, client.last_name].filter(Boolean).join(' ').trim() ||
    String(client.name || '').trim() ||
    'there'

  const subject = (opts.emailSubject || `Your proposal: ${title}`).trim()

  try {
    await sendProposalLinkToClientEmail(pb, {
      ownerId: crmOwnerId,
      toEmail,
      clientName,
      proposalTitle: title,
      publicUrl,
    })
    await logCrmEmailSent(pb, {
      crmOwnerId,
      clientId,
      recipientEmail: toEmail,
      subject,
      context: `Proposal — ${title}`,
      happenedAt: sentAt,
    })
    result.emailSent = true
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e)
    result.emailSkippedReason = msg.slice(0, 200)
    console.warn('[proposal-deliver] client email failed:', msg.slice(0, 300))
  }

  try {
    const row = await pb.collection('crm_clients').getOne(clientId)
    if ((row as { status?: string }).status === 'lead') {
      const stage = (row as { pipeline_stage?: string }).pipeline_stage
      if (stage && !['proposal', 'won', 'lost'].includes(stage)) {
        await pb.collection('crm_clients').update(clientId, { pipeline_stage: 'proposal' })
      }
    }
  } catch {
    // ignore pipeline update
  }

  return result
}