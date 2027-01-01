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
        <h1 class="text-2xl font-semibold text-surface-900">AI visibility</h1>
        <p class="mt-1 max-w-3xl text-sm text-surface-500">
          See how often AI answers mention your domain overall, and for each tracked keyword.
          Keyword rows are brand mentions for that topic — not market-wide keyword totals.
          Data from
          <a
            href="https://docs.dataforseo.com/v3/ai_optimization/llm_mentions/overview/"
            target="_blank"
            rel="noopener noreferrer"
            class="text-primary-600 underline"
          >DataForSEO LLM Mentions</a>
          (same API login as rank tracking).
        </p>
      </div>

      <section class="mb-8 rounded-xl border border-surface-200 bg-white p-5 shadow-sm sm:p-6">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div class="max-w-2xl space-y-2">
            <p class="text-sm text-surface-600">
              Each refresh runs one live request for your domain plus up to five rank-tracked keywords (~$0.10 per request).
              Saved snapshots stay on this site until you refresh.
            </p>
            <p
              v-if="profile?.fetchedAt"
              class="inline-flex items-center gap-2 rounded-lg border border-violet-200 bg-violet-50/80 px-3 py-2 text-sm text-violet-950"
            >
              <span class="font-medium">Last fetched</span>
              <time :datetime="profile.fetchedAt">{{ formatAiVisibilityWhen(profile.fetchedAt) }}</time>
            </p>
            <label class="flex cursor-pointer items-start gap-2 pt-1">
              <input
                type="checkbox"
                class="mt-0.5 h-4 w-4 rounded border-surface-300 text-primary-600 focus:ring-primary-500"
                :checked="monthlyRefresh"
                :disabled="savingMonthly || site.canWrite === false"
                @change="onMonthlyToggle"
              />
              <span class="text-sm text-surface-700">
                Refresh monthly (off by default). When enabled, this site is included in the monthly DataForSEO check.
                Manual refresh stays available either way.
              </span>
            </label>
            <p v-if="monthlyError" class="text-xs text-red-700">{{ monthlyError }}</p>
          </div>
          <button
            type="button"
            class="shrink-0 rounded-lg bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-500 disabled:opacity-50"
            :disabled="loading || !site.domain"
            @click="refresh"
          >
            {{ loading ? 'Loading…' : profile ? 'Refresh data' : 'Load AI visibility' }}
          </button>
        </div>

        <div class="mt-6">
          <AiVisibilityPanel
            :data="profile"
            :loading="loading && !profile"
            :error="loadError"
            show-cost
            empty-hint="Click “Load AI visibility” to fetch LLM mention metrics from DataForSEO."
          />
        </div>

        <div v-if="history.length" class="mt-6 overflow-hidden rounded-xl border border-surface-200">
          <p class="border-b border-surface-100 bg-surface-50 px-3 py-2.5 text-xs font-semibold uppercase tracking-wide text-surface-700">
            Recent snapshots
          </p>
          <div class="overflow-x-auto">
            <table class="min-w-full divide-y divide-surface-200 text-xs">
              <thead class="bg-surface-50/80">
                <tr>
                  <th class="px-3 py-2 text-left font-semibold uppercase tracking-wide text-surface-500">Fetched</th>
                  <th class="px-3 py-2 text-right font-semibold uppercase tracking-wide text-surface-500">Brand mentions</th>
                  <th class="px-3 py-2 text-right font-semibold uppercase tracking-wide text-surface-500">Google</th>
                  <th class="px-3 py-2 text-right font-semibold uppercase tracking-wide text-surface-500">ChatGPT</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-surface-100">
                <tr v-for="row in historyNewestFirst" :key="row.fetchedAt">
                  <td class="px-3 py-2 text-surface-700">{{ formatAiVisibilityWhen(row.fetchedAt) }}</td>
                  <td class="px-3 py-2 text-right tabular-nums text-surface-700">{{ formatAiVisibilityNum(row.domainMentions) }}</td>
                  <td class="px-3 py-2 text-right tabular-nums text-surface-600">{{ formatAiVisibilityNum(row.googleMentions) }}</td>
                  <td class="px-3 py-2 text-right tabular-nums text-surface-600">{{ formatAiVisibilityNum(row.chatGptMentions) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </template>

    <div v-else class="rounded-2xl border border-surface-200 bg-white p-12 text-center">
      <p class="text-surface-500">Site not found.</p>
      <NuxtLink to="/dashboard" class="mt-4 inline-block text-primary-600 hover:underline">Back to Dashboard</NuxtLink>
    </div>
  </SiteIntegrationShell>
</template>

<script setup lang="ts">
import type { SiteRecord } from '~/types'
import type { AiVisibilityProfile } from '~/types/aiVisibility'
import { parseAiVisibilitySnapshot } from '~/types/aiVisibility'
import { formatAiVisibilityNum, formatAiVisibilityWhen } from '~/utils/aiVisibilityDisplay'
import { parseAiVisibilityHistory, type AiVisibilityHistoryPoint } from '~/utils/aiVisibilityHistory'
import { getSite } from '~/services/sites'

definePageMeta({ layout: 'default' })

const route = useRoute()
const siteId = computed(() => route.params.id as string)
const pb = usePocketbase()
const { getHeaders } = useReportAuth()

const site = ref<SiteRecord | null>(null)
const pending = ref(true)

const { loadLatest, refreshLive } = useAiVisibilityProfile()

const profile = ref<AiVisibilityProfile | null>(null)
const loading = ref(false)
const loadError = ref('')
const monthlyRefresh = ref(false)
const savingMonthly = ref(false)
const monthlyError = ref('')
const history = ref<AiVisibilityHistoryPoint[]>([])

const historyNewestFirst = computed(() => [...history.value].reverse())

function hydrateFromSiteRecord(record: SiteRecord | null) {
  const snap = parseAiVisibilitySnapshot(record?.ai_visibility_snapshot)
  if (snap) profile.value = snap
  monthlyRefresh.value = record?.ai_visibility_monthly_refresh === true
  history.value = parseAiVisibilityHistory(record?.ai_visibility_history)
}

async function loadCached() {
  if (!site.value?.id) return
  loading.value = true
  loadError.value = ''
  try {
    hydrateFromSiteRecord(site.value)
    const cached = await loadLatest(site.value.id)
    if (cached) profile.value = cached
  } catch (e: unknown) {
    const err = e as { data?: { message?: string }; message?: string }
    loadError.value = err?.data?.message ?? err?.message ?? 'Could not load cached snapshot.'
  } finally {
    loading.value = false
  }
}

async function refresh() {
  if (!site.value?.id) return
  loading.value = true
  loadError.value = ''
  try {
    profile.value = await refreshLive(site.value.id)
    const refreshed = await getSite(pb, site.value.id)
    if (refreshed) {
      site.value = refreshed
      hydrateFromSiteRecord(refreshed)
    }
  } catch (e: unknown) {
    const err = e as { data?: { message?: string }; message?: string }
    loadError.value = err?.data?.message ?? err?.message ?? 'Refresh failed.'
  } finally {
    loading.value = false
  }
}

async function onMonthlyToggle(event: Event) {
  if (!site.value?.id) return
  const next = (event.target as HTMLInputElement).checked
  savingMonthly.value = true
  monthlyError.value = ''
  try {
    const res = await $fetch<{ monthlyRefresh: boolean }>(`/api/sites/${site.value.id}/ai-visibility/settings`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: { monthlyRefresh: next },
    })
    monthlyRefresh.value = res.monthlyRefresh
    site.value = { ...site.value, ai_visibility_monthly_refresh: res.monthlyRefresh }
  } catch (e: unknown) {
    monthlyRefresh.value = !next
    const err = e as { data?: { message?: string }; message?: string }
    monthlyError.value = err?.data?.message ?? err?.message ?? 'Could not save monthly refresh setting.'
  } finally {
    savingMonthly.value = false
  }
}

onMounted(async () => {
  pending.value = true
  try {
    site.value = await getSite(pb, siteId.value)
    await loadCached()
  } finally {
    pending.value = false
  }
})
</script>
