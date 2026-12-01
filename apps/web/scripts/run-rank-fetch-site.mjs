#!/usr/bin/env node
/**
 * Ops: re-run rank fetch for one site (same logic as Refresh rankings / cron).
 * Usage (from apps/web with PB + DFS env):
 *   node scripts/run-rank-fetch-site.mjs <siteId>
 */
import PocketBase from 'pocketbase'

const siteId = process.argv[2]?.trim()
if (!siteId) {
  console.error('Usage: node scripts/run-rank-fetch-site.mjs <siteId>')
  process.exit(1)
}

const pbUrl = (process.env.PB_URL || process.env.NUXT_PB_URL || 'http://127.0.0.1:8090').replace(/\/+$/, '')
const email = process.env.PB_ADMIN_EMAIL || process.env.POCKETBASE_ADMIN_EMAIL
const password = process.env.PB_ADMIN_PASSWORD || process.env.POCKETBASE_ADMIN_PASSWORD

if (!email || !password) {
  console.error('Missing PB_ADMIN_EMAIL / PB_ADMIN_PASSWORD')
  process.exit(1)
}

const pb = new PocketBase(pbUrl)
await pb.admins.authWithPassword(email, password)

const site = await pb.collection('sites').getOne(siteId)
const domain = typeof site.domain === 'string' ? site.domain.trim() : ''
if (!domain) {
  console.error('Site missing domain')
  process.exit(1)
}

const { runRankFetchForSite } = await import('../server/utils/rankTrackingFetch.ts')
const { getAdminPb, adminAuth } = await import('../server/utils/pbServer.ts')

const adminPb = getAdminPb()
await adminAuth(adminPb)

const ownerId = typeof site.user === 'string' ? site.user : site.user?.id
console.log(`Fetching ranks for ${site.name} (${domain}), ${siteId}…`)

const { updated, skipReason, results } = await runRankFetchForSite(adminPb, siteId, domain, {
  userId: ownerId || '',
  siteRecord: site,
})

console.log('updated', updated, 'skipReason', skipReason || '')
for (const r of results || []) {
  const st = r.result?.rankingStatus
  const pos = r.result?.position
  console.log(' ', r.keyword, '→', st, pos != null ? `#${pos}` : '')
}