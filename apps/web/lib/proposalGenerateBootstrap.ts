import type { ProposalEngagementType } from '~/lib/proposalEngagement'

export type ProposalGenerateBootstrap = {
  engagement_type: ProposalEngagementType
  quoted_price: string
  quoted_monthly_price?: string
  notes: string
}

const keyFor = (proposalId: string) => `wrr-proposal-gen:${proposalId}`

export function stashProposalGenerateBootstrap(proposalId: string, data: ProposalGenerateBootstrap) {
  if (!import.meta.client) return
  sessionStorage.setItem(keyFor(proposalId), JSON.stringify(data))
}

export function takeProposalGenerateBootstrap(proposalId: string): ProposalGenerateBootstrap | null {
  if (!import.meta.client) return null
  const key = keyFor(proposalId)
  const raw = sessionStorage.getItem(key)
  if (!raw) return null
  sessionStorage.removeItem(key)
  try {
    return JSON.parse(raw) as ProposalGenerateBootstrap
  } catch {
    return null
  }
}