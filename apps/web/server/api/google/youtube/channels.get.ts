import { getAdminPb, adminAuth, getUserIdFromRequest, assertSiteOwnership } from '~/server/utils/pbServer'
import { getYoutubeAccessToken } from '~/server/services/youtube/access'
import { listMineYoutubeChannels, YoutubeApiError } from '~/server/services/youtube/api'

export default defineEventHandler(async (event) => {
  const userId = await getUserIdFromRequest(event)
  if (!userId) throw createError({ statusCode: 401, message: 'Unauthorized' })

  const siteId = String(getQuery(event).siteId || '')
  if (!siteId) throw createError({ statusCode: 400, message: 'siteId required' })

  const pb = getAdminPb()
  await adminAuth(pb)
  await assertSiteOwnership(pb, siteId, userId)

  try {
    const { accessToken } = await getYoutubeAccessToken(pb, siteId)
    const channels = await listMineYoutubeChannels({ accessToken, siteId })
    return {
      channels: channels.map((c) => ({
        id: c.id,
        title: c.title,
        customUrl: c.customUrl,
        thumbnailUrl: c.thumbnailUrl,
        subscriberCount: c.subscriberCount,
        viewCount: c.viewCount,
        videoCount: c.videoCount,
      })),
      emptyReason:
        channels.length === 0
          ? 'No YouTube channel is available for this Google identity. Reconnect and pick the Brand Account / channel Google shows after sign-in.'
          : '',
    }
  } catch (e) {
    if (e instanceof YoutubeApiError && e.quotaExceeded) {
      throw createError({ statusCode: 429, message: 'YouTube API quota exceeded. Try again later.' })
    }
    throw e
  }
})
