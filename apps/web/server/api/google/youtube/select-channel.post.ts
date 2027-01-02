import { getAdminPb, adminAuth, getUserIdFromRequest, assertSiteOwnership } from '~/server/utils/pbServer'
import { getYoutubeAccessToken } from '~/server/services/youtube/access'
import { listMineYoutubeChannels } from '~/server/services/youtube/api'
import { saveYoutubeChannelSelection } from '~/server/services/youtube/connection'
import { syncYoutubeForSite } from '~/server/services/youtube/sync'
import { clearYoutubeCacheForSite } from '~/server/services/youtube/api'

export default defineEventHandler(async (event) => {
  if (getMethod(event) !== 'POST') throw createError({ statusCode: 405, message: 'Method Not Allowed' })

  const userId = await getUserIdFromRequest(event)
  if (!userId) throw createError({ statusCode: 401, message: 'Unauthorized' })

  const body = (await readBody(event).catch(() => ({}))) as { siteId?: string; channelId?: string }
  const siteId = body.siteId || ''
  const channelId = body.channelId || ''
  if (!siteId || !channelId) throw createError({ statusCode: 400, message: 'siteId and channelId required' })

  const pb = getAdminPb()
  await adminAuth(pb)
  await assertSiteOwnership(pb, siteId, userId)

  const { accessToken } = await getYoutubeAccessToken(pb, siteId)
  const channels = await listMineYoutubeChannels({ accessToken, siteId, skipCache: true })
  const channel = channels.find((c) => c.id === channelId)
  if (!channel) {
    throw createError({
      statusCode: 400,
      message: 'That channel is not available for the connected YouTube identity. Reconnect and pick the matching Brand Account.',
    })
  }

  const connection = await saveYoutubeChannelSelection(pb, {
    siteId,
    channelId: channel.id,
    title: channel.title,
    thumbnailUrl: channel.thumbnailUrl,
    customUrl: channel.customUrl,
  })
  clearYoutubeCacheForSite(siteId)
  const sync = await syncYoutubeForSite(pb, siteId)
  return { ok: true, connectionId: connection.id, sync }
})
