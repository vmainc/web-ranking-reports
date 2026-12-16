<template>
  <div class="mx-auto w-full max-w-2xl px-4 py-4 sm:px-6 sm:py-8">
    <NuxtLink
      to="/dashboard"
      class="mb-6 inline-flex items-center gap-1 text-sm font-medium text-surface-500 hover:text-primary-600"
    >
      ← Dashboard
    </NuxtLink>
    <h1 class="mb-2 text-2xl font-semibold text-surface-900">Admin – Integrations</h1>
    <p class="mb-6 text-sm text-surface-500">
      Configure API keys and OAuth for site integrations. Only <strong>admin@vma.agency</strong> can access this page.
    </p>

    <AdminNav />

    <div v-if="allowed === null" class="rounded-xl border border-surface-200 bg-white p-6 text-amber-800">
      <p class="text-sm text-surface-600">Checking access…</p>
    </div>

    <div v-else-if="!allowed" class="rounded-xl border border-amber-200 bg-amber-50 p-6 text-amber-800">
      <p>You don’t have access to this page.</p>
      <p v-if="hint" class="mt-2 text-sm">{{ hint }}</p>
      <NuxtLink to="/dashboard" class="mt-4 inline-block text-sm font-medium underline">Back to Dashboard</NuxtLink>
    </div>

    <template v-else>
      <form class="space-y-6 rounded-xl border border-surface-200 bg-white p-6 shadow-sm" @submit.prevent="save">
        <h2 class="text-lg font-semibold text-surface-900">Google OAuth</h2>
        <p class="text-sm text-surface-500">
          Required for Google Analytics, Search Console, Lighthouse, Google Business Profile, and Google Ads. Log in as <strong>admin@vma.agency</strong>, fill Client ID and Client Secret below, then add the <strong>Redirect URI</strong> shown here to your OAuth client in
          <a href="https://console.cloud.google.com/apis/credentials" target="_blank" rel="noopener" class="text-primary-600 underline">Google Cloud Console</a>.
        </p>
        <p class="mt-2 rounded-lg border border-sky-200 bg-sky-50 p-3 text-sm text-sky-800">
          <strong>Google Business Profile 100% errors?</strong> Enable “My Business Account Management API” and “Google My Business API” in the same project. If the API is enabled but every call fails, the project needs <strong>Basic API Access</strong> approval: use
          <a href="https://support.google.com/business/contact/api_default" target="_blank" rel="noopener" class="font-medium underline">Google’s form</a>
          (choose “Application for Basic API Access”). Review ~14 days.
        </p>
        <div>
          <label for="client_id" class="mb-1 block text-sm font-medium text-surface-700">Client ID</label>
          <input
            id="client_id"
            v-model="form.client_id"
            type="text"
            autocomplete="off"
            class="w-full rounded-lg border border-surface-200 bg-white px-3 py-2 text-surface-900 shadow-sm ring-1 ring-transparent transition focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
            placeholder="xxx.apps.googleusercontent.com"
          />
        </div>
        <div>
          <label for="client_secret" class="mb-1 block text-sm font-medium text-surface-700">Client Secret</label>
          <input
            id="client_secret"
            v-model="form.client_secret"
            type="password"
            autocomplete="off"
            class="w-full rounded-lg border border-surface-200 bg-white px-3 py-2 text-surface-900 shadow-sm ring-1 ring-transparent transition focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
            placeholder="GOCSPX-..."
          />
        </div>
        <div>
          <label class="mb-1 block text-sm font-medium text-surface-700">Redirect URI</label>
          <p class="rounded-lg border border-surface-200 bg-surface-50 px-3 py-2 text-sm text-surface-600">
            {{ redirectUri }}
          </p>
          <p class="mt-1 text-xs text-surface-500">Set this exact URL in your Google Cloud OAuth client.</p>
        </div>
        <p v-if="error" class="text-sm text-red-600">{{ error }}</p>
        <p v-if="success" class="text-sm text-green-600">Settings saved.</p>
        <button
          type="submit"
          :disabled="saving"
          class="rounded-lg bg-primary-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-primary-500 disabled:opacity-50"
        >
          {{ saving ? 'Saving…' : 'Save' }}
        </button>
      </form>

      <form class="mt-8 space-y-6 rounded-xl border border-surface-200 bg-white p-6 shadow-sm" @submit.prevent="savePagespeed">
        <h2 class="text-lg font-semibold text-surface-900">PageSpeed Insights API key (Lighthouse)</h2>
        <p class="text-sm text-surface-500">
          Used when running Lighthouse reports. Get a key from
          <a href="https://console.cloud.google.com/apis/credentials" target="_blank" rel="noopener" class="text-primary-600 underline">Google Cloud Console</a>
          and enable the PageSpeed Insights API. Optional but recommended for production (higher quota).
        </p>
        <div>
          <label for="pagespeed_api_key" class="mb-1 block text-sm font-medium text-surface-700">API key</label>
          <input
            id="pagespeed_api_key"
            v-model="pagespeedForm.api_key"
            type="password"
            autocomplete="off"
            class="w-full rounded-lg border border-surface-200 bg-white px-3 py-2 text-surface-900 shadow-sm ring-1 ring-transparent transition focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
            placeholder="Leave blank to use env PAGESPEED_API_KEY or no key"
          />
        </div>
        <p v-if="pagespeedError" class="text-sm text-red-600">{{ pagespeedError }}</p>
        <p v-if="pagespeedSuccess" class="text-sm text-green-600">PageSpeed API key saved.</p>
        <button
          type="submit"
          :disabled="pagespeedSaving"
          class="rounded-lg bg-primary-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-primary-500 disabled:opacity-50"
        >
          {{ pagespeedSaving ? 'Saving…' : 'Save PageSpeed key' }}
        </button>
      </form>

      <form class="mt-8 space-y-6 rounded-xl border border-surface-200 bg-white p-6 shadow-sm" @submit.prevent="saveGoogleAdsToken">
        <h2 class="text-lg font-semibold text-surface-900">Google Ads</h2>
        <p class="text-sm text-surface-500">
          Developer token from
          <a href="https://ads.google.com/aw/apicenter" target="_blank" rel="noopener" class="text-primary-600 underline">Google Ads API Center</a>
          (same Google Cloud project as your OAuth client). Optionally store a dedicated Client ID and Client Secret here for Ads; otherwise the app uses the main Google OAuth client above.
        </p>
        <div>
          <label for="google_ads_developer_token" class="mb-1 block text-sm font-medium text-surface-700">Developer token</label>
          <input
            id="google_ads_developer_token"
            v-model="googleAdsForm.developer_token"
            type="password"
            autocomplete="off"
            class="w-full rounded-lg border border-surface-200 bg-white px-3 py-2 text-surface-900 shadow-sm ring-1 ring-transparent transition focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
            placeholder="Leave blank to keep existing"
          />
        </div>
        <div>
          <label for="google_ads_client_id" class="mb-1 block text-sm font-medium text-surface-700">Client ID (optional)</label>
          <input
            id="google_ads_client_id"
            v-model="googleAdsForm.client_id"
            type="text"
            autocomplete="off"
            class="w-full rounded-lg border border-surface-200 bg-white px-3 py-2 text-surface-900 shadow-sm ring-1 ring-transparent transition focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
            placeholder="xxx.apps.googleusercontent.com — leave blank to use main Google OAuth client above"
          />
        </div>
        <div>
          <label for="google_ads_client_secret" class="mb-1 block text-sm font-medium text-surface-700">Client secret (optional)</label>
          <input
            id="google_ads_client_secret"
            v-model="googleAdsForm.client_secret"
            type="password"
            autocomplete="off"
            class="w-full rounded-lg border border-surface-200 bg-white px-3 py-2 text-surface-900 shadow-sm ring-1 ring-transparent transition focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
            placeholder="Leave blank to keep existing"
          />
        </div>
        <p v-if="googleAdsError" class="text-sm text-red-600">{{ googleAdsError }}</p>
        <p v-if="googleAdsSuccess" class="text-sm text-green-600">Google Ads settings saved.</p>
        <button
          type="submit"
          :disabled="googleAdsSaving"
          class="rounded-lg bg-primary-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-primary-500 disabled:opacity-50"
        >
          {{ googleAdsSaving ? 'Saving…' : 'Save Google Ads' }}
        </button>
      </form>

      <form class="mt-8 space-y-6 rounded-xl border border-surface-200 bg-white p-6 shadow-sm" @submit.prevent="saveWhois">
        <h2 class="text-lg font-semibold text-surface-900">APILayer Whois API</h2>
        <p class="text-sm text-surface-500">
          Domain whois lookups (registration, expiry, registrar). Get a key from
          <a href="https://marketplace.apilayer.com/whois-api" target="_blank" rel="noopener" class="text-primary-600 underline">APILayer Whois API</a>
          (free tier: 3,000 requests/month).
        </p>
        <div>
          <label for="whois_api_key" class="mb-1 block text-sm font-medium text-surface-700">API key</label>
          <input
            id="whois_api_key"
            v-model="whoisForm.api_key"
            type="password"
            autocomplete="off"
            class="w-full rounded-lg border border-surface-200 bg-white px-3 py-2 text-surface-900 shadow-sm ring-1 ring-transparent transition focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
            placeholder="Your APILayer API key"
          />
        </div>
        <p v-if="whoisError" class="text-sm text-red-600">{{ whoisError }}</p>
        <p v-if="whoisSuccess" class="text-sm text-green-600">Whois API key saved.</p>
        <button
          type="submit"
          :disabled="whoisSaving"
          class="rounded-lg bg-primary-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-primary-500 disabled:opacity-50"
        >
          {{ whoisSaving ? 'Saving…' : 'Save Whois key' }}
        </button>
      </form>

      <form class="mt-8 space-y-6 rounded-xl border border-surface-200 bg-white p-6 shadow-sm" @submit.prevent="saveDataForSeo">
        <h2 class="text-lg font-semibold text-surface-900">DataForSEO (SERP, rank tracking, backlinks, keyword volume)</h2>
        <p class="text-sm text-surface-500">
          Used for rank tracking (Google Organic SERP Live), US keyword volume, and optional products (Backlinks, Labs,
          AI visibility) with the <strong>same API login + API code</strong>. Sign in to the DataForSEO dashboard with your
          normal account, then open
          <a href="https://app.dataforseo.com/api-access" target="_blank" rel="noopener" class="text-primary-600 underline">API Access</a>:
          use the <strong>API login</strong> (often <code class="text-xs">admin@vma.agency</code>) and the generated
          <strong>API code</strong> — not your dashboard sign-in password. The app sends them as HTTP Basic auth on every request
          (DataForSEO’s current method).
        </p>
        <div>
          <label for="dataforseo_login" class="mb-1 block text-sm font-medium text-surface-700">API login</label>
          <input
            id="dataforseo_login"
            v-model="dataforseoForm.login"
            type="text"
            autocomplete="off"
            class="w-full rounded-lg border border-surface-200 bg-white px-3 py-2 text-surface-900 shadow-sm ring-1 ring-transparent transition focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
            placeholder="admin@vma.agency"
          />
        </div>
        <div>
          <label for="dataforseo_password" class="mb-1 block text-sm font-medium text-surface-700">API code</label>
          <input
            id="dataforseo_password"
            v-model="dataforseoForm.password"
            type="password"
            autocomplete="off"
            class="w-full rounded-lg border border-surface-200 bg-white px-3 py-2 text-surface-900 shadow-sm ring-1 ring-transparent transition focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
            placeholder="From API Access — leave blank to keep existing"
          />
        </div>
        <p v-if="dataforseoError" class="text-sm text-red-600">{{ dataforseoError }}</p>
        <p v-if="dataforseoSuccess" class="text-sm text-green-600">DataForSEO credentials saved.</p>
        <p v-if="dataforseoTestMessage" class="text-sm" :class="dataforseoTestOk ? 'text-green-600' : 'text-red-600'">
          {{ dataforseoTestMessage }}
        </p>
        <div class="flex flex-wrap gap-2">
          <button
            type="button"
            class="rounded-lg border border-surface-300 bg-white px-4 py-2.5 text-sm font-semibold text-surface-800 shadow-sm transition hover:bg-surface-50 disabled:opacity-50"
            :disabled="dataforseoTesting"
            @click="testDataForSeo"
          >
            {{ dataforseoTesting ? 'Testing…' : 'Test connection' }}
          </button>
          <button
            type="submit"
            :disabled="dataforseoSaving"
            class="rounded-lg bg-primary-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-primary-500 disabled:opacity-50"
          >
            {{ dataforseoSaving ? 'Saving…' : 'Save DataForSEO' }}
          </button>
        </div>
      </form>

      <form class="mt-8 space-y-6 rounded-xl border border-surface-200 bg-white p-6 shadow-sm" @submit.prevent="saveAccuWeather">
        <h2 class="text-lg font-semibold text-surface-900">AccuWeather</h2>
        <p class="text-sm text-surface-500">
          Used for the Dashboard weather card (based on agency address). Get an API key from
          <a href="https://developer.accuweather.com/" target="_blank" rel="noopener" class="text-primary-600 underline">AccuWeather Developer Portal</a>.
        </p>
        <div>
          <label for="accuweather_api_key" class="mb-1 block text-sm font-medium text-surface-700">API key</label>
          <input
            id="accuweather_api_key"
            v-model="accuweatherForm.api_key"
            type="password"
            autocomplete="off"
            class="w-full rounded-lg border border-surface-200 bg-white px-3 py-2 text-surface-900 shadow-sm ring-1 ring-transparent transition focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
            placeholder="Leave blank to keep existing"
          />
        </div>
        <p v-if="accuweatherError" class="text-sm text-red-600">{{ accuweatherError }}</p>
        <p v-if="accuweatherSuccess" class="text-sm text-green-600">AccuWeather API key saved.</p>
        <button
          type="submit"
          :disabled="accuweatherSaving"
          class="rounded-lg bg-primary-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-primary-500 disabled:opacity-50"
        >
          {{ accuweatherSaving ? 'Saving…' : 'Save AccuWeather key' }}
        </button>
      </form>

      <form class="mt-8 space-y-6 rounded-xl border border-surface-200 bg-white p-6 shadow-sm" @submit.prevent="saveOpenRouter">
        <h2 class="text-lg font-semibold text-surface-900">OpenRouter (multi-model AI)</h2>
        <p class="text-sm text-surface-500">
          Route features to different models through
          <a href="https://openrouter.ai/models" target="_blank" rel="noopener" class="text-primary-600 underline">OpenRouter</a>.
          When <strong>enabled</strong>, the app prefers OpenRouter over direct Claude. Leave feature overrides blank to use the default model.
        </p>
        <label class="flex items-center gap-2 text-sm text-surface-800">
          <input v-model="openRouterForm.enabled" type="checkbox" class="rounded text-primary-600" />
          Enable OpenRouter routing
        </label>
        <div>
          <label for="openrouter_api_key" class="mb-1 block text-sm font-medium text-surface-700">API key</label>
          <input
            id="openrouter_api_key"
            v-model="openRouterForm.api_key"
            type="password"
            autocomplete="off"
            class="w-full rounded-lg border border-surface-200 bg-white px-3 py-2 text-surface-900 shadow-sm ring-1 ring-transparent transition focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
            :placeholder="openRouterForm.has_stored_key ? 'Leave blank to keep existing key' : 'sk-or-...'"
          />
          <p v-if="openRouterForm.has_stored_key && !openRouterForm.api_key" class="mt-1 text-xs text-surface-500">A key is already saved.</p>
        </div>
        <div>
          <label for="openrouter_default_model" class="mb-1 block text-sm font-medium text-surface-700">Default model</label>
          <input
            id="openrouter_default_model"
            v-model="openRouterForm.default_model"
            type="text"
            autocomplete="off"
            class="w-full rounded-lg border border-surface-200 bg-white px-3 py-2 text-surface-900 shadow-sm ring-1 ring-transparent transition focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
            placeholder="anthropic/claude-haiku-4.5"
          />
        </div>
        <div class="space-y-3 rounded-lg border border-surface-200 bg-surface-50/80 p-4">
          <p class="text-xs font-semibold uppercase tracking-wide text-surface-600">Per-feature overrides (optional)</p>
          <div v-for="row in openRouterFeatureRows" :key="row.key" class="grid gap-1 sm:grid-cols-[11rem_1fr] sm:items-center">
            <label :for="`or_model_${row.key}`" class="text-xs font-medium text-surface-700">{{ row.label }}</label>
            <input
              :id="`or_model_${row.key}`"
              v-model="openRouterForm.models[row.key]"
              type="text"
              class="rounded-lg border border-surface-200 bg-white px-3 py-2 text-sm text-surface-900"
              :placeholder="row.placeholder"
            />
          </div>
        </div>
        <p v-if="openRouterError" class="text-sm text-red-600">{{ openRouterError }}</p>
        <p v-if="openRouterSuccess" class="text-sm text-green-600">{{ openRouterSuccess }}</p>
        <p v-if="openRouterTestMessage" class="text-sm" :class="openRouterTestOk ? 'text-green-700' : 'text-red-600'">{{ openRouterTestMessage }}</p>
        <div class="flex flex-wrap gap-2">
          <button
            type="submit"
            :disabled="openRouterSaving"
            class="rounded-lg bg-primary-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-primary-500 disabled:opacity-50"
          >
            {{ openRouterSaving ? 'Saving…' : 'Save OpenRouter' }}
          </button>
          <button
            type="button"
            :disabled="openRouterTesting"
            class="rounded-lg border border-surface-300 bg-white px-4 py-2.5 text-sm font-semibold text-surface-800 hover:bg-surface-50 disabled:opacity-50"
            @click="testOpenRouter"
          >
            {{ openRouterTesting ? 'Testing…' : 'Test routing' }}
          </button>
        </div>
      </form>

      <form class="mt-8 space-y-6 rounded-xl border border-surface-200 bg-white p-6 shadow-sm" @submit.prevent="saveClaude">
        <h2 class="text-lg font-semibold text-surface-900">Claude (direct API)</h2>
        <p class="text-sm text-surface-500">
          Fallback when OpenRouter is off. Also used for features not yet on OpenRouter routing. Get a key from
          <a href="https://console.anthropic.com/settings/keys" target="_blank" rel="noopener" class="text-primary-600 underline">Anthropic Console</a>.
        </p>
        <div>
          <label for="claude_api_key" class="mb-1 block text-sm font-medium text-surface-700">API key</label>
          <input
            id="claude_api_key"
            v-model="claudeForm.api_key"
            type="password"
            autocomplete="off"
            class="w-full rounded-lg border border-surface-200 bg-white px-3 py-2 text-surface-900 shadow-sm ring-1 ring-transparent transition focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
            placeholder="Leave blank to keep existing"
          />
        </div>
        <div>
          <label for="claude_model" class="mb-1 block text-sm font-medium text-surface-700">Model (optional)</label>
          <input
            id="claude_model"
            v-model="claudeForm.model"
            type="text"
            autocomplete="off"
            class="w-full rounded-lg border border-surface-200 bg-white px-3 py-2 text-surface-900 shadow-sm ring-1 ring-transparent transition focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
            placeholder="claude-haiku-4-5 (default, cheaper)"
          />
        </div>
        <p v-if="claudeError" class="text-sm text-red-600">{{ claudeError }}</p>
        <p v-if="claudeSuccess" class="text-sm text-green-600">Claude API settings saved.</p>
        <button
          type="submit"
          :disabled="claudeSaving"
          class="rounded-lg bg-primary-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-primary-500 disabled:opacity-50"
        >
          {{ claudeSaving ? 'Saving…' : 'Save Claude API' }}
        </button>
      </form>

      <form class="mt-8 space-y-6 rounded-xl border border-surface-200 bg-white p-6 shadow-sm" @submit.prevent="saveStripe">
        <h2 class="text-lg font-semibold text-surface-900">Stripe</h2>
        <p class="text-sm text-surface-500">
          Store Stripe integration keys for both <strong>Test</strong> and <strong>Live</strong> modes. This section is admin-only.
        </p>
        <p class="inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-medium" :class="stripeMode === 'live' ? 'bg-amber-100 text-amber-900' : 'bg-sky-100 text-sky-900'">
          <span class="h-1.5 w-1.5 rounded-full" :class="stripeMode === 'live' ? 'bg-amber-700' : 'bg-sky-700'" />
          Active Stripe mode: {{ stripeMode.toUpperCase() }}
        </p>

        <div class="grid gap-4 md:grid-cols-2">
          <div>
            <label for="stripe_test_publishable_key" class="mb-1 block text-sm font-medium text-surface-700">Test publishable key</label>
            <input
              id="stripe_test_publishable_key"
              v-model="stripeForm.test_publishable_key"
              type="text"
              autocomplete="off"
              class="w-full rounded-lg border border-surface-200 bg-white px-3 py-2 text-surface-900 shadow-sm ring-1 ring-transparent transition focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
              placeholder="pk_test_..."
            />
          </div>
          <div>
            <label for="stripe_test_secret_key" class="mb-1 block text-sm font-medium text-surface-700">Test secret key</label>
            <input
              id="stripe_test_secret_key"
              v-model="stripeForm.test_secret_key"
              type="password"
              autocomplete="off"
              class="w-full rounded-lg border border-surface-200 bg-white px-3 py-2 text-surface-900 shadow-sm ring-1 ring-transparent transition focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
              placeholder="sk_test_... (leave blank to keep existing)"
            />
          </div>
          <div>
            <label for="stripe_live_publishable_key" class="mb-1 block text-sm font-medium text-surface-700">Live publishable key</label>
            <input
              id="stripe_live_publishable_key"
              v-model="stripeForm.live_publishable_key"
              type="text"
              autocomplete="off"
              class="w-full rounded-lg border border-surface-200 bg-white px-3 py-2 text-surface-900 shadow-sm ring-1 ring-transparent transition focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
              placeholder="pk_live_..."
            />
          </div>
          <div>
            <label for="stripe_live_secret_key" class="mb-1 block text-sm font-medium text-surface-700">Live secret key</label>
            <input
              id="stripe_live_secret_key"
              v-model="stripeForm.live_secret_key"
              type="password"
              autocomplete="off"
              class="w-full rounded-lg border border-surface-200 bg-white px-3 py-2 text-surface-900 shadow-sm ring-1 ring-transparent transition focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
              placeholder="sk_live_... (leave blank to keep existing)"
            />
          </div>
        </div>
        <p v-if="stripeError" class="text-sm text-red-600">{{ stripeError }}</p>
        <p v-if="stripeSuccess" class="text-sm text-green-600">Stripe keys saved.</p>
        <button
          type="submit"
          :disabled="stripeSaving"
          class="rounded-lg bg-primary-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-primary-500 disabled:opacity-50"
        >
          {{ stripeSaving ? 'Saving…' : 'Save Stripe keys' }}
        </button>
      </form>
    </template>
  </div>
</template>

<script setup lang="ts">
definePageMeta({ layout: 'default' })

const pb = usePocketbase()
const { allowed, hint } = useAdminGate()
const form = ref({ client_id: '', client_secret: '' })
const pagespeedForm = ref({ api_key: '' })
const googleAdsForm = ref({ developer_token: '', client_id: '', client_secret: '' })
const whoisForm = ref({ api_key: '' })
const dataforseoForm = ref({ login: '', password: '' })
const accuweatherForm = ref({ api_key: '' })
const claudeForm = ref({ api_key: '', model: '' })
type OpenRouterFeatureKey = 'general' | 'site_audit' | 'email_marketing' | 'proposals' | 'content' | 'seo_research'
const openRouterForm = ref<{
  api_key: string
  enabled: boolean
  default_model: string
  has_stored_key: boolean
  models: Record<OpenRouterFeatureKey, string>
}>({
  api_key: '',
  enabled: false,
  default_model: 'anthropic/claude-haiku-4.5',
  has_stored_key: false,
  models: {
    general: '',
    site_audit: '',
    email_marketing: '',
    proposals: '',
    content: '',
    seo_research: '',
  },
})
const openRouterFeatureRows: { key: OpenRouterFeatureKey; label: string; placeholder: string }[] = [
  { key: 'site_audit', label: 'Site audit', placeholder: 'deepseek/deepseek-v4.1-flash-1017' },
  { key: 'seo_research', label: 'SEO research', placeholder: 'deepseek/deepseek-v4.1-flash-1017' },
  { key: 'email_marketing', label: 'Email AI', placeholder: 'anthropic/claude-haiku-4.5' },
  { key: 'proposals', label: 'Proposals', placeholder: 'anthropic/claude-sonnet-4' },
  { key: 'content', label: 'Content', placeholder: 'anthropic/claude-haiku-4.5' },
  { key: 'general', label: 'General', placeholder: '(default model)' },
]
const openRouterSaving = ref(false)
const openRouterError = ref('')
const openRouterSuccess = ref(false)
const openRouterTesting = ref(false)
const openRouterTestMessage = ref('')
const openRouterTestOk = ref(false)
const stripeForm = ref({
  test_publishable_key: '',
  test_secret_key: '',
  live_publishable_key: '',
  live_secret_key: '',
})
const saving = ref(false)
const error = ref('')
const success = ref(false)
const pagespeedSaving = ref(false)
const pagespeedError = ref('')
const pagespeedSuccess = ref(false)
const googleAdsSaving = ref(false)
const googleAdsError = ref('')
const googleAdsSuccess = ref(false)
const whoisSaving = ref(false)
const whoisError = ref('')
const whoisSuccess = ref(false)
const dataforseoSaving = ref(false)
const dataforseoTesting = ref(false)
const dataforseoTestMessage = ref('')
const dataforseoTestOk = ref(false)
const dataforseoError = ref('')
const dataforseoSuccess = ref(false)
const accuweatherSaving = ref(false)
const accuweatherError = ref('')
const accuweatherSuccess = ref(false)
const claudeSaving = ref(false)
const claudeError = ref('')
const claudeSuccess = ref(false)
const stripeSaving = ref(false)
const stripeError = ref('')
const stripeSuccess = ref(false)
const stripeMode = ref<'test' | 'live'>('test')

const redirectUri = computed(() => {
  const config = useRuntimeConfig()
  const appUrl = (config.public.appUrl as string) || (typeof window !== 'undefined' ? window.location.origin : '')
  const base = appUrl.replace(/\/+$/, '') || 'https://webrankingreports.com'
  return `${base}/api/google/callback`
})

function authHeaders(): Record<string, string> {
  const token = pb.authStore.token
  if (!token) return {}
  return { Authorization: `Bearer ${token}` }
}

watch(
  allowed,
  async (ok) => {
    if (ok !== true) return
    try {
      const [oauth, pagespeed, googleAds, whois, dataforseo, accuweather, openRouter, claude, stripe, stripeModeResponse] = await Promise.all([
        $fetch<{ client_id: string; client_secret: string }>('/api/admin/settings/google-oauth', { headers: authHeaders() }).catch(() => ({ client_id: '', client_secret: '' })),
        $fetch<{ api_key: string }>('/api/admin/settings/pagespeed-api-key', { headers: authHeaders() }).catch(() => ({ api_key: '' })),
        $fetch<{ developer_token: string; client_id: string; client_secret: string }>('/api/admin/settings/google-ads-developer-token', { headers: authHeaders() }).catch(() => ({ developer_token: '', client_id: '', client_secret: '' })),
        $fetch<{ api_key: string }>('/api/admin/settings/whois-api-key', { headers: authHeaders() }).catch(() => ({ api_key: '' })),
        $fetch<{ login: string; password: string }>('/api/admin/settings/dataforseo', { headers: authHeaders() }).catch(() => ({ login: '', password: '' })),
        $fetch<{ api_key: string }>('/api/admin/settings/accuweather', { headers: authHeaders() }).catch(() => ({ api_key: '' })),
        $fetch<{
          api_key: string
          enabled: boolean
          default_model: string
          has_stored_key: boolean
          models: Partial<Record<OpenRouterFeatureKey, string>>
        }>('/api/admin/settings/openrouter', { headers: authHeaders() }).catch(() => ({
          api_key: '',
          enabled: false,
          default_model: 'anthropic/claude-haiku-4.5',
          has_stored_key: false,
          models: {},
        })),
        $fetch<{ api_key: string; model: string }>('/api/admin/settings/claude', { headers: authHeaders() }).catch(() => ({ api_key: '', model: '' })),
        $fetch<{
          test_publishable_key: string
          test_secret_key: string
          live_publishable_key: string
          live_secret_key: string
        }>('/api/admin/settings/stripe', { headers: authHeaders() }).catch(() => ({ test_publishable_key: '', test_secret_key: '', live_publishable_key: '', live_secret_key: '' })),
        $fetch<{ mode: 'test' | 'live' }>('/api/admin/settings/stripe-mode', { headers: authHeaders() }).catch(() => ({ mode: 'test' as const })),
      ])
      form.value = { client_id: oauth.client_id ?? '', client_secret: oauth.client_secret ?? '' }
      pagespeedForm.value = { api_key: pagespeed.api_key ?? '' }
      googleAdsForm.value = {
        developer_token: googleAds.developer_token ?? '',
        client_id: googleAds.client_id ?? '',
        client_secret: googleAds.client_secret ?? '',
      }
      whoisForm.value = { api_key: whois.api_key ?? '' }
      dataforseoForm.value = { login: dataforseo.login ?? '', password: dataforseo.password ?? '' }
      accuweatherForm.value = { api_key: accuweather.api_key ?? '' }
      openRouterForm.value = {
        api_key: '',
        enabled: Boolean(openRouter.enabled),
        default_model: openRouter.default_model || 'anthropic/claude-haiku-4.5',
        has_stored_key: Boolean(openRouter.has_stored_key),
        models: {
          general: openRouter.models?.general ?? '',
          site_audit: openRouter.models?.site_audit ?? '',
          email_marketing: openRouter.models?.email_marketing ?? '',
          proposals: openRouter.models?.proposals ?? '',
          content: openRouter.models?.content ?? '',
          seo_research: openRouter.models?.seo_research ?? '',
        },
      }
      claudeForm.value = { api_key: claude.api_key ?? '', model: claude.model ?? '' }
      stripeForm.value = {
        test_publishable_key: stripe.test_publishable_key ?? '',
        test_secret_key: stripe.test_secret_key ?? '',
        live_publishable_key: stripe.live_publishable_key ?? '',
        live_secret_key: stripe.live_secret_key ?? '',
      }
      stripeMode.value = stripeModeResponse.mode === 'live' ? 'live' : 'test'
    } catch {
      // ignore partial load
    }
  },
  { immediate: true },
)

async function save() {
  error.value = ''
  success.value = false
  saving.value = true
  try {
    await $fetch('/api/admin/settings/google-oauth', {
      method: 'POST',
      body: {
        client_id: form.value.client_id,
        client_secret: form.value.client_secret,
      },
      headers: authHeaders(),
    })
    success.value = true
  } catch (e: unknown) {
    const err = e as { data?: { message?: string }; message?: string }
    error.value = err?.data?.message ?? err?.message ?? 'Failed to save'
  } finally {
    saving.value = false
  }
}

async function savePagespeed() {
  pagespeedError.value = ''
  pagespeedSuccess.value = false
  pagespeedSaving.value = true
  try {
    await $fetch('/api/admin/settings/pagespeed-api-key', {
      method: 'POST',
      body: { api_key: pagespeedForm.value.api_key },
      headers: authHeaders(),
    })
    pagespeedSuccess.value = true
  } catch (e: unknown) {
    const err = e as { data?: { message?: string }; message?: string }
    pagespeedError.value = err?.data?.message ?? err?.message ?? 'Failed to save'
  } finally {
    pagespeedSaving.value = false
  }
}

async function saveGoogleAdsToken() {
  googleAdsError.value = ''
  googleAdsSuccess.value = false
  googleAdsSaving.value = true
  try {
    await $fetch('/api/admin/settings/google-ads-developer-token', {
      method: 'POST',
      body: {
        developer_token: googleAdsForm.value.developer_token,
        client_id: googleAdsForm.value.client_id,
        client_secret: googleAdsForm.value.client_secret,
      },
      headers: authHeaders(),
    })
    googleAdsSuccess.value = true
  } catch (e: unknown) {
    const err = e as { data?: { message?: string }; message?: string }
    googleAdsError.value = err?.data?.message ?? err?.message ?? 'Failed to save'
  } finally {
    googleAdsSaving.value = false
  }
}

async function saveWhois() {
  whoisError.value = ''
  whoisSuccess.value = false
  whoisSaving.value = true
  try {
    await $fetch('/api/admin/settings/whois-api-key', {
      method: 'POST',
      body: { api_key: whoisForm.value.api_key },
      headers: authHeaders(),
    })
    whoisSuccess.value = true
  } catch (e: unknown) {
    const err = e as { data?: { message?: string }; message?: string }
    whoisError.value = err?.data?.message ?? err?.message ?? 'Failed to save'
  } finally {
    whoisSaving.value = false
  }
}

async function testDataForSeo() {
  dataforseoTestMessage.value = ''
  dataforseoTestOk.value = false
  dataforseoError.value = ''
  dataforseoTesting.value = true
  try {
    const res = await $fetch<{ ok?: boolean; message?: string; balanceUsd?: number; apiLogin?: string }>(
      '/api/admin/settings/dataforseo/test',
      {
        method: 'POST',
        body: {
          login: dataforseoForm.value.login,
          password: dataforseoForm.value.password,
        },
        headers: authHeaders(),
      },
    )
    dataforseoTestOk.value = true
    const parts = [res.message ?? 'Connection OK.']
    if (typeof res.balanceUsd === 'number') parts.push(`Balance: $${res.balanceUsd.toFixed(2)}.`)
    if (res.apiLogin) parts.push(`API login on file: ${res.apiLogin}.`)
    dataforseoTestMessage.value = parts.join(' ')
  } catch (e: unknown) {
    const err = e as { data?: { message?: string }; message?: string }
    dataforseoTestOk.value = false
    dataforseoTestMessage.value = err?.data?.message ?? err?.message ?? 'Test failed.'
  } finally {
    dataforseoTesting.value = false
  }
}

async function saveDataForSeo() {
  dataforseoError.value = ''
  dataforseoSuccess.value = false
  dataforseoTestMessage.value = ''
  dataforseoSaving.value = true
  try {
    await $fetch('/api/admin/settings/dataforseo', {
      method: 'POST',
      body: { login: dataforseoForm.value.login, password: dataforseoForm.value.password },
      headers: authHeaders(),
    })
    dataforseoSuccess.value = true
  } catch (e: unknown) {
    const err = e as { data?: { message?: string }; message?: string }
    dataforseoError.value = err?.data?.message ?? err?.message ?? 'Failed to save'
  } finally {
    dataforseoSaving.value = false
  }
}

async function saveOpenRouter() {
  openRouterError.value = ''
  openRouterSuccess.value = false
  openRouterTestMessage.value = ''
  openRouterSaving.value = true
  try {
    await $fetch('/api/admin/settings/openrouter', {
      method: 'POST',
      body: {
        api_key: openRouterForm.value.api_key,
        enabled: openRouterForm.value.enabled,
        default_model: openRouterForm.value.default_model,
        models: openRouterForm.value.models,
      },
      headers: authHeaders(),
    })
    openRouterSuccess.value = true
    openRouterForm.value.api_key = ''
    openRouterForm.value.has_stored_key = true
  } catch (e: unknown) {
    const err = e as { data?: { message?: string }; message?: string }
    openRouterError.value = err?.data?.message ?? err?.message ?? 'Failed to save'
  } finally {
    openRouterSaving.value = false
  }
}

async function testOpenRouter() {
  openRouterTestMessage.value = ''
  openRouterTestOk.value = false
  openRouterTesting.value = true
  try {
    const res = await $fetch<{ ok: boolean; provider: string; model: string; sample: string }>(
      '/api/admin/settings/openrouter-test',
      { method: 'POST', body: { feature: 'general' }, headers: authHeaders() },
    )
    openRouterTestOk.value = true
    openRouterTestMessage.value = `OK via ${res.provider} · ${res.model} — ${res.sample}`
  } catch (e: unknown) {
    const err = e as { data?: { message?: string }; message?: string }
    openRouterTestMessage.value = err?.data?.message ?? err?.message ?? 'Test failed'
  } finally {
    openRouterTesting.value = false
  }
}

async function saveClaude() {
  claudeError.value = ''
  claudeSuccess.value = false
  claudeSaving.value = true
  try {
    await $fetch('/api/admin/settings/claude', {
      method: 'POST',
      body: { api_key: claudeForm.value.api_key, model: claudeForm.value.model },
      headers: authHeaders(),
    })
    claudeSuccess.value = true
  } catch (e: unknown) {
    const err = e as { data?: { message?: string }; message?: string }
    claudeError.value = err?.data?.message ?? err?.message ?? 'Failed to save'
  } finally {
    claudeSaving.value = false
  }
}

async function saveAccuWeather() {
  accuweatherError.value = ''
  accuweatherSuccess.value = false
  accuweatherSaving.value = true
  try {
    await $fetch('/api/admin/settings/accuweather', {
      method: 'POST',
      body: { api_key: accuweatherForm.value.api_key },
      headers: authHeaders(),
    })
    accuweatherSuccess.value = true
  } catch (e: unknown) {
    const err = e as { data?: { message?: string }; message?: string }
    accuweatherError.value = err?.data?.message ?? err?.message ?? 'Failed to save'
  } finally {
    accuweatherSaving.value = false
  }
}

async function saveStripe() {
  stripeError.value = ''
  stripeSuccess.value = false
  stripeSaving.value = true
  try {
    await $fetch('/api/admin/settings/stripe', {
      method: 'POST',
      body: {
        test_publishable_key: stripeForm.value.test_publishable_key,
        test_secret_key: stripeForm.value.test_secret_key,
        live_publishable_key: stripeForm.value.live_publishable_key,
        live_secret_key: stripeForm.value.live_secret_key,
      },
      headers: authHeaders(),
    })
    stripeSuccess.value = true
  } catch (e: unknown) {
    const err = e as { data?: { message?: string }; message?: string }
    stripeError.value = err?.data?.message ?? err?.message ?? 'Failed to save'
  } finally {
    stripeSaving.value = false
  }
}
</script>
