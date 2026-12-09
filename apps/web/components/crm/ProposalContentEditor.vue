<template>
  <section class="rounded-xl border border-surface-200 bg-white shadow-sm">
    <div class="flex flex-wrap items-center justify-between gap-3 border-b border-surface-100 px-4 py-3 sm:px-5">
      <div>
        <h2 class="text-lg font-semibold text-surface-900">Edit proposal content</h2>
        <p class="mt-0.5 text-sm text-surface-500">
          {{ liveHint }}
        </p>
      </div>
      <slot name="actions" />
    </div>

    <div class="space-y-8 px-4 py-5 sm:px-5">
      <fieldset class="space-y-3" :disabled="disabled">
        <legend class="text-sm font-semibold uppercase tracking-wide text-surface-500">Basics</legend>
        <div>
          <label class="block text-sm font-medium text-surface-700">Proposal title</label>
          <input v-model="form.title" type="text" class="field-input" />
        </div>
        <div class="grid gap-3 sm:grid-cols-2">
          <div>
            <label class="block text-sm font-medium text-surface-700">Valid until</label>
            <input v-model="form.valid_until" type="date" class="field-input" />
          </div>
          <div>
            <label class="block text-sm font-medium text-surface-700">Currency</label>
            <input v-model="form.currency" type="text" class="field-input" />
          </div>
        </div>
        <div>
          <label class="block text-sm font-medium text-surface-700">Overview</label>
          <textarea v-model="form.intro_html" rows="4" class="field-input font-normal" placeholder="Intro shown in classic layout and supports light HTML." />
        </div>
        <div>
          <label class="block text-sm font-medium text-surface-700">Terms</label>
          <textarea v-model="form.terms_html" rows="3" class="field-input font-normal" placeholder="Payment terms, scope notes, acceptance language." />
        </div>
      </fieldset>

      <fieldset v-if="deck" class="space-y-4" :disabled="disabled">
        <legend class="text-sm font-semibold uppercase tracking-wide text-surface-500">Cover slide</legend>
        <div>
          <label class="block text-sm font-medium text-surface-700">Headline</label>
          <input v-model="deck.cover.headline" type="text" class="field-input" />
        </div>
        <div>
          <label class="block text-sm font-medium text-surface-700">Subhead</label>
          <textarea v-model="deck.cover.subhead" rows="2" class="field-input font-normal" />
        </div>
        <div class="grid gap-3 sm:grid-cols-2">
          <div>
            <label class="block text-sm font-medium text-surface-700">Eyebrow</label>
            <input v-model="deck.cover.eyebrow" type="text" class="field-input" />
          </div>
          <div>
            <label class="block text-sm font-medium text-surface-700">Proposal type (cover label)</label>
            <input v-model="deck.cover.proposal_type" type="text" class="field-input" />
          </div>
        </div>
        <div class="grid gap-3 sm:grid-cols-2">
          <div>
            <label class="block text-sm font-medium text-surface-700">Package label</label>
            <input v-model="deck.cover.package_label" type="text" class="field-input" />
          </div>
          <div>
            <label class="block text-sm font-medium text-surface-700">Package note</label>
            <input v-model="deck.cover.package_note" type="text" class="field-input" />
          </div>
        </div>
      </fieldset>

      <fieldset v-if="deck" class="space-y-4" :disabled="disabled">
        <legend class="text-sm font-semibold uppercase tracking-wide text-surface-500">The opportunity</legend>
        <div>
          <label class="block text-sm font-medium text-surface-700">Intro</label>
          <textarea v-model="deck.opportunity.intro" rows="3" class="field-input font-normal" />
        </div>
        <div v-for="(pillar, i) in deck.opportunity.pillars" :key="i" class="rounded-lg border border-surface-100 bg-surface-50/80 p-3 space-y-2">
          <p class="text-xs font-semibold text-surface-500">Pillar {{ i + 1 }}</p>
          <input v-model="pillar.title" type="text" class="field-input" placeholder="Title" />
          <textarea v-model="pillar.body" rows="2" class="field-input font-normal" placeholder="Body" />
        </div>
      </fieldset>

      <fieldset v-if="deck" class="space-y-4" :disabled="disabled">
        <legend class="text-sm font-semibold uppercase tracking-wide text-surface-500">First 90 days</legend>
        <div>
          <label class="block text-sm font-medium text-surface-700">Section intro</label>
          <textarea v-model="deck.ninety_days.intro" rows="2" class="field-input font-normal" />
        </div>
        <div v-for="(month, i) in deck.ninety_days.months" :key="month.label || i" class="rounded-lg border border-surface-100 bg-surface-50/80 p-3 space-y-2">
          <p class="text-xs font-semibold text-surface-500">{{ month.label }}</p>
          <input v-model="month.title" type="text" class="field-input" placeholder="Month title" />
          <div>
            <label class="block text-xs font-medium text-surface-600">Bullets (one per line)</label>
            <textarea
              :value="bulletsToText(month.bullets)"
              rows="4"
              class="field-input font-normal"
              @input="setMonthBullets(month, ($event.target as HTMLTextAreaElement).value)"
            />
          </div>
        </div>
      </fieldset>

      <fieldset v-if="deck" class="space-y-4" :disabled="disabled">
        <legend class="text-sm font-semibold uppercase tracking-wide text-surface-500">Investment</legend>
        <div>
          <label class="block text-sm font-medium text-surface-700">Section title</label>
          <input v-model="deck.investment.title" type="text" class="field-input" />
        </div>
        <div>
          <label class="block text-sm font-medium text-surface-700">Intro</label>
          <textarea v-model="deck.investment.intro" rows="2" class="field-input font-normal" />
        </div>
        <div>
          <label class="block text-sm font-medium text-surface-700">Package name</label>
          <input v-model="deck.investment.package_name" type="text" class="field-input" />
        </div>
        <div class="grid gap-3 sm:grid-cols-2">
          <div>
            <label class="block text-sm font-medium text-surface-700">Standard rate label</label>
            <input v-model="deck.investment.standard_rate_label" type="text" class="field-input" />
          </div>
          <div>
            <label class="block text-sm font-medium text-surface-700">Standard rate ($)</label>
            <input v-model.number="deck.investment.standard_rate" type="number" min="0" step="1" class="field-input" />
          </div>
          <div>
            <label class="block text-sm font-medium text-surface-700">Your quoted rate label</label>
            <input v-model="deck.investment.preferred_note" type="text" class="field-input" />
          </div>
          <div>
            <label class="block text-sm font-medium text-surface-700">Your quoted rate ($)</label>
            <input v-model.number="deck.investment.preferred_rate" type="number" min="0" step="1" class="field-input" />
          </div>
        </div>
        <div>
          <label class="block text-sm font-medium text-surface-700">Included bonus title</label>
          <input v-model="deck.investment.bonus_title" type="text" class="field-input" />
        </div>
        <div>
          <label class="block text-sm font-medium text-surface-700">Bonus description</label>
          <textarea v-model="deck.investment.bonus_body" rows="2" class="field-input font-normal" />
        </div>
        <div>
          <label class="block text-sm font-medium text-surface-700">Next steps</label>
          <textarea v-model="deck.investment.next_steps" rows="2" class="field-input font-normal" />
        </div>
        <div>
          <label class="block text-sm font-medium text-surface-700">Footnote</label>
          <textarea v-model="deck.investment.footnote" rows="2" class="field-input font-normal" />
        </div>
      </fieldset>

      <fieldset class="space-y-3" :disabled="disabled">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <legend class="text-sm font-semibold uppercase tracking-wide text-surface-500">Line items &amp; pricing</legend>
          <button type="button" class="text-sm font-medium text-primary-600 hover:underline" @click="addLineItem">+ Add line</button>
        </div>
        <p v-if="!items.length" class="text-sm text-surface-500">No line items — add at least one for the investment table.</p>
        <div
          v-for="(row, idx) in items"
          :key="idx"
          class="rounded-lg border border-surface-200 p-3 space-y-2"
        >
          <div class="flex justify-between gap-2">
            <p class="text-xs font-semibold text-surface-500">Line {{ idx + 1 }}</p>
            <button type="button" class="text-xs text-red-600 hover:underline" @click="removeLineItem(idx)">Remove</button>
          </div>
          <input v-model="row.name" type="text" class="field-input" placeholder="Name" />
          <textarea v-model="row.description" rows="2" class="field-input font-normal" placeholder="Description / scope" />
          <div class="grid gap-2 sm:grid-cols-2">
            <div>
              <label class="block text-xs font-medium text-surface-600">Price</label>
              <input v-model.number="row.unit_price" type="number" min="0" step="0.01" class="field-input" />
            </div>
            <div>
              <label class="block text-xs font-medium text-surface-600">Billing</label>
              <select v-model="row.billing_interval" class="field-input">
                <option value="one_time">One-time</option>
                <option value="month">Monthly</option>
                <option value="year">Yearly</option>
                <option value="custom">Custom</option>
              </select>
            </div>
          </div>
        </div>
      </fieldset>
    </div>
  </section>
</template>

<script setup lang="ts">
import type { ProposalDeckPresentation } from '~/lib/proposalDeck'

export type ProposalContentForm = {
  title: string
  intro_html: string
  terms_html: string
  currency: string
  valid_until: string
}

export type ProposalLineItemRow = {
  name: string
  description: string
  qty: number
  unit_price: number
  billing_interval: 'one_time' | 'month' | 'year' | 'custom'
  source?: 'manual' | 'woo' | 'package'
  product?: string | null
  external_product_id?: string | null
  sku?: string | null
  metadata_json?: Record<string, unknown> | null
}

const props = withDefaults(
  defineProps<{
    form: ProposalContentForm
    deck: ProposalDeckPresentation | null
    items: ProposalLineItemRow[]
    disabled?: boolean
    proposalStatus?: string
  }>(),
  { disabled: false, proposalStatus: 'draft' },
)

const liveHint = computed(() => {
  if (props.proposalStatus === 'draft') {
    return 'Changes save to this draft. Scroll down to preview the branded deck.'
  }
  if (props.proposalStatus === 'sent' || props.proposalStatus === 'viewed') {
    return 'Saved changes update the live client link immediately.'
  }
  return 'This proposal can no longer be edited.'
})

function bulletsToText(bullets: string[] | undefined) {
  return (bullets || []).join('\n')
}

function setMonthBullets(month: { bullets: string[] }, text: string) {
  month.bullets = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
}

function addLineItem() {
  props.items.push({
    name: '',
    description: '',
    qty: 1,
    unit_price: 0,
    billing_interval: 'one_time',
    source: 'manual',
  })
}

function removeLineItem(idx: number) {
  props.items.splice(idx, 1)
}
</script>

<style scoped>
.field-input {
  @apply mt-1 w-full rounded-lg border border-surface-300 bg-white px-3 py-2 text-sm text-surface-900 shadow-sm;
}
fieldset:disabled .field-input {
  @apply cursor-not-allowed opacity-60;
}
</style>