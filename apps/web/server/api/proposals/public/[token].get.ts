import { getAdminPb, adminAuth } from '~/server/utils/pbServer'
import { extractPocketBaseRelationId } from '~/server/utils/workspace'
import {
  findProposalByPublicToken,
  isProposalBrandingIncomplete,
  listProposalItems,
  loadFrozenBranding,
  PUBLIC_VIEWABLE_STATUSES,
  toPublicProposalDto,
} from '~/server/utils/proposals'
import { applyPublicProposalLogoUrl } from '~/server/utils/proposalAgencyLogo'
import type { ProposalStatus } from '~/types'

export default defineEventHandler(async (event) => {
  const token = getRouterParam(event, 'token')
  if (!token) throw createError({ statusCode: 400, message: 'Missing token' })

  const pb = getAdminPb()
  await adminAuth(pb)
  const proposal = await findProposalByPublicToken(pb, token)
  if (!proposal) throw createError({ statusCode: 404, message: 'Proposal not found' })

  const status = proposal.status as ProposalStatus
  // Token is a capability URL — allow draft for agency PDF/preview via same token.
  if (status === 'superseded' || status === 'expired') {
    throw createError({ statusCode: 404, message: 'Proposal not found' })
  }
  if (!PUBLIC_VIEWABLE_STATUSES.includes(status) && status !== 'draft') {
    throw createError({ statusCode: 404, message: 'Proposal not found' })
  }
  if (proposal.valid_until && status !== 'accepted' && status !== 'draft') {
    const until = new Date(proposal.valid_until).getTime()
    if (Number.isFinite(until) && until < Date.now()) {
      throw createError({ statusCode: 410, message: 'This proposal has expired' })
    }
  }

  const ownerId = extractPocketBaseRelationId((proposal as { user?: unknown }).user)
  if (ownerId && isProposalBrandingIncomplete((proposal as { branding_json?: unknown }).branding_json)) {
    ;(proposal as { branding_json?: unknown }).branding_json = await loadFrozenBranding(pb, ownerId)
  }

  const config = useRuntimeConfig()
  const appUrl = String(config.public?.appUrl || config.appUrl || 'http://localhost:3000')
  const brandingBase =
    ((proposal as { branding_json?: Record<string, unknown> }).branding_json as Record<string, unknown>) || {}
  ;(proposal as { branding_json?: unknown }).branding_json = await applyPublicProposalLogoUrl(
    pb,
    brandingBase,
    appUrl,
    token,
  )

  const items = await listProposalItems(pb, proposal.id)
  try {
    return { proposal: toPublicProposalDto(proposal, items) }
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Proposal render failed'
    throw createError({ statusCode: 500, message: msg })
  }
})