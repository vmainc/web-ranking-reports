<template>
  <div class="min-h-screen bg-slate-100">
    <div v-if="pending" class="py-20 text-center text-slate-500">Loading proposal…</div>
    <div v-else-if="errorMessage" class="mx-auto max-w-lg px-4 py-20 text-center">
      <p class="text-lg font-semibold text-slate-800">{{ errorMessage }}</p>
      <p class="mt-3 text-sm text-slate-500">If the page looks broken, hard-refresh or open this link in a new window.</p>
    </div>
    <div
      v-else-if="proposal"
      class="py-8 px-2 text-slate-900"
      style="background: linear-gradient(165deg, #f1f5f9 0%, #e2e8f0 45%, #f8fafc 100%);"
    >
      <div
        v-if="linkCopiedBanner"
        class="mx-auto mb-3 max-w-4xl rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm text-emerald-900 print:hidden"
      >
        Link copied. Paste it into email or text to share with your client.
      </div>
      <div
        v-if="showShareBar"
        class="mx-auto mb-4 max-w-4xl rounded-xl border border-slate-200 bg-white p-4 shadow-sm print:hidden"
      >
        <p class="text-sm font-semibold text-slate-900">Share this proposal</p>
        <p class="mt-1 text-xs text-slate-500">Anyone with this link can open it — no login required.</p>
        <p class="mt-2 break-all rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-sm text-slate-800">{{ sharePageUrl }}</p>
        <div class="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            class="rounded-lg bg-primary-600 px-3 py-2 text-sm font-semibold text-white hover:bg-primary-500"
            @click="copyShareLink"
          >
            {{ linkCopiedBanner ? 'Copied!' : 'Copy link' }}
          </button>
          <button
            v-if="canNativeShare"
            type="button"
            class="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium hover:bg-slate-50"
            @click="nativeShare"
          >
            Share…
          </button>
        </div>
      </div>
      <div class="mx-auto mb-4 flex max-w-4xl flex-wrap items-center justify-between gap-3 px-2 print:hidden">
        <p class="text-sm text-slate-600">{{ proposal.title }}</p>
        <div class="flex flex-wrap items-center gap-2">
          <a
            v-if="proposal.id"
            :href="`/crm/proposals/${proposal.id}`"
            class="text-sm font-medium text-primary-600 hover:underline print:hidden"
          >
            Edit in CRM
          </a>
          <button
            v-if="canDownloadPdf"
            type="button"
            class="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 shadow-sm hover:bg-slate-50 disabled:opacity-60"
            :disabled="pdfBusy"
            @click="downloadPublicPdf"
          >
            {{ pdfBusy ? 'Preparing PDF…' : 'Download PDF' }}
          </button>
        </div>
      </div>
      <p v-if="pdfError" class="mx-auto mb-3 max-w-4xl px-2 text-sm text-red-600 print:hidden">{{ pdfError }}</p>
      <p class="mx-auto mb-3 max-w-4xl px-2 text-xs text-slate-500 print:hidden">
        If the deck looks empty, hard-refresh once (deploy or cache). The proposal should still load without JavaScript.
      </p>
      <div
        v-if="acceptSuccess"
        class="mx-auto mb-4 max-w-4xl rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 print:hidden"
      >
        Thank you — your acceptance was recorded. We’ll be in touch shortly.
      </div>
      <ProposalPublicView
        :proposal="proposal"
        :show-accept="true"
        :busy="busy"
        :error="actionError"
        @accept="onAccept"
        @decline="onDecline"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import type { PublicProposalDto } from '~/components/crm/ProposalPublicView.vue'

definePageMeta({ layout: false, ssr: true })

const route = useRoute()
const router = useRouter()
const token = computed(() => String(route.params.token || ''))

useProposalStaticHead()

const { data, error, pending, refresh } = usePublicProposal(token)

const proposal = computed(() => data.value ?? null)

const errorMessage = computed(() => {
  if (!error.value) return ''
  const err = error.value as { statusCode?: number; data?: { message?: string }; message?: string }
  if (err?.statusCode === 410) return 'This proposal has expired.'
  return err?.data?.message ?? err?.message ?? 'Proposal not found'
})

const busy = ref(false)
const actionError = ref('')
const acceptSuccess = ref(false)
const pdfBusy = ref(false)
const pdfError = ref('')
const linkCopiedBanner = ref(false)

const sharePageUrl = computed(() => {
  if (!import.meta.client) return ''
  return window.location.href.split('#')[0]
})

const showShareBar = computed(() => {
  const s = proposal.value?.status
  return s === 'sent' || s === 'viewed' || s === 'accepted'
})

const canNativeShare = computed(
  () => import.meta.client && typeof navigator !== 'undefined' && typeof navigator.share === 'function',
)

const canDownloadPdf = computed(() => {
  const s = proposal.value?.status
  return s === 'sent' || s === 'viewed' || s === 'accepted'
})

async function copyShareLink() {
  if (!import.meta.client) return
  const url = sharePageUrl.value
  if (!url) return
  try {
    await navigator.clipboard.writeText(url)
    linkCopiedBanner.value = true
    window.setTimeout(() => {
      linkCopiedBanner.value = false
    }, 4000)
  } catch {
    linkCopiedBanner.value = false
  }
}

async function nativeShare() {
  if (!import.meta.client || !navigator.share) return
  try {
    await navigator.share({
      title: proposal.value?.title || 'Proposal',
      text: 'Please review our proposal:',
      url: sharePageUrl.value,
    })
  } catch {
    await copyShareLink()
  }
}

async function downloadPublicPdf() {
  if (!token.value) return
  pdfBusy.value = true
  pdfError.value = ''
  try {
    const blob = await $fetch<Blob>(`/api/proposals/public/${token.value}/pdf`, { responseType: 'blob' })
    if (!import.meta.client) return
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${(proposal.value?.title || 'proposal').replace(/\s+/g, '-').toLowerCase()}.pdf`
    a.click()
    URL.revokeObjectURL(url)
  } catch (e: unknown) {
    const err = e as { data?: { message?: string }; message?: string }
    pdfError.value = err?.data?.message ?? err?.message ?? 'Could not download PDF'
  } finally {
    pdfBusy.value = false
  }
}

async function markViewed(p: PublicProposalDto) {
  if (!import.meta.client || !['sent', 'viewed'].includes(p.status)) return
  await $fetch(`/api/proposals/public/${token.value}/view`, { method: 'POST' }).catch(() => null)
  if (p.status === 'sent' && data.value) {
    data.value = { ...data.value, status: 'viewed' }
  }
}

onMounted(() => {
  if (proposal.value) void markViewed(proposal.value)
  if (import.meta.client && route.query.shared === '1') {
    linkCopiedBanner.value = true
    window.setTimeout(() => {
      linkCopiedBanner.value = false
    }, 5000)
    const q = { ...route.query }
    delete q.shared
    void router.replace({ path: route.path, query: q })
  }
})

watch(proposal, (p) => {
  if (p) void markViewed(p)
})

async function onAccept(payload: { name: string; email: string }) {
  busy.value = true
  actionError.value = ''
  try {
    const res = await $fetch<{ already?: boolean; effects?: { errors?: string[] } }>(
      `/api/proposals/public/${token.value}/accept`,
      { method: 'POST', body: payload },
    )
    if (data.value) data.value = { ...data.value, status: 'accepted' }
    acceptSuccess.value = true
    const errs = res.effects?.errors
    if (errs?.length) actionError.value = `Accepted, with warnings: ${errs.join('; ')}`
  } catch (e: unknown) {
    const err = e as { data?: { message?: string }; message?: string }
    actionError.value = err?.data?.message ?? err?.message ?? 'Could not accept'
  } finally {
    busy.value = false
  }
}

async function onDecline() {
  if (import.meta.client && !window.confirm('Decline this proposal?')) return
  busy.value = true
  actionError.value = ''
  try {
    await $fetch(`/api/proposals/public/${token.value}/decline`, { method: 'POST', body: {} })
    if (data.value) data.value = { ...data.value, status: 'declined' }
  } catch (e: unknown) {
    const err = e as { data?: { message?: string }; message?: string }
    actionError.value = err?.data?.message ?? err?.message ?? 'Could not decline'
  } finally {
    busy.value = false
  }
}

useHead({
  title: computed(() => (proposal.value ? proposal.value.title : 'Proposal')),
})

watch(token, () => refresh())
</script>