<template>
  <SiteIntegrationShell max-width="7xl">
    <div v-if="pending" class="flex justify-center py-12">
      <p class="text-surface-500">Loading…</p>
    </div>

    <template v-else-if="site">
      <div class="mb-8">
        <NuxtLink
          :to="`/sites/${site.id}`"
          class="mb-4 inline-flex items-center gap-1 text-sm font-medium text-surface-500 hover:text-primary-600"
        >
          ← {{ site.name }}
        </NuxtLink>
        <h1 class="text-2xl font-semibold text-surface-900">YouTube</h1>
        <p class="mt-1 text-sm text-surface-500">
          Channel stats, period performance, top videos, and traffic sources for this site.
        </p>
      </div>

      <p v-if="error" class="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{{ error }}</p>
      <p v-if="notice" class="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">{{ notice }}</p>

      <div
        v-if="status && !status.authorized"
        class="rounded-xl border border-amber-200 bg-amber-50 p-6 text-amber-900"
      >
        <p class="font-medium">Grant YouTube access to connect a channel.</p>
        <p class="mt-1 text-sm">
          This uses the same Google sign-in as Analytics. Existing Analytics and Search Console connections stay in place.
          If this site already has Google connected without YouTube scopes, reconnect here and approve YouTube.
          When Google asks, pick the Brand Account or channel you want to report on.
        </p>
        <button
          v-if="site.canWrite !== false"
          type="button"
          class="mt-4 rounded-lg bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-500 disabled:opacity-50"
          :disabled="busy"
          @click="connectYoutube"
        >
          {{ busy ? 'Redirecting…' : status.hasScope ? 'Connect YouTube' : 'Grant YouTube access' }}
        </button>
      </div>

      <template v-else-if="status?.authorized">
        <section v-if="!status.channel" class="mb-8 rounded-xl border border-surface-200 bg-white p-6">
          <h2 class="text-lg font-medium text-surface-900">Choose a channel</h2>
          <p class="mt-1 text-sm text-surface-500">
            YouTube authorizes one channel identity at a time. If the channel you manage is missing, reconnect and pick that Brand Account.
          </p>
          <p v-if="channelsEmptyReason" class="mt-3 text-sm text-amber-800">{{ channelsEmptyReason }}</p>
          <div class="mt-4 flex flex-wrap items-center gap-3">
            <select
              v-model="selectedChannelId"
              class="min-w-[240px] rounded-lg border border-surface-200 bg-white px-3 py-2 text-sm"
              :disabled="channelsLoading"
            >
              <option value="">{{ channelsLoading ? 'Loading channels…' : channels.length ? '— Select channel —' : 'No channels found' }}</option>
              <option v-for="c in channels" :key="c.id" :value="c.id">{{ c.title }}</option>
            </select>
            <button
              type="button"
              class="rounded-lg bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-500 disabled:opacity-50"
              :disabled="!selectedChannelId || savingChannel || site.canWrite === false"
              @click="saveChannel"
            >
              {{ savingChannel ? 'Saving…' : 'Use this channel' }}
            </button>
            <button
              type="button"
              class="text-sm font-medium text-primary-600 hover:underline"
              :disabled="busy"
              @click="connectYoutube"
            >
              Connect a different channel
            </button>
          </div>
        </section>

        <template v-else>
          <div class="mb-6 flex flex-wrap items-start justify-between gap-4">
            <div class="flex items-center gap-3">
              <img
                v-if="status.channel.thumbnailUrl"
                :src="status.channel.thumbnailUrl"
                alt=""
                class="h-12 w-12 rounded-full object-cover ring-1 ring-surface-200"
              />
              <div>
                <p class="text-lg font-semibold text-surface-900">{{ status.channel.title }}</p>
                <p class="text-sm text-surface-500">{{ status.channel.customUrl || status.channel.id }}</p>
                <p v-if="status.channel.lastSyncedAt" class="text-xs text-surface-500">
                  Last synced: {{ formatWhen(status.channel.lastSyncedAt) }}
                </p>
              </div>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <input v-model="startDate" type="date" class="rounded-lg border border-surface-200 px-3 py-2 text-sm" />
              <span class="text-surface-400">–</span>
              <input v-model="endDate" type="date" class="rounded-lg border border-surface-200 px-3 py-2 text-sm" />
              <button
                type="button"
                class="rounded-lg bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-500 disabled:opacity-50"
                :disabled="summaryLoading"
                @click="loadSummary"
              >
                {{ summaryLoading ? 'Loading…' : 'Apply' }}
              </button>
              <button
                v-if="site.canWrite !== false"
                type="button"
                class="rounded-lg border border-surface-200 px-3 py-2 text-sm font-medium text-surface-700 hover:bg-surface-50 disabled:opacity-50"
                :disabled="syncing"
                @click="refreshSync"
              >
                {{ syncing ? 'Syncing…' : 'Refresh data' }}
              </button>
              <button
                v-if="site.canWrite !== false"
                type="button"
                class="text-sm font-medium text-primary-600 hover:underline"
                @click="connectYoutube"
              >
                Change channel
              </button>
              <button
                v-if="site.canWrite !== false"
                type="button"
                class="text-sm font-medium text-surface-600 hover:underline"
                @click="disconnect"
              >
                Disconnect
              </button>
            </div>
          </div>

          <p
            v-if="status.channel.connectionStatus === 'reconnect_required'"
            class="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
          >
            YouTube authorization expired. Grant access again to keep snapshots updating.
          </p>
          <p
            v-else-if="status.channel.lastError"
            class="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
          >
            {{ status.channel.lastError }}
          </p>

          <div v-if="summary" class="space-y-6">
            <div class="grid gap-3 sm:grid-cols-3">
              <div class="rounded-xl border border-surface-200 bg-white p-4">
                <p class="text-xs text-surface-500">Subscribers</p>
                <p class="text-2xl font-semibold text-surface-900">{{ formatNum(summary.channelStats.subscribers) }}</p>
                <p class="text-[11px] text-surface-500">{{ summary.channelStats.asOf ? `as of ${summary.channelStats.asOf}` : 'point-in-time' }}</p>
              </div>
              <div class="rounded-xl border border-surface-200 bg-white p-4">
                <p class="text-xs text-surface-500">Lifetime views</p>
                <p class="text-2xl font-semibold text-surface-900">{{ formatNum(summary.channelStats.views) }}</p>
              </div>
              <div class="rounded-xl border border-surface-200 bg-white p-4">
                <p class="text-xs text-surface-500">Videos</p>
                <p class="text-2xl font-semibold text-surface-900">{{ formatNum(summary.channelStats.videoCount) }}</p>
              </div>
            </div>

            <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div v-for="kpi in periodKpis" :key="kpi.key" class="rounded-xl border border-surface-200 bg-white p-4">
                <p class="text-xs text-surface-500">{{ kpi.label }}</p>
                <p class="text-xl font-semibold text-surface-900">{{ kpi.value }}</p>
                <p v-if="kpi.delta != null" class="text-xs" :class="kpi.delta >= 0 ? 'text-emerald-700' : 'text-red-700'">
                  {{ kpi.delta > 0 ? '+' : '' }}{{ kpi.delta }}% vs prior
                </p>
                <p v-else-if="summary.comparison && !summary.comparison.previousHasData" class="text-xs text-surface-400">
                  No prior-period snapshots yet
                </p>
              </div>
            </div>

            <section class="overflow-hidden rounded-xl border border-surface-200 bg-white">
              <p class="border-b border-surface-100 bg-surface-50 px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-surface-600">
                Top videos
              </p>
              <table class="min-w-full divide-y divide-surface-200 text-sm">
                <thead class="bg-surface-50/80 text-xs uppercase tracking-wide text-surface-500">
                  <tr>
                    <th class="px-4 py-2 text-left">Video</th>
                    <th class="px-4 py-2 text-right">Views</th>
                    <th class="px-4 py-2 text-right">Likes</th>
                    <th class="px-4 py-2 text-right">Comments</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-surface-100">
                  <tr v-for="v in summary.topVideos" :key="v.externalPostId">
                    <td class="px-4 py-2">
                      <a :href="v.permalink" target="_blank" rel="noopener" class="font-medium text-primary-700 hover:underline">{{ v.message || v.externalPostId }}</a>
                    </td>
                    <td class="px-4 py-2 text-right tabular-nums">{{ formatNum(v.views) }}</td>
                    <td class="px-4 py-2 text-right tabular-nums">{{ formatNum(v.reactions) }}</td>
                    <td class="px-4 py-2 text-right tabular-nums">{{ formatNum(v.comments) }}</td>
                  </tr>
                  <tr v-if="!summary.topVideos.length">
                    <td colspan="4" class="px-4 py-6 text-center text-surface-500">No stored videos yet. Refresh data after picking a channel.</td>
                  </tr>
                </tbody>
              </table>
            </section>

            <section class="overflow-hidden rounded-xl border border-surface-200 bg-white">
              <p class="border-b border-surface-100 bg-surface-50 px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-surface-600">
                Traffic sources
              </p>
              <table class="min-w-full divide-y divide-surface-200 text-sm">
                <thead class="bg-surface-50/80 text-xs uppercase tracking-wide text-surface-500">
                  <tr>
                    <th class="px-4 py-2 text-left">Source</th>
                    <th class="px-4 py-2 text-right">Views</th>
                    <th class="px-4 py-2 text-right">Share</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-surface-100">
                  <tr v-for="row in summary.trafficSources" :key="row.source">
                    <td class="px-4 py-2">{{ row.label }}</td>
                    <td class="px-4 py-2 text-right tabular-nums">{{ formatNum(row.views) }}</td>
                    <td class="px-4 py-2 text-right tabular-nums">{{ row.share }}%</td>
                  </tr>
                  <tr v-if="!summary.trafficSources.length">
                    <td colspan="3" class="px-4 py-6 text-center text-surface-500">No traffic-source snapshots for this range yet.</td>
                  </tr>
                </tbody>
              </table>
            </section>
          </div>
        </template>
      </template>
    </template>
  </SiteIntegrationShell>
</template>

<script setup lang="ts">
import type { SiteRecord } from '~/types'
import { getSite } from '~/services/sites'
import { getCompareDateRange, getDateRangeForPreset } from '~/utils/dateRange'
import { resolveGoogleOAuthToastFromRoute } from '~/utils/googleOauthToast'

definePageMeta({ layout: 'default' })

const route = useRoute()
const siteId = computed(() => route.params.id as string)
const pb = usePocketbase()

type YoutubeStatus = {
  canWrite: boolean
  authorized: boolean
  hasScope: boolean
  email: string | null
  channel: {
    id: string
    title: string
    customUrl: string
    thumbnailUrl: string
    lastSyncedAt: string
    lastError: string
    connectionStatus: string
  } | null
}

type YoutubeSummary = {
  channelStats: { subscribers: number | null; views: number | null; videoCount: number | null; asOf: string | null }
  period: {
    views: number | null
    estimatedMinutesWatched: number | null
    averageViewDuration: number | null
    subscribersGained: number | null
    subscribersLost: number | null
    likes: number | null
    shares: number | null
  }
  comparison: { previousHasData: boolean; change: Record<string, number | null> }
  topVideos: Array<{ externalPostId: string; message: string; permalink: string; views: number | null; reactions: number | null; comments: number | null }>
  trafficSources: Array<{ source: string; label: string; views: number; share: number }>
}

const site = ref<SiteRecord | null>(null)
const pending = ref(true)
const status = ref<YoutubeStatus | null>(null)
const summary = ref<YoutubeSummary | null>(null)
const error = ref('')
const notice = ref('')
const busy = ref(false)
const channelsLoading = ref(false)
const channels = ref<Array<{ id: string; title: string }>>([])
const channelsEmptyReason = ref('')
const selectedChannelId = ref('')
const savingChannel = ref(false)
const summaryLoading = ref(false)
const syncing = ref(false)

const defaults = getDateRangeForPreset('last_28_days')
const startDate = ref(defaults.startDate)
const endDate = ref(defaults.endDate)

function authHeaders(): Record<string, string> {
  const token = pb.authStore.token
  return token ? { Authorization: `Bearer ${token}` } : {}
}

function formatNum(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return '—'
  return Math.round(n).toLocaleString()
}

function formatWhen(iso: string): string {
  try {
    return new Date(iso).toLocaleString()
  } catch {
    return iso
  }
}

function formatDuration(seconds: number | null): string {
  if (seconds == null || !Number.isFinite(seconds)) return '—'
  const s = Math.round(seconds)
  const m = Math.floor(s / 60)
  const rem = s % 60
  return `${m}:${String(rem).padStart(2, '0')}`
}

const periodKpis = computed(() => {
  const s = summary.value
  if (!s) return []
  const change = s.comparison?.change || {}
  return [
    { key: 'views', label: 'Views', value: formatNum(s.period.views), delta: change.views ?? null },
    { key: 'watch', label: 'Watch time (min)', value: formatNum(s.period.estimatedMinutesWatched), delta: change.estimatedMinutesWatched ?? null },
    { key: 'avg', label: 'Avg view duration', value: formatDuration(s.period.averageViewDuration), delta: change.averageViewDuration ?? null },
    { key: 'gained', label: 'Subscribers gained', value: formatNum(s.period.subscribersGained), delta: change.subscribersGained ?? null },
    { key: 'lost', label: 'Subscribers lost', value: formatNum(s.period.subscribersLost), delta: change.subscribersLost ?? null },
    { key: 'likes', label: 'Likes', value: formatNum(s.period.likes), delta: change.likes ?? null },
    { key: 'shares', label: 'Shares', value: formatNum(s.period.shares), delta: change.shares ?? null },
  ]
})

async function loadStatus() {
  status.value = await $fetch<YoutubeStatus>('/api/google/youtube/status', {
    query: { siteId: siteId.value },
    headers: authHeaders(),
  })
}

async function loadChannels() {
  channelsLoading.value = true
  channelsEmptyReason.value = ''
  try {
    const res = await $fetch<{ channels: Array<{ id: string; title: string }>; emptyReason?: string }>(
      '/api/google/youtube/channels',
      { query: { siteId: siteId.value }, headers: authHeaders() },
    )
    channels.value = res.channels
    channelsEmptyReason.value = res.emptyReason || ''
    if (res.channels.length === 1) selectedChannelId.value = res.channels[0]!.id
  } catch (e: unknown) {
    const err = e as { data?: { message?: string }; message?: string }
    error.value = err?.data?.message ?? err?.message ?? 'Could not list YouTube channels.'
  } finally {
    channelsLoading.value = false
  }
}

async function loadSummary() {
  if (!status.value?.channel) return
  summaryLoading.value = true
  try {
    const cmp = getCompareDateRange(startDate.value, endDate.value)
    summary.value = await $fetch<YoutubeSummary>(`/api/sites/${siteId.value}/youtube/summary`, {
      headers: authHeaders(),
      query: {
        start: startDate.value,
        end: endDate.value,
        compareStart: cmp.startDate,
        compareEnd: cmp.endDate,
      },
    })
  } catch (e: unknown) {
    const err = e as { data?: { message?: string }; message?: string }
    error.value = err?.data?.message ?? err?.message ?? 'Could not load YouTube summary.'
  } finally {
    summaryLoading.value = false
  }
}

async function connectYoutube() {
  busy.value = true
  error.value = ''
  try {
    const { url } = await $fetch<{ url: string }>('/api/google/auth-url', {
      query: { siteId: siteId.value, afterConnect: 'youtube', forceConsent: '1' },
      headers: authHeaders(),
    })
    window.location.href = url
  } catch (e: unknown) {
    const err = e as { data?: { message?: string }; message?: string }
    error.value = err?.data?.message ?? err?.message ?? 'Could not start YouTube sign-in.'
    busy.value = false
  }
}

async function saveChannel() {
  if (!selectedChannelId.value) return
  savingChannel.value = true
  error.value = ''
  try {
    await $fetch('/api/google/youtube/select-channel', {
      method: 'POST',
      headers: authHeaders(),
      body: { siteId: siteId.value, channelId: selectedChannelId.value },
    })
    notice.value = 'Channel saved and snapshots refreshed.'
    await loadStatus()
    await loadSummary()
  } catch (e: unknown) {
    const err = e as { data?: { message?: string }; message?: string }
    error.value = err?.data?.message ?? err?.message ?? 'Could not save the channel.'
  } finally {
    savingChannel.value = false
  }
}

async function refreshSync() {
  syncing.value = true
  error.value = ''
  try {
    await $fetch('/api/google/youtube/sync', {
      method: 'POST',
      headers: authHeaders(),
      body: { siteId: siteId.value },
    })
    notice.value = 'YouTube snapshots updated.'
    await loadStatus()
    await loadSummary()
  } catch (e: unknown) {
    const err = e as { data?: { message?: string }; message?: string }
    error.value = err?.data?.message ?? err?.message ?? 'YouTube sync failed.'
  } finally {
    syncing.value = false
  }
}

async function disconnect() {
  error.value = ''
  try {
    await $fetch('/api/google/youtube/disconnect', {
      method: 'POST',
      headers: authHeaders(),
      body: { siteId: siteId.value },
    })
    summary.value = null
    notice.value = 'YouTube disconnected. Historical snapshots were kept.'
    await loadStatus()
  } catch (e: unknown) {
    const err = e as { data?: { message?: string }; message?: string }
    error.value = err?.data?.message ?? err?.message ?? 'Could not disconnect YouTube.'
  }
}

async function init() {
  pending.value = true
  error.value = ''
  try {
    site.value = await getSite(pb, siteId.value)
    if (!site.value) return
    await loadStatus()
    const toast = resolveGoogleOAuthToastFromRoute(route.query.google, Boolean(status.value?.authorized))
    if (toast === 'connected') notice.value = 'YouTube access granted. Pick a channel to start reporting.'
    if (toast === 'denied') error.value = 'YouTube access was denied. Grant YouTube scopes and pick the channel identity Google shows.'
    if (toast === 'error') error.value = 'YouTube sign-in failed. Try again.'
    if (status.value?.authorized && !status.value.channel) await loadChannels()
    if (status.value?.channel) await loadSummary()
  } finally {
    pending.value = false
  }
}

onMounted(() => {
  void init()
})
watch(siteId, () => {
  void init()
})
</script>
