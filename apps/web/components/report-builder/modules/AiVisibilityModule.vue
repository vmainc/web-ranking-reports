<script setup lang="ts">
import type { ReportModule } from '~/types/reportBuilder'
import type { AiVisibilityProfile } from '~/types/aiVisibility'
import { formatAiVisibilityWhen } from '~/utils/aiVisibilityDisplay'

defineProps<{
  module: Extract<ReportModule, { type: 'ai_visibility' }>
}>()

const siteIdRef = inject<Ref<string | null>>('reportBuilderSiteId', ref(null))
const siteId = computed(() => siteIdRef.value)

const { loadLatest } = useAiVisibilityProfile()

const loading = ref(false)
const error = ref('')
const data = ref<AiVisibilityProfile | null>(null)

async function load() {
  error.value = ''
  data.value = null
  if (!siteId.value) {
    error.value = 'Select a site to load AI visibility data.'
    return
  }
  loading.value = true
  try {
    data.value = await loadLatest(siteId.value)
  } catch (e: unknown) {
    const err = e as { data?: { message?: string }; message?: string }
    error.value = err?.data?.message ?? (e instanceof Error ? e.message : String(e)) ?? 'Failed to load AI visibility.'
  } finally {
    loading.value = false
  }
}

onMounted(() => void load())

watch(siteId, () => void load())
</script>

<template>
  <div class="space-y-2">
    <p v-if="data?.fetchedAt" class="text-[11px] text-surface-500">
      Saved snapshot from
      <time :datetime="data.fetchedAt">{{ formatAiVisibilityWhen(data.fetchedAt) }}</time>
    </p>
    <AiVisibilityPanel
      :data="data"
      :loading="loading"
      :error="error"
      compact
      empty-hint="No saved AI visibility snapshot yet. Load data on the site AI Visibility page. Reports never fetch paid DataForSEO data on open."
    />
  </div>
</template>
