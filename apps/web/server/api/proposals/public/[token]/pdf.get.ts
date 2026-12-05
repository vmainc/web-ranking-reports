import { getAdminPb, adminAuth } from '~/server/utils/pbServer'
import { findProposalByPublicToken, PUBLIC_VIEWABLE_STATUSES } from '~/server/utils/proposals'
import { generateProposalPdfBuffer } from '~/server/utils/proposalPdf'
import type { ProposalStatus } from '~/types'

/** Client PDF download from the public proposal link (sent / viewed / accepted). */
export default defineEventHandler(async (event) => {
  const token = getRouterParam(event, 'token')
  if (!token) throw createError({ statusCode: 400, message: 'Missing token' })

  const pb = getAdminPb()
  await adminAuth(pb)
  const proposal = await findProposalByPublicToken(pb, token)
  if (!proposal) throw createError({ statusCode: 404, message: 'Proposal not found' })

  const status = proposal.status as ProposalStatus
  if (!PUBLIC_VIEWABLE_STATUSES.includes(status)) {
    throw createError({
      statusCode: 403,
      message: 'PDF download is available after the agency publishes this proposal.',
    })
  }

  const config = useRuntimeConfig()
  const appUrl = String(config.public?.appUrl || config.appUrl || 'http://localhost:3000').replace(/\/+$/, '')
  const { buffer, filename } = await generateProposalPdfBuffer({
    appUrl,
    publicToken: token,
    title: proposal.title,
  })

  return new Response(new Uint8Array(buffer), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${filename.replace(/"/g, '')}"`,
    },
  })
})