import { getAdminPb, adminAuth, getUserIdFromRequest } from '~/server/utils/pbServer'
import { emailCampaignsSetupHint } from '~/server/utils/emailCampaignsPb'

async function hasCollection(pb: ReturnType<typeof getAdminPb>, name: string): Promise<boolean> {
  try {
    const list = await pb.collections.getFullList()
    return list.some((c) => c.name === name)
  } catch {
    return false
  }
}

/** Logged-in: whether PocketBase has campaign collections (explains save vs test-email). */
export default defineEventHandler(async (event) => {
  const userId = await getUserIdFromRequest(event)
  if (!userId) throw createError({ statusCode: 401, message: 'Unauthorized' })

  const pb = getAdminPb()
  await adminAuth(pb)

  const [emailCampaigns, emailRecipients, marketingSuppressions] = await Promise.all([
    hasCollection(pb, 'email_campaigns'),
    hasCollection(pb, 'email_recipients'),
    hasCollection(pb, 'marketing_email_suppressions'),
  ])

  const ready = emailCampaigns && emailRecipients
  return {
    ready,
    emailCampaigns,
    emailRecipients,
    marketingSuppressions,
    setupMessage: ready ? null : emailCampaignsSetupHint,
  }
})