<template>
  <div class="mx-auto w-full max-w-7xl px-4 py-4 sm:px-6 sm:py-8">
    <div class="mb-8 flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 class="text-2xl font-semibold text-surface-900">Email marketing</h1>
        <p class="mt-1 text-sm text-surface-500">
          Campaigns use your CRM: contacts, leads, and sites. This section is separate from the CRM screens so you can focus on sends.
        </p>
      </div>
      <NuxtLink
        to="/email/create"
        class="rounded-lg bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-500"
      >
        Create campaign
      </NuxtLink>
    </div>

    <EmailMarketingNav />

    <div
      v-if="setupMessage"
      class="mb-6 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950"
      role="alert"
    >
      {{ setupMessage }}
    </div>

    <email-campaign-list :campaigns="campaigns" :pending="pending" @deleted="onDeleted" />
  </div>
</template>

<script setup lang="ts">
import type { EmailCampaignListItem } from '~/types'

definePageMeta({ layout: 'default' })

const pb = usePocketbase()
const campaigns = ref<EmailCampaignListItem[]>([])
const pending = ref(true)
const setupMessage = ref('')

function authHeaders(): Record<string, string> {
  const token = pb.authStore.token
  return token ? { Authorization: `Bearer ${token}` } : {}
}

async function load() {
  pending.value = true
  try {
    const data = await $fetch<{
      campaigns: EmailCampaignListItem[]
      setupRequired?: boolean
      setupMessage?: string
    }>('/api/email-campaigns', { headers: authHeaders() })
    campaigns.value = data.campaigns ?? []
    setupMessage.value = data.setupRequired && data.setupMessage ? data.setupMessage : ''
  } catch {
    campaigns.value = []
    setupMessage.value = ''
  } finally {
    pending.value = false
  }
}

function onDeleted(id: string) {
  campaigns.value = campaigns.value.filter((c) => c.id !== id)
}

onMounted(() => load())
</script>
