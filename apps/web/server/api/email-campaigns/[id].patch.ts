import { readBody, getRouterParam } from 'h3'
import { getAdminPb, adminAuth, getUserIdFromRequest } from '~/server/utils/pbServer'
import { requireCrmOwnerId } from '~/server/utils/workspace'
import { dedupeRecipientsByEmail, resolveCampaignRecipients, type RecipientResolutionMode } from '~/server/utils/emailCampaignRecipients'
import { throwEmailCampaignsSetupError } from '~/server/utils/emailCampaignsPb'
import {
  assertCampaignEditable,
  getOwnedEmailCampaign,
} from '~/server/utils/emailCampaignAccess'
import { replaceCampaignRecipients } from '~/server/utils/emailCampaignRecipientsSync'

type Action = 'draft' | 'send_now' | 'schedule'

export default defineEventHandler(async (event) => {
  if (getMethod(event) !== 'PATCH') throw createError({ statusCode: 405, message: 'Method Not Allowed' })

  const userId = await getUserIdFromRequest(event)
  if (!userId) throw createError({ statusCode: 401, message: 'Unauthorized' })

  const id = getRouterParam(event, 'id')?.trim()
  if (!id) throw createError({ statusCode: 400, message: 'Campaign id required' })

  const body = (await readBody(event).catch(() => ({}))) as {
    name?: string
    subject?: string
    bodyHtml?: string
    recipientMode?: RecipientResolutionMode
    siteId?: string
    tag?: string
    action?: Action
    sendAt?: string
  }

  const name = body?.name?.trim() ?? ''
  const subject = body?.subject?.trim() ?? ''
  const bodyHtml = body?.bodyHtml?.trim() ?? ''
  if (!name) throw createError({ statusCode: 400, message: 'Campaign name is required' })
  if (!subject) throw createError({ statusCode: 400, message: 'Subject is required' })
  if (!bodyHtml) throw createError({ statusCode: 400, message: 'Email body is required' })

  const recipientMode = body?.recipientMode ?? 'all'
  if (!['all', 'site', 'tag'].includes(recipientMode)) {
    throw createError({ statusCode: 400, message: 'Invalid recipient mode' })
  }
  if (recipientMode === 'site' && !(body?.siteId ?? '').trim()) {
    throw createError({ statusCode: 400, message: 'siteId is required for site filter' })
  }
  if (recipientMode === 'tag' && !(body?.tag ?? '').trim()) {
    throw createError({ statusCode: 400, message: 'tag is required for tag filter' })
  }

  const action = body?.action ?? 'draft'
  if (!['draft', 'send_now', 'schedule'].includes(action)) {
    throw createError({ statusCode: 400, message: 'Invalid action' })
  }

  const sendAt = (body?.sendAt ?? '').trim()
  if (action === 'schedule') {
    if (!sendAt) throw createError({ statusCode: 400, message: 'sendAt is required for scheduled campaigns' })
    const t = new Date(sendAt).getTime()
    if (Number.isNaN(t) || t <= Date.now()) {
      throw createError({ statusCode: 400, message: 'sendAt must be a future time' })
    }
  }

  const pb = getAdminPb()
  await adminAuth(pb)

  const existing = await getOwnedEmailCampaign(pb, id, userId)
  assertCampaignEditable(existing)

  const crmOwnerId = await requireCrmOwnerId(pb, userId)

  let rawContacts: Awaited<ReturnType<typeof resolveCampaignRecipients>>
  try {
    rawContacts = await resolveCampaignRecipients(pb, crmOwnerId, {
      mode: recipientMode,
      siteId: body?.siteId?.trim(),
      tag: body?.tag?.trim(),
    })
  } catch (e) {
    throwEmailCampaignsSetupError(e)
  }
  const contacts = dedupeRecipientsByEmail(rawContacts)

  if ((action === 'send_now' || action === 'schedule') && !contacts.length) {
    throw createError({
      statusCode: 400,
      message:
        'No one in this audience can receive a campaign email. Add CRM contacts with email addresses, or check that they have not unsubscribed from marketing emails.',
    })
  }

  let status: 'draft' | 'scheduled' | 'sending' = 'draft'
  let sendAtStored: string | null = null
  if (action === 'schedule') {
    status = 'scheduled'
    sendAtStored = new Date(sendAt).toISOString()
  } else if (action === 'send_now') {
    status = 'sending'
  }

  try {
    await pb.collection('email_campaigns').update(id, {
      name,
      subject,
      body_html: bodyHtml,
      status,
      send_at: sendAtStored,
      ...(action === 'send_now' ? { sent_at: null } : {}),
    })
  } catch (e) {
    throwEmailCampaignsSetupError(e)
  }

  if (action === 'draft' || action === 'schedule' || action === 'send_now') {
    await replaceCampaignRecipients(pb, id, contacts)
  }

  try {
    return { campaign: await pb.collection('email_campaigns').getOne(id) }
  } catch (e) {
    throwEmailCampaignsSetupError(e)
  }
})