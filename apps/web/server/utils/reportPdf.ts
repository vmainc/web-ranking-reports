import { createPdfToken } from '~/server/utils/pdfToken'
import { getPdfRenderBaseUrl } from '~/server/utils/pdfRenderBaseUrl'
import { getUserPlan, getUsageLimits } from '~/server/services/subscriptions'
import { getAdminPb, adminAuth } from '~/server/utils/pbServer'
import { extractPocketBaseRelationId } from '~/server/utils/workspace'

export type GenerateReportPdfOpts = {
  userId: string
  siteId: string
  /** Required when `fullReport` is true — renders `/reports/:id/preview` for PDF. */
  reportId?: string
  rangePreset?: string
  comparePreset?: string
  fullReport?: boolean
  /** PocketBase auth token for Playwright localStorage (GA widgets, etc.). */
  authToken?: string
  appUrl: string
}

export type GenerateReportPdfResult = { buffer: Buffer; filename: string }

/**
 * Renders the analytics report page or the saved report preview (`/reports/:id/preview`) in headless Chromium.
 */
export async function generateReportPdfBuffer(opts: GenerateReportPdfOpts): Promise<GenerateReportPdfResult> {
  const range = opts.rangePreset || 'last_28_days'
  const compare = opts.comparePreset !== 'none' ? 'previous_period' : 'none'
  const fullReport = !!opts.fullReport
  const publicAppUrl = opts.appUrl.replace(/\/+$/, '')
  const renderBase = getPdfRenderBaseUrl(publicAppUrl)

  const reportIdTrimmed = typeof opts.reportId === 'string' ? opts.reportId.trim() : ''
  if (fullReport && !reportIdTrimmed) {
    throw createError({ statusCode: 400, message: 'reportId is required for full report PDF export' })
  }

  const token = createPdfToken(opts.userId, opts.siteId)
  const q = new URLSearchParams({ pdf_token: token })
  let forceBranding = false
  let disableWhiteLabel = false
  try {
    const pb = getAdminPb()
    await adminAuth(pb)
    const siteRow = await pb.collection('sites').getOne(opts.siteId, { fields: 'user' })
    const siteOwnerId = extractPocketBaseRelationId((siteRow as { user?: unknown }).user)
    const planUserId = siteOwnerId || opts.userId
    const plan = await getUserPlan(pb, planUserId)
    const limits = await getUsageLimits(pb, plan)
    forceBranding = limits.branding_required === true
    disableWhiteLabel = limits.white_label !== true
  } catch {
    forceBranding = false
    disableWhiteLabel = false
  }
  if (forceBranding) q.set('force_wrr_branding', '1')
  if (disableWhiteLabel) q.set('disable_white_label', '1')
  const reportUrl = fullReport
    ? `${renderBase}/reports/${encodeURIComponent(reportIdTrimmed)}/preview?${q.toString()}`
    : (() => {
        q.set('range', range)
        q.set('compare', compare)
        return `${renderBase}/sites/${opts.siteId}/report?${q.toString()}`
      })()

  let browser: import('playwright').Browser | null = null
  try {
    const { chromium } = await import('playwright')
    browser = await chromium.launch({ headless: true })
    const page = await browser.newPage()

    if (opts.authToken) {
      await page.addInitScript(
        ({ key, token: t }: { key: string; token: string }) => {
          try {
            if (typeof localStorage !== 'undefined' && t) {
              localStorage.setItem(key, JSON.stringify({ token: t, record: null }))
            }
          } catch {
            // ignore
          }
        },
        { key: 'pocketbase_auth', token: opts.authToken },
      )
    }

    await page.goto(reportUrl, { waitUntil: 'load', timeout: 60000 })
    await page
      .waitForFunction('window.__REPORT_READY__ === true', { timeout: fullReport ? 120000 : 90000 })
      .catch(() => {
        // continue anyway after timeout
      })
    if (fullReport) {
      await page
        .waitForFunction(
          () => {
            const root = document.querySelector('.report-preview-page')
            const text = root?.textContent ?? ''
            return text.length > 20 && !text.includes('Loading')
          },
          { timeout: 60000 },
        )
        .catch(() => {})
      await page.evaluate(
        () =>
          new Promise<void>((resolve) => {
            requestAnimationFrame(() => {
              requestAnimationFrame(() => {
                setTimeout(() => resolve(), 1200)
              })
            })
          }),
      )
    }
    const pageUrl = page.url()
    if (/\/auth\/login|\/login(?:\?|$)/i.test(pageUrl)) {
      throw new Error('PDF capture hit the login page — pdf_token was not accepted (check STATE_SIGNING_SECRET and PDF_RENDER_BASE_URL).')
    }

    const pdfBuffer = await page.pdf({
      format: 'A4',
      printBackground: true,
      margin: { top: '16px', right: '16px', bottom: '16px', left: '16px' },
    })
    await browser.close()
    browser = null

    const buf = Buffer.from(pdfBuffer)
    assertReportPdfBuffer(buf)

    const filename = fullReport ? 'full-report.pdf' : 'analytics-report.pdf'
    return { buffer: buf, filename }
  } catch (e) {
    if (browser) await browser.close().catch(() => {})
    const msg = e instanceof Error ? e.message : String(e)
    const isBrowserMissing =
      /executable doesn't exist|browser.*not found|could not find chromium|playwright.*install/i.test(msg)
    const hint = isBrowserMissing
      ? ' Server may be missing Chromium (e.g. in Docker). Install with: npx playwright install chromium.'
      : ''
    throw createError({ statusCode: 502, message: `PDF export failed: ${msg}${hint}` })
  }
}

function assertReportPdfBuffer(buf: Buffer): void {
  const text = buf.toString('latin1')
  if (
    /Sign in[\s\S]{0,120}password/i.test(text) ||
    /you@example\.com/i.test(text) ||
    /Use your email and password to access your account/i.test(text)
  ) {
    throw new Error('PDF capture rendered the login screen instead of the report')
  }
}
