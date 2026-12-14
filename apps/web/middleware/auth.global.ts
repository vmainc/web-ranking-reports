function normalizePath(path: string): string {
  const base = path.split('?')[0].replace(/\/$/, '')
  return base === '' ? '/' : base
}

function isClientAccount(model: unknown): boolean {
  const u = model as Record<string, unknown> | null | undefined
  return String(u?.account_type ?? '').toLowerCase().trim() === 'client'
}

function postLoginHome(pb: ReturnType<typeof usePocketbase>): string {
  return isClientAccount(pb.authStore.model) ? '/sites' : '/dashboard'
}

/** Routes agency-side clients must not use (read-only portal: Sites only in nav). */
function clientBlockedPath(path: string): boolean {
  if (path === '/dashboard' || path.startsWith('/dashboard/')) return true
  if (path === '/reports' || path.startsWith('/reports/')) return true
  if (path === '/email' || path.startsWith('/email/')) return true
  if (path === '/crm' || path.startsWith('/crm/')) return true
  if (path === '/agency' || path.startsWith('/agency/')) return true
  if (path === '/workspace' || path.startsWith('/workspace/')) return true
  return false
}

/** Marketing and legal-style pages that do not require a session. */
const publicMarketingPaths = new Set(['/', '/pricing', '/features', '/about', '/contact', '/privacy'])

export default defineNuxtRouteMiddleware((to) => {
  const config = useRuntimeConfig()
  const registrationEnabled = config.public.registrationEnabled === true
  const pb = usePocketbase()
  const isAuth = pb.authStore.isValid
  const path = normalizePath(to.path)
  const hasPdfToken = typeof to.query?.pdf_token === 'string' && (to.query.pdf_token as string).trim().length > 0
  const isPdfCaptureRoute =
    /^\/reports\/[^/]+\/preview$/u.test(path) ||
    /^\/sites\/[^/]+\/report$/u.test(path) ||
    /^\/sites\/[^/]+\/full-report$/u.test(path)
  const isPublicMarketing = publicMarketingPaths.has(path)

  /** Unauthenticated users must reach these without being bounced to login (invite link, reset, forgot). */
  const publicAuthPaths = new Set([
    '/auth/login',
    '/auth/register',
    '/auth/invite-set-password',
    '/auth/reset-password',
    '/auth/forgot-password',
  ])
  const isAuthRoute = publicAuthPaths.has(to.path)
  if (to.path === '/auth/register' && !registrationEnabled) {
    const plan = typeof to.query.plan === 'string' ? to.query.plan.trim() : ''
    const query = plan ? { registration: 'closed', plan } : { registration: 'closed' }
    return navigateTo({ path: '/auth/login', query }, { replace: true })
  }
  const isPublicForm = to.path.startsWith('/forms/')
  if (isPublicForm) return
  const isPublicWebsiteAudit =
    path === '/website-audit' ||
    path.startsWith('/website-audit/') ||
    path === '/a' ||
    path.startsWith('/a/')
  if (isPublicWebsiteAudit) return
  const isPublicProposal = path === '/p' || path.startsWith('/p/')
  if (isPublicProposal) return
  if (path === '/email/unsubscribe') return
  if (hasPdfToken && isPdfCaptureRoute) return

  if (isPublicMarketing) return

  if (isAuthRoute && isAuth) {
    return navigateTo(postLoginHome(pb), { replace: true })
  }

  if (import.meta.client && isAuth && !isAuthRoute && !isPublicMarketing && !isPublicProposal) {
    if (isClientAccount(pb.authStore.model) && clientBlockedPath(path)) {
      return navigateTo('/sites', { replace: true })
    }
  }

  // On server, never redirect to login for protected routes: auth lives in localStorage
  // so SSR has no token. Rendering the requested page keeps layout (default vs auth) in sync
  // and avoids hydration mismatch; client will redirect if still unauthenticated.
  if (import.meta.server && !isAuthRoute && !isAuth) {
    return
  }

  if (!isAuthRoute && !isPublicMarketing && !isAuth) {
    return navigateTo('/auth/login', { replace: true })
  }
})
