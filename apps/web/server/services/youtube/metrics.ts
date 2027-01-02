/** YouTube metric keys, traffic-source labels, and period comparison helpers. */

export const YOUTUBE_PROVIDER = 'google' as const
export const YOUTUBE_PLATFORM = 'youtube' as const
export const YOUTUBE_ASSET_TYPE = 'youtube_channel' as const

export const YOUTUBE_CHANNEL_METRICS = {
  subscribers: 'youtube.channel.subscribers',
  views: 'youtube.channel.views',
  videoCount: 'youtube.channel.video_count',
} as const

export const YOUTUBE_ANALYTICS_METRICS = {
  views: 'youtube.analytics.views',
  estimatedMinutesWatched: 'youtube.analytics.estimated_minutes_watched',
  averageViewDuration: 'youtube.analytics.average_view_duration',
  subscribersGained: 'youtube.analytics.subscribers_gained',
  subscribersLost: 'youtube.analytics.subscribers_lost',
  likes: 'youtube.analytics.likes',
  shares: 'youtube.analytics.shares',
  comments: 'youtube.analytics.comments',
} as const

export const YOUTUBE_TRAFFIC_PREFIX = 'youtube.traffic.'

export const YOUTUBE_TRAFFIC_LABELS: Record<string, string> = {
  ADVERTISING: 'Advertising',
  ANNOTATION: 'Annotations',
  CAMPAIGN_CARD: 'Campaign cards',
  END_SCREEN: 'End screens',
  EXT_URL: 'External',
  HASHTAGS: 'Hashtags',
  LIVE_REDIRECT: 'Live redirect',
  NO_LINK_EMBEDDED: 'Embedded players',
  NO_LINK_OTHER: 'Other',
  NOTIFICATION: 'Notifications',
  PLAYLIST: 'Playlists',
  PRODUCT_PAGE: 'Product pages',
  PROMOTED: 'Promoted',
  RELATED_VIDEO: 'Suggested videos',
  SHORTS: 'Shorts feed',
  SOUND_PAGE: 'Sound pages',
  SUBSCRIBER: 'Subscriber feed',
  YT_CHANNEL: 'Channel pages',
  YT_OTHER_PAGE: 'Other YouTube pages',
  YT_PLAYLIST_PAGE: 'Playlist pages',
  YT_SEARCH: 'YouTube search',
  YT_PLAYLIST: 'Playlists',
}

export function trafficSourceLabel(source: string): string {
  const key = source.trim().toUpperCase()
  return YOUTUBE_TRAFFIC_LABELS[key] || source.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase())
}

export function trafficMetricKey(source: string): string {
  return `${YOUTUBE_TRAFFIC_PREFIX}${source.trim().toUpperCase()}`
}

export type PeriodTotals = {
  views: number | null
  estimatedMinutesWatched: number | null
  averageViewDuration: number | null
  subscribersGained: number | null
  subscribersLost: number | null
  likes: number | null
  shares: number | null
  comments: number | null
  daysWithData: number
}

export function emptyPeriodTotals(): PeriodTotals {
  return {
    views: null,
    estimatedMinutesWatched: null,
    averageViewDuration: null,
    subscribersGained: null,
    subscribersLost: null,
    likes: null,
    shares: null,
    comments: null,
    daysWithData: 0,
  }
}

/**
 * Percent change vs the previous period.
 * Returns null when the previous period has no stored data, or when the previous
 * value is 0 (avoids a misleading +100% from an empty baseline).
 */
export function youtubePeriodChangePercent(
  current: number | null | undefined,
  previous: number | null | undefined,
  previousHasData: boolean,
): number | null {
  if (!previousHasData) return null
  if (current == null || previous == null || !Number.isFinite(current) || !Number.isFinite(previous)) return null
  if (previous === 0) return current === 0 ? 0 : null
  return Math.round(((current - previous) / previous) * 1000) / 10
}

export function sumNullable(values: Array<number | null | undefined>): number | null {
  let total = 0
  let any = false
  for (const v of values) {
    if (v == null || !Number.isFinite(v)) continue
    total += v
    any = true
  }
  return any ? total : null
}

export function weightedAverageDuration(
  days: Array<{ averageViewDuration: number | null; views: number | null }>,
): number | null {
  let weighted = 0
  let views = 0
  let plain = 0
  let plainCount = 0
  for (const d of days) {
    if (d.averageViewDuration == null || !Number.isFinite(d.averageViewDuration)) continue
    plain += d.averageViewDuration
    plainCount += 1
    if (d.views != null && Number.isFinite(d.views) && d.views > 0) {
      weighted += d.averageViewDuration * d.views
      views += d.views
    }
  }
  if (views > 0) return Math.round((weighted / views) * 10) / 10
  if (plainCount > 0) return Math.round((plain / plainCount) * 10) / 10
  return null
}
