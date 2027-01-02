<script setup lang="ts">
import type { ReportModule } from '~/types/reportBuilder'
import ReportKpiTile from '~/components/report-builder/ReportKpiTile.vue'
import { getCompareDateRange, getDateRangeForPreset } from '~/utils/dateRange'

defineProps<{
  module: Extract<ReportModule, { type: 'youtube' }>
}>()

const { rangePreset, compareToPrevious } = useReportDateRange()
const siteIdRef = inject<Ref<string | null>>('reportBuilderSiteId', ref(null))
const siteId = computed(() => siteIdRef.value)
const { getHeaders } = useReportAuth()

type Summary = {
  channel: { title: string } | null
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
  topVideos: Array<{
    externalPostId: string
    message: string
    permalink: string
    mediaUrl: string
    views: number | null
    reactions: number | null
    comments: number | null
  }>
  trafficSources: Array<{ source: string; label: string; views: number; share: number }>
}

const loading = ref(false)
const error = ref('')
const summary = ref<Summary | null>(null)

function formatNum(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return '—'
  return Math.round(n).toLocaleString()
}

function formatDuration(seconds: number | null | undefined): string {
  if (seconds == null || !Number.isFinite(seconds)) return '—'
  const s = Math.round(seconds)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

function deltaFor(key: string): number | null {
  if (!compareToPrevious.value) return null
  if (!summary.value?.comparison?.previousHasData) return null
  const v = summary.value.comparison.change?.[key]
  return typeof v === 'number' ? v : null
}

async function load() {
  error.value = ''
  summary.value = null
  if (!siteId.value) {
    error.value = 'Select a site to load YouTube data.'
    return
  }
  loading.value = true
  try {
    const { startDate, endDate } = getDateRangeForPreset(rangePreset.value)
    const query: Record<string, string> = { start: startDate, end: endDate }
    if (compareToPrevious.value) {
      const cmp = getCompareDateRange(startDate, endDate)
      query.compareStart = cmp.startDate
      query.compareEnd = cmp.endDate
    }
    summary.value = await $fetch<Summary>(`/api/sites/${siteId.value}/youtube/summary`, {
      headers: getHeaders(),
      query,
    })
  } catch (e: unknown) {
    const err = e as { data?: { message?: string }; message?: string }
    error.value = err?.data?.message ?? err?.message ?? 'Could not load YouTube metrics.'
  } finally {
    loading.value = false
  }
}

watch([siteId, rangePreset, compareToPrevious], () => {
  void load()
}, { immediate: true })
</script>

<template>
  <div class="space-y-3">
    <p v-if="loading" class="text-sm text-surface-500">Loading…</p>
    <p v-else-if="error" class="text-sm text-red-700">{{ error }}</p>
    <template v-else-if="summary">
      <p v-if="summary.channel" class="text-sm text-surface-600">
        <span class="font-medium text-surface-800">{{ summary.channel.title }}</span>
      </p>
      <p v-else class="text-sm text-surface-500">Connect YouTube on this site to include channel performance.</p>

      <div class="grid grid-cols-3 gap-2.5">
        <ReportKpiTile
          label="Subscribers"
          :value="formatNum(summary.channelStats.subscribers)"
          :hint="summary.channelStats.asOf ? `as of ${summary.channelStats.asOf}` : 'current'"
          tone="primary"
          compact
        />
        <ReportKpiTile label="Lifetime views" :value="formatNum(summary.channelStats.views)" tone="cyan" compact />
        <ReportKpiTile label="Videos" :value="formatNum(summary.channelStats.videoCount)" tone="purple" compact />
      </div>

      <div class="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <ReportKpiTile label="Views" :value="formatNum(summary.period.views)" :delta="deltaFor('views')" tone="primary" compact />
        <ReportKpiTile
          label="Watch time (min)"
          :value="formatNum(summary.period.estimatedMinutesWatched)"
          :delta="deltaFor('estimatedMinutesWatched')"
          tone="green"
          compact
        />
        <ReportKpiTile
          label="Avg view duration"
          :value="formatDuration(summary.period.averageViewDuration)"
          :delta="deltaFor('averageViewDuration')"
          tone="cyan"
          compact
        />
        <ReportKpiTile
          label="Subscribers gained"
          :value="formatNum(summary.period.subscribersGained)"
          :delta="deltaFor('subscribersGained')"
          tone="purple"
          compact
        />
        <ReportKpiTile label="Likes" :value="formatNum(summary.period.likes)" :delta="deltaFor('likes')" compact />
        <ReportKpiTile label="Shares" :value="formatNum(summary.period.shares)" :delta="deltaFor('shares')" compact />
        <ReportKpiTile
          label="Subscribers lost"
          :value="formatNum(summary.period.subscribersLost)"
          :delta="deltaFor('subscribersLost')"
          compact
        />
      </div>

      <div class="overflow-hidden rounded-xl border border-surface-200">
        <p class="border-b border-surface-100 bg-surface-50 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-surface-600">
          Top videos
        </p>
        <table class="min-w-full divide-y divide-surface-200 text-xs">
          <thead class="bg-surface-50/80 text-surface-500">
            <tr>
              <th class="px-3 py-2 text-left font-semibold">Video</th>
              <th class="px-3 py-2 text-right font-semibold">Views</th>
              <th class="px-3 py-2 text-right font-semibold">Likes</th>
              <th class="px-3 py-2 text-right font-semibold">Comments</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-surface-100">
            <tr v-for="v in summary.topVideos" :key="v.externalPostId">
              <td class="px-3 py-2 font-medium text-surface-900">{{ v.message || v.externalPostId }}</td>
              <td class="px-3 py-2 text-right tabular-nums">{{ formatNum(v.views) }}</td>
              <td class="px-3 py-2 text-right tabular-nums">{{ formatNum(v.reactions) }}</td>
              <td class="px-3 py-2 text-right tabular-nums">{{ formatNum(v.comments) }}</td>
            </tr>
            <tr v-if="!summary.topVideos.length">
              <td colspan="4" class="px-3 py-4 text-center text-surface-500">No stored videos for this period.</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="overflow-hidden rounded-xl border border-surface-200">
        <p class="border-b border-surface-100 bg-surface-50 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-surface-600">
          Traffic sources
        </p>
        <table class="min-w-full divide-y divide-surface-200 text-xs">
          <thead class="bg-surface-50/80 text-surface-500">
            <tr>
              <th class="px-3 py-2 text-left font-semibold">Source</th>
              <th class="px-3 py-2 text-right font-semibold">Views</th>
              <th class="px-3 py-2 text-right font-semibold">Share</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-surface-100">
            <tr v-for="row in summary.trafficSources" :key="row.source">
              <td class="px-3 py-2">{{ row.label }}</td>
              <td class="px-3 py-2 text-right tabular-nums">{{ formatNum(row.views) }}</td>
              <td class="px-3 py-2 text-right tabular-nums">{{ row.share }}%</td>
            </tr>
            <tr v-if="!summary.trafficSources.length">
              <td colspan="3" class="px-3 py-4 text-center text-surface-500">No traffic-source snapshots for this period.</td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
  </div>
</template>
