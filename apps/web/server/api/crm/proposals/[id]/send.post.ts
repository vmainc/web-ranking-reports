import { getAdminPb, adminAuth, getUserIdFromRequest } from '~/server/utils/pbServer'
import { extractPocketBaseRelationId, requireCrmOwnerId } from '~/server/utils/workspace'
import {
  assertProposalOwned,
  freezeProposalSnapshot,
  newPublicToken,
} from '~/server/utils/proposals'
import { deliverPublishedProposal } from '~/server/utils/proposalDeliver'

/** Mark draft as sent, freeze snapshot if needed, ensure public share token. */
export default defineEventHandler(async (event) => {
  if (getMethod(event) !== 'POST') throw createError({ statusCode: 405, message: 'Method Not Allowed' })
  const userId = await getUserIdFromRequest(event)
  if (!userId) throw createError({ statusCode: 401, message: 'Unauthorized' })
  const pb = getAdminPb()
  await adminAuth(pb)
  const crmOwnerId = await requireCrmOwnerId(pb, userId)
  const id = getRouterParam(event, 'id')
  if (!id) throw createError({ statusCode: 400, message: 'Missing id' })

  let existing = await assertProposalOwned(pb, id, crmOwnerId)
  const status = String((existing as { status?: string }).status || '')
  if (!['draft', 'sent', 'viewed'].includes(status)) {
    throw createError({ statusCode: 400, message: 'Proposal cannot be sent in its current status' })
  }

  if (status === 'draft') {
    const hasDeck = !!(existing as { presentation_json?: unknown }).presentation_json
    const itemRows = await pb.collection('proposal_items').getFullList({
      filter: `proposal = "${id.replace(/"/g, '\\"')}"`,
      fields: 'id',
      batch: 1,
    })
    if (!hasDeck && !itemRows.length) {
      throw createError({
        statusCode: 400,
        message: 'Generate and approve the proposal before sending to the client.',
      })
    }
    const hasSnapshot = !!(existing as { snapshot_json?: unknown }).snapshot_json
    if (!hasSnapshot) {
      existing = await freezeProposalSnapshot(
        pb,
        existing as { id: string; client?: unknown; site?: unknown },
        crmOwnerId,
      )
    }
  }

  const token =
    typeof (existing as { public_token?: string }).public_token === 'string' &&
    (existing as { public_token?: string }).public_token
      ? (existing as { public_token: string }).public_token
      : newPublicToken()

  const body = (await readBody(event).catch(() => ({}))) as { send_email?: boolean }
  const sendEmail = body.send_email !== false
  const newlyPublished = status === 'draft'
  const sentAt = newlyPublished
    ? new Date().toISOString()
    : String((existing as { sent_at?: string }).sent_at || new Date().toISOString())

  const proposal = await pb.collection('proposals').update(id, {
    status: newlyPublished ? 'sent' : status,
    public_token: token,
    sent_at: sentAt,
  })

  const config = useRuntimeConfig()
  const appUrl = String(config.public?.appUrl || config.appUrl || 'http://localhost:3000').replace(/\/+$/, '')
  const public_url = `${appUrl}/p/${token}`

  const clientId = extractPocketBaseRelationId((existing as { client?: unknown }).client)
  let delivery: Awaited<ReturnType<typeof deliverPublishedProposal>> | null = null
  if (clientId && newlyPublished) {
    delivery = await deliverPublishedProposal(pb, {
      crmOwnerId,
      clientId,
      proposalTitle: String((existing as { title?: string }).title || id),
      publicUrl: public_url,
      sentAt,
      sendEmail,
    })
  } else if (clientId && sendEmail) {
    delivery = await deliverPublishedProposal(pb, {
      crmOwnerId,
      clientId,
      proposalTitle: String((existing as { title?: string }).title || id),
      publicUrl: public_url,
      sentAt,
      sendEmail: true,
      logToTimeline: false,
    })
  }

  return { proposal, public_token: token, public_url, delivery }
})
