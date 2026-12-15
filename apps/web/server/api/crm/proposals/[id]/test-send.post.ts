import { readBody, getRouterParam } from 'h3'
import {
  getAdminPb,
  adminAuth,
  getUserIdFromRequest,
  getUserEmailForUserId,
} from '~/server/utils/pbServer'
import { extractPocketBaseRelationId, requireCrmOwnerId } from '~/server/utils/workspace'
import { assertProposalOwned, ensureProposalPreviewLink } from '~/server/utils/proposals'
import { sendProposalLinkToClientEmail } from '~/server/utils/proposalSentEmail'
import { isValidEmailAddress } from '~/server/services/email/agencyEmailIntegration'
import { assertRateLimit } from '~/server/utils/emailSendingRateLimit'

/** Send the client proposal email template to the logged-in user (draft stays draft). */
export default defineEventHandler(async (event) => {
  if (getMethod(event) !== 'POST') throw createError({ statusCode: 405, message: 'Method Not Allowed' })

  const userId = await getUserIdFromRequest(event)
  if (!userId) throw createError({ statusCode: 401, message: 'Unauthorized' })

  assertRateLimit({
    key: `proposal-test-send:${userId}`,
    limit: 12,
    windowMs: 15 * 60 * 1000,
    message: 'Too many proposal test emails. Try again in a few minutes.',
  })

  const id = getRouterParam(event, 'id')?.trim()
  if (!id) throw createError({ statusCode: 400, message: 'Missing id' })

  const body = (await readBody(event).catch(() => ({}))) as { to?: string }
  let to = typeof body.to === 'string' ? body.to.trim().toLowerCase() : ''
  if (!to) {
    to = (await getUserEmailForUserId(event, userId)).trim().toLowerCase()
  }

  const pb = getAdminPb()
  await adminAuth(pb)
  if (!to) {
    try {
      const u = await pb.collection('users').getOne<{ email?: string }>(userId)
      to = (u.email || '').trim().toLowerCase()
    } catch {
      // ignore
    }
  }
  if (!to || !isValidEmailAddress(to)) {
    throw createError({ statusCode: 400, message: 'A valid test recipient email is required.' })
  }

  const crmOwnerId = await requireCrmOwnerId(pb, userId)
  let existing = await assertProposalOwned(pb, id, crmOwnerId)
  const status = String((existing as { status?: string }).status || '')
  if (!['draft', 'sent', 'viewed'].includes(status)) {
    throw createError({ statusCode: 400, message: 'Cannot send a test email for this proposal status.' })
  }

  const hasDeck = !!(existing as { presentation_json?: unknown }).presentation_json
  const itemRows = await pb.collection('proposal_items').getFullList({
    filter: `proposal = "${id.replace(/"/g, '\\"')}"`,
    fields: 'id',
    batch: 1,
  })
  if (!hasDeck && !itemRows.length) {
    throw createError({
      statusCode: 400,
      message: 'Generate the proposal content before sending a test email.',
    })
  }

  if (status === 'draft') {
    existing = await ensureProposalPreviewLink(pb, existing as never, crmOwnerId)
  }

  const token = String((existing as { public_token?: string }).public_token || '').trim()
  if (!token) {
    throw createError({ statusCode: 400, message: 'Proposal preview link is not ready yet. Save the proposal and try again.' })
  }

  const config = useRuntimeConfig()
  const appUrl = String(config.public?.appUrl || config.appUrl || 'http://localhost:3000').replace(/\/+$/, '')
  const publicUrl = `${appUrl}/p/${token}`
  const proposalTitle = String((existing as { title?: string }).title || 'Proposal').trim()

  const clientId = extractPocketBaseRelationId((existing as { client?: unknown }).client)
  let clientName = 'your client'
  if (clientId) {
    try {
      const client = await pb.collection('crm_clients').getOne<{
        email?: string
        name?: string
        company?: string
        first_name?: string
        last_name?: string
      }>(clientId)
      clientName =
        String(client.company || '').trim() ||
        [client.first_name, client.last_name].filter(Boolean).join(' ').trim() ||
        String(client.name || '').trim() ||
        'your client'
    } catch {
      // keep default
    }
  }

  await sendProposalLinkToClientEmail(pb, {
    ownerId: crmOwnerId,
    toEmail: to,
    clientName,
    proposalTitle,
    publicUrl,
    isTest: true,
  })

  return { ok: true, to, public_url: publicUrl }
})