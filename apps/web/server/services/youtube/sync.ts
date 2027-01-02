import type PocketBase from 'pocketbase'
import { normalizedMetric } from '~/server/services/social/metrics/normalize'
import { upsertSocialMetricSnapshotsBestEffort } from '~/server/services/social/snapshots'
import { upsertSocialPost } from '~/server/services/social/socialPosts'
import type { SiteSocialConnectionRow } from '~/server/services/social/socialConnections'
import { getYoutubeAccessToken } from '~/server/services/youtube/access'
import {
  fetchRecentYoutubeUploads,
  fetchYoutubeChannelById,
  fetchYoutubeDailyAnalytics,
  fetchYoutubeDailyTraffic,
  YoutubeApiError,
} from '~/server/services/youtube/api'
import { findYoutubeChannelConnection } from '~/server/services/youtube/connection'
import {
  YOUTUBE_ANALYTICS_METRICS,
  YOUTUBE_ASSET_TYPE,
  YOUTUBE_CHANNEL_METRICS,
  YOUTUBE_PLATFORM,
  YOUTUBE_PROVIDER,
  trafficMetricKey,
} from '~/server/services/youtube/metrics'

function daysAgoUtc(days: number): string {
  const d = new Date()
  d.setUTCDate(d.getUTCDate() - days)
  return d.toISOString().slice(0, 10)
}

function todayUtc(): string {
  return new Date().toISOString().slice(0, 10)
}

export async function syncYoutubeConnection(
  pb: PocketBase,
  row: SiteSocialConnectionRow,
): Promise<{ ok: boolean; metricsStored: number; error?: string }> {
  const collectedAt = new Date().toISOString()
  const snapshotDate = todayUtc()
  // Analytics can lag 1–3 days; refresh a 90-day window so monthly reports have history.
  const range = { start: daysAgoUtc(90), end: snapshotDate }
  let stored = 0

  try {
    const { accessToken } = await getYoutubeAccessToken(pb, row.site)
    const channel = await fetchYoutubeChannelById({
      accessToken,
      channelId: row.external_asset_id,
      siteId: row.site,
    })
    if (!channel) {
      throw new Error('YouTube channel is no longer available for this Google identity. Pick the channel again.')
    }

    const channelMetrics = [
      normalizedMetric({
        key: YOUTUBE_CHANNEL_METRICS.subscribers,
        raw: channel.subscriberCount,
        source: 'youtube.data.channels',
        collectedAt,
        periodType: 'point_in_time',
        periodStart: snapshotDate,
        periodEnd: snapshotDate,
      }),
      normalizedMetric({
        key: YOUTUBE_CHANNEL_METRICS.views,
        raw: channel.viewCount,
        source: 'youtube.data.channels',
        collectedAt,
        periodType: 'point_in_time',
        periodStart: snapshotDate,
        periodEnd: snapshotDate,
      }),
      normalizedMetric({
        key: YOUTUBE_CHANNEL_METRICS.videoCount,
        raw: channel.videoCount,
        source: 'youtube.data.channels',
        collectedAt,
        periodType: 'point_in_time',
        periodStart: snapshotDate,
        periodEnd: snapshotDate,
      }),
    ]

    const daily = await fetchYoutubeDailyAnalytics({
      accessToken,
      siteId: row.site,
      channelId: channel.id,
      startDate: range.start,
      endDate: range.end,
    })
    const analyticsMetrics = daily.flatMap((day) => {
      const base = {
        source: 'youtube.analytics',
        collectedAt,
        periodType: 'day',
        periodStart: day.date,
        periodEnd: day.date,
      }
      return [
        normalizedMetric({ ...base, key: YOUTUBE_ANALYTICS_METRICS.views, raw: day.views }),
        normalizedMetric({ ...base, key: YOUTUBE_ANALYTICS_METRICS.estimatedMinutesWatched, raw: day.estimatedMinutesWatched }),
        normalizedMetric({ ...base, key: YOUTUBE_ANALYTICS_METRICS.averageViewDuration, raw: day.averageViewDuration }),
        normalizedMetric({ ...base, key: YOUTUBE_ANALYTICS_METRICS.subscribersGained, raw: day.subscribersGained }),
        normalizedMetric({ ...base, key: YOUTUBE_ANALYTICS_METRICS.subscribersLost, raw: day.subscribersLost }),
        normalizedMetric({ ...base, key: YOUTUBE_ANALYTICS_METRICS.likes, raw: day.likes }),
        normalizedMetric({ ...base, key: YOUTUBE_ANALYTICS_METRICS.shares, raw: day.shares }),
        normalizedMetric({ ...base, key: YOUTUBE_ANALYTICS_METRICS.comments, raw: day.comments }),
      ]
    })

    let trafficMetrics: ReturnType<typeof normalizedMetric>[] = []
    try {
      const traffic = await fetchYoutubeDailyTraffic({
        accessToken,
        siteId: row.site,
        channelId: channel.id,
        startDate: range.start,
        endDate: range.end,
      })
      trafficMetrics = traffic
        .filter((t) => t.source && t.date)
        .map((t) =>
          normalizedMetric({
            key: trafficMetricKey(t.source),
            raw: t.views,
            source: 'youtube.analytics.traffic',
            collectedAt,
            periodType: 'day',
            periodStart: t.date,
            periodEnd: t.date,
          }),
        )
    } catch (e) {
      console.warn('[youtube.sync.traffic_failed]', {
        siteId: row.site,
        message: e instanceof Error ? e.message.slice(0, 200) : 'unknown',
      })
    }

    const writes = await upsertSocialMetricSnapshotsBestEffort(pb, {
      siteId: row.site,
      connectionId: row.id,
      provider: YOUTUBE_PROVIDER,
      platform: YOUTUBE_PLATFORM,
      assetType: YOUTUBE_ASSET_TYPE,
      metrics: [...channelMetrics, ...analyticsMetrics, ...trafficMetrics],
      snapshotDate,
    })
    stored = writes.stored

    const uploads = await fetchRecentYoutubeUploads({
      accessToken,
      uploadsPlaylistId: channel.uploadsPlaylistId,
      maxResults: 25,
    })
    for (const video of uploads) {
      await upsertSocialPost(pb, {
        siteId: row.site,
        connectionId: row.id,
        provider: YOUTUBE_PROVIDER,
        platform: YOUTUBE_PLATFORM,
        assetType: YOUTUBE_ASSET_TYPE,
        collectedAt,
        snapshotDate,
        post: {
          externalId: video.id,
          publishedAt: video.publishedAt || snapshotDate,
          permalink: `https://www.youtube.com/watch?v=${video.id}`,
          message: video.title,
          mediaUrl: video.thumbnailUrl,
          mediaType: 'video',
          views: video.views,
          engagement: { reactions: video.likes, comments: video.comments, shares: null },
        },
      })
    }

    await pb.collection('site_social_connections').update(row.id, {
      display_name: channel.title,
      username: channel.customUrl || row.username,
      status: 'active',
      last_synced_at: collectedAt,
      last_error: '',
    })
    return { ok: true, metricsStored: stored }
  } catch (e) {
    const message = e instanceof Error ? e.message.slice(0, 500) : 'YouTube sync failed'
    const reconnect = e instanceof YoutubeApiError && e.authExpired
    try {
      await pb.collection('site_social_connections').update(row.id, {
        status: reconnect ? 'reconnect_required' : 'error',
        last_error: message,
      })
    } catch {
      /* keep original error */
    }
    console.error('[youtube.sync.failed]', { siteId: row.site, connectionId: row.id, message: message.slice(0, 200) })
    return { ok: false, metricsStored: stored, error: message }
  }
}

export async function syncYoutubeForSite(pb: PocketBase, siteId: string) {
  const row = await findYoutubeChannelConnection(pb, siteId)
  if (!row) throw createError({ statusCode: 400, message: 'Pick a YouTube channel for this site first.' })
  return syncYoutubeConnection(pb, row)
}

export async function runDueYoutubeSync(pb: PocketBase): Promise<{ processed: number; failed: number }> {
  const cutoff = new Date(Date.now() - 20 * 60 * 60 * 1000).toISOString()
  let rows: SiteSocialConnectionRow[] = []
  try {
    rows = await pb.collection('site_social_connections').getFullList<SiteSocialConnectionRow>({
      filter: `provider = "${YOUTUBE_PROVIDER}" && platform = "${YOUTUBE_PLATFORM}" && asset_type = "${YOUTUBE_ASSET_TYPE}" && status != "disconnected"`,
      batch: 100,
    })
  } catch {
    console.warn('[youtube.sync.started]', { error: 'collection_missing' })
    return { processed: 0, failed: 0 }
  }
  const due = rows.filter((r) => !r.last_synced_at || r.last_synced_at < cutoff)
  console.info('[youtube.sync.started]', { due: due.length, total: rows.length })
  let failed = 0
  for (const row of due) {
    const res = await syncYoutubeConnection(pb, row)
    if (!res.ok) failed += 1
  }
  return { processed: due.length, failed }
}
