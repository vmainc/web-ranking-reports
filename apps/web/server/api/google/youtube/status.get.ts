import { getAdminPb, adminAuth, getUserIdFromRequest } from '~/server/utils/pbServer'
import { assertSiteAccess } from '~/server/utils/workspace'
import { hasStoredGoogleYoutubeScope } from '~/server/utils/googleOauth'
import {
  getYoutubeIntegration,
  maybeAdoptSiteGoogleTokens,
  siteGoogleHasYoutubeScope,
} from '~/server/services/youtube/access'
import { findYoutubeChannelConnection } from '~/server/services/youtube/connection'

export default defineEventHandler(async (event) => {
  const userId = await getUserIdFromRequest(event)
  if (!userId) throw createError({ statusCode: 401, message: 'Unauthorized' })

  const siteId = String(getQuery(event).siteId || '')
  if (!siteId) throw createError({ statusCode: 400, message: 'siteId required' })

  const pb = getAdminPb()
  await adminAuth(pb)
  const access = await assertSiteAccess(pb, siteId, userId, false)

  const adopted = await maybeAdoptSiteGoogleTokens(pb, siteId)
  const integration = adopted || (await getYoutubeIntegration(pb, siteId))
  const google = integration?.config_json?.google
  const hasScope = hasStoredGoogleYoutubeScope(google?.scope) || (await siteGoogleHasYoutubeScope(pb, siteId))
  const authorized = Boolean(google?.refresh_token || google?.access_token) && hasScope
  const connection = await findYoutubeChannelConnection(pb, siteId)

  return {
    canWrite: access.canWrite,
    authorized,
    hasScope,
    needsYoutubeGrant: !authorized,
    email: google?.email || null,
    status: integration?.status || 'disconnected',
    channel: connection
      ? {
          id: connection.external_asset_id,
          title: connection.display_name || '',
          customUrl: connection.username || '',
          thumbnailUrl: integration?.config_json?.channel_thumbnail || '',
          lastSyncedAt: connection.last_synced_at || '',
          lastError: connection.last_error || '',
          connectionStatus: connection.status,
        }
      : integration?.config_json?.channel_id
        ? {
            id: integration.config_json.channel_id,
            title: integration.config_json.channel_title || '',
            customUrl: integration.config_json.channel_custom_url || '',
            thumbnailUrl: integration.config_json.channel_thumbnail || '',
            lastSyncedAt: '',
            lastError: '',
            connectionStatus: 'active',
          }
        : null,
  }
})
