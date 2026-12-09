import type { EmailTemplatePayload } from '~/server/api/admin/transactional-email-templates.shared'

/** Default subject + HTML body when no row exists in app_settings yet. */
export const DEFAULT_TRANSACTIONAL_TEMPLATES: Record<string, EmailTemplatePayload> = {
  agency_member_invite: {
    subject: 'You’re invited to join {AGENCY_NAME} on {APP_NAME}',
    body: `<!DOCTYPE html><html><head><meta charset="utf-8"/></head>
<body style="margin:0;padding:24px;background:#f4f4f5;font-family:system-ui,sans-serif;">
<table role="presentation" width="100%"><tr><td align="center">
<table style="max-width:560px;background:#fff;border-radius:12px;padding:28px;">
<tr><td>
<p style="margin:0 0 16px;font-size:15px;color:#18181b;">Hi {MEMBER_NAME},</p>
<p style="margin:0 0 16px;font-size:15px;color:#3f3f46;line-height:1.6;">
<strong>{INVITER_NAME}</strong> added you to <strong>{AGENCY_NAME}</strong> on <strong>{APP_NAME}</strong>. Use the <strong>same email address as this message</strong> to sign in after you create your password.
</p>
<p style="margin:0 0 16px;font-size:15px;color:#18181b;font-weight:600;">Set your password</p>
<p style="margin:0 0 20px;font-size:15px;color:#3f3f46;line-height:1.65;">
Tap the button below (valid for 14 days). You’ll choose a password on our site—no second email required.
</p>
<p style="margin:0 0 8px;" align="center">
<a href="{SET_PASSWORD_URL}" style="display:inline-block;background:#7c3aed;color:#fff !important;text-decoration:none;font-weight:600;padding:14px 28px;border-radius:8px;">Set my password</a>
</p>
<p style="margin:12px 0 16px;font-size:12px;color:#71717a;text-align:center;word-break:break-all;">{SET_PASSWORD_URL}</p>
<p style="margin:0 0 8px;font-size:13px;color:#52525b;">Then <a href="{LOGIN_URL}" style="color:#2563eb;font-weight:600;">sign in here</a>.</p>
<p style="margin:16px 0 0;font-size:12px;color:#a1a1aa;">— {APP_NAME} · {APP_URL}</p>
</td></tr></table></td></tr></table></body></html>`,
  },
  client_invite: {
    subject: 'You’re invited to {APP_NAME}',
    body: `<!DOCTYPE html><html><head><meta charset="utf-8"/></head>
<body style="margin:0;padding:24px;background:#f4f4f5;font-family:system-ui,sans-serif;">
<table role="presentation" width="100%"><tr><td align="center">
<table style="max-width:560px;background:#fff;border-radius:12px;padding:28px;">
<tr><td>
<p style="margin:0 0 16px;font-size:15px;color:#18181b;">Hi {CLIENT_NAME},</p>
<p style="margin:0 0 16px;font-size:15px;color:#3f3f46;line-height:1.6;">
<strong>{AGENCY_NAME}</strong> invited you to view reports on <strong>{APP_NAME}</strong> (read-only). Use this same email address to sign in after you set a password.
</p>
<p style="margin:0 0 16px;font-size:15px;color:#18181b;font-weight:600;">Choose a password first</p>
<p style="margin:0 0 20px;font-size:15px;color:#3f3f46;line-height:1.65;">
Tap the button—we’ll email you a link to set your password. Then you can sign in.
</p>
<p style="margin:0 0 8px;" align="center">
<a href="{SET_PASSWORD_URL}" style="display:inline-block;background:#7c3aed;color:#fff !important;text-decoration:none;font-weight:600;padding:14px 28px;border-radius:8px;">Get my password link</a>
</p>
<p style="margin:12px 0 16px;font-size:12px;color:#71717a;text-align:center;word-break:break-all;">{SET_PASSWORD_URL}</p>
<p style="margin:0;font-size:13px;color:#52525b;">Then <a href="{LOGIN_URL}" style="color:#2563eb;font-weight:600;">sign in</a>.</p>
<p style="margin:24px 0 0;font-size:12px;color:#a1a1aa;">— {APP_NAME} · {APP_URL}</p>
</td></tr></table></td></tr></table></body></html>`,
  },
  site_access_granted: {
    subject: 'You now have access to {SITE_NAME}',
    body: `<!DOCTYPE html><html><head><meta charset="utf-8"/></head>
<body style="margin:0;padding:24px;background:#f4f4f5;font-family:system-ui,sans-serif;">
<table role="presentation" width="100%"><tr><td align="center">
<table style="max-width:560px;background:#fff;border-radius:12px;padding:28px;">
<tr><td>
<p style="margin:0 0 16px;font-size:15px;color:#18181b;">Hello,</p>
<p style="margin:0 0 16px;font-size:15px;color:#3f3f46;line-height:1.6;">
<strong>{AGENCY_NAME}</strong> has granted you access to <strong>{SITE_NAME}</strong> ({SITE_DOMAIN}) on {APP_NAME}.
</p>
<p style="margin:0 0 20px;font-size:15px;color:#3f3f46;">Open the dashboard to view reports (read-only).</p>
<p style="margin:0;" align="center">
<a href="{SITE_URL}" style="display:inline-block;background:#0d9488;color:#fff !important;text-decoration:none;font-weight:600;padding:12px 24px;border-radius:8px;">View site</a>
</p>
<p style="margin:16px 0 0;font-size:12px;color:#71717a;word-break:break-all;">{SITE_URL}</p>
<p style="margin:24px 0 0;font-size:12px;color:#a1a1aa;">{APP_NAME} · {APP_URL}</p>
</td></tr></table></td></tr></table></body></html>`,
  },
  agency_new_site: {
    subject: 'New site added: {SITE_NAME}',
    body: `<!DOCTYPE html><html><head><meta charset="utf-8"/></head>
<body style="margin:0;padding:24px;background:#f4f4f5;font-family:system-ui,sans-serif;">
<table role="presentation" width="100%"><tr><td align="center">
<table style="max-width:560px;background:#fff;border-radius:12px;padding:28px;">
<tr><td>
<p style="margin:0 0 16px;font-size:15px;color:#18181b;">A new site was added to your account.</p>
<p style="margin:0 0 8px;font-size:16px;font-weight:600;color:#18181b;">{SITE_NAME}</p>
<p style="margin:0 0 20px;font-size:14px;color:#52525b;">{SITE_DOMAIN}</p>
<p style="margin:0;" align="center">
<a href="{DASHBOARD_URL}" style="display:inline-block;background:#2563eb;color:#fff !important;text-decoration:none;font-weight:600;padding:12px 24px;border-radius:8px;">Open dashboard</a>
</p>
<p style="margin:24px 0 0;font-size:12px;color:#a1a1aa;">{APP_NAME} · {APP_URL}</p>
</td></tr></table></td></tr></table></body></html>`,
  },
  report_ready: {
    subject: 'Your report is ready: {REPORT_TITLE}',
    body: `<!DOCTYPE html><html><head><meta charset="utf-8"/></head>
<body style="margin:0;padding:24px;background:#f4f4f5;font-family:system-ui,sans-serif;">
<table role="presentation" width="100%"><tr><td align="center">
<table style="max-width:560px;background:#fff;border-radius:12px;padding:28px;">
<tr><td>
<p style="margin:0 0 16px;font-size:15px;color:#18181b;">Your report is ready.</p>
<p style="margin:0 0 8px;font-size:16px;font-weight:600;color:#18181b;">{REPORT_TITLE}</p>
<p style="margin:0 0 20px;font-size:14px;color:#52525b;">Site: {SITE_NAME}</p>
<p style="margin:0;" align="center">
<a href="{REPORT_URL}" style="display:inline-block;background:#7c3aed;color:#fff !important;text-decoration:none;font-weight:600;padding:12px 24px;border-radius:8px;">View report</a>
</p>
<p style="margin:16px 0 0;font-size:12px;color:#71717a;word-break:break-all;">{REPORT_URL}</p>
<p style="margin:24px 0 0;font-size:12px;color:#a1a1aa;">{APP_NAME} · {APP_URL}</p>
</td></tr></table></td></tr></table></body></html>`,
  },
  lead_form_submission: {
    subject: 'New lead: {SITE_NAME} — {FORM_NAME}',
    body: `<!DOCTYPE html><html><head><meta charset="utf-8"/></head>
<body style="margin:0;padding:24px;background:#f4f4f5;font-family:system-ui,sans-serif;">
<table role="presentation" width="100%"><tr><td align="center">
<table style="max-width:560px;background:#fff;border-radius:12px;padding:28px;">
<tr><td>
<p style="margin:0 0 16px;font-size:15px;color:#18181b;">New form submission</p>
<p style="margin:0 0 8px;font-size:14px;color:#3f3f46;"><strong>Site:</strong> {SITE_NAME} ({SITE_DOMAIN})</p>
<p style="margin:0 0 16px;font-size:14px;color:#3f3f46;"><strong>Form:</strong> {FORM_NAME}</p>
<div style="margin:0 0 20px;padding:12px;border-radius:8px;background:#f4f4f5;font-size:14px;color:#18181b;white-space:pre-wrap;">{LEAD_SUMMARY}</div>
<p style="margin:0;" align="center">
<a href="{SUBMISSIONS_URL}" style="display:inline-block;background:#ea580c;color:#fff !important;text-decoration:none;font-weight:600;padding:12px 24px;border-radius:8px;">View in app</a>
</p>
<p style="margin:24px 0 0;font-size:12px;color:#a1a1aa;">{APP_NAME} · {APP_URL}</p>
</td></tr></table></td></tr></table></body></html>`,
  },
  website_audit_report: {
    subject: 'Your website audit is ready — {DOMAIN}',
    body: `<!DOCTYPE html><html><head><meta charset="utf-8"/></head>
<body style="margin:0;padding:24px;background:#f4f4f5;font-family:system-ui,sans-serif;">
<table role="presentation" width="100%"><tr><td align="center">
<table style="max-width:560px;background:#fff;border-radius:12px;padding:28px;">
<tr><td>
<p style="margin:0 0 16px;font-size:15px;color:#18181b;">Hi {LEAD_NAME},</p>
<p style="margin:0 0 16px;font-size:15px;color:#3f3f46;line-height:1.6;">
Your free website audit from <strong>{AGENCY_NAME}</strong> for <strong>{WEBSITE}</strong> is ready.
</p>
<p style="margin:0 0 12px;font-size:14px;color:#52525b;">{SCORE_SUMMARY}</p>
<div style="margin:0 0 20px;padding:12px;border-radius:8px;background:#f4f4f5;font-size:14px;color:#18181b;line-height:1.6;">{TALKING_POINTS}</div>
<p style="margin:0;" align="center">
<a href="{REPORT_URL}" style="display:inline-block;background:#2563eb;color:#fff !important;text-decoration:none;font-weight:600;padding:14px 28px;border-radius:8px;">View full report</a>
</p>
<p style="margin:16px 0 0;font-size:12px;color:#71717a;word-break:break-all;">{REPORT_URL}</p>
<p style="margin:24px 0 0;font-size:12px;color:#a1a1aa;">— {AGENCY_NAME}</p>
</td></tr></table></td></tr></table></body></html>`,
  },
  proposal_sent_to_client: {
    subject: 'Your proposal from {AGENCY_NAME}: {PROPOSAL_TITLE}',
    body: `<!DOCTYPE html><html><head><meta charset="utf-8"/></head>
<body style="margin:0;padding:24px;background:#f4f4f5;font-family:system-ui,sans-serif;">
<table role="presentation" width="100%"><tr><td align="center">
<table style="max-width:560px;background:#fff;border-radius:12px;padding:28px;">
<tr><td>
<p style="margin:0 0 16px;font-size:15px;color:#18181b;">Hi {CLIENT_NAME},</p>
<p style="margin:0 0 16px;font-size:15px;color:#3f3f46;line-height:1.6;">
<strong>{AGENCY_NAME}</strong> prepared a proposal for you on <strong>{APP_NAME}</strong>. Open the link below to review the full details, download a PDF, and accept or decline when you&apos;re ready.
</p>
<p style="margin:0 0 8px;font-size:16px;font-weight:600;color:#18181b;">{PROPOSAL_TITLE}</p>
<p style="margin:0;" align="center">
<a href="{PROPOSAL_URL}" style="display:inline-block;background:#2563eb;color:#fff !important;text-decoration:none;font-weight:600;padding:14px 28px;border-radius:8px;">View proposal</a>
</p>
<p style="margin:12px 0 16px;font-size:12px;color:#71717a;text-align:center;word-break:break-all;">{PROPOSAL_URL}</p>
<p style="margin:0;font-size:13px;color:#52525b;">Questions? Reply to this email.</p>
<p style="margin:24px 0 0;font-size:12px;color:#a1a1aa;">— {AGENCY_NAME} · {APP_URL}</p>
</td></tr></table></td></tr></table></body></html>`,
  },
  proposal_accepted_notify: {
    subject: 'Proposal accepted: {PROPOSAL_TITLE} — {CLIENT_NAME}',
    body: `<!DOCTYPE html><html><head><meta charset="utf-8"/></head>
<body style="margin:0;padding:24px;background:#f4f4f5;font-family:system-ui,sans-serif;">
<table role="presentation" width="100%"><tr><td align="center">
<table style="max-width:560px;background:#fff;border-radius:12px;padding:28px;">
<tr><td>
<p style="margin:0 0 16px;font-size:15px;color:#18181b;">A client accepted a proposal on <strong>{APP_NAME}</strong>.</p>
<p style="margin:0 0 8px;font-size:16px;font-weight:600;color:#18181b;">{PROPOSAL_TITLE}</p>
<p style="margin:0 0 8px;font-size:14px;color:#3f3f46;"><strong>Contact:</strong> {CLIENT_NAME}</p>
<p style="margin:0 0 8px;font-size:14px;color:#3f3f46;"><strong>Accepted by:</strong> {ACCEPTED_BY_NAME}</p>
<p style="margin:0 0 8px;font-size:14px;color:#3f3f46;"><strong>Email:</strong> {ACCEPTED_BY_EMAIL}</p>
<p style="margin:0 0 20px;font-size:14px;color:#3f3f46;"><strong>Total:</strong> {PROPOSAL_TOTAL}</p>
<p style="margin:0;" align="center">
<a href="{CRM_URL}" style="display:inline-block;background:#16a34a;color:#fff !important;text-decoration:none;font-weight:600;padding:12px 24px;border-radius:8px;">Open in CRM</a>
</p>
<p style="margin:12px 0 0;font-size:12px;color:#71717a;word-break:break-all;">Proposal link: {PUBLIC_URL}</p>
<p style="margin:24px 0 0;font-size:12px;color:#a1a1aa;">{AGENCY_NAME} · {APP_URL}</p>
</td></tr></table></td></tr></table></body></html>`,
  },
  website_audit_owner_notify: {
    subject: 'New website audit lead: {LEAD_NAME}',
    body: `<!DOCTYPE html><html><head><meta charset="utf-8"/></head>
<body style="margin:0;padding:24px;background:#f4f4f5;font-family:system-ui,sans-serif;">
<table role="presentation" width="100%"><tr><td align="center">
<table style="max-width:560px;background:#fff;border-radius:12px;padding:28px;">
<tr><td>
<p style="margin:0 0 16px;font-size:15px;color:#18181b;">New website audit submission</p>
<p style="margin:0 0 8px;font-size:14px;color:#3f3f46;"><strong>Name:</strong> {LEAD_NAME}</p>
<p style="margin:0 0 8px;font-size:14px;color:#3f3f46;"><strong>Email:</strong> {LEAD_EMAIL}</p>
<p style="margin:0 0 16px;font-size:14px;color:#3f3f46;"><strong>Website:</strong> {WEBSITE}</p>
<p style="margin:0;" align="center">
<a href="{CRM_URL}" style="display:inline-block;background:#0d9488;color:#fff !important;text-decoration:none;font-weight:600;padding:12px 24px;border-radius:8px;">Open in CRM</a>
</p>
<p style="margin:12px 0 0;font-size:12px;color:#71717a;">Report: {REPORT_URL}</p>
<p style="margin:24px 0 0;font-size:12px;color:#a1a1aa;">{APP_NAME} · {APP_URL}</p>
</td></tr></table></td></tr></table></body></html>`,
  },
}
