/**
 * Base URL for Playwright PDF capture. Prefer loopback / internal origin so headless
 * Chromium does not hit Cloudflare challenges (scheduled report PDFs would otherwise be login pages).
 */
export function getPdfRenderBaseUrl(publicAppUrl: string): string {
  const explicit =
    (process.env.PDF_RENDER_BASE_URL || process.env.NUXT_PDF_RENDER_BASE_URL || '').trim()
  if (explicit) return explicit.replace(/\/+$/, '')

  if (process.env.NODE_ENV === 'production') {
    const host = (process.env.HOST || '0.0.0.0').trim()
    const port = String(process.env.PORT || '3000').trim()
    if (host === '0.0.0.0' || host === '::') {
      return `http://127.0.0.1:${port}`
    }
    return `http://${host}:${port}`
  }

  return publicAppUrl.replace(/\/+$/, '')
}