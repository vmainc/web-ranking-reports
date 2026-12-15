import type PocketBase from 'pocketbase'
import type { CrmClient } from '~/types'
import { escPbFilterId } from '~/server/utils/workspace'
import { throwEmailCampaignsSetupError } from '~/server/utils/emailCampaignsPb'

export async function replaceCampaignRecipients(
  pb: PocketBase,
  campaignId: string,
  contacts: CrmClient[],
): Promise<void> {
  const escId = escPbFilterId(campaignId)
  let existing: { id: string }[] = []
  try {
    existing = await pb.collection('email_recipients').getFullList<{ id: string }>({
      filter: `campaign = "${escId}"`,
    })
  } catch (e) {
    throwEmailCampaignsSetupError(e)
  }
  for (const r of existing) {
    try {
      await pb.collection('email_recipients').delete(r.id)
    } catch (e) {
      throwEmailCampaignsSetupError(e)
    }
  }
  for (const c of contacts) {
    const email = (c.email ?? '').trim()
    if (!email) continue
    try {
      await pb.collection('email_recipients').create({
        campaign: campaignId,
        contact: c.id,
        email,
        status: 'pending',
        sent_at: null,
      })
    } catch (e) {
      throwEmailCampaignsSetupError(e)
    }
  }
}