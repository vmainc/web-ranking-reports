import { getRouterParam } from 'h3'
import { getAdminPb, adminAuth } from '~/server/utils/pbServer'
import { findProposalByPublicToken } from '~/server/utils/proposals'
import { fetchAgencyLogoBytes } from '~/server/utils/proposalAgencyLogo'

/** Public agency logo for proposal deck / classic view (capability URL — same token as /p/:token). */
export default defineEventHandler(async (event) => {
  const token = getRouterParam(event, 'token')?.trim()
  if (!token) throw createError({ statusCode: 400, message: 'Missing token' })

  const pb = getAdminPb()
  await adminAuth(pb)

  const proposal = await findProposalByPublicToken(pb, token)
  if (!proposal) throw createError({ statusCode: 404, message: 'Proposal not found' })

  const file = await fetchAgencyLogoBytes(pb)
  if (!file) throw createError({ statusCode: 404, message: 'No logo' })

  setResponseHeaders(event, {
    'Content-Type': file.contentType,
    'Cache-Control': 'public, max-age=86400',
  })
  return file.buffer
})