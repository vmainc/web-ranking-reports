import { getAdminPb, adminAuth, getUserIdFromRequest } from '~/server/utils/pbServer'
import { requireCrmOwnerId } from '~/server/utils/workspace'
import { assertProposalOwned, ensureProposalPreviewLink } from '~/server/utils/proposals'

/** After generate: ensure share token + agency branding on the proposal for step-2 review link. */
export default defineEventHandler(async (event) => {
  if (getMethod(event) !== 'POST') throw createError({ statusCode: 405, message: 'Method Not Allowed' })
  const userId = await getUserIdFromRequest(event)
  if (!userId) throw createError({ statusCode: 401, message: 'Unauthorized' })
  const pb = getAdminPb()
  await adminAuth(pb)
  const crmOwnerId = await requireCrmOwnerId(pb, userId)
  const id = getRouterParam(event, 'id')
  if (!id) throw createError({ statusCode: 400, message: 'Missing id' })

  const existing = await assertProposalOwned(pb, id, crmOwnerId)
  const status = String((existing as { status?: string }).status || '')
  if (status !== 'draft') {
    throw createError({ statusCode: 400, message: 'Only draft proposals can prepare a preview link' })
  }

  const proposal = await ensureProposalPreviewLink(pb, existing as never, crmOwnerId)
  const config = useRuntimeConfig()
  const appUrl = String(config.public?.appUrl || config.appUrl || 'http://localhost:3000').replace(/\/+$/, '')
  const token = String((proposal as { public_token?: string }).public_token || '')
  const public_url = token ? `${appUrl}/p/${token}` : ''
  return { proposal, public_token: token, public_url }
})