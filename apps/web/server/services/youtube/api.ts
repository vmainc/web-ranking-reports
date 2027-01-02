/**
 * YouTube Data API v3 + YouTube Analytics API client.
 * Quota: cache list/report responses; on 403 quotaExceeded return stale cache when present.
 */

export class YoutubeApiError extends Error {
  status: number
  quotaExceeded: boolean
  authExpired: boolean
  constructor(message: string, status: number) {
    super(message)
    this.status = status
    this.quotaExceeded = status === 403 && /quota/i.test(message)
    this.authExpired = status === 401 || (status === 403 && /invalid credentials|auth/i.test(message) && !this.quotaExceeded)
  }
}

type CacheEntry<T> = { data: T; expiresAt: number }
const cache = new Map<string, CacheEntry<unknown>>()

const CHANNEL_TTL_MS = 5 * 60 * 1000
const REPORT_TTL_MS = 15 * 60 * 1000

export function youtubeCacheGet<T>(key: string): T | null {
  const hit = cache.get(key) as CacheEntry<T> | undefined
  if (!hit) return null
  if (Date.now() >= hit.expiresAt) return hit.data
  return hit.data
}

export function youtubeCacheGetFresh<T>(key: string): T | null {
  const hit = cache.get(key) as CacheEntry<T> | undefined
  if (!hit || Date.now() >= hit.expiresAt) return null
  return hit.data
}

export function youtubeCacheSet<T>(key: string, data: T, ttlMs: number): void {
  cache.set(key, { data, expiresAt: Date.now() + ttlMs })
}

export function clearYoutubeCacheForSite(siteId: string): void {
  for (const key of cache.keys()) {
    if (key.includes(`:${siteId}:`) || key.startsWith(`${siteId}:`)) cache.delete(key)
  }
}

async function youtubeFetch<T>(url: string, accessToken: string): Promise<T> {
  const res = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` } })
  const text = await res.text()
  if (!res.ok) {
    throw new YoutubeApiError(`YouTube API ${res.status}: ${text.slice(0, 400)}`, res.status)
  }
  return JSON.parse(text) as T
}

export type YoutubeChannel = {
  id: string
  title: string
  customUrl: string
  thumbnailUrl: string
  subscriberCount: number | null
  viewCount: number | null
  videoCount: number | null
  uploadsPlaylistId: string
  hiddenSubscriberCount: boolean
}

type ChannelsListResponse = {
  items?: Array<{
    id?: string
    snippet?: {
      title?: string
      customUrl?: string
      thumbnails?: { default?: { url?: string }; medium?: { url?: string } }
    }
    statistics?: {
      subscriberCount?: string
      hiddenSubscriberCount?: boolean
      viewCount?: string
      videoCount?: string
    }
    contentDetails?: { relatedPlaylists?: { uploads?: string } }
  }>
}

function parseCount(raw: string | undefined): number | null {
  if (raw == null || raw === '') return null
  const n = Number(raw)
  return Number.isFinite(n) ? n : null
}

function mapChannel(item: NonNullable<ChannelsListResponse['items']>[number]): YoutubeChannel | null {
  if (!item.id) return null
  return {
    id: item.id,
    title: item.snippet?.title || item.id,
    customUrl: item.snippet?.customUrl || '',
    thumbnailUrl: item.snippet?.thumbnails?.medium?.url || item.snippet?.thumbnails?.default?.url || '',
    subscriberCount: item.statistics?.hiddenSubscriberCount ? null : parseCount(item.statistics?.subscriberCount),
    viewCount: parseCount(item.statistics?.viewCount),
    videoCount: parseCount(item.statistics?.videoCount),
    uploadsPlaylistId: item.contentDetails?.relatedPlaylists?.uploads || '',
    hiddenSubscriberCount: Boolean(item.statistics?.hiddenSubscriberCount),
  }
}

export async function listMineYoutubeChannels(opts: {
  accessToken: string
  siteId: string
  skipCache?: boolean
}): Promise<YoutubeChannel[]> {
  const cacheKey = `${opts.siteId}:channels`
  if (!opts.skipCache) {
    const fresh = youtubeCacheGetFresh<YoutubeChannel[]>(cacheKey)
    if (fresh) return fresh
  }
  const url =
    'https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics,contentDetails&mine=true&maxResults=50'
  try {
    const json = await youtubeFetch<ChannelsListResponse>(url, opts.accessToken)
    const channels = (json.items || []).map(mapChannel).filter((c): c is YoutubeChannel => Boolean(c))
    youtubeCacheSet(cacheKey, channels, CHANNEL_TTL_MS)
    return channels
  } catch (e) {
    if (e instanceof YoutubeApiError && e.quotaExceeded) {
      const stale = youtubeCacheGet<YoutubeChannel[]>(cacheKey)
      if (stale) return stale
    }
    throw e
  }
}

export async function fetchYoutubeChannelById(opts: {
  accessToken: string
  channelId: string
  siteId: string
}): Promise<YoutubeChannel | null> {
  const cacheKey = `${opts.siteId}:channel:${opts.channelId}`
  const fresh = youtubeCacheGetFresh<YoutubeChannel>(cacheKey)
  if (fresh) return fresh
  const url = `https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics,contentDetails&id=${encodeURIComponent(opts.channelId)}`
  try {
    const json = await youtubeFetch<ChannelsListResponse>(url, opts.accessToken)
    const channel = (json.items || []).map(mapChannel).find((c) => c?.id === opts.channelId) || null
    if (channel) youtubeCacheSet(cacheKey, channel, CHANNEL_TTL_MS)
    return channel
  } catch (e) {
    if (e instanceof YoutubeApiError && e.quotaExceeded) {
      return youtubeCacheGet<YoutubeChannel>(cacheKey)
    }
    throw e
  }
}

export type YoutubeVideo = {
  id: string
  title: string
  publishedAt: string
  thumbnailUrl: string
  views: number | null
  likes: number | null
  comments: number | null
}

type PlaylistItemsResponse = {
  nextPageToken?: string
  items?: Array<{
    contentDetails?: { videoId?: string; videoPublishedAt?: string }
    snippet?: { title?: string; publishedAt?: string; resourceId?: { videoId?: string } }
  }>
}

type VideosListResponse = {
  items?: Array<{
    id?: string
    snippet?: {
      title?: string
      publishedAt?: string
      thumbnails?: { medium?: { url?: string }; default?: { url?: string } }
    }
    statistics?: { viewCount?: string; likeCount?: string; commentCount?: string }
  }>
}

export async function fetchRecentYoutubeUploads(opts: {
  accessToken: string
  uploadsPlaylistId: string
  maxResults?: number
}): Promise<YoutubeVideo[]> {
  if (!opts.uploadsPlaylistId) return []
  const max = Math.min(50, Math.max(1, opts.maxResults ?? 25))
  const ids: string[] = []
  let pageToken = ''
  while (ids.length < max) {
    const params = new URLSearchParams({
      part: 'contentDetails,snippet',
      playlistId: opts.uploadsPlaylistId,
      maxResults: String(Math.min(50, max - ids.length)),
    })
    if (pageToken) params.set('pageToken', pageToken)
    const page = await youtubeFetch<PlaylistItemsResponse>(
      `https://www.googleapis.com/youtube/v3/playlistItems?${params.toString()}`,
      opts.accessToken,
    )
    for (const item of page.items || []) {
      const id = item.contentDetails?.videoId || item.snippet?.resourceId?.videoId
      if (id) ids.push(id)
    }
    if (!page.nextPageToken) break
    pageToken = page.nextPageToken
  }
  if (!ids.length) return []

  const videos: YoutubeVideo[] = []
  for (let i = 0; i < ids.length; i += 50) {
    const chunk = ids.slice(i, i + 50)
    const json = await youtubeFetch<VideosListResponse>(
      `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics&id=${chunk.map(encodeURIComponent).join(',')}`,
      opts.accessToken,
    )
    for (const item of json.items || []) {
      if (!item.id) continue
      videos.push({
        id: item.id,
        title: item.snippet?.title || item.id,
        publishedAt: item.snippet?.publishedAt || '',
        thumbnailUrl: item.snippet?.thumbnails?.medium?.url || item.snippet?.thumbnails?.default?.url || '',
        views: parseCount(item.statistics?.viewCount),
        likes: parseCount(item.statistics?.likeCount),
        comments: parseCount(item.statistics?.commentCount),
      })
    }
  }
  return videos
}

export type YoutubeAnalyticsTable = {
  columnHeaders: Array<{ name: string }>
  rows: Array<Array<string | number>>
}

async function analyticsQuery(opts: {
  accessToken: string
  channelId: string
  startDate: string
  endDate: string
  metrics: string
  dimensions?: string
  sort?: string
  maxResults?: number
  cacheKey: string
}): Promise<YoutubeAnalyticsTable> {
  const fresh = youtubeCacheGetFresh<YoutubeAnalyticsTable>(opts.cacheKey)
  if (fresh) return fresh
  const params = new URLSearchParams({
    ids: `channel==${opts.channelId}`,
    startDate: opts.startDate,
    endDate: opts.endDate,
    metrics: opts.metrics,
  })
  if (opts.dimensions) params.set('dimensions', opts.dimensions)
  if (opts.sort) params.set('sort', opts.sort)
  if (opts.maxResults) params.set('maxResults', String(opts.maxResults))
  try {
    const json = await youtubeFetch<YoutubeAnalyticsTable>(
      `https://youtubeanalytics.googleapis.com/v2/reports?${params.toString()}`,
      opts.accessToken,
    )
    const table = { columnHeaders: json.columnHeaders || [], rows: json.rows || [] }
    youtubeCacheSet(opts.cacheKey, table, REPORT_TTL_MS)
    return table
  } catch (e) {
    if (e instanceof YoutubeApiError && e.quotaExceeded) {
      const stale = youtubeCacheGet<YoutubeAnalyticsTable>(opts.cacheKey)
      if (stale) return stale
    }
    throw e
  }
}

function colIndex(table: YoutubeAnalyticsTable, name: string): number {
  return table.columnHeaders.findIndex((h) => h.name === name)
}

function cellNumber(row: Array<string | number>, idx: number): number | null {
  if (idx < 0) return null
  const n = Number(row[idx])
  return Number.isFinite(n) ? n : null
}

function cellString(row: Array<string | number>, idx: number): string {
  if (idx < 0) return ''
  return String(row[idx] ?? '')
}

export type YoutubeDailyAnalytics = {
  date: string
  views: number | null
  estimatedMinutesWatched: number | null
  averageViewDuration: number | null
  subscribersGained: number | null
  subscribersLost: number | null
  likes: number | null
  shares: number | null
  comments: number | null
}

export async function fetchYoutubeDailyAnalytics(opts: {
  accessToken: string
  siteId: string
  channelId: string
  startDate: string
  endDate: string
}): Promise<YoutubeDailyAnalytics[]> {
  const table = await analyticsQuery({
    accessToken: opts.accessToken,
    channelId: opts.channelId,
    startDate: opts.startDate,
    endDate: opts.endDate,
    metrics:
      'views,estimatedMinutesWatched,averageViewDuration,subscribersGained,subscribersLost,likes,shares,comments',
    dimensions: 'day',
    sort: 'day',
    cacheKey: `${opts.siteId}:analytics:day:${opts.channelId}:${opts.startDate}:${opts.endDate}`,
  })
  const iDay = colIndex(table, 'day')
  return table.rows.map((row) => ({
    date: cellString(row, iDay).slice(0, 10),
    views: cellNumber(row, colIndex(table, 'views')),
    estimatedMinutesWatched: cellNumber(row, colIndex(table, 'estimatedMinutesWatched')),
    averageViewDuration: cellNumber(row, colIndex(table, 'averageViewDuration')),
    subscribersGained: cellNumber(row, colIndex(table, 'subscribersGained')),
    subscribersLost: cellNumber(row, colIndex(table, 'subscribersLost')),
    likes: cellNumber(row, colIndex(table, 'likes')),
    shares: cellNumber(row, colIndex(table, 'shares')),
    comments: cellNumber(row, colIndex(table, 'comments')),
  }))
}

export type YoutubeTrafficRow = { source: string; views: number; date?: string }

export async function fetchYoutubeDailyTraffic(opts: {
  accessToken: string
  siteId: string
  channelId: string
  startDate: string
  endDate: string
}): Promise<YoutubeTrafficRow[]> {
  const table = await analyticsQuery({
    accessToken: opts.accessToken,
    channelId: opts.channelId,
    startDate: opts.startDate,
    endDate: opts.endDate,
    metrics: 'views',
    dimensions: 'day,insightTrafficSourceType',
    cacheKey: `${opts.siteId}:analytics:traffic:${opts.channelId}:${opts.startDate}:${opts.endDate}`,
  })
  const iDay = colIndex(table, 'day')
  const iSrc = colIndex(table, 'insightTrafficSourceType')
  const iViews = colIndex(table, 'views')
  return table.rows.map((row) => ({
    date: cellString(row, iDay).slice(0, 10),
    source: cellString(row, iSrc),
    views: cellNumber(row, iViews) ?? 0,
  }))
}

export type YoutubeTopVideo = {
  videoId: string
  views: number | null
  estimatedMinutesWatched: number | null
  likes: number | null
  comments: number | null
}

export async function fetchYoutubeTopVideos(opts: {
  accessToken: string
  siteId: string
  channelId: string
  startDate: string
  endDate: string
  maxResults?: number
}): Promise<YoutubeTopVideo[]> {
  const table = await analyticsQuery({
    accessToken: opts.accessToken,
    channelId: opts.channelId,
    startDate: opts.startDate,
    endDate: opts.endDate,
    metrics: 'views,estimatedMinutesWatched,likes,comments',
    dimensions: 'video',
    sort: '-views',
    maxResults: opts.maxResults ?? 10,
    cacheKey: `${opts.siteId}:analytics:top:${opts.channelId}:${opts.startDate}:${opts.endDate}`,
  })
  const iVideo = colIndex(table, 'video')
  return table.rows.map((row) => ({
    videoId: cellString(row, iVideo),
    views: cellNumber(row, colIndex(table, 'views')),
    estimatedMinutesWatched: cellNumber(row, colIndex(table, 'estimatedMinutesWatched')),
    likes: cellNumber(row, colIndex(table, 'likes')),
    comments: cellNumber(row, colIndex(table, 'comments')),
  }))
}
