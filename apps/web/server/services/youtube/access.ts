/**
 * Per-site YouTube OAuth tokens. Stored on the `youtube` integration so a Brand Account
 * sign-in cannot overwrite the site’s Analytics / Search Console Google tokens.
 */

import type PocketBase from 'pocketbase'
import { hasStoredGoogleYoutubeScope, refreshAccessToken } from '~/server/utils/googleOauth'

export const YOUTUBE_INTEGRATION_PROVIDER = 'youtube'
const GOOGLE_ANCHOR = 'google_analytics'

export type YoutubeGoogleTokens = {
  access_token?: string
  refresh_token?: string
  expires_at?: string
  token_type?: string
  scope?: string
  email?: string
  google_sub?: string
  last_error?: string
}

export type YoutubeIntegrationConfig = {
  google?: YoutubeGoogleTokens
  channel_id?: string
  channel_title?: string
  channel_thumbnail?: string
  channel_custom_url?: string
  linked_from_site_google?: boolean
}

export type YoutubeIntegrationRow = {
  id: string
  status: string
  config_json?: YoutubeIntegrationConfig
}

export async function getYoutubeIntegration(
  pb: PocketBase,
  siteId: string,
): Promise<YoutubeIntegrationRow | null> {
  const list = await pb.collection('integrations').getFullList<YoutubeIntegrationRow>({
    filter: `site = "${siteId}" && provider = "${YOUTUBE_INTEGRATION_PROVIDER}"`,
  })
  return list[0] ?? null
}

export async function upsertYoutubeIntegration(
  pb: PocketBase,
  siteId: string,
  patch: { status?: string; config_json?: YoutubeIntegrationConfig; connected_at?: string | null },
): Promise<YoutubeIntegrationRow> {
  const existing = await getYoutubeIntegration(pb, siteId)
  if (existing) {
    return pb.collection('integrations').update<YoutubeIntegrationRow>(existing.id, {
      ...(patch.status ? { status: patch.status } : {}),
      ...(patch.connected_at !== undefined ? { connected_at: patch.connected_at } : {}),
      ...(patch.config_json ? { config_json: patch.config_json } : {}),
    })
  }
  return pb.collection('integrations').create<YoutubeIntegrationRow>({
    site: siteId,
    provider: YOUTUBE_INTEGRATION_PROVIDER,
    status: patch.status || 'pending',
    connected_at: patch.connected_at ?? null,
    config_json: patch.config_json || {},
  })
}

async function loadOauthSettings(pb: PocketBase) {
  const row = await pb.collection('app_settings').getFirstListItem<{
    value: { client_id: string; client_secret: string; redirect_uri: string }
  }>('key="google_oauth"')
  return row?.value
}

async function refreshTokensIfNeeded(
  pb: PocketBase,
  integration: YoutubeIntegrationRow,
): Promise<{ accessToken: string; integration: YoutubeIntegrationRow }> {
  const google = { ...(integration.config_json?.google ?? {}) }
  let accessToken = google.access_token
  const refreshToken = google.refresh_token
  const expiresMs = google.expires_at ? new Date(google.expires_at).getTime() : 0
  const needRefresh = Boolean(refreshToken && Date.now() >= expiresMs - 60 * 1000)
  if (needRefresh && refreshToken) {
    const settings = await loadOauthSettings(pb)
    if (!settings) throw createError({ statusCode: 503, message: 'Google OAuth not configured.' })
    const refreshed = await refreshAccessToken(settings, refreshToken)
    accessToken = refreshed.access_token
    const newExpires = refreshed.expires_in
      ? new Date(Date.now() + refreshed.expires_in * 1000).toISOString()
      : new Date(Date.now() + 3600 * 1000).toISOString()
    const nextConfig: YoutubeIntegrationConfig = {
      ...integration.config_json,
      google: { ...google, access_token: accessToken, expires_at: newExpires },
    }
    await pb.collection('integrations').update(integration.id, { config_json: nextConfig })
    integration = { ...integration, config_json: nextConfig }
  }
  if (!accessToken) {
    throw createError({ statusCode: 400, message: 'YouTube is not connected for this site.' })
  }
  return { accessToken, integration }
}

/** Copy site Google tokens onto YouTube when that token already has YouTube scopes. */
export async function maybeAdoptSiteGoogleTokens(pb: PocketBase, siteId: string): Promise<YoutubeIntegrationRow | null> {
  const existing = await getYoutubeIntegration(pb, siteId)
  if (existing?.config_json?.google?.refresh_token || existing?.config_json?.google?.access_token) {
    return existing
  }
  const anchors = await pb.collection('integrations').getFullList<{
    id: string
    status?: string
    config_json?: { google?: YoutubeGoogleTokens }
  }>({
    filter: `site = "${siteId}" && provider = "${GOOGLE_ANCHOR}"`,
  })
  const google = anchors[0]?.config_json?.google
  if (!google || anchors[0]?.status !== 'connected') return existing
  if (!hasStoredGoogleYoutubeScope(google.scope)) return existing
  return upsertYoutubeIntegration(pb, siteId, {
    status: existing?.config_json?.channel_id ? 'connected' : 'pending',
    connected_at: existing?.config_json?.channel_id ? new Date().toISOString() : null,
    config_json: {
      ...(existing?.config_json ?? {}),
      google: { ...google },
      linked_from_site_google: true,
    },
  })
}

export async function getYoutubeAccessToken(
  pb: PocketBase,
  siteId: string,
): Promise<{ accessToken: string; integration: YoutubeIntegrationRow }> {
  let integration = (await maybeAdoptSiteGoogleTokens(pb, siteId)) || (await getYoutubeIntegration(pb, siteId))
  if (!integration?.config_json?.google) {
    throw createError({
      statusCode: 400,
      message: 'Grant YouTube access for this site, then pick a channel.',
    })
  }
  if (!hasStoredGoogleYoutubeScope(integration.config_json.google.scope) && integration.config_json.google.scope) {
    throw createError({
      statusCode: 403,
      message: 'This Google token is missing YouTube scopes. Reconnect and grant YouTube access.',
    })
  }
  return refreshTokensIfNeeded(pb, integration)
}

export async function siteGoogleHasYoutubeScope(pb: PocketBase, siteId: string): Promise<boolean> {
  const anchors = await pb.collection('integrations').getFullList<{
    status?: string
    config_json?: { google?: YoutubeGoogleTokens }
  }>({
    filter: `site = "${siteId}" && provider = "${GOOGLE_ANCHOR}"`,
  })
  const google = anchors[0]?.config_json?.google
  return Boolean(anchors[0]?.status === 'connected' && hasStoredGoogleYoutubeScope(google?.scope))
}
