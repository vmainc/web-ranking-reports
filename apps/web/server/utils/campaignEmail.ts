import type PocketBase from 'pocketbase'
import type { CrmClient } from '~/types'
import { sendHtmlEmail } from '~/server/utils/smtpSend'
import { createMarketingUnsubscribeToken } from '~/server/utils/marketingUnsubscribeToken'
import {
  appendMarketingUnsubscribeBlockHtml,
  buildMarketingUnsubscribeUrls,
} from '~/server/utils/marketingEmailSuppression'
import {
  getAgencyEmailIntegration,
  sanitizeHtmlTemplate,
} from '~/server/services/email/agencyEmailIntegration'
import { sendReportViaAgencyProvider } from '~/server/services/email/sendReportViaAgencyProvider'
import { EmailDeliveryError } from '~/server/services/email/types'

/** Append agency marketing footer from Agency → Email Sending (campaign blasts only). */
export function appendCampaignFooterHtml(bodyHtml: string, footerHtml: string): string {
  const body = bodyHtml.trim()
  const foot = footerHtml.trim()
  if (!foot) return body
  return `${body}\n${foot}`
}

export async function loadAgencyCampaignFooterHtml(pb: PocketBase, agencyOwnerId: string): Promise<string> {
  try {
    const integ = await getAgencyEmailIntegration(pb, agencyOwnerId)
    return sanitizeHtmlTemplate(integ?.campaign_footer_html || '', 3000)
  } catch {
    return ''
  }
}

export async function finalizeCampaignHtmlForSend(
  pb: PocketBase,
  agencyOwnerId: string,
  bodyHtml: string,
): Promise<string> {
  const footer = await loadAgencyCampaignFooterHtml(pb, agencyOwnerId)
  return appendCampaignFooterHtml(bodyHtml, footer)
}

/** Plain-text alternative for multipart email; keeps <a href> URLs clickable in text-only clients. */
export function htmlToPlainText(html: string): string {
  let s = html
  s = s.replace(
    /<a\b[^>]*\bhref\s*=\s*(['"])(.*?)\1[^>]*>([\s\S]*?)<\/a>/gi,
    (_match, _quote: string, href: string, inner: string) => {
      const label = inner
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
      const url = (href || '').trim()
      if (!url) return label
      if (!label || label.toLowerCase() === url.toLowerCase()) return url
      return `${label}\n${url}`
    },
  )
  s = s.replace(/<br\s*\/?>/gi, '\n')
  s = s.replace(/<\/p>/gi, '\n\n')
  s = s.replace(/<[^>]+>/g, ' ')
  return s
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim()
}

/**
 * Send a marketing HTML message using Agency → Email Sending when configured, else platform SMTP.
 */
export async function sendCampaignHtmlEmail(
  pb: PocketBase,
  agencyOwnerId: string,
  opts: {
    to: string
    subject: string
    html: string
    fromName?: string
    replyTo?: string
    listUnsubscribeUrl?: string
  },
): Promise<{ provider: string; senderEmail: string }> {
  let fromName = opts.fromName?.trim()
  let replyTo = opts.replyTo?.trim()
  if (!fromName || !replyTo) {
    try {
      const integ = await getAgencyEmailIntegration(pb, agencyOwnerId)
      if (!fromName && integ?.sender_name?.trim()) fromName = integ.sender_name.trim()
      if (!replyTo && integ?.reply_to_email?.trim()) replyTo = integ.reply_to_email.trim()
    } catch {
      // ignore
    }
  }

  const text = htmlToPlainText(opts.html)
  try {
    const result = await sendReportViaAgencyProvider(pb, {
      agencyOwnerId,
      to: opts.to,
      subject: opts.subject,
      html: opts.html,
      text,
      fromName,
      replyTo,
      listUnsubscribeUrl: opts.listUnsubscribeUrl,
    })
    return { provider: result.provider, senderEmail: result.senderEmail }
  } catch (e) {
    if (e instanceof EmailDeliveryError) {
      console.warn('[campaign-email] agency send failed, falling back to platform mail:', e.userMessage)
    }
    await sendHtmlEmail({
      to: opts.to,
      subject: opts.subject,
      html: opts.html,
      text,
      fromName,
      replyTo,
      listUnsubscribeUrl: opts.listUnsubscribeUrl,
    })
    return { provider: 'system', senderEmail: '' }
  }
}

/** @deprecated Prefer sendCampaignHtmlEmail for agency-aware delivery. */
export async function sendEmail(to: string, subject: string, html: string): Promise<void> {
  await sendHtmlEmail({ to, subject, html })
}

/**
 * Replace {{first_name}} and {{email}} in HTML. First name is the first word of the contact name.
 */
export function personalizeCampaignHtml(html: string, contact: Pick<CrmClient, 'name' | 'email'>): string {
  const email = (contact.email ?? '').trim()
  const full = (contact.name ?? '').trim()
  const firstName = full.split(/\s+/).filter(Boolean)[0] ?? ''
  return html.replace(/\{\{\s*email\s*\}\}/gi, email).replace(/\{\{\s*first_name\s*\}\}/gi, firstName)
}

export function buildCampaignUnsubscribeUrls(
  workspaceOwnerId: string,
  contact: Pick<CrmClient, 'email'> & { id?: string },
): { pageUrl: string; oneClickUrl: string } {
  const email = (contact.email ?? '').trim()
  const token = createMarketingUnsubscribeToken(workspaceOwnerId, email, contact.id || null)
  return buildMarketingUnsubscribeUrls(token)
}

/** Personalize merge tags and append mandatory marketing unsubscribe footer. */
export function finalizeCampaignHtmlForRecipient(
  bodyWithAgencyFooter: string,
  workspaceOwnerId: string,
  contact: Pick<CrmClient, 'name' | 'email'> & { id?: string },
): { html: string; listUnsubscribeUrl: string } {
  const urls = buildCampaignUnsubscribeUrls(workspaceOwnerId, contact)
  const personalized = personalizeCampaignHtml(bodyWithAgencyFooter, contact)
  const html = appendMarketingUnsubscribeBlockHtml(personalized, urls.pageUrl)
  return { html, listUnsubscribeUrl: urls.oneClickUrl }
}
