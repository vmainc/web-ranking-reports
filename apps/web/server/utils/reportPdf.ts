import { createPdfToken } from '~/server/utils/pdfToken'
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
  const appUrl = opts.appUrl.replace(/\/+$/, '')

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
  const config = useRuntimeConfig()
  const renderBase = String(config.pdfRenderBaseUrl || config.appUrl || appUrl).replace(/\/+$/, '')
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

    await page.goto(reportUrl, { waitUntil: 'domcontentloaded', timeout: 90000 })

    const onLogin = await page.evaluate(() => {
      const path = window.location.pathname.replace(/\/$/, '') || '/'
      return path === '/auth/login' || path === '/login'
    })
    if (onLogin) {
      throw new Error(
        'PDF render hit the sign-in page (pdf_token missing, expired, or invalid). Check STATE_SIGNING_SECRET and PDF_RENDER_BASE_URL.',
      )
    }

    if (fullReport) {
      await page.waitForSelector('.report-preview-page', { timeout: 90000 }).catch(() => {})
    }

    await page
      .waitForFunction('window.__REPORT_READY__ === true', { timeout: fullReport ? 120000 : 90000 })
      .catch(() => {})

    const stillLogin = await page.evaluate(() => {
      const path = window.location.pathname.replace(/\/$/, '') || '/'
      return path === '/auth/login' || path === '/login'
    })
    if (stillLogin) {
      throw new Error('PDF render ended on sign-in instead of the report preview.')
    }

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
      const previewOk = await page.evaluate(() => {
        const root = document.querySelector('.report-preview-page')
        const text = root?.textContent ?? ''
        return !!root && text.trim().length > 20 && !text.includes('Sign in')
      })
      if (!previewOk) {
        throw new Error('Report preview did not finish loading before PDF capture.')
      }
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
    const pdfBuffer = await page.pdf({
      format: 'A4',
      printBackground: true,
      margin: { top: '16px', right: '16px', bottom: '16px', left: '16px' },
    })
    await browser.close()
    browser = null

    const filename = fullReport ? 'full-report.pdf' : 'analytics-report.pdf'
    return { buffer: Buffer.from(pdfBuffer), filename }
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
