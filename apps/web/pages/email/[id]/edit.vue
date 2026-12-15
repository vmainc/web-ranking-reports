<template>
  <div class="mx-auto w-full max-w-3xl px-4 py-4 sm:px-6 sm:py-8">
    <div class="mb-8 flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 class="text-2xl font-semibold text-surface-900">Edit campaign</h1>
        <p class="mt-1 text-sm text-surface-500">
          Update draft content and recipients, or schedule a send.
        </p>
      </div>
      <NuxtLink to="/email" class="text-sm font-medium text-surface-600 hover:text-primary-600">← Campaigns</NuxtLink>
    </div>

    <EmailMarketingNav />

    <div v-if="loadError" class="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
      {{ loadError }}
    </div>
    <div v-else-if="sitesPending || campaignPending" class="py-12 text-center text-sm text-surface-500">Loading…</div>
    <email-campaign-form
      v-else-if="campaign"
      :sites="sites"
      :campaign-id="campaign.id"
      :campaign-status="campaign.status"
      :initial-schedule-at="campaign.send_at"
      :initial-draft="initialDraft"
      @saved="onSaved"
    />
  </div>
</template>

<script setup lang="ts">
import type { EmailCampaignStatus, Site } from '~/types'

definePageMeta({ layout: 'default' })

const route = useRoute()
const router = useRouter()
const pb = usePocketbase()
const sites = ref<Site[]>([])
const sitesPending = ref(true)
const campaignPending = ref(true)
const loadError = ref('')
const campaign = ref<{
  id: string
  name: string
  subject: string
  body_html: string
  status: EmailCampaignStatus
  send_at?: string | null
} | null>(null)

const campaignId = computed(() => {
  const p = route.params.id
  return typeof p === 'string' ? p.trim() : ''
})

const initialDraft = computed(() => {
  if (!campaign.value) return undefined
  const c = campaign.value
  return {
    name: c.name,
    subject: c.subject,
    bodyHtml: c.body_html,
  }
})

function authHeaders(): Record<string, string> {
  const token = pb.authStore.token
  return token ? { Authorization: `Bearer ${token}` } : {}
}

async function loadCampaign() {
  const id = campaignId.value
  if (!id) {
    loadError.value = 'Campaign not found.'
    campaignPending.value = false
    return
  }
  campaignPending.value = true
  loadError.value = ''
  try {
    const res = await $fetch<{
      campaign: {
        id: string
        name: string
        subject: string
        body_html: string
        status: EmailCampaignStatus
        send_at?: string | null
      }
    }>(`/api/email-campaigns/${encodeURIComponent(id)}`, { headers: authHeaders() })
    campaign.value = res.campaign
  } catch (e: unknown) {
    campaign.value = null
    const fe = e as { status?: number; statusCode?: number }
    const code = fe.status ?? fe.statusCode
    loadError.value = code === 404 ? 'Campaign not found.' : 'Could not load campaign.'
  } finally {
    campaignPending.value = false
  }
}

onMounted(async () => {
  await loadCampaign()
  try {
    const data = await $fetch<{ sites: Site[] }>('/api/workspace/sites', { headers: authHeaders() })
    sites.value = data.sites ?? []
  } catch {
    sites.value = []
  } finally {
    sitesPending.value = false
  }
})

function onSaved() {
  router.push('/email')
}
</script>