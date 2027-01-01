<template>
  <div class="space-y-6">
    <section class="rounded-xl border border-surface-200 bg-white shadow-sm">
      <div class="flex flex-col gap-3 border-b border-surface-200 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 class="text-lg font-semibold text-surface-900">Automated reports</h3>
          <p class="mt-0.5 text-sm text-surface-500">Email builder reports on your chosen cadence with a PDF attachment.</p>
        </div>
        <button
          v-if="!showCreateForm"
          type="button"
          class="inline-flex shrink-0 items-center justify-center rounded-lg bg-primary-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-primary-500"
          @click="showCreateForm = true"
        >
          + New automated report
        </button>
      </div>

      <div v-if="pending" class="px-6 py-12 text-center text-sm text-surface-500">Loading…</div>
      <div v-else-if="!schedules.length" class="px-6 py-12 text-center">
        <p class="text-surface-500">No automated reports yet.</p>
        <p class="mt-1 text-sm text-surface-500">Create a schedule to send a builder report automatically.</p>
        <button
          v-if="!showCreateForm"
          type="button"
          class="mt-4 inline-flex items-center justify-center rounded-lg bg-primary-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-primary-500"
          @click="showCreateForm = true"
        >
          + New automated report
        </button>
      </div>
      <div v-else>
        <p v-if="reports.length > 1" class="border-b border-surface-200 px-6 py-3 text-sm text-surface-600">
          <label class="mr-2 font-medium text-surface-700">Filter by report</label>
          <select v-model="reportFilter" class="mt-1 rounded-lg border border-surface-300 bg-white px-3 py-2 text-sm text-surface-900 sm:mt-0">
            <option value="">All reports</option>
            <option v-for="r in schedulableReports" :key="r.id" :value="r.id">{{ reportDisplayName(r) }}</option>
          </select>
        </p>
        <p v-if="!filteredSchedules.length" class="px-6 py-12 text-center text-sm text-surface-500">
          No automated reports match this filter.
        </p>
        <div v-else class="overflow-x-auto">
          <table class="min-w-full divide-y divide-surface-200">
            <thead class="bg-surface-50">
              <tr>
                <UiSortableTableHeader
                  label="Report"
                  :active="sortKey === 'report'"
                  :direction="sortDir"
                  :aria-sort="ariaSort('report')"
                  @sort="toggleSort('report')"
                />
                <UiSortableTableHeader
                  label="Site"
                  :active="sortKey === 'site'"
                  :direction="sortDir"
                  :aria-sort="ariaSort('site')"
                  @sort="toggleSort('site')"
                />
                <UiSortableTableHeader
                  label="Frequency"
                  :active="sortKey === 'frequency'"
                  :direction="sortDir"
                  :aria-sort="ariaSort('frequency')"
                  @sort="toggleSort('frequency')"
                />
                <UiSortableTableHeader
                  label="Status"
                  :active="sortKey === 'status'"
                  :direction="sortDir"
                  :aria-sort="ariaSort('status')"
                  @sort="toggleSort('status')"
                />
                <UiSortableTableHeader
                  label="Next run"
                  :active="sortKey === 'nextRun'"
                  :direction="sortDir"
                  :aria-sort="ariaSort('nextRun')"
                  @sort="toggleSort('nextRun')"
                />
                <UiSortableTableHeader
                  label="Last run"
                  :active="sortKey === 'lastRun'"
                  :direction="sortDir"
                  :aria-sort="ariaSort('lastRun')"
                  @sort="toggleSort('lastRun')"
                />
                <UiSortableTableHeader
                  label="Last delivery"
                  :active="sortKey === 'lastDelivery'"
                  :direction="sortDir"
                  :aria-sort="ariaSort('lastDelivery')"
                  @sort="toggleSort('lastDelivery')"
                />
                <UiSortableTableHeader label="Actions" :sortable="false" align="right" />
              </tr>
            </thead>
            <tbody class="divide-y divide-surface-200 bg-white">
              <tr v-for="row in filteredSchedules" :key="row.id" class="transition-colors hover:bg-surface-50/50">
                <td class="px-4 py-4 text-sm font-medium text-surface-900 sm:px-6">{{ row.expand?.report ? reportDisplayName(row.expand.report) : '—' }}</td>
                <td class="px-4 py-4 text-sm text-surface-600 sm:px-6">{{ row.expand?.site?.name ?? '—' }}</td>
                <td class="px-4 py-4 text-sm capitalize text-surface-600 sm:px-6">{{ row.frequency }}</td>
                <td class="px-4 py-4 text-sm sm:px-6">
                  <span
                    class="inline-flex rounded-full px-2 py-0.5 text-xs font-medium"
                    :class="scheduleStatusClass(row)"
                  >
                    {{ scheduleStatusLabel(row) }}
                  </span>
                </td>
                <td class="whitespace-nowrap px-4 py-4 text-sm text-surface-600 sm:px-6">{{ formatDateTime(row.next_run_at) }}</td>
                <td class="whitespace-nowrap px-4 py-4 text-sm text-surface-600 sm:px-6">{{ row.last_run_at ? formatDateTime(row.last_run_at) : '—' }}</td>
                <td class="max-w-xs px-4 py-4 text-sm sm:px-6">
                  <span
                    v-if="deliveryStatusLabel(row)"
                    class="inline-flex rounded-full px-2 py-0.5 text-xs font-medium"
                    :class="deliveryStatusClass(row)"
                  >
                    {{ deliveryStatusLabel(row) }}
                  </span>
                  <span v-else-if="scheduleDeliveryAt(row)" class="text-surface-600">
                    {{ formatDateTime(scheduleDeliveryAt(row)) }}
                  </span>
                  <span v-else class="text-surface-400">—</span>
                  <p
                    v-if="row.last_delivery_error?.trim()"
                    class="mt-1 text-xs text-red-600"
                    :title="row.last_delivery_error"
                  >
                    {{ row.last_delivery_error }}
                  </p>
                  <p v-else-if="deliveryStatusLabel(row) && scheduleDeliveryAt(row)" class="mt-0.5 text-xs text-surface-500">
                    {{ formatDateTime(scheduleDeliveryAt(row)) }}
                  </p>
                </td>
                <td class="whitespace-nowrap px-4 py-4 text-right text-sm sm:px-6">
                  <span class="inline-flex flex-wrap items-center justify-end gap-x-2 gap-y-1">
                    <NuxtLink
                      v-if="scheduleReportId(row)"
                      :to="`/reports/${scheduleReportId(row)}/builder`"
                      class="font-medium text-primary-600 hover:underline"
                    >
                      Build
                    </NuxtLink>
                    <span v-if="scheduleReportId(row)" class="text-surface-300">|</span>
                    <button type="button" class="font-medium text-primary-600 hover:underline" :disabled="mutatingId === row.id" @click="openEdit(row)">
                      Edit
                    </button>
                    <span class="text-surface-300">|</span>
                    <button
                      v-if="row.is_active !== false"
                      type="button"
                      class="font-medium text-surface-600 hover:underline"
                      :disabled="mutatingId === row.id"
                      @click="togglePause(row, false)"
                    >
                      Pause
                    </button>
                    <button
                      v-else
                      type="button"
                      class="font-medium text-primary-600 hover:underline"
                      :disabled="mutatingId === row.id"
                      @click="togglePause(row, true)"
                    >
                      Resume
                    </button>
                    <span class="text-surface-300">|</span>
                    <button
                      type="button"
                      class="font-medium text-red-600 hover:underline"
                      :disabled="mutatingId === row.id"
                      @click="confirmDelete(row)"
                    >
                      Delete
                    </button>
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
      <p v-if="error" class="border-t border-surface-200 px-6 py-3 text-sm text-red-600">{{ error }}</p>
    </section>

    <section v-if="showCreateForm" class="schedule-form-panel rounded-xl border border-slate-700 bg-slate-900 p-6 shadow-sm">
      <div class="mb-4 flex items-start justify-between gap-3">
        <div>
          <h3 class="text-base font-semibold text-surface-900">New automated report</h3>
          <p class="mt-1 text-sm text-surface-500">Choose a report, recipients, and how often to send.</p>
          <p class="mt-2 text-xs text-surface-500">
            Sends use
            <NuxtLink to="/agency?tab=email" class="font-medium text-primary-600 hover:underline">Agency → Email Sending</NuxtLink>
            (Google Gmail or platform mail). The From address on scheduled mail is the connected Gmail account when Google is selected.
          </p>
        </div>
        <button
          type="button"
          class="shrink-0 text-sm font-medium text-surface-500 hover:text-surface-900"
          aria-label="Close"
          @click="closeCreateForm"
        >
          ✕
        </button>
      </div>
      <div class="max-w-md">
        <ReportsScheduleForm :reports="schedulableReports" @created="onScheduleCreated" @cancel="closeCreateForm" />
      </div>
    </section>

    <Teleport to="body">
      <div
        v-if="scheduleToEdit"
        class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        @click.self="scheduleToEdit = null"
      >
        <div class="schedule-form-panel w-full max-w-md rounded-xl border border-slate-700 bg-slate-900 p-6 shadow-2xl" @click.stop>
          <h3 class="text-lg font-semibold text-surface-900">Edit schedule</h3>
          <form class="mt-4 space-y-4" @submit.prevent="submitEdit">
            <div>
              <label class="block text-sm font-medium text-surface-700">Report</label>
              <select v-model="editReportId" required class="mt-1 w-full rounded-lg border border-surface-300 px-3 py-2 text-sm">
                <option value="">Select report</option>
                <option v-for="r in schedulableReports" :key="r.id" :value="r.id">{{ reportDisplayName(r) }}</option>
              </select>
            </div>
            <div>
              <label class="block text-sm font-medium text-surface-700">Sender name</label>
              <input
                v-model="editSenderName"
                type="text"
                maxlength="120"
                class="mt-1 w-full rounded-lg border border-surface-300 px-3 py-2 text-sm"
                placeholder="Your agency name"
              />
            </div>
            <div>
              <label class="block text-sm font-medium text-surface-700">Email subject</label>
              <input v-model="editEmailSubject" type="text" maxlength="200" class="mt-1 w-full rounded-lg border border-surface-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label class="block text-sm font-medium text-surface-700">From email</label>
              <input v-model="editFromEmail" type="email" class="mt-1 w-full rounded-lg border border-surface-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label class="block text-sm font-medium text-surface-700">To email</label>
              <input v-model="editToEmail" type="email" class="mt-1 w-full rounded-lg border border-surface-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label class="block text-sm font-medium text-surface-700">Frequency</label>
              <select v-model="editFrequency" class="mt-1 w-full rounded-lg border border-surface-300 px-3 py-2 text-sm">
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
              </select>
            </div>
            <div>
              <label class="block text-sm font-medium text-surface-700">Start date &amp; time ({{ scheduleTimeZone }})</label>
              <input v-model="editStartLocal" type="datetime-local" required class="mt-1 w-full rounded-lg border border-surface-300 px-3 py-2 text-sm" />
            </div>
            <p v-if="editError" class="text-sm text-red-600">{{ editError }}</p>
            <div class="flex justify-end gap-2 pt-2">
              <button type="button" class="rounded-lg border border-surface-300 px-4 py-2 text-sm font-medium text-surface-700 hover:bg-surface-50" @click="scheduleToEdit = null">
                Cancel
              </button>
              <button type="submit" class="rounded-lg bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-500" :disabled="editSaving">
                {{ editSaving ? 'Saving…' : 'Save changes' }}
              </button>
            </div>
          </form>
        </div>
      </div>
    </Teleport>

    <Teleport to="body">
      <div
        v-if="scheduleToDelete"
        class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        @click.self="scheduleToDelete = null"
      >
        <div class="schedule-form-panel w-full max-w-sm rounded-xl border border-slate-700 bg-slate-900 p-6 shadow-2xl" @click.stop>
          <h3 class="text-lg font-semibold text-surface-900">Delete schedule?</h3>
          <p class="mt-2 text-sm text-surface-600">Automated sends will stop for this report until you create a new schedule.</p>
          <div class="mt-4 flex justify-end gap-2">
            <button
              type="button"
              class="rounded-lg border border-surface-300 px-4 py-2 text-sm font-medium text-surface-700 hover:bg-surface-50"
              @click="scheduleToDelete = null"
            >
              Cancel
            </button>
            <button type="button" class="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-500" @click="doDelete">
              Delete
            </button>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import type { AutomatedReportScheduleRecord, Report, SiteRecord } from '~/types'
import { reportHasSchedulableLayout } from '~/utils/reportBuilderPayload'
import { browserTimeZoneLabel } from '~/utils/browserTimeZone'
import { scheduleDeliveryAt } from '~/utils/reportScheduleDelivery'
import { scheduleStatusValue, sortRows, type SortValueKind } from '~/utils/tableSort'

const props = defineProps<{
  sites: SiteRecord[]
  reports: Array<Report & { expand?: { site?: SiteRecord }; payload_json?: { name?: string } }>
}>()

const { schedules, pending, error, load, setActive, updateSchedule, remove } = useReportSchedules()

const AUTOMATED_SORT_KEYS = ['report', 'site', 'frequency', 'status', 'nextRun', 'lastRun', 'lastDelivery'] as const
type AutomatedSortKey = (typeof AUTOMATED_SORT_KEYS)[number]

const { sortKey, sortDir, toggleSort, ariaSort } = useTableSort({
  allowedKeys: AUTOMATED_SORT_KEYS,
  defaultKey: 'nextRun',
  defaultDir: 'asc',
  storageKey: 'wrr-reports-automated-sort',
  queryKey: 'autoSort',
  queryDir: 'autoDir',
})

const showCreateForm = ref(false)
const reportFilter = ref('')
const mutatingId = ref<string | null>(null)
const scheduleToDelete = ref<AutomatedReportScheduleRecord | null>(null)
const scheduleToEdit = ref<AutomatedReportScheduleRecord | null>(null)
const editReportId = ref('')
const editFrequency = ref<'daily' | 'weekly' | 'monthly'>('weekly')
const editSenderName = ref('')
const editEmailSubject = ref('')
const editFromEmail = ref('')
const editToEmail = ref('')
const editStartLocal = ref('')
const editError = ref('')
const editSaving = ref(false)
const scheduleTimeZone = browserTimeZoneLabel()

const schedulableReports = computed(() =>
  props.reports.filter((r) => reportHasSchedulableLayout(r.payload_json)),
)

function automatedSortValue(row: AutomatedReportScheduleRecord, key: AutomatedSortKey): unknown {
  if (key === 'report') return row.expand?.report ? reportDisplayName(row.expand.report) : ''
  if (key === 'site') return row.expand?.site?.name ?? ''
  if (key === 'frequency') return row.frequency
  if (key === 'status') return scheduleStatusValue(row.is_active)
  if (key === 'nextRun') return row.next_run_at
  if (key === 'lastRun') return row.last_run_at ?? ''
  return scheduleDeliveryAt(row)
}

function automatedSortKind(key: AutomatedSortKey): SortValueKind {
  if (key === 'nextRun' || key === 'lastRun' || key === 'lastDelivery') return 'timestamp'
  if (key === 'frequency') return 'frequency'
  if (key === 'status') return 'status'
  return 'string'
}

const filteredSchedules = computed(() => {
  const rows = !reportFilter.value
    ? schedules.value
    : schedules.value.filter((s) => s.report === reportFilter.value)
  return sortRows(rows, (row) => automatedSortValue(row, sortKey.value), sortDir.value, automatedSortKind(sortKey.value))
})

function reportDisplayName(r: Report & { payload_json?: { name?: string } }) {
  const n = r.payload_json?.name?.trim()
  if (n) return n
  return `Report ${r.id.slice(0, 8)}`
}

function scheduleReportId(row: AutomatedReportScheduleRecord): string {
  if (typeof row.report === 'string' && row.report) return row.report
  return row.expand?.report?.id ?? ''
}

function formatDateTime(iso: string) {
  if (!iso) return '—'
  try {
    return new Date(iso).toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' })
  } catch {
    return iso
  }
}

function scheduleStatusLabel(row: AutomatedReportScheduleRecord): string {
  return scheduleStatusValue(row.is_active) === 'paused' ? 'Paused' : 'Active'
}

function scheduleStatusClass(row: AutomatedReportScheduleRecord): string {
  return scheduleStatusValue(row.is_active) === 'paused'
    ? 'bg-amber-100 text-amber-900'
    : 'bg-green-100 text-green-800'
}

function deliveryStatusLabel(row: AutomatedReportScheduleRecord): string {
  const s = (row.last_delivery_status || '').trim().toLowerCase()
  if (s === 'delivered') return 'Delivered'
  if (s === 'failed') return 'Failed'
  if (s === 'skipped') return 'Skipped'
  return s ? s : ''
}

function deliveryStatusClass(row: AutomatedReportScheduleRecord): string {
  const s = (row.last_delivery_status || '').trim().toLowerCase()
  if (s === 'delivered') return 'bg-green-100 text-green-800'
  if (s === 'failed') return 'bg-red-100 text-red-800'
  if (s === 'skipped') return 'bg-amber-100 text-amber-900'
  return 'bg-surface-100 text-surface-700'
}

function toLocalInputValue(iso: string): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset())
  return d.toISOString().slice(0, 16)
}

function toIsoFromLocal(dtLocal: string): string {
  const d = new Date(dtLocal)
  if (Number.isNaN(d.getTime())) throw new Error('Invalid date')
  return d.toISOString()
}

function closeCreateForm() {
  showCreateForm.value = false
}

async function onScheduleCreated() {
  await load()
  closeCreateForm()
}

onMounted(() => {
  void load()
})

async function togglePause(row: AutomatedReportScheduleRecord, active: boolean) {
  mutatingId.value = row.id
  try {
    await setActive(row.id, active)
  } finally {
    mutatingId.value = null
  }
}

function confirmDelete(row: AutomatedReportScheduleRecord) {
  scheduleToDelete.value = row
}

function openEdit(row: AutomatedReportScheduleRecord) {
  scheduleToEdit.value = row
  editReportId.value = (typeof row.report === 'string' ? row.report : '') || (row.expand?.report?.id ?? '')
  editFrequency.value = row.frequency || 'weekly'
  editSenderName.value = row.sender_name || ''
  editEmailSubject.value = row.email_subject || 'Scheduled report: {{site}}'
  editFromEmail.value = row.from_email || ''
  editToEmail.value = row.to_email || ''
  editStartLocal.value = toLocalInputValue(row.start_at || '')
  editError.value = ''
}

async function submitEdit() {
  const row = scheduleToEdit.value
  if (!row) return
  editError.value = ''
  if (!editReportId.value) {
    editError.value = 'Choose a report.'
    return
  }
  let startAtIso = ''
  try {
    startAtIso = toIsoFromLocal(editStartLocal.value)
  } catch {
    editError.value = 'Choose a valid start date/time.'
    return
  }
  editSaving.value = true
  mutatingId.value = row.id
  try {
    await updateSchedule({
      id: row.id,
      reportId: editReportId.value,
      frequency: editFrequency.value,
      startAtIso,
      fromEmail: editFromEmail.value,
      toEmail: editToEmail.value,
      senderName: editSenderName.value,
      emailSubject: editEmailSubject.value,
    })
    scheduleToEdit.value = null
  } catch (e: unknown) {
    const err = e as { data?: { message?: string }; message?: string }
    editError.value = err.data?.message || err.message || 'Could not update schedule.'
  } finally {
    editSaving.value = false
    mutatingId.value = null
  }
}

async function doDelete() {
  if (!scheduleToDelete.value) return
  const id = scheduleToDelete.value.id
  mutatingId.value = id
  try {
    await remove(id)
    scheduleToDelete.value = null
  } finally {
    mutatingId.value = null
  }
}
</script>
