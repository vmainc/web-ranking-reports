/** No-auth health check: returns 200 if the server is up. Use to verify deployment. */
export default defineEventHandler(() => {
  const config = useRuntimeConfig()
  const build =
    (typeof config.public.buildId === 'string' && config.public.buildId) ||
    process.env.NUXT_PUBLIC_BUILD_ID ||
    'unknown'
  return { ok: true, build }
})
