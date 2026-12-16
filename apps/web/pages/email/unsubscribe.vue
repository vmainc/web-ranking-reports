<template>
  <div class="mx-auto flex min-h-[70vh] max-w-lg flex-col justify-center px-4 py-12">
  <div class="rounded-xl border border-surface-200 bg-white p-8 shadow-sm">
      <h1 class="text-xl font-semibold text-surface-900">Email preferences</h1>

      <p v-if="loading" class="mt-4 text-sm text-surface-600">Loading…</p>

      <template v-else-if="error">
        <p class="mt-4 text-sm text-red-600">{{ error }}</p>
      </template>

      <template v-else-if="done || preview?.alreadyUnsubscribed">
        <p class="mt-4 text-sm text-surface-700">
          <strong>{{ preview?.emailHint || 'This address' }}</strong> will not receive marketing campaign emails
          from <strong>{{ preview?.agencyName || 'this agency' }}</strong>.
        </p>
        <p class="mt-3 text-sm text-surface-500">
          Service messages such as reports or proposals may still be sent when your agency sends them to you directly.
        </p>
      </template>

      <template v-else-if="preview">
        <p class="mt-4 text-sm text-surface-700">
          Stop marketing campaign emails to <strong>{{ preview.emailHint }}</strong> from
          <strong>{{ preview.agencyName }}</strong>?
        </p>
        <p class="mt-3 text-sm text-surface-500">
          One-on-one emails from your agency (reports, proposals) are not affected.
        </p>
        <button
          type="button"
          class="mt-6 w-full rounded-lg bg-surface-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-surface-700 disabled:opacity-50"
          :disabled="submitting"
          @click="confirmUnsubscribe"
        >
          {{ submitting ? 'Saving…' : 'Unsubscribe from campaign emails' }}
        </button>
      </template>
    </div>
    <p class="mt-6 text-center text-xs text-surface-500">
      <NuxtLink to="/" class="text-primary-600 hover:underline">Web Ranking Reports</NuxtLink>
    </p>
  </div>
</template>

<script setup lang="ts">
definePageMeta({ layout: 'default' })

const route = useRoute()
const token = computed(() => {
  const t = route.query.t
  return typeof t === 'string' ? t.trim() : ''
})

const loading = ref(true)
const submitting = ref(false)
const error = ref('')
const done = ref(false)
const preview = ref<{ agencyName: string; emailHint: string; alreadyUnsubscribed: boolean } | null>(null)

async function loadPreview() {
  if (!token.value) {
    const hadCacheBust = typeof route.query.__r === 'string'
    error.value = hadCacheBust
      ? 'This unsubscribe link lost its token after a page reload. Open the Unsubscribe link again from the original email (or use your mail app’s one-click unsubscribe).'
      : 'This unsubscribe link is missing required information. Use the Unsubscribe link in the campaign email you received.'
    loading.value = false
    return
  }
  try {
    preview.value = await $fetch('/api/marketing/unsubscribe', {
      query: { t: token.value },
    })
  } catch (e: unknown) {
    const err = e as { data?: { message?: string }; message?: string }
    error.value = err?.data?.message ?? err?.message ?? 'Could not load this unsubscribe link.'
  } finally {
    loading.value = false
  }
}

async function confirmUnsubscribe() {
  if (!token.value) return
  submitting.value = true
  error.value = ''
  try {
    await $fetch('/api/marketing/unsubscribe', {
      method: 'POST',
      body: { token: token.value },
    })
    done.value = true
    if (preview.value) preview.value = { ...preview.value, alreadyUnsubscribed: true }
  } catch (e: unknown) {
    const err = e as { data?: { message?: string }; message?: string }
    error.value = err?.data?.message ?? err?.message ?? 'Unsubscribe failed. Try again or contact the sender.'
  } finally {
    submitting.value = false
  }
}

onMounted(() => {
  loadPreview()
})
</script>