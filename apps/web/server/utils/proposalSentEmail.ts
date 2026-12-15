import type PocketBase from 'pocketbase'
import { sendTransactionalEmail } from '~/server/utils/sendTransactionalEmail'

export async function sendProposalLinkToClientEmail(
  pb: PocketBase,
  opts: {
    ownerId: string
    toEmail: string
    clientName: string
    proposalTitle: string
    publicUrl: string
    /** Internal preview: same template, sent only to the agency user. */
    isTest?: boolean
  },
): Promise<void> {
  const { ownerId, toEmail, proposalTitle, publicUrl, clientName } = opts
  const email = toEmail.trim().toLowerCase()
  if (!email.includes('@')) {
    throw createError({ statusCode: 400, message: 'Client has no valid email address.' })
  }

  const config = useRuntimeConfig()
  const appUrl = String(config.public?.appUrl || config.appUrl || 'http://localhost:3000').replace(/\/+$/, '')
  let appName = 'Web Ranking Reports'
  try {
    const s = (await pb.settings.getAll()) as { meta?: { appName?: string } }
    if (s.meta?.appName) appName = s.meta.appName
  } catch {
    // ignore
  }

  const owner = await pb.collection('users').getOne<{ email?: string; name?: string }>(ownerId).catch(() => null)
  const agencyName =
    (typeof owner?.name === 'string' && owner.name.trim()) ||
    (typeof owner?.email === 'string' ? owner.email.split('@')[0] : 'Our team')

  const clientLabel = clientName.trim() || 'there'
  const testBanner = opts.isTest
    ? `<div style="margin:0 0 16px;padding:12px 16px;border-radius:8px;background:#fef3c7;border:1px solid #fcd34d;font-size:14px;line-height:1.5;color:#92400e;"><strong>Internal test only.</strong> This message was sent to you so you can preview the client email. It was <strong>not</strong> sent to ${clientLabel.replace(/</g, '')}.</div>`
    : undefined

  await sendTransactionalEmail(
    pb,
    'proposal_sent_to_client',
    email,
    {
      APP_NAME: appName,
      APP_URL: appUrl,
      AGENCY_NAME: agencyName,
      CLIENT_NAME: clientLabel,
      PROPOSAL_TITLE: proposalTitle || 'Your proposal',
      PROPOSAL_URL: publicUrl,
    },
    {
      agencyOwnerId: ownerId,
      replyTo: typeof owner?.email === 'string' ? owner.email : undefined,
      subjectPrefix: opts.isTest ? '[Test] ' : undefined,
      htmlBanner: testBanner,
    },
  )
}