<template>
  <div class="overflow-hidden rounded-xl border border-surface-200 bg-white shadow-sm">
    <div v-if="pending" class="px-6 py-12 text-center text-sm text-surface-500">Loading campaigns…</div>
    <div v-else-if="!campaigns.length" class="px-6 py-12 text-center text-sm text-surface-500">No campaigns yet.</div>
    <table v-else class="min-w-full divide-y divide-surface-200 text-sm">
      <thead class="bg-surface-50">
        <tr>
          <th class="px-4 py-3 text-left font-medium text-surface-700">Name</th>
          <th class="px-4 py-3 text-left font-medium text-surface-700">Status</th>
          <th class="px-4 py-3 text-right font-medium text-surface-700">Recipients</th>
          <th class="px-4 py-3 text-left font-medium text-surface-700">Sent</th>
          <th class="px-4 py-3 text-right font-medium text-surface-700">Actions</th>
        </tr>
      </thead>
      <tbody class="divide-y divide-surface-200">
        <tr v-for="c in campaigns" :key="c.id" class="hover:bg-surface-50/80">
          <td class="px-4 py-3 font-medium text-surface-900">{{ c.name }}</td>
          <td class="px-4 py-3 text-surface-600">
            <span class="inline-flex rounded-full bg-surface-100 px-2 py-0.5 text-xs font-medium capitalize text-surface-800">
              {{ statusLabel(c) }}
            </span>
          </td>
          <td class="px-4 py-3 text-right tabular-nums text-surface-700">{{ c.recipientCount }}</td>
          <td class="px-4 py-3 text-surface-600">{{ sentLabel(c) }}</td>
          <td class="px-4 py-3 text-right">
            <div class="flex flex-wrap items-center justify-end gap-x-3 gap-y-1">
              <NuxtLink
                v-if="canEdit(c)"
                :to="`/email/${encodeURIComponent(c.id)}/edit`"
                class="text-xs font-semibold text-primary-600 hover:underline"
              >
                Edit
              </NuxtLink>
              <button
                v-if="canDelete(c)"
                type="button"
                class="text-xs font-semibold text-red-600 hover:underline disabled:opacity-50"
                :disabled="deletingId === c.id"
                @click="confirmDelete(c)"
              >
                {{ deletingId === c.id ? 'Deleting…' : 'Delete' }}
              </button>
              <NuxtLink
                :to="`/email/create?from=${encodeURIComponent(c.id)}`"
                class="text-xs font-semibold text-surface-600 hover:underline"
              >
                Use as template
              </NuxtLink>
            </div>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<script setup lang="ts">
import type { EmailCampaignListItem } from '~/types'
import { getApiErrorMessage } from '~/utils/apiError'

defineProps<{
  campaigns: EmailCampaignListItem[]
  pending?: boolean
}>()

const emit = defineEmits<{
  deleted: [id: string]
}>()

const pb = usePocketbase()
const deletingId = ref<string | null>(null)
const deleteError = ref('')

function authHeaders(): Record<string, string> {
  const token = pb.authStore.token
  return token ? { Authorization: `Bearer ${token}` } : {}
}

function canEdit(c: EmailCampaignListItem): boolean {
  return c.status === 'draft' || c.status === 'scheduled'
}

function canDelete(c: EmailCampaignListItem): boolean {
  return c.status !== 'sending'
}

async function confirmDelete(c: EmailCampaignListItem) {
  deleteError.value = ''
  const ok = window.confirm(
    `Delete “${c.name}”? This cannot be undone.${
      c.recipientCount > 0 ? ` ${c.recipientCount} recipient row(s) will be removed.` : ''
    }`,
  )
  if (!ok) return
  deletingId.value = c.id
  try {
    await $fetch(`/api/email-campaigns/${encodeURIComponent(c.id)}`, {
      method: 'DELETE',
      headers: authHeaders(),
    })
    emit('deleted', c.id)
  } catch (e: unknown) {
    window.alert(getApiErrorMessage(e) || 'Could not delete campaign.')
  } finally {
    deletingId.value = null
  }
}

function statusLabel(c: EmailCampaignListItem): string {
  if (c.status === 'scheduled' && c.send_at) {
    try {
      const d = new Date(c.send_at)
      if (!Number.isNaN(d.getTime())) return `Scheduled · ${d.toLocaleString()}`
    } catch {
      // fall through
    }
  }
  return c.status
}

function sentLabel(c: EmailCampaignListItem): string {
  if (c.status === 'sent' && c.sent_at) {
    try {
      return new Date(c.sent_at).toLocaleString()
    } catch {
      return '—'
    }
  }
  if (c.status === 'sending') return 'In progress…'
  return '—'
}
</script>
