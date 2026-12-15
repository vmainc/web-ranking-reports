<template>
  <div class="mx-auto w-full px-4 py-4 sm:px-6 sm:py-8" :class="presentationDeck ? 'max-w-[1200px]' : 'max-w-4xl'">
    <div class="mb-6 flex flex-wrap items-center justify-between gap-3">
      <div>
        <NuxtLink to="/crm/proposals" class="text-sm text-surface-500 hover:text-primary-600">← Proposals</NuxtLink>
        <h1 class="mt-2 text-2xl font-semibold text-surface-900">{{ proposal?.title || 'Proposal' }}</h1>
        <p v-if="proposal" class="mt-1 text-sm text-surface-500">
          v{{ proposal.version }} ·
          <span class="capitalize">{{ proposal.status }}</span>
          <template v-if="proposal.expand?.client">
            ·
            <NuxtLink :to="`/crm/clients/${proposal.client}`" class="text-primary-600 hover:underline">
              {{ proposal.expand.client.name }}
            </NuxtLink>
          </template>
        </p>
      </div>
      <div class="flex flex-wrap gap-2">
        <button
          v-if="canEditContent && presentationDeck"
          type="button"
          class="rounded-lg border border-surface-300 px-3 py-2 text-sm font-medium hover:bg-surface-50"
          :disabled="savingEdits"
          @click="saveProposalEdits"
        >
          {{ savingEdits ? 'Saving…' : 'Save content' }}
        </button>
        <button
          v-if="proposal && canDeleteProposal(proposal.status)"
          type="button"
          class="rounded-lg border border-red-200 px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-50"
          :disabled="deleting"
          @click="deleteProposal"
        >
          {{ deleting ? 'Deleting…' : 'Delete' }}
        </button>
        <button
          v-if="proposal?.status === 'draft'"
          type="button"
          class="rounded-lg border border-surface-300 px-3 py-2 text-sm font-medium hover:bg-surface-50"
          :disabled="freezing"
          @click="freezeSnapshot"
        >
          {{ freezing ? 'Freezing…' : 'Freeze snapshot' }}
        </button>
        <button
          v-if="proposal && ['sent', 'viewed', 'declined'].includes(proposal.status)"
          type="button"
          class="rounded-lg border border-surface-300 px-3 py-2 text-sm font-medium hover:bg-surface-50"
          :disabled="freezing"
          @click="newVersion"
        >
          New version
        </button>
        <button
          type="button"
          class="rounded-lg border border-surface-300 px-3 py-2 text-sm font-medium hover:bg-surface-50"
          :disabled="pdfPending"
          @click="downloadPdf"
        >
          {{ pdfPending ? 'PDF…' : 'Download PDF' }}
        </button>
        <button
          v-if="proposal && proposal.status !== 'draft' && publicUrl"
          type="button"
          class="rounded-lg bg-primary-600 px-3 py-2 text-sm font-semibold text-white hover:bg-primary-500"
          @click="copyPublicUrl"
        >
          {{ shareCopied ? 'Link copied' : 'Copy client link' }}
        </button>
        <a
          v-if="proposal && proposal.status !== 'draft' && publicUrl"
          :href="publicUrl"
          target="_blank"
          rel="noopener"
          class="rounded-lg border border-surface-300 px-3 py-2 text-sm font-medium hover:bg-surface-50"
        >
          Open client link
        </a>
      </div>
    </div>

    <div
      v-if="proposal && proposal.status !== 'draft' && publicUrl"
      class="mb-6 rounded-xl border border-primary-200 bg-primary-50/50 p-4 print:hidden"
    >
      <p class="text-sm font-semibold text-surface-900">Share with your client</p>
      <p class="mt-1 text-sm text-surface-600">
        Anyone with this link can view the proposal<span v-if="['sent', 'viewed'].includes(proposal.status)"> and accept or decline</span>.
        Status: <span class="capitalize font-medium">{{ proposal.status }}</span>
      </p>
      <p class="mt-2 break-all rounded-lg border border-primary-100 bg-white px-3 py-2 text-sm text-surface-800">{{ publicUrl }}</p>
      <div class="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          class="rounded-lg bg-primary-600 px-3 py-2 text-sm font-semibold text-white hover:bg-primary-500"
          @click="copyPublicUrl"
        >
          {{ shareCopied ? 'Copied!' : 'Copy link' }}
        </button>
        <button
          v-if="canNativeShare"
          type="button"
          class="rounded-lg border border-surface-300 bg-white px-3 py-2 text-sm font-medium hover:bg-surface-50"
          @click="sharePublicUrl"
        >
          Share…
        </button>
      </div>
    </div>

    <div v-if="pending" class="py-12 text-center text-surface-500">Loading…</div>
    <div v-else-if="loadError" class="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{{ loadError }}</div>
    <template v-else-if="proposal">
      <div class="space-y-6">
        <section
          v-if="assistPending"
          class="rounded-xl border border-primary-100 bg-primary-50/50 px-6 py-20 text-center"
        >
          <p class="text-sm font-semibold uppercase tracking-wide text-primary-800">Generating proposal</p>
          <p class="mt-2 text-lg font-medium text-surface-900">{{ clientDisplayName || 'Your client' }}</p>
          <p class="mt-1 text-sm text-surface-600">Building the branded deck from your popup answers…</p>
        </section>

        <section
          v-else-if="proposal.status === 'draft' && !presentationDeck"
          class="rounded-xl border border-primary-100 bg-gradient-to-b from-primary-50/80 to-white p-5 space-y-4"
        >
          <div>
            <h2 class="text-sm font-semibold uppercase tracking-wide text-primary-800">Step 1 — Setup</h2>
            <p class="mt-1 text-sm text-surface-600">
              Service type, price, and special notes (from
              <span class="font-medium text-surface-800">New proposal</span>). Your
              <NuxtLink to="/agency" class="text-primary-600 hover:underline">Agency logo and colors</NuxtLink>
              apply on the deck, link, and PDF.
            </p>
          </div>

          <div
            v-if="!showSetupEditor && hasSetupInputs"
            class="rounded-lg border border-surface-200 bg-white p-4 text-sm text-surface-700 space-y-2"
          >
            <p><span class="font-medium text-surface-900">Offering:</span> {{ engagementLabel }}</p>
            <p><span class="font-medium text-surface-900">Price:</span> {{ setupPriceSummary }}</p>
            <p v-if="assistNotes.trim()">
              <span class="font-medium text-surface-900">Special notes:</span>
              <span class="whitespace-pre-wrap">{{ assistNotes.trim() }}</span>
            </p>
            <p v-else class="text-surface-500">No special notes.</p>
            <button
              type="button"
              class="text-sm font-medium text-primary-600 hover:underline"
              @click="showSetupEditor = true"
            >
              Edit setup &amp; regenerate
            </button>
          </div>

          <template v-if="showSetupEditor || !hasSetupInputs">
            <div class="grid gap-3 sm:grid-cols-2">
              <div class="sm:col-span-2">
                <label class="block text-sm font-medium text-surface-700">What are you proposing?</label>
                <select
                  v-model="engagementType"
                  class="mt-1 w-full rounded-lg border border-surface-300 bg-white px-3 py-2 text-sm"
                >
                  <option v-for="opt in PROPOSAL_ENGAGEMENT_OPTIONS" :key="opt.value" :value="opt.value">
                    {{ opt.label }}
                  </option>
                </select>
              </div>
              <div>
                <label class="block text-sm font-medium text-surface-700">{{ primaryQuotedPriceLabel(engagementType) }}</label>
                <input
                  v-model="assistQuotedPrice"
                  type="text"
                  inputmode="decimal"
                  class="mt-1 w-full rounded-lg border border-surface-300 bg-white px-3 py-2 text-sm"
                  placeholder="e.g. 5000"
                />
              </div>
              <div v-if="engagementUsesMonthlyRetainerPrice(engagementType)">
                <label class="block text-sm font-medium text-surface-700">Monthly retainer rate (USD) *</label>
                <input
                  v-model="assistQuotedMonthlyPrice"
                  type="text"
                  inputmode="decimal"
                  class="mt-1 w-full rounded-lg border border-surface-300 bg-white px-3 py-2 text-sm"
                  placeholder="e.g. 1500"
                />
              </div>
              <div class="sm:col-span-2">
                <label class="block text-sm font-medium text-surface-700">Special notes</label>
                <textarea
                  v-model="assistNotes"
                  rows="3"
                  class="mt-1 w-full rounded-lg border border-surface-300 px-3 py-2 text-sm"
                  placeholder="Full scope for this quote: features, URL, timeline, inclusions/exclusions — Claude builds line items and deck from this."
                />
              </div>
            </div>
            <div class="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                class="rounded-lg bg-primary-600 px-3 py-2 text-sm font-semibold text-white hover:bg-primary-500 disabled:opacity-60"
                :disabled="assistPending"
                @click="runProposalAssist"
              >
                {{ assistPending ? 'Generating…' : presentationDeck ? 'Regenerate proposal' : 'Generate proposal' }}
              </button>
              <button
                v-if="hasSetupInputs && showSetupEditor"
                type="button"
                class="rounded-lg border border-surface-300 px-3 py-2 text-sm font-medium hover:bg-surface-50"
                @click="showSetupEditor = false"
              >
                Cancel
              </button>
            </div>
          </template>

          <p v-if="assistPending" class="text-sm text-primary-800">Step 2 — Building your branded proposal…</p>
          <p v-if="assistError" class="text-sm text-red-600">{{ assistError }}</p>
        </section>

        <section
          v-if="presentationDeck && previewPublicProposal"
          class="space-y-4"
        >
          <div class="flex flex-wrap items-end justify-between gap-3 rounded-xl border border-surface-200 bg-white p-4 sm:p-5">
            <div>
              <h2 class="text-lg font-semibold text-surface-900">Finished proposal</h2>
              <p class="mt-1 text-sm text-surface-600">
                Edit content, preview the link below, then send yourself a test email before you publish to the client.
              </p>
            </div>
            <p v-if="itemRows.length" class="text-sm font-semibold text-surface-900">
              Total {{ formatMoney(itemsTotal, form.currency) }}
            </p>
          </div>
          <div v-if="publicUrl" class="rounded-lg border border-primary-200 bg-primary-50/40 p-4 space-y-2">
            <p class="text-sm font-medium text-surface-900">
              {{ proposal?.status === 'draft' ? 'Preview link (draft until you publish)' : 'Live client link' }}
            </p>
            <a :href="publicUrl" target="_blank" rel="noopener" class="break-all text-sm font-medium text-primary-600 hover:underline">{{ publicUrl }}</a>
            <div class="flex flex-wrap gap-2 pt-1">
              <a
                :href="publicUrl"
                target="_blank"
                rel="noopener"
                class="rounded-lg bg-primary-600 px-3 py-2 text-sm font-semibold text-white hover:bg-primary-500"
              >
                Open proposal link
              </a>
              <button
                type="button"
                class="rounded-lg border border-surface-300 bg-white px-3 py-2 text-sm font-medium hover:bg-surface-50"
                @click="copyPublicUrl"
              >
                Copy link
              </button>
            </div>
          </div>
          <p v-else class="text-sm text-amber-800">Generating preview link… save again or click Regenerate if this stays empty.</p>

          <div
            v-if="proposal?.status === 'draft' && presentationDeck"
            class="rounded-xl border border-amber-200 bg-amber-50/60 p-4 sm:p-5 space-y-4"
          >
            <div>
              <h3 class="text-sm font-semibold text-surface-900">Review before the client sees it</h3>
              <p class="mt-1 text-sm text-surface-600">
                Send yourself the <span class="font-medium">same email</span> the client would get (subject, body, and proposal link).
                Publishing makes the link live on their CRM timeline — emailing them is optional and off by default.
              </p>
            </div>
            <div class="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
              <div>
                <label class="block text-sm font-medium text-surface-700">Test email to</label>
                <input
                  v-model="testSendTo"
                  type="email"
                  class="mt-1 w-full rounded-lg border border-surface-300 bg-white px-3 py-2 text-sm"
                  placeholder="you@example.com"
                />
              </div>
              <button
                type="button"
                class="rounded-lg border border-surface-300 bg-white px-4 py-2 text-sm font-semibold text-surface-800 hover:bg-surface-50 disabled:opacity-50"
                :disabled="testSendBusy || savingEdits"
                @click="sendTestProposalEmail"
              >
                {{ testSendBusy ? 'Sending…' : 'Email test to me' }}
              </button>
            </div>
            <p v-if="testSendMessage" class="text-sm" :class="testSendOk ? 'text-emerald-800' : 'text-red-700'">{{ testSendMessage }}</p>

            <div class="border-t border-amber-200/80 pt-4 space-y-3">
              <label class="flex cursor-pointer items-start gap-2 text-sm text-surface-800">
                <input
                  v-model="emailClientOnPublish"
                  type="checkbox"
                  class="mt-0.5 text-primary-600"
                  :disabled="!clientContactEmail"
                />
                <span>
                  Also email the proposal link to
                  <strong v-if="clientContactEmail">{{ clientContactEmail }}</strong>
                  <span v-else class="text-amber-900">the contact (add an email on their CRM profile first)</span>
                </span>
              </label>
              <div class="flex flex-wrap gap-2">
                <button
                  type="button"
                  class="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-60"
                  :disabled="sending || savingEdits || testSendBusy"
                  @click="publishProposal"
                >
                  {{ sending ? 'Publishing…' : emailClientOnPublish ? 'Publish and email client' : 'Publish (no email)' }}
                </button>
              </div>
              <p v-if="metaError" class="text-sm text-red-600">{{ metaError }}</p>
            </div>
          </div>

          <ProposalContentEditor
            v-if="canEditContent && presentationDeck"
            :form="form"
            :deck="presentationDeck"
            :items="itemRows"
            :proposal-status="proposal.status"
          >
            <template #actions>
              <button
                type="button"
                class="rounded-lg bg-surface-800 px-3 py-2 text-sm font-semibold text-white hover:bg-surface-700 disabled:opacity-60"
                :disabled="savingEdits"
                @click="saveProposalEdits"
              >
                {{ savingEdits ? 'Saving…' : 'Save content' }}
              </button>
            </template>
          </ProposalContentEditor>
          <p v-if="editsMessage" class="text-sm text-emerald-700">{{ editsMessage }}</p>
          <p v-if="editsError" class="text-sm text-red-600">{{ editsError }}</p>

          <div v-if="presentationDeck" class="overflow-hidden rounded-xl border border-surface-200 bg-slate-100 shadow-sm">
            <ProposalPublicView :proposal="previewPublicProposal" :show-accept="false" />
          </div>
          <p v-if="itemsError" class="mt-2 text-sm text-red-600">{{ itemsError }}</p>
          <p v-if="assistMessage" class="text-sm text-emerald-700">{{ assistMessage }}</p>
        </section>
        <p v-else-if="proposal.status === 'draft' && !assistPending" class="rounded-lg border border-dashed border-surface-300 px-4 py-8 text-center text-sm text-surface-500">
          Complete <span class="font-medium text-surface-700">step 1</span> above to generate the deck, or use
          <NuxtLink to="/crm/proposals" class="font-medium text-primary-600 hover:underline">New proposal</NuxtLink>
          to start from the modal.
        </p>

        <section
          v-if="!presentationDeck && previewPublicProposal && itemRows.length"
          class="space-y-3 overflow-hidden rounded-xl border border-surface-200 bg-surface-100 p-4 sm:p-5"
        >
          <div>
            <h2 class="text-sm font-semibold uppercase tracking-wide text-surface-500">Classic preview</h2>
            <p class="mt-1 text-xs text-surface-500">Logo, colors, and section icons — same as the public link when no AI deck is generated.</p>
          </div>
          <div class="rounded-xl bg-slate-200/60 py-5 px-2 sm:px-4">
            <ProposalPublicView :proposal="previewPublicProposal" :show-accept="false" />
          </div>
        </section>

        <section v-if="proposal.status !== 'draft'" class="rounded-xl border border-surface-200 bg-white p-5 space-y-3">
          <h2 class="text-sm font-semibold uppercase tracking-wide text-surface-500">Published</h2>
          <p class="text-sm text-surface-600">Clients can open the link, download PDF, and accept or decline.</p>
          <div v-if="['sent', 'viewed'].includes(proposal.status)" class="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              class="rounded-lg border border-surface-300 px-3 py-2 text-sm font-medium hover:bg-surface-50 disabled:opacity-50"
              :disabled="sending || !clientContactEmail"
              @click="resendProposalEmail"
            >
              {{ sending ? 'Sending…' : 'Email client again' }}
            </button>
            <button
              type="button"
              class="rounded-lg border border-surface-300 px-3 py-2 text-sm font-medium hover:bg-surface-50 disabled:opacity-50"
              :disabled="testSendBusy"
              @click="sendTestProposalEmail"
            >
              {{ testSendBusy ? 'Sending…' : 'Email test to me' }}
            </button>
          </div>
          <p v-if="!clientContactEmail && ['sent', 'viewed'].includes(proposal.status)" class="text-xs text-surface-500">
            Add an email on the CRM contact to send automatically.
          </p>
          <p v-if="metaError" class="text-sm text-red-600">{{ metaError }}</p>
        </section>

        <section class="rounded-xl border border-surface-200 bg-white p-5 space-y-3">
          <h2 class="text-sm font-semibold uppercase tracking-wide text-surface-500">Frozen snapshot</h2>
          <p v-if="!proposal.snapshot_json" class="text-sm text-surface-500">
            Not frozen yet. Click “Freeze snapshot” or send — Digital Snapshot notes (without internal notes) and any site audit data will be captured.
          </p>
          <template v-else>
            <p class="text-sm text-surface-600">
              Captured {{ formatDateTime(proposal.snapshot_json.captured_at) }}
              <span v-if="proposal.snapshot_json.website_url"> · {{ proposal.snapshot_json.website_url }}</span>
            </p>
            <ul class="list-inside list-disc text-sm text-surface-700">
              <li v-if="proposal.snapshot_json.intake?.homepage_notes">Homepage notes included</li>
              <li v-if="proposal.snapshot_json.intake?.local_visibility_notes">Local visibility notes included</li>
              <li v-if="proposal.snapshot_json.seo_basic">Site audit / SEO data included</li>
              <li v-if="proposal.branding_json">Agency branding frozen</li>
            </ul>
          </template>
        </section>

        <section class="rounded-xl border border-surface-200 bg-white p-5 space-y-4">
          <h2 class="text-sm font-semibold uppercase tracking-wide text-surface-500">On acceptance</h2>
          <p class="text-sm text-surface-500">When the prospect (or you) accepts, run these CRM updates.</p>
          <div class="grid gap-2 sm:grid-cols-2">
            <label v-for="opt in acceptanceOptionFields" :key="opt.key" class="flex items-start gap-2 text-sm text-surface-800">
              <input
                v-model="acceptanceOptions[opt.key]"
                type="checkbox"
                class="mt-0.5"
                :disabled="proposal.status !== 'draft' && proposal.status !== 'sent' && proposal.status !== 'viewed'"
              />
              <span>{{ opt.label }}</span>
            </label>
          </div>
          <div class="flex flex-wrap gap-2">
            <button
              v-if="['draft', 'sent', 'viewed'].includes(proposal.status)"
              type="button"
              class="rounded-lg border border-surface-300 px-3 py-2 text-sm font-medium hover:bg-surface-50"
              :disabled="savingOptions"
              @click="saveAcceptanceOptions"
            >
              {{ savingOptions ? 'Saving…' : 'Save options' }}
            </button>
            <button
              v-if="['draft', 'sent', 'viewed'].includes(proposal.status)"
              type="button"
              class="rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-500"
              :disabled="accepting"
              @click="agencyAccept"
            >
              {{ accepting ? 'Accepting…' : 'Mark accepted' }}
            </button>
            <button
              v-if="['draft', 'sent', 'viewed'].includes(proposal.status)"
              type="button"
              class="rounded-lg border border-red-200 px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-50"
              :disabled="declining"
              @click="agencyDecline"
            >
              {{ declining ? '…' : 'Mark declined' }}
            </button>
            <NuxtLink
              v-if="proposal.status === 'accepted' && proposal.expand?.client"
              :to="`/crm/onboarding`"
              class="rounded-lg border border-emerald-200 px-3 py-2 text-sm font-medium text-emerald-800 hover:bg-emerald-50"
            >
              Open onboarding
            </NuxtLink>
          </div>
          <p v-if="acceptMessage" class="text-sm text-emerald-700">{{ acceptMessage }}</p>
          <p v-if="acceptError" class="text-sm text-red-600">{{ acceptError }}</p>
        </section>

        <section v-if="publicUrl" class="rounded-xl border border-surface-200 bg-surface-50 p-5 space-y-2">
          <h2 class="text-sm font-semibold uppercase tracking-wide text-surface-500">Public link</h2>
          <a :href="publicUrl" target="_blank" rel="noopener" class="break-all text-sm text-primary-600 hover:underline">{{ publicUrl }}</a>
          <p class="text-xs text-surface-500">Share this link with the prospect. Token is also stored on the proposal.</p>
        </section>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { canDeleteProposal, deleteProposalConfirmMessage } from '~/lib/proposalDelete'
import {
  engagementUsesMonthlyRetainerPrice,
  isProposalEngagementType,
  parseQuotedPriceInput,
  primaryQuotedPriceLabel,
  PROPOSAL_ENGAGEMENT_OPTIONS,
  type ProposalEngagementType,
} from '~/lib/proposalEngagement'
import { takeProposalGenerateBootstrap } from '~/lib/proposalGenerateBootstrap'
import type { PublicProposalDto } from '~/components/crm/ProposalPublicView.vue'
import { normalizeProposalDeck, type ProposalDeckPresentation } from '~/lib/proposalDeck'
import type { Proposal, ProposalAcceptanceOptions, ProposalItem } from '~/types'

type AssistLineItem = {
  sku?: string | null
  name: string
  description: string
  unit_price: number
  billing_interval: 'one_time' | 'month' | 'year' | 'custom'
}

type AssistSuggestion = {
  title: string
  intro_html: string
  terms_html: string
  line_items: AssistLineItem[]
  recommended_package_skus: string[]
  rationale: string
  deck?: Record<string, unknown> | null
}

definePageMeta({ layout: 'default' })

const route = useRoute()
const router = useRouter()
const id = computed(() => String(route.params.id || ''))
const { agencyLogoImgSrc, refreshAgencyLogoImg } = useAgencyLogoImgSrc()

const PREVIEW_COLOR_DEFAULTS = {
  primary: '#2563EB',
  accent: '#1D4ED8',
  text: '#0F172A',
  surface: '#FFFFFF',
} as const

const proposal = ref<Proposal | null>(null)
const pending = ref(true)
const loadError = ref('')
const saving = ref(false)
const savingItems = ref(false)
const sending = ref(false)
const testSendBusy = ref(false)
const testSendMessage = ref('')
const testSendOk = ref(false)
const testSendTo = ref('')
const emailClientOnPublish = ref(false)
const freezing = ref(false)
const deleting = ref(false)
const pdfPending = ref(false)
const metaError = ref('')
const itemsError = ref('')
const publicUrl = ref('')
const shareCopied = ref(false)
const canNativeShare = computed(
  () => import.meta.client && typeof navigator !== 'undefined' && typeof navigator.share === 'function',
)
const engagementType = ref<ProposalEngagementType>('monthly_marketing')
const assistQuotedPrice = ref('')
const assistQuotedMonthlyPrice = ref('')
const assistNotes = ref('')
const assistPending = ref(false)
const assistError = ref('')
const assistMessage = ref('')
const showSetupEditor = ref(false)
const savingEdits = ref(false)
const editsMessage = ref('')
const editsError = ref('')
const presentationDeck = ref<ProposalDeckPresentation | null>(null)
const previewBranding = ref<{
  name?: string
  address?: string
  phone?: string
  logo_url?: string | null
  colors?: { primary?: string; accent?: string; text?: string; surface?: string }
}>({})

const savingOptions = ref(false)
const accepting = ref(false)
const declining = ref(false)
const acceptMessage = ref('')
const acceptError = ref('')

const acceptanceOptionFields = [
  { key: 'mark_deal_won' as const, label: 'Mark linked deal as won' },
  { key: 'set_pipeline_stage_won' as const, label: 'Set pipeline stage to Won' },
  { key: 'convert_lead_to_client' as const, label: 'Convert lead → client' },
  { key: 'promote_site_to_active' as const, label: 'Promote prospect site to active' },
  { key: 'create_onboarding_tasks' as const, label: 'Create onboarding tasks' },
  { key: 'log_activity' as const, label: 'Log timeline activity' },
]

const acceptanceOptions = reactive<Required<ProposalAcceptanceOptions>>({
  mark_deal_won: true,
  convert_lead_to_client: true,
  promote_site_to_active: true,
  create_onboarding_tasks: true,
  log_activity: true,
  set_pipeline_stage_won: true,
})

const form = reactive({
  title: '',
  intro_html: '',
  terms_html: '',
  currency: 'USD',
  valid_until: '',
})

type ItemRow = {
  name: string
  description: string
  qty: number
  unit_price: number
  billing_interval: 'one_time' | 'month' | 'year' | 'custom'
  source: 'manual' | 'woo' | 'package'
  product?: string | null
  external_product_id?: string | null
  sku?: string | null
  metadata_json?: Record<string, unknown> | null
}

const itemRows = ref<ItemRow[]>([])

const itemsTotal = computed(() =>
  itemRows.value.reduce((s, r) => s + Number(r.qty || 0) * Number(r.unit_price || 0), 0),
)

const canEditContent = computed(() =>
  proposal.value ? ['draft', 'sent', 'viewed'].includes(proposal.value.status) : false,
)

const previewColors = computed(() => ({
  primary: previewBranding.value.colors?.primary || PREVIEW_COLOR_DEFAULTS.primary,
  accent: previewBranding.value.colors?.accent || PREVIEW_COLOR_DEFAULTS.accent,
  text: previewBranding.value.colors?.text || PREVIEW_COLOR_DEFAULTS.text,
  surface: previewBranding.value.colors?.surface || PREVIEW_COLOR_DEFAULTS.surface,
}))

const clientDisplayName = computed(
  () => proposal.value?.expand?.client?.company || proposal.value?.expand?.client?.name || '',
)
const clientContactEmail = computed(() => {
  const email = proposal.value?.expand?.client?.email
  return typeof email === 'string' ? email.trim() : ''
})
const clientLocation = computed(() => {
  const c = proposal.value?.expand?.client
  if (!c) return ''
  return [c.mailing_city, c.mailing_state].filter(Boolean).join(', ')
})

const engagementLabel = computed(
  () => PROPOSAL_ENGAGEMENT_OPTIONS.find((o) => o.value === engagementType.value)?.label || engagementType.value,
)

const hasSetupInputs = computed(
  () =>
    Boolean(assistQuotedPrice.value.trim()) ||
    Boolean(assistQuotedMonthlyPrice.value.trim()) ||
    Boolean(assistNotes.value.trim()),
)

const setupPriceSummary = computed(() => {
  const primary = parseQuotedPriceInput(assistQuotedPrice.value)
  const monthly = parseQuotedPriceInput(assistQuotedMonthlyPrice.value)
  const parts: string[] = []
  if (primary != null) {
    parts.push(formatMoney(primary, form.currency || 'USD'))
  }
  if (engagementUsesMonthlyRetainerPrice(engagementType.value) && monthly != null) {
    parts.push(`${formatMoney(monthly, form.currency || 'USD')} / month`)
  }
  return parts.length ? parts.join(' · ') : '—'
})

function applyGenerationBootstrap() {
  const boot = takeProposalGenerateBootstrap(id.value)
  if (!boot) return false
  engagementType.value = boot.engagement_type
  if (boot.quoted_price.trim()) assistQuotedPrice.value = boot.quoted_price.trim()
  if (boot.quoted_monthly_price?.trim()) assistQuotedMonthlyPrice.value = boot.quoted_monthly_price.trim()
  assistNotes.value = boot.notes || ''
  showSetupEditor.value = false
  return true
}

function applyPublicUrlFromProposal(p?: { public_token?: string | null }) {
  const token = p?.public_token || proposal.value?.public_token
  if (token) publicUrl.value = `${appOrigin()}/p/${token}`
}

async function preparePreviewLink() {
  if (!proposal.value || proposal.value.status !== 'draft') return
  try {
    const data = await $fetch<{ proposal: Proposal; public_url: string; public_token: string }>(
      `/api/crm/proposals/${id.value}/prepare-preview`,
      { method: 'POST', headers: authHeaders() },
    )
    proposal.value = { ...proposal.value, ...data.proposal, public_token: data.public_token }
    publicUrl.value = data.public_url || publicUrl.value
  } catch (e: unknown) {
    const err = e as { statusCode?: number; data?: { message?: string }; message?: string }
    applyPublicUrlFromProposal(proposal.value)
    if (publicUrl.value) return
    const msg = err?.data?.message ?? err?.message ?? 'Could not create preview link'
    assistError.value =
      err?.statusCode === 404
        ? 'Server is on an older build — redeploy commit 95029ba or newer, then hard-refresh.'
        : msg
  }
}

async function copyPublicUrl() {
  if (!publicUrl.value || !import.meta.client) return
  try {
    await navigator.clipboard.writeText(publicUrl.value)
    shareCopied.value = true
    editsMessage.value = 'Link copied.'
    assistMessage.value = 'Link copied — paste into email or text to share.'
    window.setTimeout(() => {
      shareCopied.value = false
    }, 2500)
  } catch {
    editsMessage.value = 'Copy the link manually from the box above.'
  }
}

async function sharePublicUrl() {
  if (!publicUrl.value || !import.meta.client || !navigator.share) return
  try {
    await navigator.share({
      title: proposal.value?.title || 'Proposal',
      text: 'Review our proposal:',
      url: publicUrl.value,
    })
  } catch {
    await copyPublicUrl()
  }
}

async function saveProposalEdits() {
  if (!proposal.value || !canEditContent.value) return
  savingEdits.value = true
  editsError.value = ''
  editsMessage.value = ''
  try {
    await saveMeta()
    if (metaError.value) throw new Error(metaError.value)
    if (presentationDeck.value) {
      await savePresentation(presentationDeck.value as unknown as Record<string, unknown>)
    }
    if (itemRows.value.length) await saveItems()
    if (itemsError.value) throw new Error(itemsError.value)
    if (proposal.value.status === 'draft') await preparePreviewLink()
    editsMessage.value =
      proposal.value.status === 'draft'
        ? 'Saved. Preview updates below and on the client link after publish.'
        : 'Saved. The live client link is updated.'
  } catch (e: unknown) {
    const err = e as { data?: { message?: string }; message?: string }
    editsError.value = err?.data?.message ?? err?.message ?? 'Save failed'
  } finally {
    savingEdits.value = false
  }
}

async function sendTestProposalEmail() {
  if (!proposal.value || !import.meta.client) return
  testSendMessage.value = ''
  testSendOk.value = false
  metaError.value = ''
  testSendBusy.value = true
  try {
    await saveProposalEdits()
    if (editsError.value) throw new Error(editsError.value)
    const data = await $fetch<{ ok: boolean; to: string; public_url: string }>(
      `/api/crm/proposals/${id.value}/test-send`,
      {
        method: 'POST',
        headers: authHeaders(),
        body: { to: testSendTo.value.trim() || undefined },
      },
    )
    testSendOk.value = true
    testSendMessage.value = `Test email sent to ${data.to}. Check your inbox — subject starts with [Test].`
    if (data.public_url) publicUrl.value = data.public_url
  } catch (e: unknown) {
    const err = e as { data?: { message?: string }; message?: string }
    testSendMessage.value = err?.data?.message ?? err?.message ?? 'Test email failed.'
  } finally {
    testSendBusy.value = false
  }
}

async function publishProposal() {
  if (!proposal.value || !presentationDeck.value || !import.meta.client) return
  metaError.value = ''

  if (emailClientOnPublish.value) {
    if (!clientContactEmail.value) {
      metaError.value = 'This contact has no email on file. Uncheck “Also email” or add an email on their CRM profile.'
      return
    }
    if (
      !window.confirm(
        `Publish and email ${clientContactEmail.value}?\n\nThe proposal link goes live for accept/decline. This sends the real client email — not a test.`,
      )
    ) {
      return
    }
  } else if (
    !window.confirm(
      'Publish this proposal?\n\nThe client link goes live and is logged on their CRM timeline. No email will be sent unless you check “Also email” above.',
    )
  ) {
    return
  }

  await saveProposalEdits()
  if (editsError.value) {
    metaError.value = editsError.value
    return
  }
  await sendProposal(emailClientOnPublish.value)
}

async function resendProposalEmail() {
  if (!proposal.value || !import.meta.client || !clientContactEmail.value) return
  if (
    !window.confirm(
      `Send the proposal email again to ${clientContactEmail.value}? This is the real client message, not a test.`,
    )
  ) {
    return
  }
  await sendProposal(true)
}

const previewPublicProposal = computed((): PublicProposalDto | null => {
  if (!proposal.value) return null
  if (!presentationDeck.value && !itemRows.value.length) return null
  const frozen = proposal.value.branding_json as PublicProposalDto['branding_json'] | null | undefined
  const hasFrozen = frozen && typeof frozen === 'object' && Object.keys(frozen).length > 0
  const publicToken = proposal.value.public_token?.trim()
  const tokenLogo = publicToken
    ? `${appOrigin()}/api/proposals/public/${encodeURIComponent(publicToken)}/logo`
    : null
  const liveLogo =
    tokenLogo ||
    (agencyLogoImgSrc.value && !agencyLogoImgSrc.value.startsWith('/api/agency/logo')
      ? agencyLogoImgSrc.value
      : previewBranding.value.logo_url ?? agencyLogoImgSrc.value ?? null)
  const branding = hasFrozen
    ? {
        ...frozen,
        name: frozen.name || previewBranding.value.name || '',
        address: frozen.address || previewBranding.value.address || '',
        phone: frozen.phone || previewBranding.value.phone || '',
        logo_url: frozen.logo_url || liveLogo,
        colors: {
          ...previewColors.value,
          ...(frozen.colors || {}),
        },
      }
    : {
        name: previewBranding.value.name || '',
        address: previewBranding.value.address || '',
        phone: previewBranding.value.phone || '',
        logo_url: liveLogo,
        colors: previewColors.value,
      }
  return {
    id: proposal.value.id,
    title: form.title || proposal.value.title,
    version: proposal.value.version,
    status: proposal.value.status,
    intro_html: form.intro_html || proposal.value.intro_html,
    terms_html: form.terms_html || proposal.value.terms_html,
    currency: form.currency || proposal.value.currency || 'USD',
    subtotal: itemsTotal.value,
    total: itemsTotal.value,
    valid_until: form.valid_until || proposal.value.valid_until,
    client_name: clientDisplayName.value || null,
    client_location: clientLocation.value || null,
    snapshot_json: proposal.value.snapshot_json || null,
    branding_json: branding,
    presentation_json: presentationDeck.value ?? undefined,
    items: itemRows.value.map((row, idx) => ({
      id: row.sku || `row-${idx}`,
      name: row.name || 'Line item',
      description: row.description || null,
      qty: Number(row.qty) || 0,
      unit_price: Number(row.unit_price) || 0,
      billing_interval: row.billing_interval,
    })),
  }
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

function billingLabel(interval: string) {
  if (interval === 'month') return 'Monthly'
  if (interval === 'year') return 'Yearly'
  if (interval === 'custom') return 'Custom billing'
  return 'One-time'
}

function formatDateTime(iso?: string) {
  if (!iso) return '—'
  try {
    return new Date(iso).toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' })
  } catch {
    return iso
  }
}

function toDateInput(v?: string | null) {
  if (!v) return ''
  return v.slice(0, 10)
}

function appOrigin() {
  if (import.meta.client) return window.location.origin
  return ''
}

function hydrate(p: Proposal, items: ProposalItem[]) {
  proposal.value = p
  form.title = p.title || ''
  form.intro_html = p.intro_html || ''
  form.terms_html = p.terms_html || ''
  form.currency = p.currency || 'USD'
  form.valid_until = toDateInput(p.valid_until)
  itemRows.value = items.map((it) => {
    const meta = { ...(it.metadata_json || {}) } as Record<string, unknown>
    if (it.source === 'package' && meta.catalog_default_unit_price == null) {
      meta.catalog_default_unit_price = Number(it.unit_price) || 0
    }
    return {
      name: it.name,
      description: it.description || '',
      qty: Number(it.qty) || 0,
      unit_price: Number(it.unit_price) || 0,
      billing_interval: (it.billing_interval as ItemRow['billing_interval']) || 'one_time',
      source: (it.source as ItemRow['source']) || 'manual',
      product: it.product || null,
      external_product_id: it.external_product_id || null,
      sku: it.sku || null,
      metadata_json: meta,
    }
  })
  applyPublicUrlFromProposal(p)
  const opts = p.acceptance_options_json || {}
  acceptanceOptions.mark_deal_won = opts.mark_deal_won !== false
  acceptanceOptions.convert_lead_to_client = opts.convert_lead_to_client !== false
  acceptanceOptions.promote_site_to_active = opts.promote_site_to_active !== false
  acceptanceOptions.create_onboarding_tasks = opts.create_onboarding_tasks !== false
  acceptanceOptions.log_activity = opts.log_activity !== false
  acceptanceOptions.set_pipeline_stage_won = opts.set_pipeline_stage_won !== false
  acceptMessage.value = ''
  acceptError.value = ''
  presentationDeck.value = normalizeProposalDeck((p as { presentation_json?: unknown }).presentation_json)
  const b = p.branding_json as { logo_url?: string; colors?: Record<string, string> } | null | undefined
  if (b?.logo_url || b?.colors) {
    previewBranding.value = { logo_url: b.logo_url, colors: b.colors as typeof previewBranding.value.colors }
  }
}

const autoGenerateFromRouteConsumed = ref(false)

function applyQuotedPricesFromRouteQuery() {
  const qPrice = route.query.quoted_price
  const qMonthly = route.query.quoted_monthly_price
  if (typeof qPrice === 'string' && qPrice.trim()) assistQuotedPrice.value = qPrice.trim()
  if (typeof qMonthly === 'string' && qMonthly.trim()) assistQuotedMonthlyPrice.value = qMonthly.trim()
}

function resolveAssistQuotedPrices(): { quoted_price: number; quoted_monthly_price?: number } | null {
  const quoted_price = parseQuotedPriceInput(assistQuotedPrice.value)
  if (quoted_price == null) {
    assistError.value = 'Enter your quoted price before generating.'
    return null
  }
  if (engagementUsesMonthlyRetainerPrice(engagementType.value)) {
    const quoted_monthly_price = parseQuotedPriceInput(assistQuotedMonthlyPrice.value)
    if (quoted_monthly_price == null) {
      assistError.value = 'Enter the monthly retainer rate.'
      return null
    }
    return { quoted_price, quoted_monthly_price }
  }
  return { quoted_price }
}

async function maybeAutoGenerateFromRoute() {
  if (autoGenerateFromRouteConsumed.value || loadError.value || !proposal.value) return
  if (proposal.value.status !== 'draft' || presentationDeck.value) return
  if (route.query.generate !== '1') return
  const eng = String(route.query.engagement || '')
  if (!isProposalEngagementType(eng)) return
  autoGenerateFromRouteConsumed.value = true
  engagementType.value = eng
  applyQuotedPricesFromRouteQuery()
  const nextQuery = { ...route.query }
  delete nextQuery.generate
  delete nextQuery.engagement
  delete nextQuery.quoted_price
  delete nextQuery.quoted_monthly_price
  await router.replace({ path: route.path, query: nextQuery })
  await runProposalAssist()
}

async function load() {
  if (!id.value) return
  pending.value = true
  loadError.value = ''
  try {
    const data = await $fetch<{ proposal: Proposal; items: ProposalItem[] }>(`/api/crm/proposals/${id.value}`, {
      headers: authHeaders(),
    })
    hydrate(data.proposal, data.items || [])
    if (!testSendTo.value.trim()) {
      const pb = usePocketbase()
      const model = pb.authStore.model as { email?: string } | null
      const email = typeof model?.email === 'string' ? model.email.trim() : ''
      if (email) testSendTo.value = email
    }
    if (!presentationDeck.value && !hasSetupInputs.value) {
      showSetupEditor.value = true
    }
    applyGenerationBootstrap()
    await Promise.all([maybeAutoGenerateFromRoute(), loadPreviewBranding()])
    if (presentationDeck.value && proposal.value?.status === 'draft') {
      await preparePreviewLink()
    }
    if (proposal.value?.status !== 'draft') {
      applyPublicUrlFromProposal(proposal.value)
    }
  } catch (e: unknown) {
    const err = e as { data?: { message?: string }; message?: string }
    loadError.value = err?.data?.message ?? err?.message ?? 'Failed to load proposal'
    proposal.value = null
  } finally {
    pending.value = false
  }
}

async function loadPreviewBranding() {
  try {
    const branding = await $fetch<{
      name?: string
      address?: string
      phone?: string
      hasCustomLogo?: boolean
      colors?: { primary?: string; accent?: string; text?: string; surface?: string }
    }>('/api/agency/branding', { headers: authHeaders() })
    previewBranding.value = {
      name: branding.name || '',
      address: branding.address || '',
      phone: branding.phone || '',
      logo_url: null,
      colors: {
        primary: branding.colors?.primary || PREVIEW_COLOR_DEFAULTS.primary,
        accent: branding.colors?.accent || PREVIEW_COLOR_DEFAULTS.accent,
        text: branding.colors?.text || PREVIEW_COLOR_DEFAULTS.text,
        surface: branding.colors?.surface || PREVIEW_COLOR_DEFAULTS.surface,
      },
    }
    await refreshAgencyLogoImg()
  } catch {
    previewBranding.value.colors = { ...PREVIEW_COLOR_DEFAULTS }
    await refreshAgencyLogoImg().catch(() => null)
  }
}

async function runProposalAssist() {
  if (!proposal.value || proposal.value.status !== 'draft') return
  const prices = resolveAssistQuotedPrices()
  if (!prices) return
  assistPending.value = true
  assistError.value = ''
  assistMessage.value = ''
  try {
    if (!previewBranding.value.colors?.primary) await loadPreviewBranding()
    const data = await $fetch<{
      suggestion: AssistSuggestion
      public_url?: string
      public_token?: string
    }>(`/api/crm/proposals/${id.value}/assist`, {
      method: 'POST',
      headers: authHeaders(),
      body: {
        engagement_type: engagementType.value,
        quoted_price: prices.quoted_price,
        quoted_monthly_price: prices.quoted_monthly_price,
        notes: assistNotes.value.trim() || undefined,
      },
    })
    if (data.public_token && proposal.value) {
      proposal.value = { ...proposal.value, public_token: data.public_token }
    }
    if (data.public_url) publicUrl.value = data.public_url
    await applyAssistSuggestion(data.suggestion)
    showSetupEditor.value = false
    try {
      const fresh = await $fetch<{ proposal: Proposal; items: ProposalItem[] }>(`/api/crm/proposals/${id.value}`, {
        headers: authHeaders(),
      })
      hydrate(fresh.proposal, fresh.items || [])
    } catch {
      /* client state already updated from assist */
    }
    applyPublicUrlFromProposal(proposal.value)
    if (!publicUrl.value) await preparePreviewLink()
    const dest = data.public_url || publicUrl.value
    if (dest && import.meta.client) {
      try {
        await navigator.clipboard.writeText(dest)
      } catch {
        /* clipboard optional */
      }
      const sep = dest.includes('?') ? '&' : '?'
      window.location.assign(`${dest}${sep}shared=1`)
      return
    }
    assistMessage.value = 'Opening your proposal…'
  } catch (e: unknown) {
    const err = e as { data?: { message?: string }; message?: string }
    assistError.value = err?.data?.message ?? err?.message ?? 'Claude assist failed'
  } finally {
    assistPending.value = false
  }
}

function itemRowFromAssistLine(line: AssistLineItem): ItemRow {
  return {
    name: line.name,
    description: line.description || '',
    qty: 1,
    unit_price: Number(line.unit_price) || 0,
    billing_interval: (line.billing_interval || 'one_time') as ItemRow['billing_interval'],
    source: 'manual',
    product: null,
    external_product_id: null,
    sku: null,
    metadata_json: { claude_drafted: true },
  }
}

async function applyAssistSuggestion(s: AssistSuggestion) {
  if (!s) return
  if (s.title) form.title = s.title
  if (s.intro_html) form.intro_html = s.intro_html
  if (s.terms_html) form.terms_html = s.terms_html
  const lines = s.line_items || []
  itemRows.value = lines.map((line) => itemRowFromAssistLine(line))
  if (s.deck) {
    presentationDeck.value = normalizeProposalDeck(s.deck) || null
  }
  await saveMeta()
  if (s.deck) await savePresentation(s.deck)
  if (itemRows.value.length) await saveItems()
}

async function savePresentation(deck: Record<string, unknown>) {
  if (!proposal.value || !canEditContent.value) return
  try {
    await $fetch(`/api/crm/proposals/${id.value}`, {
      method: 'PATCH',
      headers: authHeaders(),
      body: { presentation_json: deck },
    })
  } catch {
    /* presentation_json field may be missing until proposal collections migrate on VPS */
  }
}

async function deleteProposal() {
  if (!proposal.value || !canDeleteProposal(proposal.value.status)) return
  if (!import.meta.client) return
  if (!window.confirm(deleteProposalConfirmMessage(proposal.value.title || '', proposal.value.status))) return
  deleting.value = true
  loadError.value = ''
  try {
    await $fetch(`/api/crm/proposals/${id.value}`, {
      method: 'DELETE',
      headers: authHeaders(),
    })
    await router.push('/crm/proposals')
  } catch (e: unknown) {
    const err = e as { data?: { message?: string }; message?: string }
    loadError.value = err?.data?.message ?? err?.message ?? 'Failed to delete proposal'
  } finally {
    deleting.value = false
  }
}

async function saveMeta() {
  if (!proposal.value || !canEditContent.value) return
  saving.value = true
  metaError.value = ''
  try {
    const data = await $fetch<{ proposal: Proposal }>(`/api/crm/proposals/${id.value}`, {
      method: 'PATCH',
      headers: authHeaders(),
      body: {
        title: form.title,
        intro_html: form.intro_html || null,
        terms_html: form.terms_html || null,
        currency: form.currency,
        valid_until: form.valid_until || null,
      },
    })
    proposal.value = { ...proposal.value, ...data.proposal }
  } catch (e: unknown) {
    const err = e as { data?: { message?: string }; message?: string }
    metaError.value = err?.data?.message ?? err?.message ?? 'Save failed'
  } finally {
    saving.value = false
  }
}

async function saveItems() {
  if (!proposal.value || !canEditContent.value) return
  savingItems.value = true
  itemsError.value = ''
  try {
    const data = await $fetch<{ proposal: Proposal; items: ProposalItem[] }>(`/api/crm/proposals/${id.value}/items`, {
      method: 'POST',
      headers: authHeaders(),
      body: {
        items: itemRows.value
          .filter((r) => r.name.trim())
          .map((r) => {
            const rawSource = r.source || 'manual'
            const source = rawSource === 'woo' ? 'manual' : rawSource
            const meta = r.metadata_json ? { ...r.metadata_json } : null
            if (source === 'package' && meta) {
              meta.description_customized = true
            }
            return {
              source,
              product: null,
              external_product_id: null,
              sku: source === 'package' ? r.sku || null : null,
              name: r.name.trim(),
              description: r.description || null,
              qty: 1,
              unit_price: Number(r.unit_price) || 0,
              billing_interval: r.billing_interval,
              metadata_json: Object.keys(meta).length ? meta : null,
            }
          }),
      },
    })
    hydrate(data.proposal, data.items || [])
  } catch (e: unknown) {
    const err = e as { data?: { message?: string }; message?: string }
    itemsError.value = err?.data?.message ?? err?.message ?? 'Failed to save items'
  } finally {
    savingItems.value = false
  }
}

async function freezeSnapshot() {
  freezing.value = true
  metaError.value = ''
  try {
    const data = await $fetch<{ proposal: Proposal; items: ProposalItem[] }>(
      `/api/crm/proposals/${id.value}/generate-version`,
      { method: 'POST', headers: authHeaders(), body: { mode: 'freeze' } },
    )
    hydrate(data.proposal, data.items || [])
  } catch (e: unknown) {
    const err = e as { data?: { message?: string }; message?: string }
    metaError.value = err?.data?.message ?? err?.message ?? 'Freeze failed'
  } finally {
    freezing.value = false
  }
}

async function newVersion() {
  freezing.value = true
  metaError.value = ''
  try {
    const data = await $fetch<{ proposal: Proposal; items: ProposalItem[]; created_new?: boolean }>(
      `/api/crm/proposals/${id.value}/generate-version`,
      { method: 'POST', headers: authHeaders(), body: { mode: 'new_version' } },
    )
    if (data.created_new && data.proposal?.id) {
      await router.push(`/crm/proposals/${data.proposal.id}`)
      return
    }
    hydrate(data.proposal, data.items || [])
  } catch (e: unknown) {
    const err = e as { data?: { message?: string }; message?: string }
    metaError.value = err?.data?.message ?? err?.message ?? 'Could not create version'
  } finally {
    freezing.value = false
  }
}

async function sendProposal(sendEmail = false) {
  if (!proposal.value) return
  sending.value = true
  metaError.value = ''
  try {
    const data = await $fetch<{
      proposal: Proposal
      public_token: string
      public_url: string
      delivery?: { emailSent?: boolean; emailSkippedReason?: string; contactLogged?: boolean }
    }>(`/api/crm/proposals/${id.value}/send`, {
      method: 'POST',
      headers: authHeaders(),
      body: { send_email: sendEmail },
    })
    proposal.value = { ...proposal.value, ...data.proposal, public_token: data.public_token }
    publicUrl.value = data.public_url || `${appOrigin()}/p/${data.public_token}`
    if (data.delivery?.emailSent) {
      assistMessage.value = 'Published and emailed to the contact — link is on their CRM timeline.'
    } else if (sendEmail && data.delivery?.emailSkippedReason === 'no client email on file') {
      assistMessage.value = 'Published — add an email on the contact to send automatically; link is on their timeline.'
    } else if (sendEmail) {
      assistMessage.value = 'Published — client link is on the contact timeline. (Email may have failed; check Agency → Email Sending.)'
    } else if (!sendEmail) {
      assistMessage.value = 'Published — link is live on the CRM timeline. No email was sent.'
    } else {
      assistMessage.value = 'Updated on the contact timeline.'
    }
    if (import.meta.client && publicUrl.value) {
      try {
        await navigator.clipboard.writeText(publicUrl.value)
      } catch {
        //
      }
    }
  } catch (e: unknown) {
    const err = e as { data?: { message?: string }; message?: string }
    metaError.value = err?.data?.message ?? err?.message ?? 'Send failed'
  } finally {
    sending.value = false
  }
}

async function downloadPdf() {
  pdfPending.value = true
  metaError.value = ''
  try {
    const blob = await $fetch<Blob>(`/api/crm/proposals/${id.value}/pdf`, {
      method: 'POST',
      headers: authHeaders(),
      responseType: 'blob',
    })
    if (import.meta.client) {
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${(proposal.value?.title || 'proposal').replace(/\s+/g, '-').toLowerCase()}.pdf`
      a.click()
      URL.revokeObjectURL(url)
    }
  } catch (e: unknown) {
    const err = e as { data?: { message?: string }; message?: string }
    metaError.value = err?.data?.message ?? err?.message ?? 'PDF failed'
  } finally {
    pdfPending.value = false
  }
}

async function saveAcceptanceOptions() {
  if (!proposal.value) return
  savingOptions.value = true
  acceptError.value = ''
  acceptMessage.value = ''
  try {
    const data = await $fetch<{ proposal: Proposal }>(`/api/crm/proposals/${id.value}`, {
      method: 'PATCH',
      headers: authHeaders(),
      body: {
        acceptance_options_json: { ...acceptanceOptions },
      },
    })
    proposal.value = { ...proposal.value, ...data.proposal }
    acceptMessage.value = 'Acceptance options saved.'
  } catch (e: unknown) {
    const err = e as { data?: { message?: string }; message?: string }
    // Draft-only patch may block sent proposals — allow via dedicated path by temporarily noting
    acceptError.value = err?.data?.message ?? err?.message ?? 'Could not save options'
    // If not draft, still try accept with options override
    if (proposal.value.status !== 'draft') {
      acceptError.value =
        'Options on sent proposals apply at accept time. Click Mark accepted to run with the checkboxes above.'
    }
  } finally {
    savingOptions.value = false
  }
}

async function agencyAccept() {
  if (!proposal.value) return
  if (!window.confirm('Accept this proposal and run the selected CRM updates?')) return
  accepting.value = true
  acceptError.value = ''
  acceptMessage.value = ''
  try {
    // Persist options on draft first when possible
    if (proposal.value.status === 'draft') {
      await $fetch(`/api/crm/proposals/${id.value}`, {
        method: 'PATCH',
        headers: authHeaders(),
        body: { acceptance_options_json: { ...acceptanceOptions } },
      }).catch(() => null)
    }
    const data = await $fetch<{
      already: boolean
      effects: Record<string, unknown>
      proposal: Proposal
      items: ProposalItem[]
    }>(`/api/crm/proposals/${id.value}/accept`, {
      method: 'POST',
      headers: authHeaders(),
      body: {
        name: 'Agency (on behalf of client)',
        options: { ...acceptanceOptions },
        skip_expiry_check: true,
      },
    })
    hydrate(data.proposal, data.items || [])
    const bits: string[] = []
    const fx = data.effects || {}
    if (fx.mark_deal_won === true) bits.push('deal won')
    if (fx.convert_lead_to_client === true) bits.push('converted to client')
    if (fx.promote_site_to_active === true) bits.push('site promoted')
    if (typeof fx.create_onboarding_tasks === 'number') bits.push(`${fx.create_onboarding_tasks} tasks`)
    const errs = Array.isArray(fx.errors) ? (fx.errors as string[]) : []
    acceptMessage.value = data.already
      ? 'Already accepted.'
      : `Accepted.${bits.length ? ` ${bits.join(', ')}.` : ''}${errs.length ? ` Warnings: ${errs.join('; ')}` : ''}`
  } catch (e: unknown) {
    const err = e as { data?: { message?: string }; message?: string }
    acceptError.value = err?.data?.message ?? err?.message ?? 'Accept failed'
  } finally {
    accepting.value = false
  }
}

async function agencyDecline() {
  if (!proposal.value) return
  if (!window.confirm('Mark this proposal declined?')) return
  declining.value = true
  acceptError.value = ''
  try {
    const data = await $fetch<{ proposal: Proposal; items: ProposalItem[] }>(
      `/api/crm/proposals/${id.value}/decline`,
      { method: 'POST', headers: authHeaders(), body: {} },
    )
    hydrate(data.proposal, data.items || [])
    acceptMessage.value = 'Marked declined.'
  } catch (e: unknown) {
    const err = e as { data?: { message?: string }; message?: string }
    acceptError.value = err?.data?.message ?? err?.message ?? 'Decline failed'
  } finally {
    declining.value = false
  }
}

onMounted(() => {
  void load()
})
watch(id, () => {
  autoGenerateFromRouteConsumed.value = false
  showSetupEditor.value = false
  void load()
})
</script>
