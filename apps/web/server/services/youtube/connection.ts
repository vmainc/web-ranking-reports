import type PocketBase from 'pocketbase'
import { COLLECTIONS } from '~/server/services/social/types'
import type { SiteSocialConnectionRow } from '~/server/services/social/socialConnections'
import { YOUTUBE_ASSET_TYPE, YOUTUBE_PLATFORM, YOUTUBE_PROVIDER } from '~/server/services/youtube/metrics'
import { getYoutubeIntegration, upsertYoutubeIntegration, type YoutubeIntegrationConfig } from '~/server/services/youtube/access'

export async function findYoutubeChannelConnection(
  pb: PocketBase,
  siteId: string,
): Promise<SiteSocialConnectionRow | null> {
  try {
    return await pb.collection(COLLECTIONS.siteSocialConnections).getFirstListItem<SiteSocialConnectionRow>(
      `site = "${siteId}" && provider = "${YOUTUBE_PROVIDER}" && platform = "${YOUTUBE_PLATFORM}" && asset_type = "${YOUTUBE_ASSET_TYPE}" && status != "disconnected"`,
    )
  } catch {
    return null
  }
}

export async function saveYoutubeChannelSelection(
  pb: PocketBase,
  opts: {
    siteId: string
    channelId: string
    title: string
    thumbnailUrl?: string
    customUrl?: string
  },
): Promise<SiteSocialConnectionRow> {
  const integration = await getYoutubeIntegration(pb, opts.siteId)
  const config: YoutubeIntegrationConfig = {
    ...(integration?.config_json ?? {}),
    channel_id: opts.channelId,
    channel_title: opts.title,
    channel_thumbnail: opts.thumbnailUrl || '',
    channel_custom_url: opts.customUrl || '',
  }
  await upsertYoutubeIntegration(pb, opts.siteId, {
    status: 'connected',
    connected_at: new Date().toISOString(),
    config_json: config,
  })

  const canonical = opts.customUrl
    ? `https://www.youtube.com/${opts.customUrl.replace(/^\//, '')}`
    : `https://www.youtube.com/channel/${opts.channelId}`

  const existing = await findYoutubeChannelConnection(pb, opts.siteId)
  const payload = {
    site: opts.siteId,
    provider: YOUTUBE_PROVIDER,
    platform: YOUTUBE_PLATFORM,
    asset_type: YOUTUBE_ASSET_TYPE,
    access_type: 'authenticated' as const,
    external_asset_id: opts.channelId,
    display_name: opts.title,
    username: opts.customUrl || '',
    canonical_url: canonical,
    status: 'active' as const,
    last_error: '',
  }
  if (existing) {
    return pb.collection(COLLECTIONS.siteSocialConnections).update<SiteSocialConnectionRow>(existing.id, payload)
  }
  return pb.collection(COLLECTIONS.siteSocialConnections).create<SiteSocialConnectionRow>(payload)
}

export async function disconnectYoutube(pb: PocketBase, siteId: string): Promise<void> {
  const integration = await getYoutubeIntegration(pb, siteId)
  if (integration) {
    await pb.collection('integrations').update(integration.id, {
      status: 'disconnected',
      connected_at: null,
      config_json: {},
    })
  }
  const conn = await findYoutubeChannelConnection(pb, siteId)
  if (conn) {
    await pb.collection(COLLECTIONS.siteSocialConnections).update(conn.id, {
      status: 'disconnected',
      last_error: '',
    })
  }
}
