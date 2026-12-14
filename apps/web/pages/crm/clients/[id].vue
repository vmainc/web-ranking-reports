<template>
  <div class="mx-auto w-full max-w-7xl px-4 py-4 sm:px-6 sm:py-8">
    <div v-if="pending" class="py-12 text-center text-surface-500">Loading…</div>
    <template v-else-if="client">
      <div class="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 class="text-2xl font-semibold text-surface-900">{{ fullName(client) }}</h1>
          <p v-if="client.company" class="mt-1 text-surface-600">{{ client.company }}</p>
          <p class="mt-1 text-sm text-surface-500">{{ client.email || client.cell_phone || client.business_phone || client.phone || '—' }}</p>
        </div>
        <div class="flex items-center gap-3">
          <button
            type="button"
            class="rounded-lg border border-surface-300 px-3 py-1.5 text-sm font-medium text-surface-700 hover:bg-surface-50"
            @click="openEditModal"
          >
            Edit customer
          </button>
          <button
            type="button"
            class="rounded-lg border border-red-200 px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-50"
            :disabled="deletePending"
            @click="confirmDelete"
          >
            {{ deletePending ? 'Deleting…' : 'Delete' }}
          </button>
          <NuxtLink to="/crm/clients" class="text-sm font-medium text-surface-600 hover:text-primary-600">← Contacts</NuxtLink>
        </div>
      </div>

      <div class="mb-6 rounded-xl border border-surface-200 bg-white p-5 shadow-sm">
        <div class="grid gap-4 sm:grid-cols-2">
          <div>
            <p class="text-xs font-medium uppercase text-surface-500">Status</p>
            <span class="inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium" :class="statusClass(client.status)">{{ statusLabel(client.status) }}</span>
          </div>
          <div v-if="client.marketingUnsubscribed" class="sm:col-span-2">
            <p class="text-xs font-medium uppercase text-surface-500">Marketing email</p>
            <div class="mt-1 flex flex-wrap items-center gap-2">
              <span class="inline-flex rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-900">
                Unsubscribed from campaigns
              </span>
              <button
                type="button"
                class="text-xs font-medium text-primary-600 hover:text-primary-700"
                :disabled="marketingResubscribePending"
                @click="allowMarketingAgain"
              >
                {{ marketingResubscribePending ? 'Saving…' : 'Allow campaign emails again' }}
              </button>
            </div>
            <p v-if="marketingResubscribeMessage" class="mt-1 text-xs text-surface-600">{{ marketingResubscribeMessage }}</p>
          </div>
          <div v-if="client.website" class="sm:col-span-2">
            <p class="text-xs font-medium uppercase text-surface-500">Website</p>
            <a
              :href="crmWebsiteHref(client.website)"
              target="_blank"
              rel="noopener noreferrer"
              class="text-sm font-medium text-primary-600 hover:underline"
            >
              {{ crmWebsiteLabel(client.website) }}
            </a>
          </div>
          <div v-if="client.status === 'client'" class="sm:col-span-2">
            <p class="text-xs font-medium uppercase text-surface-500">Connected site</p>
            <p v-if="client.expand?.site" class="text-sm font-medium text-surface-900">
              <NuxtLink :to="`/sites/${client.site}`" class="text-primary-600 hover:underline">{{ (client.expand.site as { name?: string }).name || (client.expand.site as { domain?: string }).domain || client.site }}</NuxtLink>
              <span
                v-if="(client.expand.site as { lifecycle?: string }).lifecycle === 'prospect'"
                class="ml-2 inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800"
              >Prospect</span>
            </p>
            <p v-else-if="client.site" class="text-sm text-surface-600">{{ client.site }}</p>
            <p v-else class="text-sm text-surface-500">None</p>
            <div class="mt-1 flex flex-wrap gap-3">
              <button type="button" class="text-xs font-medium text-primary-600 hover:text-primary-700" @click="openEditModal">Change</button>
              <button
                v-if="!client.site"
                type="button"
                class="text-xs font-medium text-primary-600 hover:text-primary-700"
                :disabled="prospectPending"
                @click="attachProspectSite"
              >
                {{ prospectPending ? 'Creating…' : 'Attach prospect site' }}
              </button>
              <button
                v-else-if="(client.expand?.site as { lifecycle?: string } | undefined)?.lifecycle === 'prospect'"
                type="button"
                class="text-xs font-medium text-emerald-700 hover:text-emerald-800"
                :disabled="promotePending"
                @click="promoteProspectSite"
              >
                {{ promotePending ? 'Promoting…' : 'Promote to active' }}
              </button>
            </div>
            <p v-if="prospectError" class="mt-1 text-xs text-red-600">{{ prospectError }}</p>
          </div>
          <div v-if="client.source" class="sm:col-span-2">
            <p class="text-xs font-medium uppercase text-surface-500">Source</p>
            <p class="text-sm text-surface-700">{{ client.source }}</p>
          </div>
          <div v-if="client.next_step" class="sm:col-span-2">
            <p class="text-xs font-medium uppercase text-surface-500">Next step</p>
            <p class="text-sm text-surface-700">{{ client.next_step }}</p>
          </div>
          <div>
            <p class="text-xs font-medium uppercase text-surface-500">Business phone</p>
            <p class="text-sm text-surface-700">{{ client.business_phone || client.phone || '—' }}</p>
          </div>
          <div>
            <p class="text-xs font-medium uppercase text-surface-500">Cell phone</p>
            <p class="text-sm text-surface-700">{{ client.cell_phone || '—' }}</p>
          </div>
          <div v-if="hasMailingAddress" class="sm:col-span-2">
            <p class="text-xs font-medium uppercase text-surface-500">Mailing address</p>
            <p class="mt-1 whitespace-pre-line text-sm text-surface-700">{{ mailingAddressText }}</p>
          </div>
          <div>
            <p class="text-xs font-medium uppercase text-surface-500">Last activity</p>
            <p class="text-sm text-surface-700">{{ client.last_activity_at ? formatDate(client.last_activity_at) : '—' }}</p>
          </div>
          <div v-if="latestSentProposal" class="sm:col-span-2">
            <p class="text-xs font-medium uppercase text-surface-500">Latest proposal sent</p>
            <p class="mt-1 text-sm font-medium text-surface-900">{{ latestSentProposal.title }}</p>
            <p class="text-xs text-surface-500">
              Sent {{ latestSentProposal.sent_at ? formatDate(latestSentProposal.sent_at) : '—' }}
              · <span class="capitalize">{{ latestSentProposal.status }}</span>
            </p>
            <div v-if="publicProposalUrl(latestSentProposal)" class="mt-2 flex flex-wrap items-center gap-2">
              <a
                :href="publicProposalUrl(latestSentProposal)"
                target="_blank"
                rel="noopener"
                class="break-all text-sm font-medium text-primary-600 hover:underline"
              >{{ publicProposalUrl(latestSentProposal) }}</a>
              <button
                type="button"
                class="rounded-md border border-surface-300 px-2 py-1 text-xs font-medium hover:bg-surface-50"
                @click="copyProposalUrl(latestSentProposal)"
              >
                {{ proposalLinkCopied === latestSentProposal.id ? 'Copied' : 'Copy link' }}
              </button>
            </div>
          </div>
          <div v-if="tags.length" class="sm:col-span-2">
            <p class="text-xs font-medium uppercase text-surface-500">Tags</p>
            <div class="mt-1 flex flex-wrap gap-1">
              <span
                v-for="t in tags"
                :key="t"
                class="rounded px-2 py-0.5 text-xs font-medium"
                :class="t === CRM_TAG_PREVIOUS_CLIENT ? 'bg-violet-100 text-violet-800' : 'bg-surface-100 text-surface-700'"
              >{{ t }}</span>
            </div>
          </div>
        </div>
        <div v-if="client.notes" class="mt-4 border-t border-surface-200 pt-4">
          <p class="text-xs font-medium uppercase text-surface-500">Notes</p>
          <p class="mt-1 whitespace-pre-wrap text-sm text-surface-700">{{ client.notes }}</p>
        </div>
      </div>

      <nav class="mb-4 flex gap-1 border-b border-surface-200">
        <button
          type="button"
          class="border-b-2 px-4 py-3 text-sm font-medium transition"
          :class="tab === 'timeline' ? 'border-primary-600 text-primary-600' : 'border-transparent text-surface-600 hover:text-surface-900'"
          @click="tab = 'timeline'"
        >
          Timeline
        </button>
        <button
          type="button"
          class="border-b-2 px-4 py-3 text-sm font-medium transition"
          :class="tab === 'tasks' ? 'border-primary-600 text-primary-600' : 'border-transparent text-surface-600 hover:text-surface-900'"
          @click="tab = 'tasks'"
        >
          Tasks
        </button>
        <button
          type="button"
          class="border-b-2 px-4 py-3 text-sm font-medium transition"
          :class="tab === 'deals' ? 'border-primary-600 text-primary-600' : 'border-transparent text-surface-600 hover:text-surface-900'"
          @click="tab = 'deals'"
        >
          Deals
        </button>
        <button
          type="button"
          class="border-b-2 px-4 py-3 text-sm font-medium transition"
          :class="tab === 'proposals' ? 'border-primary-600 text-primary-600' : 'border-transparent text-surface-600 hover:text-surface-900'"
          @click="tab = 'proposals'"
        >
          Proposals
        </button>
        <button
          type="button"
          class="border-b-2 px-4 py-3 text-sm font-medium transition"
          :class="tab === 'outsourcing' ? 'border-primary-600 text-primary-600' : 'border-transparent text-surface-600 hover:text-surface-900'"
          @click="tab = 'outsourcing'"
        >
          Outsourcing
        </button>
        <button
          type="button"
          class="border-b-2 px-4 py-3 text-sm font-medium transition"
          :class="tab === 'intake' ? 'border-primary-600 text-primary-600' : 'border-transparent text-surface-600 hover:text-surface-900'"
          @click="tab = 'intake'"
        >
          Intake
        </button>
      </nav>

      <section v-show="tab === 'timeline'" class="space-y-4">
        <div class="flex justify-end">
          <button type="button" class="rounded-lg bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-500" @click="openLogActivity">Log activity</button>
        </div>
        <div v-if="contactPending" class="py-8 text-center text-sm text-surface-500">Loading…</div>
        <ul v-else-if="!contactPoints.length" class="rounded-xl border border-surface-200 bg-white py-8 text-center text-sm text-surface-500">No activity yet.</ul>
        <ul v-else class="space-y-2">
          <li v-for="a in contactPoints" :key="a.id" class="rounded-lg border border-surface-200 bg-white p-4">
            <div class="flex items-center justify-between gap-2">
              <span
                class="rounded px-2 py-0.5 text-xs font-medium"
                :class="contactKindClass(a.kind)"
              >{{ crmContactKindLabel(a.kind) }}</span>
              <div class="flex items-center gap-3">
                <span class="text-sm text-surface-500">{{ formatDate(a.happened_at) }}</span>
                <button type="button" class="text-sm text-primary-600 hover:underline" @click="openEditActivity(a)">Edit</button>
              </div>
            </div>
            <div v-if="a.summary" class="mt-2 space-y-1 text-sm text-surface-700">
              <template v-for="(line, idx) in contactSummaryLines(a.summary)" :key="idx">
                <a
                  v-if="isHttpUrl(line)"
                  :href="line"
                  target="_blank"
                  rel="noopener"
                  class="block break-all font-medium text-primary-600 hover:underline"
                >{{ line }}</a>
                <span v-else class="block">{{ line }}</span>
              </template>
            </div>
          </li>
        </ul>
      </section>

      <section v-show="tab === 'tasks'" class="space-y-4">
        <div class="flex justify-end">
          <button type="button" class="rounded-lg bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-500" @click="openTaskModal()">Add task</button>
        </div>
        <div v-if="tasksPending" class="py-8 text-center text-sm text-surface-500">Loading…</div>
        <ul v-else-if="!tasks.length" class="rounded-xl border border-surface-200 bg-white py-8 text-center text-sm text-surface-500">No tasks.</ul>
        <ul v-else class="space-y-2">
          <li v-for="t in tasks" :key="t.id" class="flex items-center justify-between rounded-lg border border-surface-200 bg-white p-4">
            <div>
              <p class="font-medium text-surface-900">{{ t.title }}</p>
              <p class="text-sm text-surface-500">Due {{ formatDate(t.due_at) }} · {{ t.priority }} · {{ t.status }}</p>
            </div>
            <button type="button" class="text-sm text-primary-600 hover:underline" @click="toggleTaskStatus(t)">{{ t.status === 'open' ? 'Mark done' : 'Reopen' }}</button>
          </li>
        </ul>
      </section>

      <section v-show="tab === 'deals'" class="space-y-4">
        <div class="flex justify-end">
          <button type="button" class="rounded-lg bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-500" @click="showDealModal = true">Add deal</button>
        </div>
        <div v-if="salesPending" class="py-8 text-center text-sm text-surface-500">Loading…</div>
        <ul v-else-if="!sales.length" class="rounded-xl border border-surface-200 bg-white py-8 text-center text-sm text-surface-500">No deals.</ul>
        <ul v-else class="space-y-2">
          <li v-for="s in sales" :key="s.id" class="flex items-center justify-between rounded-lg border border-surface-200 bg-white p-4">
            <div>
              <p class="font-medium text-surface-900">{{ s.title }}</p>
              <p class="text-sm text-surface-500">{{ formatCurrency(s.amount ?? 0) }} · {{ s.status }}</p>
            </div>
            <select
              :value="s.status"
              class="rounded border border-surface-300 text-sm"
              @change="updateDealStatus(s.id, (s as { status: string })?.status, ($event.target as HTMLSelectElement).value)"
            >
              <option value="open">Open</option>
              <option value="won">Won</option>
              <option value="lost">Lost</option>
            </select>
          </li>
        </ul>
      </section>

      <section v-show="tab === 'proposals'" class="space-y-4">
        <div class="flex justify-end gap-2">
          <NuxtLink
            :to="`/crm/proposals?client=${clientId}`"
            class="rounded-lg border border-surface-300 px-4 py-2 text-sm font-medium text-surface-700 hover:bg-surface-50"
          >
            Open hub
          </NuxtLink>
          <button
            type="button"
            class="rounded-lg bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-500"
            :disabled="proposalCreatePending"
            @click="createProposalForClient"
          >
            {{ proposalCreatePending ? 'Creating…' : 'New proposal' }}
          </button>
        </div>
        <div v-if="proposalsPending" class="py-8 text-center text-sm text-surface-500">Loading…</div>
        <ul v-else-if="!proposals.length" class="rounded-xl border border-surface-200 bg-white py-8 text-center text-sm text-surface-500">No proposals.</ul>
        <ul v-else class="space-y-2">
          <li v-for="p in proposals" :key="p.id" class="flex items-center justify-between gap-3 rounded-lg border border-surface-200 bg-white p-4">
            <div class="min-w-0 flex-1">
              <NuxtLink :to="`/crm/proposals/${p.id}`" class="font-medium text-primary-600 hover:underline">{{ p.title }}</NuxtLink>
              <p class="text-sm text-surface-500">
                v{{ p.version }} · {{ formatCurrency(p.total ?? 0) }} ·
                <span class="capitalize">{{ p.status }}</span>
                <span v-if="p.sent_at"> · Sent {{ formatDate(p.sent_at) }}</span>
              </p>
              <div v-if="publicProposalUrl(p)" class="mt-2 flex flex-wrap items-center gap-2">
                <a
                  :href="publicProposalUrl(p)"
                  target="_blank"
                  rel="noopener"
                  class="break-all text-xs font-medium text-primary-600 hover:underline"
                >Client link</a>
                <button
                  type="button"
                  class="rounded border border-surface-300 px-2 py-0.5 text-xs font-medium hover:bg-surface-50"
                  @click="copyProposalUrl(p)"
                >
                  {{ proposalLinkCopied === p.id ? 'Copied' : 'Copy link' }}
                </button>
              </div>
            </div>
            <button
              v-if="canDeleteProposal(p.status)"
              type="button"
              class="shrink-0 rounded-md border border-red-200 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-60"
              :disabled="deletingProposalId === p.id"
              @click="deleteClientProposal(p.id, p.title, p.status)"
            >
              {{ deletingProposalId === p.id ? 'Deleting…' : 'Delete' }}
            </button>
          </li>
        </ul>
        <p v-if="proposalCreateError" class="text-sm text-red-600">{{ proposalCreateError }}</p>
      </section>

      <section v-show="tab === 'outsourcing'" class="space-y-4">
        <div class="flex justify-end">
          <button type="button" class="rounded-lg bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-500" @click="openOutsourcingModal">Add order</button>
        </div>
        <div v-if="outsourcingPending" class="py-8 text-center text-sm text-surface-500">Loading…</div>
        <div v-else-if="!outsourcingList.length" class="rounded-xl border border-surface-200 bg-white py-8 text-center text-sm text-surface-500">
          No outsourcing orders yet. Add Fiverr (or other) orders to track spend per customer.
        </div>
        <div v-else class="overflow-hidden rounded-xl border border-surface-200 bg-white">
          <div class="overflow-x-auto">
            <table class="min-w-full divide-y divide-surface-200 text-left text-sm">
              <thead class="bg-surface-50">
                <tr>
                  <th class="px-4 py-3 font-medium text-surface-700">Date</th>
                  <th class="px-4 py-3 font-medium text-surface-700">Service</th>
                  <th class="px-4 py-3 font-medium text-surface-700">Order</th>
                  <th class="px-4 py-3 font-medium text-surface-700">Invoice</th>
                  <th class="px-4 py-3 font-medium text-surface-700">Currency</th>
                  <th class="px-4 py-3 font-medium text-surface-700 text-right">Total</th>
                  <th class="w-10 px-4 py-3"></th>
                </tr>
              </thead>
              <tbody class="divide-y divide-surface-200">
                <tr v-for="o in outsourcingList" :key="o.id" class="hover:bg-surface-50/50">
                  <td class="px-4 py-3 text-surface-700">{{ formatOutsourcingDate(o.order_date) }}</td>
                  <td class="px-4 py-3 font-medium text-surface-900">{{ o.service }}</td>
                  <td class="px-4 py-3">
                    <a
                      v-if="o.order_id"
                      :href="fiverrOrderUrl(o.order_id)"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="text-primary-600 hover:underline"
                    >
                      {{ o.order_id }}
                    </a>
                    <span v-else class="text-surface-500">—</span>
                  </td>
                  <td class="px-4 py-3 text-surface-600">{{ o.invoice_id || '—' }}</td>
                  <td class="px-4 py-3 text-surface-600">{{ o.currency || 'USD' }}</td>
                  <td class="px-4 py-3 text-right font-medium text-surface-900">{{ formatOutsourcingCurrency(o.total, o.currency) }}</td>
                  <td class="px-4 py-3">
                    <button
                      type="button"
                      class="text-surface-400 hover:text-red-600"
                      title="Delete"
                      @click="deleteOutsourcingOrder(o)"
                    >
                      <span class="sr-only">Delete</span>
                      <svg class="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p v-if="outsourcingList.length" class="border-t border-surface-200 px-4 py-2 text-xs text-surface-500">
            Showing {{ outsourcingList.length }} order(s). Fiverr order links open in a new tab.
          </p>
        </div>
      </section>

      <section v-show="tab === 'intake'" class="space-y-4">
        <div class="rounded-xl border border-surface-200 bg-white p-5 shadow-sm">
          <div class="mb-5 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 class="text-lg font-semibold text-surface-900">Digital snapshot</h2>
              <p class="mt-1 max-w-2xl text-sm text-surface-600">
                10–15 minute first-meeting benchmark: homepage, visibility, ads, analytics, and mobile/speed notes, plus a short outreach angle.
              </p>
            </div>
            <p v-if="intakeRecord?.updated" class="text-xs text-surface-500">
              Last saved {{ formatDate(intakeRecord.updated) }}
            </p>
          </div>

          <div v-if="intakePending" class="py-8 text-center text-sm text-surface-500">Loading…</div>
          <form v-else class="space-y-5" @submit.prevent="saveIntake">
            <div class="grid gap-4 sm:grid-cols-2">
              <div>
                <label class="block text-sm font-medium text-surface-700">Snapshot date</label>
                <input v-model="intakeForm.snapshot_at" type="date" class="mt-1 w-full rounded-lg border border-surface-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label class="block text-sm font-medium text-surface-700">Website reviewed</label>
                <input
                  v-model="intakeForm.website_url"
                  type="url"
                  placeholder="https://example.com"
                  class="mt-1 w-full rounded-lg border border-surface-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label class="block text-sm font-medium text-surface-700">Homepage / conversion path</label>
              <p class="mt-0.5 text-xs text-surface-500">Can they request a consultation easily?</p>
              <textarea
                v-model="intakeForm.homepage_notes"
                rows="3"
                class="mt-1 w-full rounded-lg border border-surface-300 px-3 py-2 text-sm"
                placeholder="CTA visibility, form friction, phone/click-to-call, booking path…"
              ></textarea>
            </div>

            <div>
              <label class="block text-sm font-medium text-surface-700">Local / organic visibility</label>
              <p class="mt-0.5 text-xs text-surface-500">Quick checks for a few core queries</p>
              <textarea
                v-model="intakeForm.local_visibility_notes"
                rows="3"
                class="mt-1 w-full rounded-lg border border-surface-300 px-3 py-2 text-sm"
                placeholder="Map pack / organic positions for brand + 2–3 service+city queries…"
              ></textarea>
            </div>

            <div>
              <label class="block text-sm font-medium text-surface-700">Ads presence</label>
              <p class="mt-0.5 text-xs text-surface-500">If obvious across Search / Maps / social</p>
              <textarea
                v-model="intakeForm.ads_presence_notes"
                rows="2"
                class="mt-1 w-full rounded-lg border border-surface-300 px-3 py-2 text-sm"
                placeholder="Google Ads, competitors bidding on brand, Facebook/Meta, etc."
              ></textarea>
            </div>

            <div>
              <label class="block text-sm font-medium text-surface-700">Analytics clues</label>
              <p class="mt-0.5 text-xs text-surface-500">Pixel, GTM, Search Console public signals</p>
              <textarea
                v-model="intakeForm.analytics_notes"
                rows="2"
                class="mt-1 w-full rounded-lg border border-surface-300 px-3 py-2 text-sm"
                placeholder="GTM/GA4 markers, Meta pixel, Bing UET, GSC ownership clues…"
              ></textarea>
            </div>

            <div>
              <label class="block text-sm font-medium text-surface-700">Mobile experience &amp; speed</label>
              <p class="mt-0.5 text-xs text-surface-500">Eyeball on phone / PageSpeed if needed</p>
              <textarea
                v-model="intakeForm.mobile_speed_notes"
                rows="2"
                class="mt-1 w-full rounded-lg border border-surface-300 px-3 py-2 text-sm"
                placeholder="Layout bugs, tap targets, LCP/CLS impressions, PageSpeed score…"
              ></textarea>
            </div>

            <div>
              <label class="block text-sm font-medium text-surface-700">Internal note</label>
              <p class="mt-0.5 text-xs text-surface-500">Top 2–3 observations + recommended outreach angle</p>
              <textarea
                v-model="intakeForm.internal_note"
                rows="4"
                class="mt-1 w-full rounded-lg border border-surface-300 px-3 py-2 text-sm"
                placeholder="Observations and recommended outreach angle…"
              ></textarea>
            </div>

            <div class="flex items-center justify-end gap-3 border-t border-surface-200 pt-4">
              <p v-if="intakeSaveError" class="mr-auto text-sm text-red-600">{{ intakeSaveError }}</p>
              <p v-else-if="intakeSavedFlash" class="mr-auto text-sm text-emerald-600">Saved.</p>
              <button
                type="submit"
                class="rounded-lg bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-500 disabled:opacity-60"
                :disabled="intakeSaving"
              >
                {{ intakeSaving ? 'Saving…' : 'Save snapshot' }}
              </button>
            </div>
          </form>
        </div>
      </section>

      <CrmModal v-model="showActivityModal" :title="editingActivityId ? 'Edit activity' : 'Log activity'">
        <form id="activity-form" class="space-y-3" @submit.prevent="saveActivity">
          <div>
            <label class="block text-sm font-medium text-surface-700">Type</label>
            <p v-if="activityKindLocked" class="mt-1 text-sm text-surface-700">{{ crmContactKindLabel(activityForm.kind) }}</p>
            <select
              v-else
              v-model="activityForm.kind"
              class="mt-1 w-full rounded-lg border border-surface-300 px-3 py-2 text-sm"
            >
              <option value="call">Call</option>
              <option value="email">Email</option>
              <option value="meeting">Meeting</option>
              <option value="note">Note</option>
            </select>
          </div>
          <div>
            <label class="block text-sm font-medium text-surface-700">Date *</label>
            <input v-model="activityForm.happened_at" type="datetime-local" required class="mt-1 w-full rounded-lg border border-surface-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label class="block text-sm font-medium text-surface-700">{{ activityForm.kind === 'note' || activityKindLocked ? 'Note' : 'Summary' }}</label>
            <textarea v-model="activityForm.summary" rows="3" class="mt-1 w-full rounded-lg border border-surface-300 px-3 py-2 text-sm"></textarea>
          </div>
        </form>
        <template #footer>
          <div class="flex justify-end gap-2">
            <button type="button" class="rounded-lg border border-surface-300 px-4 py-2 text-sm font-medium hover:bg-surface-50" @click="closeActivityModal">Cancel</button>
            <button type="submit" form="activity-form" class="rounded-lg bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-500" :disabled="activitySaving">
              {{ activitySaving ? 'Saving…' : 'Save' }}
            </button>
          </div>
        </template>
      </CrmModal>

      <CrmModal v-model="showDealModal" title="Add deal">
        <form id="deal-form" class="space-y-3" @submit.prevent="saveDeal">
          <div>
            <label class="block text-sm font-medium text-surface-700">Title *</label>
            <input v-model="dealForm.title" type="text" required class="mt-1 w-full rounded-lg border border-surface-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label class="block text-sm font-medium text-surface-700">Amount</label>
            <input v-model.number="dealForm.amount" type="number" step="0.01" class="mt-1 w-full rounded-lg border border-surface-300 px-3 py-2 text-sm" />
          </div>
        </form>
        <template #footer>
          <div class="flex justify-end gap-2">
            <button type="button" class="rounded-lg border border-surface-300 px-4 py-2 text-sm font-medium hover:bg-surface-50" @click="showDealModal = false">Cancel</button>
            <button type="submit" form="deal-form" class="rounded-lg bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-500">Save</button>
          </div>
        </template>
      </CrmModal>

      <CrmModal v-model="showTaskModal" title="Add task">
        <form id="task-form" class="space-y-3" @submit.prevent="saveTask">
          <div>
            <label class="block text-sm font-medium text-surface-700">Title *</label>
            <input v-model="taskForm.title" type="text" required class="mt-1 w-full rounded-lg border border-surface-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label class="block text-sm font-medium text-surface-700">Due date *</label>
            <input v-model="taskForm.due_at" type="date" required class="mt-1 w-full rounded-lg border border-surface-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label class="block text-sm font-medium text-surface-700">Priority</label>
            <select v-model="taskForm.priority" class="mt-1 w-full rounded-lg border border-surface-300 px-3 py-2 text-sm">
              <option value="low">Low</option>
              <option value="med">Medium</option>
              <option value="high">High</option>
            </select>
          </div>
        </form>
        <template #footer>
          <div class="flex justify-end gap-2">
            <button type="button" class="rounded-lg border border-surface-300 px-4 py-2 text-sm font-medium hover:bg-surface-50" @click="showTaskModal = false">Cancel</button>
            <button type="submit" form="task-form" class="rounded-lg bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-500">Save</button>
          </div>
        </template>
      </CrmModal>

      <CrmModal v-model="showOutsourcingModal" title="Add outsourcing order">
        <form id="outsourcing-form" class="space-y-3" @submit.prevent="saveOutsourcing">
          <p class="text-sm text-surface-600">Record a Fiverr or other outsourced order for this customer.</p>
          <div>
            <label class="block text-sm font-medium text-surface-700">Date *</label>
            <input v-model="outsourcingForm.order_date" type="date" required class="mt-1 w-full rounded-lg border border-surface-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label class="block text-sm font-medium text-surface-700">Service *</label>
            <input v-model="outsourcingForm.service" type="text" required placeholder="e.g. Search Engine Optimization (SEO)" class="mt-1 w-full rounded-lg border border-surface-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label class="block text-sm font-medium text-surface-700">Order ID</label>
            <input v-model="outsourcingForm.order_id" type="text" placeholder="e.g. FO16E36D1D81" class="mt-1 w-full rounded-lg border border-surface-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label class="block text-sm font-medium text-surface-700">Invoice ID</label>
            <input v-model="outsourcingForm.invoice_id" type="text" placeholder="e.g. FI17584227794" class="mt-1 w-full rounded-lg border border-surface-300 px-3 py-2 text-sm" />
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-sm font-medium text-surface-700">Currency</label>
              <select v-model="outsourcingForm.currency" class="mt-1 w-full rounded-lg border border-surface-300 px-3 py-2 text-sm">
                <option value="USD">USD</option>
                <option value="EUR">EUR</option>
                <option value="GBP">GBP</option>
              </select>
            </div>
            <div>
              <label class="block text-sm font-medium text-surface-700">Total *</label>
              <input v-model.number="outsourcingForm.total" type="number" step="0.01" min="0" required class="mt-1 w-full rounded-lg border border-surface-300 px-3 py-2 text-sm" />
            </div>
          </div>
          <div>
            <label class="block text-sm font-medium text-surface-700">Notes</label>
            <textarea v-model="outsourcingForm.notes" rows="2" class="mt-1 w-full rounded-lg border border-surface-300 px-3 py-2 text-sm" placeholder="Optional"></textarea>
          </div>
        </form>
        <template #footer>
          <div class="flex justify-end gap-2">
            <button type="button" class="rounded-lg border border-surface-300 px-4 py-2 text-sm font-medium hover:bg-surface-50" @click="showOutsourcingModal = false">Cancel</button>
            <button type="submit" form="outsourcing-form" class="rounded-lg bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-500">Save</button>
          </div>
        </template>
      </CrmModal>

      <CrmModal v-model="showEditModal" title="Edit customer">
        <form id="edit-client-form" class="space-y-3" @submit.prevent="saveEditClient">
          <div class="grid gap-3 sm:grid-cols-3">
            <div>
              <label class="block text-sm font-medium text-surface-700">Prefix</label>
              <select v-model="editForm.name_prefix" class="mt-1 w-full rounded-lg border border-surface-300 px-3 py-2 text-sm">
                <option value="">None</option>
                <option value="Mr.">Mr.</option>
                <option value="Ms.">Ms.</option>
                <option value="Mrs.">Mrs.</option>
                <option value="Dr.">Dr.</option>
                <option value="Prof.">Prof.</option>
              </select>
            </div>
            <div>
              <label class="block text-sm font-medium text-surface-700">First name *</label>
              <input v-model="editForm.first_name" type="text" required class="mt-1 w-full rounded-lg border border-surface-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label class="block text-sm font-medium text-surface-700">Last name *</label>
              <input v-model="editForm.last_name" type="text" required class="mt-1 w-full rounded-lg border border-surface-300 px-3 py-2 text-sm" />
            </div>
          </div>
          <div>
            <label class="block text-sm font-medium text-surface-700">Email</label>
            <input v-model="editForm.email" type="email" class="mt-1 w-full rounded-lg border border-surface-300 px-3 py-2 text-sm" />
          </div>
          <div class="grid gap-3 sm:grid-cols-2">
            <div>
              <label class="block text-sm font-medium text-surface-700">Business phone</label>
              <input v-model="editForm.business_phone" type="text" class="mt-1 w-full rounded-lg border border-surface-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label class="block text-sm font-medium text-surface-700">Cell phone</label>
              <input v-model="editForm.cell_phone" type="text" class="mt-1 w-full rounded-lg border border-surface-300 px-3 py-2 text-sm" />
            </div>
          </div>
          <div>
            <label class="block text-sm font-medium text-surface-700">Company</label>
            <input v-model="editForm.company" type="text" class="mt-1 w-full rounded-lg border border-surface-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label class="block text-sm font-medium text-surface-700">Website</label>
            <input
              v-model="editForm.website"
              type="text"
              class="mt-1 w-full rounded-lg border border-surface-300 px-3 py-2 text-sm"
              placeholder="example.com"
            />
            <p class="mt-0.5 text-xs text-surface-500">Public site URL or domain (for leads and audits).</p>
          </div>
          <div class="pt-2">
            <p class="text-xs font-medium uppercase tracking-wide text-surface-500">Mailing address</p>
            <div class="mt-2 grid gap-3 sm:grid-cols-2">
              <div class="sm:col-span-2">
                <label class="block text-sm font-medium text-surface-700">Address line 1</label>
                <input
                  v-model="editForm.mailing_address_line1"
                  type="text"
                  class="mt-1 w-full rounded-lg border border-surface-300 px-3 py-2 text-sm"
                />
              </div>
              <div class="sm:col-span-2">
                <label class="block text-sm font-medium text-surface-700">Address line 2</label>
                <input
                  v-model="editForm.mailing_address_line2"
                  type="text"
                  class="mt-1 w-full rounded-lg border border-surface-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label class="block text-sm font-medium text-surface-700">City</label>
                <input v-model="editForm.mailing_city" type="text" class="mt-1 w-full rounded-lg border border-surface-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label class="block text-sm font-medium text-surface-700">State</label>
                <input v-model="editForm.mailing_state" type="text" class="mt-1 w-full rounded-lg border border-surface-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label class="block text-sm font-medium text-surface-700">Postal code</label>
                <input
                  v-model="editForm.mailing_postal_code"
                  type="text"
                  class="mt-1 w-full rounded-lg border border-surface-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label class="block text-sm font-medium text-surface-700">Country</label>
                <input
                  v-model="editForm.mailing_country"
                  type="text"
                  class="mt-1 w-full rounded-lg border border-surface-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
          </div>
          <div>
            <label class="block text-sm font-medium text-surface-700">Status</label>
            <select v-model="editForm.status" class="mt-1 w-full rounded-lg border border-surface-300 px-3 py-2 text-sm">
              <option value="lead">Lead</option>
              <option value="client">Customer</option>
              <option value="partner">Partner</option>
              <option value="vendor">Vendor</option>
              <option value="archived">Archived</option>
            </select>
          </div>
          <CrmTagsEditor v-model="editForm.tags" :known-tags="workspaceTagsList" />
          <div v-if="editForm.status === 'client'">
            <label class="block text-sm font-medium text-surface-700">Connected site</label>
            <p class="mt-0.5 text-xs text-surface-500">Workspace site for reports and integrations (customers only).</p>
            <select v-model="editForm.site" class="mt-1 w-full rounded-lg border border-surface-300 px-3 py-2 text-sm">
              <option value="">None</option>
              <option v-for="s in userSites" :key="s.id" :value="s.id">{{ s.name || s.domain }}</option>
            </select>
          </div>
          <div>
            <label class="block text-sm font-medium text-surface-700">Source</label>
            <input v-model="editForm.source" type="text" class="mt-1 w-full rounded-lg border border-surface-300 px-3 py-2 text-sm" placeholder="e.g. Website" />
          </div>
          <div>
            <label class="block text-sm font-medium text-surface-700">Next step</label>
            <input v-model="editForm.next_step" type="text" class="mt-1 w-full rounded-lg border border-surface-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label class="block text-sm font-medium text-surface-700">Notes</label>
            <textarea v-model="editForm.notes" rows="3" class="mt-1 w-full rounded-lg border border-surface-300 px-3 py-2 text-sm"></textarea>
          </div>
        </form>
        <template #footer>
          <div class="flex justify-end gap-2">
            <button type="button" class="rounded-lg border border-surface-300 px-4 py-2 text-sm font-medium hover:bg-surface-50" @click="closeEditModal">Cancel</button>
            <button type="submit" form="edit-client-form" class="rounded-lg bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-500" :disabled="editSaving">
              {{ editSaving ? 'Saving…' : 'Save' }}
            </button>
          </div>
        </template>
      </CrmModal>
    </template>
    <div v-else class="py-12 text-center text-surface-500">Customer not found.</div>
  </div>
</template>

<script setup lang="ts">
import type { CrmClient, CrmContactPoint, CrmSale, CrmOutsourcing, CrmIntake, TodoTask, Proposal } from '~/types'
import { crmClientStatusClass, crmClientStatusLabel } from '~/utils/crmStatusBadge'
import { crmContactKindLabel } from '~/utils/crmContactKindLabel'
import { crmWebsiteHref, crmWebsiteLabel } from '~/utils/crmWebsite'
import { CRM_TAG_PREVIOUS_CLIENT, parseContactTags, tagsToStorage } from '~/utils/crmContactTags'
import { canDeleteProposal, deleteProposalConfirmMessage } from '~/lib/proposalDelete'

definePageMeta({ layout: 'default' })

const route = useRoute()
const clientId = computed(() => route.params.id as string)
const client = ref<CrmClient | null>(null)
const pending = ref(true)
const tab = ref<'timeline' | 'tasks' | 'deals' | 'proposals' | 'outsourcing' | 'intake'>('timeline')

const { contactPoints, pending: contactPending, load: loadContact } = useCrmContactPoints(clientId)
const { sales, pending: salesPending, load: loadSales } = useCrmSales(clientId)
const { proposals, pending: proposalsPending, load: loadProposals } = useCrmProposals(clientId)
const runtimeConfig = useRuntimeConfig()
const proposalLinkCopied = ref('')
const latestSentProposal = computed(() => {
  const sent = proposals.value.filter((p) => p.sent_at && p.status !== 'draft')
  sent.sort((a, b) => new Date(b.sent_at!).getTime() - new Date(a.sent_at!).getTime())
  return sent[0] || null
})
const tasks = ref<TodoTask[]>([])
const tasksPending = ref(false)
const prospectPending = ref(false)
const promotePending = ref(false)
const prospectError = ref('')
const proposalCreatePending = ref(false)
const proposalCreateError = ref('')
const deletingProposalId = ref('')
const router = useRouter()

const outsourcingList = ref<CrmOutsourcing[]>([])
const outsourcingPending = ref(false)
const showOutsourcingModal = ref(false)
const outsourcingForm = reactive({
  order_date: '',
  service: '',
  order_id: '',
  invoice_id: '',
  currency: 'USD',
  total: null as number | null,
  notes: '',
})

const intakeRecord = ref<CrmIntake | null>(null)
const intakePending = ref(false)
const intakeSaving = ref(false)
const intakeSaveError = ref('')
const intakeSavedFlash = ref(false)
const intakeForm = reactive({
  snapshot_at: '',
  website_url: '',
  homepage_notes: '',
  local_visibility_notes: '',
  ads_presence_notes: '',
  analytics_notes: '',
  mobile_speed_notes: '',
  internal_note: '',
})

const showActivityModal = ref(false)
const showDealModal = ref(false)
const showTaskModal = ref(false)
const showEditModal = ref(false)
const editSaving = ref(false)
const deletePending = ref(false)
const marketingResubscribePending = ref(false)
const marketingResubscribeMessage = ref('')
const activitySaving = ref(false)
const editingActivityId = ref<string | null>(null)
const activityKindLocked = ref(false)
type ActivityKind = CrmContactPoint['kind']
const USER_ACTIVITY_KINDS: ActivityKind[] = ['call', 'email', 'meeting', 'note']
const activityForm = reactive({
  kind: 'note' as ActivityKind,
  happened_at: '',
  summary: '',
})
const dealForm = reactive({ title: '', amount: null as number | null })
const taskForm = reactive({ title: '', due_at: '', priority: 'med' as 'low' | 'med' | 'high' })
const editForm = reactive({
  name_prefix: '',
  first_name: '',
  last_name: '',
  email: '',
  business_phone: '',
  cell_phone: '',
  company: '',
  website: '',
  status: 'lead' as 'lead' | 'client' | 'partner' | 'vendor' | 'archived',
  site: '' as string,
  source: '',
  next_step: '',
  mailing_address_line1: '',
  mailing_address_line2: '',
  mailing_city: '',
  mailing_state: '',
  mailing_postal_code: '',
  mailing_country: '',
  notes: '',
  tags: [] as string[],
})
const userSites = ref<Array<{ id: string; name?: string; domain?: string }>>([])
const workspaceTagsList = ref<string[]>([])

const tags = computed(() => parseContactTags(client.value?.tags_json))

function isSystemActivityKind(kind: string) {
  return !USER_ACTIVITY_KINDS.includes(kind as ActivityKind)
}

function toDatetimeLocal(iso: string) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function resetActivityForm() {
  editingActivityId.value = null
  activityKindLocked.value = false
  activityForm.kind = 'note'
  activityForm.happened_at = toDatetimeLocal(new Date().toISOString())
  activityForm.summary = ''
}

function openLogActivity() {
  resetActivityForm()
  showActivityModal.value = true
}

function openEditActivity(a: CrmContactPoint) {
  editingActivityId.value = a.id
  activityKindLocked.value = isSystemActivityKind(a.kind)
  activityForm.kind = a.kind
  activityForm.happened_at = toDatetimeLocal(a.happened_at)
  activityForm.summary = a.summary ?? ''
  showActivityModal.value = true
}

function closeActivityModal() {
  showActivityModal.value = false
  resetActivityForm()
}

function formatMailingAddress(c: CrmClient | null) {
  const line1 = c?.mailing_address_line1?.trim() || ''
  const line2 = c?.mailing_address_line2?.trim() || ''
  const city = c?.mailing_city?.trim() || ''
  const state = c?.mailing_state?.trim() || ''
  const postal = c?.mailing_postal_code?.trim() || ''
  const country = c?.mailing_country?.trim() || ''

  const lines: string[] = []
  if (line1) lines.push(line1)
  if (line2) lines.push(line2)

  const cityState = [city, state].filter(Boolean).join(', ')
  const cityStatePostal = [cityState, postal].filter(Boolean).join(' ')
  if (cityStatePostal) lines.push(cityStatePostal)
  if (country) lines.push(country)

  return lines.join('\n')
}

const mailingAddressText = computed(() => formatMailingAddress(client.value))
const hasMailingAddress = computed(() => mailingAddressText.value.trim().length > 0)

const statusClass = crmClientStatusClass
const statusLabel = crmClientStatusLabel

function fullName(c: CrmClient | null) {
  if (!c) return ''
  const firstLast = [c.first_name?.trim(), c.last_name?.trim()].filter(Boolean).join(' ')
  const name = firstLast || c.name?.trim() || ''
  return [c.name_prefix?.trim(), name].filter(Boolean).join(' ') || '—'
}

function wantsEditOpen() {
  const q = route.query.edit
  if (Array.isArray(q)) return q[0] === '1' || q[0] === 'true'
  return q === '1' || q === 'true'
}

/** Drop `?edit=1` so reload / loadClient does not reopen the modal after save or cancel. */
function clearEditQueryParam() {
  if (!wantsEditOpen()) return
  const q = { ...route.query }
  delete q.edit
  router.replace({ path: route.path, query: q })
}

function closeEditModal() {
  showEditModal.value = false
  clearEditQueryParam()
}

function publicProposalUrl(p: Proposal) {
  const token = p.public_token?.trim()
  if (!token || p.status === 'draft') return ''
  const base = String(runtimeConfig.public.appUrl || '').replace(/\/+$/, '')
  const origin = base || (import.meta.client ? window.location.origin : '')
  return origin ? `${origin}/p/${token}` : ''
}

function contactKindClass(kind: string) {
  if (kind === 'report_sent') return 'bg-sky-100 text-sky-800'
  if (kind === 'marketing_unsubscribed') return 'bg-amber-100 text-amber-900'
  if (kind === 'marketing_resubscribed') return 'bg-emerald-100 text-emerald-800'
  return 'bg-surface-100 text-surface-700'
}

async function allowMarketingAgain() {
  if (!client.value?.id) return
  marketingResubscribePending.value = true
  marketingResubscribeMessage.value = ''
  try {
    const res = await $fetch<{ changed?: boolean }>(`/api/crm/clients/${client.value.id}/marketing-resubscribe`, {
      method: 'POST',
      headers: authHeaders(),
    })
    marketingResubscribeMessage.value = res.changed
      ? 'Campaign emails are allowed again for this contact.'
      : 'This contact was not on the marketing unsubscribe list.'
    await loadClient()
    await loadContact()
  } catch (e: unknown) {
    const err = e as { data?: { message?: string }; message?: string }
    marketingResubscribeMessage.value = err?.data?.message ?? err?.message ?? 'Could not update marketing preference.'
  } finally {
    marketingResubscribePending.value = false
  }
}

function contactSummaryLines(summary: string | null | undefined) {
  return (summary || '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
}

function isHttpUrl(line: string) {
  return /^https?:\/\//i.test(line)
}

async function copyProposalUrl(p: Proposal) {
  const url = publicProposalUrl(p)
  if (!url || !import.meta.client) return
  try {
    await navigator.clipboard.writeText(url)
    proposalLinkCopied.value = p.id
    window.setTimeout(() => {
      proposalLinkCopied.value = ''
    }, 2000)
  } catch {
    /* ignore */
  }
}

function formatDate(iso: string) {
  if (!iso) return '—'
  try {
    return new Date(iso).toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' })
  } catch {
    return iso
  }
}

function formatCurrency(n: number) {
  return new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD' }).format(n)
}

function formatOutsourcingDate(iso: string) {
  if (!iso) return '—'
  try {
    return new Date(iso).toLocaleDateString(undefined, { dateStyle: 'short' })
  } catch {
    return iso
  }
}

function formatOutsourcingCurrency(total: number, currency?: string | null) {
  return new Intl.NumberFormat(undefined, { style: 'currency', currency: (currency || 'USD').trim() || 'USD', minimumFractionDigits: 2 }).format(total)
}

function fiverrOrderUrl(orderId: string) {
  return `https://www.fiverr.com/orders/${encodeURIComponent(orderId.trim())}`
}

async function loadOutsourcing() {
  if (!clientId.value) return
  outsourcingPending.value = true
  try {
    const list = await $fetch<CrmOutsourcing[]>(`/api/crm/outsourcing?clientId=${encodeURIComponent(clientId.value)}`, { headers: authHeaders() })
    outsourcingList.value = list
  } catch {
    outsourcingList.value = []
  } finally {
    outsourcingPending.value = false
  }
}

function openOutsourcingModal() {
  const d = new Date()
  outsourcingForm.order_date = d.toISOString().slice(0, 10)
  outsourcingForm.service = ''
  outsourcingForm.order_id = ''
  outsourcingForm.invoice_id = ''
  outsourcingForm.currency = 'USD'
  outsourcingForm.total = null
  outsourcingForm.notes = ''
  showOutsourcingModal.value = true
}

async function saveOutsourcing() {
  if (outsourcingForm.total == null || Number.isNaN(outsourcingForm.total)) {
    alert('Please enter a total amount.')
    return
  }
  try {
    await $fetch('/api/crm/outsourcing', {
      method: 'POST',
      headers: authHeaders(),
      body: {
        client: clientId.value,
        order_date: outsourcingForm.order_date,
        service: outsourcingForm.service.trim(),
        order_id: outsourcingForm.order_id.trim() || null,
        invoice_id: outsourcingForm.invoice_id.trim() || null,
        currency: outsourcingForm.currency,
        total: Number(outsourcingForm.total),
        notes: outsourcingForm.notes.trim() || null,
      },
    })
    showOutsourcingModal.value = false
    await loadOutsourcing()
  } catch (e: unknown) {
    alert((e as { data?: { message?: string }; message?: string })?.data?.message ?? 'Failed to save order')
  }
}

async function deleteOutsourcingOrder(o: CrmOutsourcing) {
  if (!confirm(`Delete this order (${o.service}, ${formatOutsourcingCurrency(o.total, o.currency)})?`)) return
  try {
    await $fetch(`/api/crm/outsourcing/${o.id}`, { method: 'DELETE', headers: authHeaders() })
    await loadOutsourcing()
  } catch {
    alert('Failed to delete')
  }
}

function applyIntakeToForm(record: CrmIntake | null) {
  const d = new Date()
  intakeForm.snapshot_at = record?.snapshot_at
    ? String(record.snapshot_at).slice(0, 10)
    : d.toISOString().slice(0, 10)
  intakeForm.website_url = record?.website_url ?? ''
  intakeForm.homepage_notes = record?.homepage_notes ?? ''
  intakeForm.local_visibility_notes = record?.local_visibility_notes ?? ''
  intakeForm.ads_presence_notes = record?.ads_presence_notes ?? ''
  intakeForm.analytics_notes = record?.analytics_notes ?? ''
  intakeForm.mobile_speed_notes = record?.mobile_speed_notes ?? ''
  intakeForm.internal_note = record?.internal_note ?? ''
}

async function loadIntake() {
  if (!clientId.value) return
  intakePending.value = true
  intakeSaveError.value = ''
  intakeSavedFlash.value = false
  try {
    const record = await $fetch<CrmIntake | null>(`/api/crm/intake?clientId=${encodeURIComponent(clientId.value)}`, {
      headers: authHeaders(),
    })
    intakeRecord.value = record
    applyIntakeToForm(record)
    maybePrefillWebsiteFromSite()
  } catch {
    intakeRecord.value = null
    applyIntakeToForm(null)
    maybePrefillWebsiteFromSite()
  } finally {
    intakePending.value = false
  }
}

function maybePrefillWebsiteFromSite() {
  if (intakeForm.website_url.trim()) return
  const site = client.value?.expand?.site as { domain?: string } | undefined
  const domain = site?.domain?.trim()
  if (!domain) return
  intakeForm.website_url = domain.startsWith('http') ? domain : `https://${domain}`
}

async function saveIntake() {
  if (intakeSaving.value) return
  intakeSaving.value = true
  intakeSaveError.value = ''
  intakeSavedFlash.value = false
  try {
    const saved = await $fetch<CrmIntake>('/api/crm/intake', {
      method: 'POST',
      headers: authHeaders(),
      body: {
        client: clientId.value,
        snapshot_at: intakeForm.snapshot_at || null,
        website_url: intakeForm.website_url.trim() || null,
        homepage_notes: intakeForm.homepage_notes.trim() || null,
        local_visibility_notes: intakeForm.local_visibility_notes.trim() || null,
        ads_presence_notes: intakeForm.ads_presence_notes.trim() || null,
        analytics_notes: intakeForm.analytics_notes.trim() || null,
        mobile_speed_notes: intakeForm.mobile_speed_notes.trim() || null,
        internal_note: intakeForm.internal_note.trim() || null,
      },
    })
    intakeRecord.value = saved
    applyIntakeToForm(saved)
    intakeSavedFlash.value = true
    window.setTimeout(() => {
      intakeSavedFlash.value = false
    }, 2500)
  } catch (e: unknown) {
    intakeSaveError.value = (e as { data?: { message?: string }; message?: string })?.data?.message ?? 'Failed to save snapshot'
  } finally {
    intakeSaving.value = false
  }
}

function authHeaders(): Record<string, string> {
  const pb = usePocketbase()
  return pb.authStore.token ? { Authorization: `Bearer ${pb.authStore.token}` } : {}
}

async function loadClient() {
  try {
    client.value = await $fetch<CrmClient>(`/api/crm/clients/${clientId.value}`, { headers: authHeaders() })
    await loadTasks()
    maybePrefillWebsiteFromSite()
    if (wantsEditOpen() && !showEditModal.value) {
      openEditModal()
    }
  } catch {
    client.value = null
    tasks.value = []
  } finally {
    pending.value = false
  }
}

function openTaskModal() {
  taskForm.title = ''
  taskForm.due_at = new Date().toISOString().slice(0, 10)
  taskForm.priority = 'med'
  showTaskModal.value = true
}

function openEditModal() {
  const c = client.value
  if (!c) return
  editForm.name_prefix = c.name_prefix ?? ''
  editForm.first_name = c.first_name ?? ''
  editForm.last_name = c.last_name ?? ''
  if (!editForm.first_name && !editForm.last_name && c.name) {
    const parts = c.name.trim().split(/\s+/)
    editForm.first_name = parts.shift() ?? ''
    editForm.last_name = parts.join(' ')
  }
  editForm.email = c.email ?? ''
  editForm.business_phone = c.business_phone ?? c.phone ?? ''
  editForm.cell_phone = c.cell_phone ?? ''
  editForm.company = c.company ?? ''
  editForm.website = c.website ?? ''
  editForm.status =
    c.status === 'client' || c.status === 'partner' || c.status === 'vendor' || c.status === 'archived' ? c.status : 'lead'
  editForm.site = c.site ?? ''
  editForm.source = c.source ?? ''
  editForm.next_step = c.next_step ?? ''
  editForm.mailing_address_line1 = c.mailing_address_line1 ?? ''
  editForm.mailing_address_line2 = c.mailing_address_line2 ?? ''
  editForm.mailing_city = c.mailing_city ?? ''
  editForm.mailing_state = c.mailing_state ?? ''
  editForm.mailing_postal_code = c.mailing_postal_code ?? ''
  editForm.mailing_country = c.mailing_country ?? ''
  editForm.notes = c.notes ?? ''
  editForm.tags = parseContactTags(c.tags_json)
  showEditModal.value = true
}

function confirmDelete() {
  const name = client.value?.name ?? 'this customer'
  if (!confirm(`Delete ${name}? This cannot be undone.`)) return
  deleteClient()
}

async function deleteClient() {
  if (deletePending.value) return
  deletePending.value = true
  try {
    await $fetch(`/api/crm/clients/${clientId.value}`, {
      method: 'DELETE',
      headers: authHeaders(),
    })
    navigateTo('/crm/clients')
  } catch (e: unknown) {
    alert((e as { data?: { message?: string }; message?: string })?.data?.message ?? 'Failed to delete')
  } finally {
    deletePending.value = false
  }
}

async function saveEditClient() {
  if (editSaving.value) return
  editSaving.value = true
  try {
    const full = [editForm.name_prefix, editForm.first_name, editForm.last_name].map((v) => v.trim()).filter(Boolean).join(' ')
    if (!full) {
      alert('First name and last name are required.')
      return
    }
    await $fetch(`/api/crm/clients/${clientId.value}`, {
      method: 'PATCH',
      headers: authHeaders(),
      body: {
        name_prefix: editForm.name_prefix.trim() || null,
        first_name: editForm.first_name.trim() || null,
        last_name: editForm.last_name.trim() || null,
        name: full,
        email: editForm.email.trim() || null,
        phone: editForm.business_phone.trim() || null,
        business_phone: editForm.business_phone.trim() || null,
        cell_phone: editForm.cell_phone.trim() || null,
        company: editForm.company.trim() || null,
        website: editForm.website.trim() || null,
        mailing_address_line1: editForm.mailing_address_line1.trim() || null,
        mailing_address_line2: editForm.mailing_address_line2.trim() || null,
        mailing_city: editForm.mailing_city.trim() || null,
        mailing_state: editForm.mailing_state.trim() || null,
        mailing_postal_code: editForm.mailing_postal_code.trim() || null,
        mailing_country: editForm.mailing_country.trim() || null,
        status: editForm.status,
        site: editForm.status === 'client' ? editForm.site.trim() || null : null,
        source: editForm.source.trim() || null,
        next_step: editForm.next_step.trim() || null,
        notes: editForm.notes.trim() || null,
        tags_json: tagsToStorage(editForm.tags),
      },
    })
    closeEditModal()
    await loadClient()
    await loadWorkspaceTagsList()
  } catch (e: unknown) {
    alert((e as { data?: { message?: string }; message?: string })?.data?.message ?? 'Failed to save')
  } finally {
    editSaving.value = false
  }
}

async function saveActivity() {
  if (activitySaving.value) return
  activitySaving.value = true
  try {
    const body = {
      kind: activityForm.kind,
      happened_at: new Date(activityForm.happened_at).toISOString(),
      summary: activityForm.summary.trim() || null,
    }
    if (editingActivityId.value) {
      await $fetch(`/api/crm/contact-points/${editingActivityId.value}`, {
        method: 'PATCH',
        headers: authHeaders(),
        body,
      })
    } else {
      await $fetch('/api/crm/contact-points', {
        method: 'POST',
        headers: authHeaders(),
        body: {
          client: clientId.value,
          ...body,
        },
      })
    }
    closeActivityModal()
    await loadContact()
    await loadClient()
  } catch (e: unknown) {
    alert((e as { data?: { message?: string }; message?: string })?.data?.message ?? 'Failed')
  } finally {
    activitySaving.value = false
  }
}

async function saveDeal() {
  try {
    await $fetch('/api/crm/sales', {
      method: 'POST',
      headers: authHeaders(),
      body: {
        client: clientId.value,
        title: dealForm.title,
        amount: dealForm.amount,
        status: 'open',
      },
    })
    showDealModal.value = false
    await loadSales()
  } catch (e: unknown) {
    alert((e as { data?: { message?: string }; message?: string })?.data?.message ?? 'Failed')
  }
}

async function attachProspectSite() {
  if (!client.value || prospectPending.value) return
  prospectPending.value = true
  prospectError.value = ''
  try {
    const websiteHint = client.value?.website ? crmWebsiteLabel(client.value.website) : ''
    const domain = window.prompt(
      'Prospect site domain (e.g. example.com)',
      websiteHint || intakeForm.website_url || '',
    )
    if (domain === null) return
    const data = await $fetch<{ client: CrmClient }>('/api/crm/sites/prospect', {
      method: 'POST',
      headers: authHeaders(),
      body: { clientId: clientId.value, domain: domain.trim() || undefined },
    })
    client.value = data.client
  } catch (e: unknown) {
    const err = e as { data?: { message?: string }; message?: string }
    prospectError.value = err?.data?.message ?? err?.message ?? 'Failed to create prospect site'
  } finally {
    prospectPending.value = false
  }
}

async function promoteProspectSite() {
  if (!client.value?.site || promotePending.value) return
  promotePending.value = true
  prospectError.value = ''
  try {
    await $fetch('/api/crm/sites/promote', {
      method: 'POST',
      headers: authHeaders(),
      body: { siteId: client.value.site, clientId: clientId.value },
    })
    await loadClient()
  } catch (e: unknown) {
    const err = e as { data?: { message?: string }; message?: string }
    prospectError.value = err?.data?.message ?? err?.message ?? 'Failed to promote site'
  } finally {
    promotePending.value = false
  }
}

async function deleteClientProposal(proposalId: string, title: string, status?: string) {
  if (!import.meta.client) return
  if (!window.confirm(deleteProposalConfirmMessage(title, status))) return
  deletingProposalId.value = proposalId
  proposalCreateError.value = ''
  try {
    await $fetch(`/api/crm/proposals/${proposalId}`, {
      method: 'DELETE',
      headers: authHeaders(),
    })
    await loadProposals()
  } catch (e: unknown) {
    const err = e as { data?: { message?: string }; message?: string }
    proposalCreateError.value = err?.data?.message ?? err?.message ?? 'Failed to delete proposal'
  } finally {
    deletingProposalId.value = ''
  }
}

async function createProposalForClient() {
  if (proposalCreatePending.value) return
  proposalCreatePending.value = true
  proposalCreateError.value = ''
  try {
    const title = window.prompt('Proposal title', `${client.value?.company || client.value?.name || 'Proposal'}`)
    if (!title?.trim()) return
    const data = await $fetch<{ proposal: { id: string } }>('/api/crm/proposals', {
      method: 'POST',
      headers: authHeaders(),
      body: { client: clientId.value, title: title.trim() },
    })
    await loadProposals()
    await router.push(`/crm/proposals/${data.proposal.id}`)
  } catch (e: unknown) {
    const err = e as { data?: { message?: string }; message?: string }
    proposalCreateError.value = err?.data?.message ?? err?.message ?? 'Failed to create proposal'
  } finally {
    proposalCreatePending.value = false
  }
}

const pbTasks = usePocketbase()

async function saveTask() {
  try {
    const authId = pbTasks.authStore.model?.id as string | undefined
    if (!authId) throw new Error('Not authenticated')
    let dueAt = taskForm.due_at
    if (/^\\d{4}-\\d{2}-\\d{2}$/.test(dueAt)) dueAt = `${dueAt}T12:00:00.000Z`

    // Tasks are now site-scoped, not client-scoped.
    // `client.site` can be a string id or a relation object depending on PocketBase response shape.
    const s = client.value?.site as unknown
    const siteId =
      typeof s === 'string'
        ? s
        : (s as { id?: string; _id?: string } | null | undefined)?.id ??
            (s as { id?: string; _id?: string } | null | undefined)?._id ??
            null

    if (!siteId) {
      alert('No site is connected to this customer yet.')
      return
    }
    await pbTasks.collection('todo_tasks').create({
      user: authId,
      site: siteId,
      title: taskForm.title,
      due_at: dueAt,
      priority: taskForm.priority,
      status: 'open',
    })
    showTaskModal.value = false
    await loadTasks()
  } catch (e: unknown) {
    alert((e as { data?: { message?: string }; message?: string })?.data?.message ?? 'Failed')
  }
}

async function toggleTaskStatus(t: TodoTask) {
  try {
    await pbTasks.collection('todo_tasks').update(t.id, {
      status: t.status === 'open' ? 'done' : 'open',
    })
    await loadTasks()
  } catch {
    //
  }
}

async function loadTasks() {
  const authId = pbTasks.authStore.model?.id as string | undefined
  if (!authId) {
    tasks.value = []
    return
  }
  const s = client.value?.site as unknown
  const siteId =
    typeof s === 'string'
      ? s
      : (s as { id?: string; _id?: string } | null | undefined)?.id ??
          (s as { id?: string; _id?: string } | null | undefined)?._id ??
          null
  if (!siteId) {
    tasks.value = []
    return
  }
  tasksPending.value = true
  try {
    tasks.value = await pbTasks.collection('todo_tasks').getFullList<TodoTask>({
      filter: `user = "${authId}" && site = "${siteId}"`,
      sort: 'due_at',
    })
  } catch {
    tasks.value = []
  } finally {
    tasksPending.value = false
  }
}

async function updateDealStatus(saleId: string, _old: string, newStatus: string) {
  try {
    await $fetch(`/api/crm/sales/${saleId}`, {
      method: 'PATCH',
      headers: authHeaders(),
      body: { status: newStatus as 'open' | 'won' | 'lost' },
    })
    await loadSales()
  } catch {
    //
  }
}

async function loadWorkspaceTagsList() {
  try {
    const data = await $fetch<{ tags: string[] }>('/api/crm/tags', { headers: authHeaders() })
    workspaceTagsList.value = Array.isArray(data?.tags) ? data.tags : []
  } catch {
    workspaceTagsList.value = []
  }
}

async function loadUserSites() {
  try {
    const data = await $fetch<{ sites?: Array<{ id: string; name?: string; domain?: string }> }>('/api/workspace/sites', {
      headers: authHeaders(),
    })
    userSites.value = Array.isArray(data?.sites) ? data.sites : []
  } catch {
    userSites.value = []
  }
}

onMounted(() => {
  loadClient()
  loadContact()
  loadSales()
  loadProposals()
  loadTasks()
  loadOutsourcing()
  loadIntake()
  loadUserSites()
  void loadWorkspaceTagsList()
  const d = new Date()
  activityForm.happened_at = d.toISOString().slice(0, 16)
})

watch(clientId, () => {
  pending.value = true
  loadClient()
  loadContact()
  loadSales()
  loadProposals()
  loadTasks()
  loadOutsourcing()
  loadIntake()
})

watch(showEditModal, (open) => {
  if (!open) clearEditQueryParam()
})

watch(
  () => editForm.status,
  (s) => {
    if (s !== 'client') editForm.site = ''
  },
)
</script>
