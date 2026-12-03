<template>
  <article class="proposal-public" :style="cssVars">
    <div class="proposal-public__accent" aria-hidden="true" />

    <header class="proposal-public__hero">
      <div class="proposal-public__logo-col">
        <div class="proposal-public__logo-frame">
          <img v-if="logoUrl" :src="logoUrl" :alt="agencyName ? `${agencyName} logo` : 'Agency logo'" class="proposal-public__logo" />
          <div v-else-if="agencyInitials" class="proposal-public__logo-fallback">{{ agencyInitials }}</div>
        </div>
      </div>
      <div class="proposal-public__hero-body">
        <p v-if="agencyName" class="proposal-public__agency">{{ agencyName }}</p>
        <h1 class="proposal-public__title">{{ proposal.title }}</h1>
        <div class="proposal-public__pills">
          <span v-if="proposal.client_name" class="proposal-public__pill">For {{ proposal.client_name }}</span>
          <span class="proposal-public__pill">v{{ proposal.version }}</span>
          <span v-if="proposal.valid_until" class="proposal-public__pill">Valid {{ formatDate(proposal.valid_until) }}</span>
        </div>
      </div>
      <p class="proposal-public__status capitalize">{{ statusLabel }}</p>
    </header>

    <section v-if="proposal.intro_html" class="proposal-public__card">
      <h2 class="proposal-public__section-head">
        <ProposalSectionIcon kind="overview" />
        Overview
      </h2>
      <div class="proposal-public__prose whitespace-pre-wrap">{{ proposal.intro_html }}</div>
    </section>

    <section class="proposal-public__card">
      <h2 class="proposal-public__section-head">
        <ProposalSectionIcon kind="investment" />
        Investment
      </h2>
      <table class="proposal-public__table">
        <thead>
          <tr>
            <th>Item</th>
            <th class="num">Qty</th>
            <th class="num">Price</th>
            <th class="num">Total</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="it in proposal.items" :key="it.id">
            <td>
              <div class="proposal-public__line-name">
                <span class="proposal-public__line-icon" aria-hidden="true">
                  <ProposalSectionIcon :kind="lineIconKind(it.billing_interval)" />
                </span>
                <span>
                  <span class="font-medium">{{ it.name }}</span>
                  <div v-if="it.description" class="muted proposal-public__line-desc">{{ it.description }}</div>
                  <div v-if="it.billing_interval && it.billing_interval !== 'one_time'" class="proposal-public__billing-badge capitalize">
                    {{ billingLabel(it.billing_interval) }}
                  </div>
                </span>
              </div>
            </td>
            <td class="num">{{ it.qty }}</td>
            <td class="num">{{ money(it.unit_price) }}</td>
            <td class="num">{{ money(Number(it.qty) * Number(it.unit_price)) }}</td>
          </tr>
        </tbody>
        <tfoot>
          <tr class="proposal-public__total-row">
            <td colspan="3" class="num font-semibold">Total</td>
            <td class="num font-semibold">{{ money(proposal.total ?? itemsTotal) }}</td>
          </tr>
        </tfoot>
      </table>
    </section>

    <section v-if="hasSnapshotNotes" class="proposal-public__card">
      <h2 class="proposal-public__section-head">
        <ProposalSectionIcon kind="snapshot" />
        Digital snapshot
      </h2>
      <p v-if="proposal.snapshot_json?.website_url" class="proposal-public__url muted">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" class="proposal-public__inline-icon" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path d="M3 12h18" />
          <path d="M12 3a14 14 0 0 1 0 18" />
          <path d="M12 3a14 14 0 0 0 0 18" />
        </svg>
        {{ proposal.snapshot_json.website_url }}
      </p>
      <div class="proposal-public__notes">
        <div v-for="block in snapshotBlocks" :key="block.label" class="proposal-public__note-block">
          <h3>{{ block.label }}</h3>
          <p class="whitespace-pre-wrap">{{ block.text }}</p>
        </div>
      </div>
      <p v-if="proposal.snapshot_json?.captured_at" class="muted mt-3 text-xs">
        Snapshot frozen {{ formatDate(proposal.snapshot_json.captured_at) }}
      </p>
    </section>

    <section v-if="proposal.terms_html" class="proposal-public__card">
      <h2 class="proposal-public__section-head">
        <ProposalSectionIcon kind="terms" />
        Terms
      </h2>
      <div class="proposal-public__prose whitespace-pre-wrap">{{ proposal.terms_html }}</div>
    </section>

    <footer v-if="agencyFooter" class="proposal-public__footer">
      <p class="proposal-public__footer-name">{{ agencyName }}</p>
      <p v-if="agencyAddress" class="proposal-public__footer-line">{{ agencyAddress }}</p>
      <p v-if="agencyPhone" class="proposal-public__footer-line">{{ agencyPhone }}</p>
    </footer>
  </article>
</template>

<script setup lang="ts">
import type { ProposalSectionIconKind } from '~/components/crm/ProposalSectionIcon.vue'
import type { PublicProposalDto } from '~/components/crm/ProposalPublicView.vue'

const props = defineProps<{
  proposal: PublicProposalDto
}>()

const colors = computed(() => props.proposal.branding_json?.colors || {})
const cssVars = computed(() => ({
  '--proposal-primary': colors.value.primary || '#2563EB',
  '--proposal-accent': colors.value.accent || '#1D4ED8',
  '--proposal-text': colors.value.text || '#0F172A',
  '--proposal-surface': colors.value.surface || '#FFFFFF',
}))

const agencyName = computed(() => props.proposal.branding_json?.name || '')
const logoUrl = computed(() => props.proposal.branding_json?.logo_url || '')
const agencyAddress = computed(() => props.proposal.branding_json?.address?.trim() || '')
const agencyPhone = computed(() => props.proposal.branding_json?.phone?.trim() || '')
const agencyFooter = computed(() => agencyName.value && (agencyAddress.value || agencyPhone.value))

const agencyInitials = computed(() => {
  const n = agencyName.value.trim()
  if (!n) return ''
  const parts = n.split(/\s+/).filter(Boolean)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
})

const statusLabel = computed(() => {
  const s = props.proposal.status
  if (s === 'viewed') return 'viewed'
  if (s === 'draft') return 'draft preview'
  return s
})

const itemsTotal = computed(() =>
  props.proposal.items.reduce((s, it) => s + Number(it.qty) * Number(it.unit_price), 0),
)

const snapshotBlocks = computed(() => {
  const intake = props.proposal.snapshot_json?.intake || {}
  const pairs: Array<[string, string]> = [
    ['Homepage', String(intake.homepage_notes || '')],
    ['Local visibility', String(intake.local_visibility_notes || '')],
    ['Ads presence', String(intake.ads_presence_notes || '')],
    ['Analytics', String(intake.analytics_notes || '')],
    ['Mobile / speed', String(intake.mobile_speed_notes || '')],
  ]
  return pairs.filter(([, text]) => text.trim()).map(([label, text]) => ({ label, text }))
})

const hasSnapshotNotes = computed(
  () => snapshotBlocks.value.length > 0 || !!props.proposal.snapshot_json?.website_url,
)

function lineIconKind(interval?: string | null): ProposalSectionIconKind {
  const v = (interval || 'one_time').toLowerCase()
  return v === 'one_time' ? 'onetime' : 'recurring'
}

function billingLabel(interval: string) {
  if (interval === 'month') return 'Monthly'
  if (interval === 'year') return 'Yearly'
  if (interval === 'custom') return 'Custom billing'
  return interval
}

function money(n: number) {
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency: props.proposal.currency || 'USD',
    }).format(n)
  } catch {
    return String(n)
  }
}

function formatDate(iso: string) {
  try {
    return new Date(iso).toLocaleDateString(undefined, { dateStyle: 'medium' })
  } catch {
    return iso
  }
}
</script>

<style scoped>
.proposal-public {
  --proposal-primary: #2563eb;
  --proposal-accent: #1d4ed8;
  --proposal-text: #0f172a;
  --proposal-surface: #ffffff;
  color: var(--proposal-text);
  background: var(--proposal-surface);
  max-width: 52rem;
  margin: 0 auto;
  padding: 0 1.25rem 2.5rem;
  font-family: system-ui, -apple-system, 'Segoe UI', sans-serif;
  border-radius: 1rem;
  box-shadow:
    0 1px 2px color-mix(in srgb, var(--proposal-text) 6%, transparent),
    0 12px 40px color-mix(in srgb, var(--proposal-primary) 14%, transparent);
  position: relative;
  overflow: hidden;
}
.proposal-public__accent {
  height: 5px;
  margin: 0 -1.25rem 1.5rem;
  background: linear-gradient(
    90deg,
    var(--proposal-primary) 0%,
    var(--proposal-accent) 55%,
    color-mix(in srgb, var(--proposal-accent) 40%, var(--proposal-surface)) 100%
  );
}
.proposal-public__hero {
  display: grid;
  grid-template-columns: auto 1fr auto;
  gap: 1.25rem 1.5rem;
  align-items: start;
  padding-bottom: 1.5rem;
  margin-bottom: 1.25rem;
  border-bottom: 1px solid color-mix(in srgb, var(--proposal-primary) 18%, transparent);
}
@media (max-width: 640px) {
  .proposal-public__hero {
    grid-template-columns: 1fr;
  }
  .proposal-public__logo-col {
    justify-self: start;
  }
}
.proposal-public__logo-frame {
  display: flex;
  align-items: center;
  justify-content: center;
  min-width: 5.5rem;
  min-height: 5.5rem;
  max-width: 9rem;
  padding: 0.65rem 0.85rem;
  border-radius: 0.75rem;
  border: 1px solid color-mix(in srgb, var(--proposal-primary) 22%, transparent);
  background: color-mix(in srgb, var(--proposal-primary) 6%, var(--proposal-surface));
  box-shadow: inset 0 1px 0 color-mix(in srgb, white 40%, transparent);
}
.proposal-public__logo {
  max-height: 3.25rem;
  max-width: 7.5rem;
  width: auto;
  height: auto;
  object-fit: contain;
}
.proposal-public__logo-fallback {
  font-size: 1.35rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  color: var(--proposal-primary);
}
.proposal-public__agency {
  font-size: 0.7rem;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  font-weight: 600;
  color: var(--proposal-accent);
  margin: 0 0 0.35rem;
}
.proposal-public__title {
  font-family: Georgia, 'Times New Roman', serif;
  font-size: clamp(1.5rem, 4vw, 1.9rem);
  line-height: 1.2;
  margin: 0 0 0.65rem;
  color: var(--proposal-text);
}
.proposal-public__pills {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}
.proposal-public__pill {
  font-size: 0.75rem;
  padding: 0.2rem 0.55rem;
  border-radius: 999px;
  background: color-mix(in srgb, var(--proposal-primary) 10%, var(--proposal-surface));
  color: color-mix(in srgb, var(--proposal-text) 80%, var(--proposal-primary));
  border: 1px solid color-mix(in srgb, var(--proposal-primary) 15%, transparent);
}
.proposal-public__status {
  font-size: 0.7rem;
  font-weight: 600;
  align-self: start;
  padding: 0.35rem 0.65rem;
  border-radius: 999px;
  background: color-mix(in srgb, var(--proposal-accent) 12%, var(--proposal-surface));
  color: var(--proposal-accent);
  border: 1px solid color-mix(in srgb, var(--proposal-accent) 25%, transparent);
  white-space: nowrap;
}
.proposal-public__card {
  margin-bottom: 1.25rem;
  padding: 1.15rem 1.2rem;
  border-radius: 0.85rem;
  border: 1px solid color-mix(in srgb, var(--proposal-text) 10%, transparent);
  background: color-mix(in srgb, var(--proposal-surface) 92%, var(--proposal-primary) 8%);
}
.proposal-public__section-head {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.95rem;
  font-weight: 700;
  margin: 0 0 0.85rem;
  color: var(--proposal-primary);
}
.proposal-public__section-head :deep(.proposal-section-icon) {
  color: var(--proposal-accent);
  padding: 0.35rem;
  border-radius: 0.5rem;
  background: color-mix(in srgb, var(--proposal-primary) 12%, var(--proposal-surface));
  width: 1.65rem;
  height: 1.65rem;
}
.proposal-public__prose {
  font-family: Georgia, 'Times New Roman', serif;
  font-size: 1rem;
  line-height: 1.55;
  color: color-mix(in srgb, var(--proposal-text) 92%, transparent);
}
.proposal-public__table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.9rem;
}
.proposal-public__table thead th {
  font-size: 0.7rem;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: color-mix(in srgb, var(--proposal-text) 55%, transparent);
  border-bottom: 2px solid color-mix(in srgb, var(--proposal-primary) 35%, transparent);
  padding: 0.5rem 0.35rem 0.55rem;
}
.proposal-public__table td {
  border-bottom: 1px solid color-mix(in srgb, var(--proposal-text) 10%, transparent);
  padding: 0.75rem 0.35rem;
  vertical-align: top;
}
.proposal-public__table .num {
  text-align: right;
  white-space: nowrap;
}
.proposal-public__line-name {
  display: flex;
  gap: 0.55rem;
  align-items: flex-start;
}
.proposal-public__line-icon {
  display: flex;
  margin-top: 0.1rem;
  color: var(--proposal-accent);
}
.proposal-public__line-icon :deep(.proposal-section-icon) {
  width: 1rem;
  height: 1rem;
}
.proposal-public__line-desc {
  margin-top: 0.35rem;
  white-space: pre-wrap;
  font-size: 0.82rem;
  line-height: 1.45;
}
.proposal-public__billing-badge {
  display: inline-block;
  margin-top: 0.35rem;
  font-size: 0.68rem;
  font-weight: 600;
  padding: 0.1rem 0.45rem;
  border-radius: 0.35rem;
  background: color-mix(in srgb, var(--proposal-accent) 15%, var(--proposal-surface));
  color: var(--proposal-accent);
}
.proposal-public__total-row td {
  border-bottom: none;
  padding-top: 0.85rem;
  background: color-mix(in srgb, var(--proposal-primary) 10%, var(--proposal-surface));
}
.proposal-public__total-row td:first-child {
  border-radius: 0.5rem 0 0 0.5rem;
}
.proposal-public__total-row td:last-child {
  border-radius: 0 0.5rem 0.5rem 0;
  color: var(--proposal-primary);
}
.proposal-public__notes {
  display: grid;
  gap: 0.85rem;
}
.proposal-public__note-block {
  padding: 0.65rem 0.75rem;
  border-radius: 0.5rem;
  border-left: 3px solid var(--proposal-primary);
  background: color-mix(in srgb, var(--proposal-surface) 96%, var(--proposal-primary));
}
.proposal-public__note-block h3 {
  font-size: 0.72rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  margin: 0 0 0.25rem;
  color: var(--proposal-accent);
}
.proposal-public__note-block p {
  margin: 0;
  font-size: 0.875rem;
  line-height: 1.45;
}
.proposal-public__url {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  margin-bottom: 0.75rem;
}
.proposal-public__inline-icon {
  width: 1rem;
  height: 1rem;
  flex-shrink: 0;
  color: var(--proposal-primary);
}
.proposal-public__input {
  width: 100%;
  margin-top: 0.25rem;
  border: 1px solid color-mix(in srgb, var(--proposal-text) 20%, transparent);
  border-radius: 0.5rem;
  padding: 0.5rem 0.75rem;
}
.proposal-public__btn {
  background: var(--proposal-primary);
  color: white;
  border: none;
  border-radius: 0.5rem;
  padding: 0.55rem 1.1rem;
  font-weight: 600;
  cursor: pointer;
}
.proposal-public__btn--ghost {
  background: transparent;
  color: var(--proposal-text);
  border: 1px solid color-mix(in srgb, var(--proposal-text) 25%, transparent);
}
.proposal-public__banner {
  padding: 1rem 1.15rem;
  border-radius: 0.75rem;
  font-weight: 600;
  text-align: center;
}
.proposal-public__banner--success {
  background: color-mix(in srgb, var(--proposal-primary) 12%, var(--proposal-surface));
  color: var(--proposal-primary);
  border: 1px solid color-mix(in srgb, var(--proposal-primary) 25%, transparent);
}
.proposal-public__banner--muted {
  background: color-mix(in srgb, var(--proposal-text) 6%, var(--proposal-surface));
  color: color-mix(in srgb, var(--proposal-text) 70%, transparent);
}
.proposal-public__footer {
  margin-top: 1.5rem;
  padding-top: 1.25rem;
  border-top: 1px dashed color-mix(in srgb, var(--proposal-primary) 25%, transparent);
  text-align: center;
  font-size: 0.8rem;
  color: color-mix(in srgb, var(--proposal-text) 65%, transparent);
}
.proposal-public__footer-name {
  font-weight: 700;
  color: var(--proposal-primary);
  margin: 0 0 0.25rem;
}
.proposal-public__footer-line {
  margin: 0.1rem 0;
}
.muted {
  font-size: 0.875rem;
  color: color-mix(in srgb, var(--proposal-text) 65%, transparent);
}
.mb-3 { margin-bottom: 0.75rem; }
.mt-3 { margin-top: 0.75rem; }
.text-xs { font-size: 0.75rem; }
.font-medium { font-weight: 600; }
.font-semibold { font-weight: 700; }
.space-y-3 > * + * { margin-top: 0.75rem; }
.flex { display: flex; }
.flex-wrap { flex-wrap: wrap; }
.gap-2 { gap: 0.5rem; }
.whitespace-pre-wrap { white-space: pre-wrap; }
.capitalize { text-transform: capitalize; }
.text-sm { font-size: 0.875rem; }
.text-red-600 { color: #dc2626; }
.block { display: block; }
</style>