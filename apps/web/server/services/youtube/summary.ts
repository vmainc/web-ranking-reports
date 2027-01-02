import type PocketBase from 'pocketbase'
import { listSocialPostsForConnection, publicSocialPost } from '~/server/services/social/socialPosts'
import type { SnapshotRow } from '~/server/services/social/snapshots'
import { COLLECTIONS } from '~/server/services/social/types'
import { getYoutubeIntegration } from '~/server/services/youtube/access'
import { findYoutubeChannelConnection } from '~/server/services/youtube/connection'
import {
  emptyPeriodTotals,
  sumNullable,
  trafficSourceLabel,
  weightedAverageDuration,
  youtubePeriodChangePercent,
  YOUTUBE_ANALYTICS_METRICS,
  YOUTUBE_CHANNEL_METRICS,
  YOUTUBE_TRAFFIC_PREFIX,
  type PeriodTotals,
} from '~/server/services/youtube/metrics'

export type YoutubeDateRange = { start: string; end: string }

async function listYoutubeSnapshots(pb: PocketBase, connectionId: string): Promise<SnapshotRow[]> {
  return pb.collection(COLLECTIONS.socialMetricSnapshots).getFullList<SnapshotRow>({
    filter: `social_connection = "${connectionId.replace(/"/g, '\\"')}"`,
    sort: 'period_start',
    batch: 500,
  })
}

function latestPoint(rows: SnapshotRow[], key: string, onOrBefore: string): SnapshotRow | null {
  const matches = rows.filter(
    (r) => r.metric_key === key && (r.period_end || r.snapshot_date) <= onOrBefore && r.value != null && Number.isFinite(r.value),
  )
  if (!matches.length) return null
  return matches.reduce((a, b) => ((a.period_end || a.snapshot_date) >= (b.period_end || b.snapshot_date) ? a : b))
}

function dailyValues(rows: SnapshotRow[], key: string, range: YoutubeDateRange): Array<{ date: string; value: number }> {
  const byDate = new Map<string, SnapshotRow>()
  for (const r of rows) {
    if (r.metric_key !== key) continue
    if (r.value == null || !Number.isFinite(r.value)) continue
    const date = (r.period_start || r.snapshot_date || '').slice(0, 10)
    if (!date || date < range.start || date > range.end) continue
    const prev = byDate.get(date)
    if (!prev || r.collected_at >= prev.collected_at) byDate.set(date, r)
  }
  return [...byDate.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, r]) => ({ date, value: r.value }))
}

function periodTotals(rows: SnapshotRow[], range: YoutubeDateRange): PeriodTotals {
  const views = dailyValues(rows, YOUTUBE_ANALYTICS_METRICS.views, range)
  if (!views.length) return emptyPeriodTotals()
  const minutes = dailyValues(rows, YOUTUBE_ANALYTICS_METRICS.estimatedMinutesWatched, range)
  const duration = dailyValues(rows, YOUTUBE_ANALYTICS_METRICS.averageViewDuration, range)
  const gained = dailyValues(rows, YOUTUBE_ANALYTICS_METRICS.subscribersGained, range)
  const lost = dailyValues(rows, YOUTUBE_ANALYTICS_METRICS.subscribersLost, range)
  const likes = dailyValues(rows, YOUTUBE_ANALYTICS_METRICS.likes, range)
  const shares = dailyValues(rows, YOUTUBE_ANALYTICS_METRICS.shares, range)
  const comments = dailyValues(rows, YOUTUBE_ANALYTICS_METRICS.comments, range)
  const durationByDate = new Map(duration.map((d) => [d.date, d.value]))
  return {
    views: sumNullable(views.map((d) => d.value)),
    estimatedMinutesWatched: sumNullable(minutes.map((d) => d.value)),
    averageViewDuration: weightedAverageDuration(
      views.map((d) => ({ views: d.value, averageViewDuration: durationByDate.get(d.date) ?? null })),
    ),
    subscribersGained: sumNullable(gained.map((d) => d.value)),
    subscribersLost: sumNullable(lost.map((d) => d.value)),
    likes: sumNullable(likes.map((d) => d.value)),
    shares: sumNullable(shares.map((d) => d.value)),
    comments: sumNullable(comments.map((d) => d.value)),
    daysWithData: views.length,
  }
}

function trafficForRange(rows: SnapshotRow[], range: YoutubeDateRange) {
  const totals = new Map<string, number>()
  const seen = new Set<string>()
  for (const r of rows) {
    if (!r.metric_key.startsWith(YOUTUBE_TRAFFIC_PREFIX)) continue
    if (r.value == null || !Number.isFinite(r.value)) continue
    const date = (r.period_start || '').slice(0, 10)
    if (!date || date < range.start || date > range.end) continue
    const dedupe = `${r.metric_key}|${date}`
    if (seen.has(dedupe)) continue
    seen.add(dedupe)
    const source = r.metric_key.slice(YOUTUBE_TRAFFIC_PREFIX.length)
    totals.set(source, (totals.get(source) || 0) + r.value)
  }
  const totalViews = [...totals.values()].reduce((a, b) => a + b, 0)
  return [...totals.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([source, views]) => ({
      source,
      label: trafficSourceLabel(source),
      views,
      share: totalViews > 0 ? Math.round((views / totalViews) * 1000) / 10 : 0,
    }))
}

function compareBlock(current: PeriodTotals, previous: PeriodTotals) {
  const previousHasData = previous.daysWithData > 0
  const keys = [
    'views',
    'estimatedMinutesWatched',
    'averageViewDuration',
    'subscribersGained',
    'subscribersLost',
    'likes',
    'shares',
    'comments',
  ] as const
  const change: Record<string, number | null> = {}
  for (const k of keys) {
    change[k] = youtubePeriodChangePercent(current[k], previous[k], previousHasData)
  }
  return { previousHasData, change }
}

export async function getYoutubeSummary(
  pb: PocketBase,
  opts: { siteId: string; range: YoutubeDateRange; compareRange?: YoutubeDateRange | null },
) {
  const integration = await getYoutubeIntegration(pb, opts.siteId)
  const connection = await findYoutubeChannelConnection(pb, opts.siteId)
  const channel = connection
    ? {
        id: connection.external_asset_id,
        title: connection.display_name || integration?.config_json?.channel_title || connection.external_asset_id,
        thumbnailUrl: integration?.config_json?.channel_thumbnail || '',
        customUrl: connection.username || integration?.config_json?.channel_custom_url || '',
        lastSyncedAt: connection.last_synced_at || '',
        status: connection.status,
        lastError: connection.last_error || '',
      }
    : null

  if (!connection) {
    return {
      channel: null,
      range: opts.range,
      channelStats: { subscribers: null, views: null, videoCount: null, asOf: null },
      period: emptyPeriodTotals(),
      previous: emptyPeriodTotals(),
      comparison: { previousHasData: false, change: {} },
      topVideos: [],
      trafficSources: [],
      recentUploads: [],
    }
  }

  const rows = await listYoutubeSnapshots(pb, connection.id)
  const subscribers = latestPoint(rows, YOUTUBE_CHANNEL_METRICS.subscribers, opts.range.end)
  const views = latestPoint(rows, YOUTUBE_CHANNEL_METRICS.views, opts.range.end)
  const videoCount = latestPoint(rows, YOUTUBE_CHANNEL_METRICS.videoCount, opts.range.end)
  const period = periodTotals(rows, opts.range)
  const previous = opts.compareRange ? periodTotals(rows, opts.compareRange) : emptyPeriodTotals()

  const posts = await listSocialPostsForConnection(pb, connection.id, { limit: 50 }).catch(() => [])
  const recentUploads = posts.map(publicSocialPost)
  const inRange = posts.filter((p) => {
    const d = (p.published_at || '').slice(0, 10)
    return d >= opts.range.start && d <= opts.range.end
  })
  const topVideos = [...(inRange.length ? inRange : posts)]
    .sort((a, b) => (b.views ?? -1) - (a.views ?? -1) || b.published_at.localeCompare(a.published_at))
    .slice(0, 10)
    .map(publicSocialPost)

  return {
    channel,
    range: opts.range,
    compareRange: opts.compareRange || null,
    channelStats: {
      subscribers: subscribers?.value ?? null,
      views: views?.value ?? null,
      videoCount: videoCount?.value ?? null,
      asOf: subscribers?.period_end || views?.snapshot_date || null,
    },
    period,
    previous,
    comparison: compareBlock(period, previous),
    topVideos,
    trafficSources: trafficForRange(rows, opts.range),
    recentUploads: recentUploads.slice(0, 15),
  }
}
