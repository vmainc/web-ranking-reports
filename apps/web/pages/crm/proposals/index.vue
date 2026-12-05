<template>
  <div class="mx-auto w-full max-w-7xl px-4 py-4 sm:px-6 sm:py-8">
    <div class="mb-4 flex flex-wrap items-center justify-between gap-3 sm:mb-8 sm:gap-4">
      <div>
        <h1 class="text-2xl font-semibold text-surface-900">Proposals</h1>
        <p class="mt-1 text-sm text-surface-500">Price and notes → generated branded link → review, edit, approve to publish for the client.</p>
      </div>
      <div class="flex flex-wrap gap-2">
        <NuxtLink
          to="/crm/proposals/settings"
          class="rounded-lg border border-surface-300 px-4 py-2 text-sm font-medium text-surface-700 hover:bg-surface-50"
        >
          Packages &amp; template
        </NuxtLink>
        <button
          type="button"
          class="rounded-lg bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-500"
          @click="openCreate"
        >
          New proposal
        </button>
      </div>
    </div>

    <CrmSubNav />

    <div class="mb-4 flex flex-wrap items-center gap-3">
      <select v-model="statusFilter" class="rounded-lg border border-surface-300 px-3 py-2 text-sm" @change="load(statusFilter || undefined)">
        <option value="">All statuses</option>
        <option value="draft">Draft</option>
        <option value="sent">Sent</option>
        <option value="viewed">Viewed</option>
        <option value="accepted">Accepted</option>
        <option value="declined">Declined</option>
        <option value="superseded">Superseded</option>
      </select>
    </div>

    <div v-if="pending" class="py-12 text-center text-surface-500">Loading…</div>
    <div v-else-if="error" class="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{{ error }}</div>
    <div v-else class="overflow-hidden rounded-xl border border-surface-200 bg-white shadow-sm">
      <table class="min-w-full divide-y divide-surface-200">
        <thead class="bg-surface-50">
          <tr>
            <th class="px-4 py-3 text-left text-xs font-medium uppercase text-surface-500">Proposal</th>
            <th class="px-4 py-3 text-left text-xs font-medium uppercase text-surface-500">Contact</th>
            <th class="px-4 py-3 text-left text-xs font-medium uppercase text-surface-500">Version</th>
            <th class="px-4 py-3 text-left text-xs font-medium uppercase text-surface-500">Total</th>
            <th class="px-4 py-3 text-left text-xs font-medium uppercase text-surface-500">Status</th>
            <th class="px-4 py-3 text-right text-xs font-medium uppercase text-surface-500">Actions</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-surface-200">
          <tr v-for="p in proposals" :key="p.id" class="hover:bg-surface-50/50">
            <td class="px-4 py-3">
              <NuxtLink :to="`/crm/proposals/${p.id}`" class="font-medium text-primary-600 hover:underline">{{ p.title }}</NuxtLink>
            </td>
            <td class="px-4 py-3 text-sm text-surface-600">
              <NuxtLink v-if="p.client" :to="`/crm/clients/${typeof p.client === 'string' ? p.client : p.client}`" class="hover:underline">
                {{ p.expand?.client?.name ?? '—' }}
              </NuxtLink>
            </td>
            <td class="px-4 py-3 text-sm text-surface-600">v{{ p.version }}</td>
            <td class="px-4 py-3 text-sm text-surface-600">{{ formatMoney(p.total ?? 0, p.currency) }}</td>
            <td class="px-4 py-3">
              <span class="inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium capitalize" :class="statusClass(p.status)">{{ p.status }}</span>
            </td>
            <td class="px-4 py-3 text-right">
              <button
                v-if="canDeleteProposal(p.status)"
                type="button"
                class="rounded-md border border-red-200 bg-white px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-60"
                :disabled="deletingId === p.id"
                @click.stop="deleteProposalRow(p.id, p.title, p.status)"
              >
                {{ deletingId === p.id ? 'Deleting…' : 'Delete' }}
              </button>
              <span v-else class="text-xs text-surface-400">—</span>
            </td>
          </tr>
        </tbody>
      </table>
      <div v-if="!proposals.length" class="px-6 py-12 text-center text-sm text-surface-500">No proposals yet.</div>
    </div>

    <CrmModal v-model="showCreate" title="New proposal — step 1 of 2">
      <form id="create-proposal-form" class="space-y-3" @submit.prevent="createProposal">
        <div>
          <label class="block text-sm font-medium text-surface-700">Contact *</label>
          <select v-model="form.client" required class="mt-1 w-full rounded-lg border border-surface-300 px-3 py-2 text-sm">
            <option value="">— Select —</option>
            <option v-for="c in clients" :key="c.id" :value="c.id">{{ c.name }}{{ c.company ? ` (${c.company})` : '' }}</option>
          </select>
        </div>
        <div>
          <label class="block text-sm font-medium text-surface-700">What are you proposing? *</label>
          <select
            v-model="form.engagement_type"
            required
            class="mt-1 w-full rounded-lg border border-surface-300 bg-white px-3 py-2 text-sm"
          >
            <option v-for="opt in PROPOSAL_ENGAGEMENT_OPTIONS" :key="opt.value" :value="opt.value">
              {{ opt.label }}
            </option>
          </select>
        </div>
        <div>
          <label class="block text-sm font-medium text-surface-700">{{ primaryQuotedPriceLabel(form.engagement_type) }}</label>
          <input
            v-model="form.quoted_price"
            type="text"
            inputmode="decimal"
            required
            class="mt-1 w-full rounded-lg border border-surface-300 px-3 py-2 text-sm"
            placeholder="e.g. 5000"
          />
        </div>
        <div v-if="engagementUsesMonthlyRetainerPrice(form.engagement_type)">
          <label class="block text-sm font-medium text-surface-700">Monthly retainer rate (USD) *</label>
          <input
            v-model="form.quoted_monthly_price"
            type="text"
            inputmode="decimal"
            required
            class="mt-1 w-full rounded-lg border border-surface-300 px-3 py-2 text-sm"
            placeholder="e.g. 1500"
          />
        </div>
        <div>
          <label class="block text-sm font-medium text-surface-700">Special notes for this proposal</label>
          <textarea
            v-model="form.notes"
            rows="3"
            class="mt-1 w-full rounded-lg border border-surface-300 px-3 py-2 text-sm"
            placeholder="Scope, site URL, timeline, what to include or exclude — Claude uses this when building the deck."
          />
        </div>
        <p class="text-xs text-surface-500">
          Step 2 opens automatically with a branded preview link. Edit if needed, then use Approve and publish when the client should see it.
        </p>
        <p v-if="createError" class="text-sm text-red-600">{{ createError }}</p>
      </form>
      <template #footer>
        <div class="flex justify-end gap-2">
          <button type="button" class="rounded-lg border border-surface-300 px-4 py-2 text-sm font-medium hover:bg-surface-50" @click="showCreate = false">Cancel</button>
          <button type="submit" form="create-proposal-form" class="rounded-lg bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-500" :disabled="creating">
            {{ creating ? 'Starting…' : 'Generate proposal' }}
          </button>
        </div>
      </template>
    </CrmModal>
  </div>
</template>

<script setup lang="ts">
import { canDeleteProposal, deleteProposalConfirmMessage } from '~/lib/proposalDelete'
import {
  defaultProposalTitleForEngagement,
  engagementUsesMonthlyRetainerPrice,
  parseQuotedPriceInput,
  primaryQuotedPriceLabel,
  PROPOSAL_ENGAGEMENT_OPTIONS,
  type ProposalEngagementType,
} from '~/lib/proposalEngagement'
import { stashProposalGenerateBootstrap } from '~/lib/proposalGenerateBootstrap'

definePageMeta({ layout: 'default' })

const statusFilter = ref('')
const { proposals, pending, error, load } = useCrmProposals()
const { clients, load: loadClients } = useCrmClients()
const router = useRouter()

const showCreate = ref(false)
const creating = ref(false)
const deletingId = ref('')
const createError = ref('')
const form = reactive({
  client: '',
  engagement_type: 'website_project' as ProposalEngagementType,
  quoted_price: '',
  quoted_monthly_price: '',
  notes: '',
})

function authHeaders(): Record<string, string> {
  const pb = usePocketbase()
  return pb.authStore.token ? { Authorization: `Bearer ${pb.authStore.token}` } : {}
}

function formatMoney(n: number, currency = 'USD') {
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(n)
  } catch {
    return String(n)
  }
}

function statusClass(s: string) {
  if (s === 'accepted') return 'bg-green-100 text-green-800'
  if (s === 'declined' || s === 'expired') return 'bg-red-100 text-red-800'
  if (s === 'sent' || s === 'viewed') return 'bg-sky-100 text-sky-800'
  if (s === 'superseded') return 'bg-surface-100 text-surface-500'
  return 'bg-amber-100 text-amber-800'
}

async function openCreate() {
  createError.value = ''
  form.client = ''
  form.engagement_type = 'website_project'
  form.quoted_price = ''
  form.quoted_monthly_price = ''
  form.notes = ''
  await loadClients()
  showCreate.value = true
}

async function deleteProposalRow(proposalId: string, title: string, status?: string) {
  if (!import.meta.client) return
  if (!window.confirm(deleteProposalConfirmMessage(title, status))) return
  deletingId.value = proposalId
  try {
    await $fetch(`/api/crm/proposals/${proposalId}`, {
      method: 'DELETE',
      headers: authHeaders(),
    })
    await load(statusFilter.value || undefined)
  } catch (e: unknown) {
    const err = e as { data?: { message?: string }; message?: string }
    error.value = err?.data?.message ?? err?.message ?? 'Failed to delete proposal'
  } finally {
    deletingId.value = ''
  }
}

async function createProposal() {
  creating.value = true
  createError.value = ''
  try {
    const quotedPrice = parseQuotedPriceInput(form.quoted_price)
    if (quotedPrice == null) {
      createError.value = 'Enter a valid price before continuing.'
      creating.value = false
      return
    }
    let quotedMonthly: number | undefined
    if (engagementUsesMonthlyRetainerPrice(form.engagement_type)) {
      const monthly = parseQuotedPriceInput(form.quoted_monthly_price)
      if (monthly == null) {
        createError.value = 'Enter the monthly retainer rate.'
        creating.value = false
        return
      }
      quotedMonthly = monthly
    }
    const clientRecord = clients.value.find((c) => c.id === form.client)
    const title = defaultProposalTitleForEngagement(form.engagement_type, clientRecord)
    const data = await $fetch<{ proposal: { id: string } }>('/api/crm/proposals', {
      method: 'POST',
      headers: authHeaders(),
      body: {
        client: form.client,
        title,
        apply_default_template: true,
      },
    })
    showCreate.value = false
    stashProposalGenerateBootstrap(data.proposal.id, {
      engagement_type: form.engagement_type,
      quoted_price: form.quoted_price.trim(),
      quoted_monthly_price: form.quoted_monthly_price.trim() || undefined,
      notes: form.notes.trim(),
    })
    const query: Record<string, string> = {
      generate: '1',
      engagement: form.engagement_type,
      quoted_price: String(quotedPrice),
    }
    if (quotedMonthly != null) query.quoted_monthly_price = String(quotedMonthly)
    await router.push({
      path: `/crm/proposals/${data.proposal.id}`,
      query,
    })
  } catch (e: unknown) {
    const err = e as { data?: { message?: string }; message?: string }
    createError.value = err?.data?.message ?? err?.message ?? 'Failed to create proposal'
  } finally {
    creating.value = false
  }
}

onMounted(() => load())
watch(statusFilter, () => load(statusFilter.value || undefined))
</script>
