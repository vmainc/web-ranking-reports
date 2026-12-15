import type PocketBase from 'pocketbase'
import type { EmailCampaignStatus } from '~/types'

export type EmailCampaignRow = {
  id: string
  name: string
  subject: string
  body_html: string
  status: string
  send_at?: string | null
  sent_at?: string | null
  created_by: string
  created: string
  updated: string
}

export async function getOwnedEmailCampaign(
  pb: PocketBase,
  campaignId: string,
  userId: string,
): Promise<EmailCampaignRow> {
  let row: EmailCampaignRow
  try {
    row = await pb.collection('email_campaigns').getOne<EmailCampaignRow>(campaignId)
  } catch {
    throw createError({ statusCode: 404, message: 'Campaign not found' })
  }
  if (row.created_by !== userId) {
    throw createError({ statusCode: 404, message: 'Campaign not found' })
  }
  return row
}

const EDITABLE: EmailCampaignStatus[] = ['draft', 'scheduled']

export function campaignIsEditable(status: string): boolean {
  return EDITABLE.includes(status as EmailCampaignStatus)
}

export function assertCampaignEditable(row: EmailCampaignRow): void {
  if (!campaignIsEditable(row.status)) {
    throw createError({
      statusCode: 400,
      message: `Cannot edit a campaign with status “${row.status}”. Only drafts and scheduled campaigns can be changed.`,
    })
  }
}

export function assertCampaignDeletable(row: EmailCampaignRow): void {
  if (row.status === 'sending') {
    throw createError({
      statusCode: 400,
      message: 'This campaign is sending right now. Wait until it finishes, then you can delete it.',
    })
  }
}