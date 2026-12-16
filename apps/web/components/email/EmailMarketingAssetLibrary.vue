<template>
  <section class="rounded-xl border border-surface-200 bg-surface-50/80 p-4">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h3 class="text-sm font-semibold text-surface-900">Image library</h3>
        <p class="mt-0.5 text-xs text-surface-500">
          Images are hosted on your app domain with HTTPS so inbox clients can load them. Prefer 560px wide, under 2MB.
        </p>
      </div>
      <button
        type="button"
        class="text-xs font-semibold text-primary-600 hover:underline disabled:opacity-50"
        :disabled="loading"
        @click="loadAssets"
      >
        Refresh
      </button>
    </div>

    <p v-if="setupMessage" class="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950">
      {{ setupMessage }}
    </p>

    <div class="mt-3 flex flex-wrap gap-2">
      <label
        class="cursor-pointer rounded-lg border border-surface-300 bg-white px-3 py-2 text-xs font-semibold text-surface-900 hover:bg-surface-50"
      >
        {{ uploading ? 'Uploading…' : 'Upload image' }}
        <input type="file" accept="image/jpeg,image/png,image/gif,image/webp" class="sr-only" :disabled="uploading" @change="onFilePick" />
      </label>
    </div>

    <form
      class="mt-4 rounded-lg border border-surface-300 bg-white p-3 shadow-sm space-y-2"
      @submit.prevent="generateImage"
    >
      <p class="text-xs font-semibold text-surface-900">Generate with AI (OpenAI)</p>
      <textarea
        v-model="aiPrompt"
        rows="3"
        class="w-full rounded-lg border border-surface-300 bg-white px-3 py-2 text-sm text-surface-900 placeholder:text-surface-500 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/25"
        placeholder="e.g. Friendly hero photo for a spring SEO newsletter, blue brand tones, no text in the image"
      />
      <button
        type="submit"
        class="rounded-lg bg-primary-600 px-3 py-2 text-xs font-semibold text-white hover:bg-primary-500 disabled:opacity-50"
        :disabled="generating || !aiPrompt.trim()"
      >
        {{ generating ? 'Generating…' : 'Generate image' }}
      </button>
      <p class="text-xs leading-relaxed text-surface-600">
        Requires
        <code class="rounded bg-surface-100 px-1 py-0.5 text-[11px] font-mono text-surface-800">OPENAI_API_KEY</code>
        on the server. Review AI images before sending.
      </p>
    </form>

    <p
      v-if="actionMessage"
      class="mt-2 rounded-lg px-3 py-2 text-xs"
      :class="actionOk ? 'border border-emerald-200 bg-emerald-50 text-emerald-900' : 'border border-red-200 bg-red-50 text-red-800'"
    >
      {{ actionMessage }}
    </p>

    <div v-if="loading" class="mt-4 py-6 text-center text-xs text-surface-500">Loading library…</div>
    <p v-else-if="!assets.length && !setupMessage" class="mt-4 text-xs text-surface-500">No images yet. Upload or generate one.</p>
    <ul v-else class="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
      <li v-for="a in assets" :key="a.id" class="rounded-lg border border-surface-200 bg-white p-2 shadow-sm">
        <div class="aspect-video overflow-hidden rounded-md bg-surface-100">
          <img :src="a.public_url" :alt="a.alt_text || a.name" class="h-full w-full object-cover" loading="lazy" />
        </div>
        <p class="mt-2 truncate text-xs font-medium text-surface-900" :title="a.name">{{ a.name }}</p>
        <div class="mt-2 flex flex-wrap gap-1">
          <button
            type="button"
            class="rounded border border-primary-200 bg-primary-50 px-2 py-1 text-[11px] font-semibold text-primary-800 hover:bg-primary-100"
            @click="insert(a)"
          >
            Insert
          </button>
          <button
            type="button"
            class="rounded border border-surface-200 px-2 py-1 text-[11px] font-medium text-surface-600 hover:bg-surface-50"
            @click="copyUrl(a)"
          >
            Copy URL
          </button>
          <button
            type="button"
            class="rounded border border-red-200 px-2 py-1 text-[11px] font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
            :disabled="deletingId === a.id"
            @click="remove(a)"
          >
            Delete
          </button>
        </div>
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
import { getApiErrorMessage } from '~/utils/apiError'

export type EmailMarketingAssetItem = {
  id: string
  name: string
  alt_text: string
  public_token: string
  public_url: string
  source: 'upload' | 'generated'
  created: string
}

const emit = defineEmits<{
  insert: [html: string]
}>()

const pb = usePocketbase()
const assets = ref<EmailMarketingAssetItem[]>([])
const loading = ref(true)
const uploading = ref(false)
const generating = ref(false)
const deletingId = ref<string | null>(null)
const setupMessage = ref('')
const actionMessage = ref('')
const actionOk = ref(false)
const aiPrompt = ref('')

function authHeaders(): Record<string, string> {
  const token = pb.authStore.token
  return token ? { Authorization: `Bearer ${token}` } : {}
}

async function loadAssets() {
  loading.value = true
  setupMessage.value = ''
  try {
    const data = await $fetch<{ assets: EmailMarketingAssetItem[] }>('/api/email-marketing/assets', {
      headers: authHeaders(),
    })
    assets.value = data.assets ?? []
  } catch (e: unknown) {
    assets.value = []
    const fe = e as { status?: number; statusCode?: number }
    const code = fe.status ?? fe.statusCode
    if (code === 503) {
      setupMessage.value = getApiErrorMessage(e)
    }
  } finally {
    loading.value = false
  }
}

function buildInsertHtml(a: EmailMarketingAssetItem): string {
  const alt = (a.alt_text || a.name || 'Image').replace(/"/g, '&quot;')
  const url = a.public_url
  return `<p style="margin:16px 0;text-align:center;"><img src="${url}" alt="${alt}" width="560" style="max-width:100%;height:auto;display:inline-block;border:0;" /></p>`
}

function insert(a: EmailMarketingAssetItem) {
  emit('insert', buildInsertHtml(a))
  actionOk.value = true
  actionMessage.value = `Inserted “${a.name}” into the email body.`
}

async function copyUrl(a: EmailMarketingAssetItem) {
  actionMessage.value = ''
  if (!import.meta.client) return
  try {
    await navigator.clipboard.writeText(a.public_url)
    actionOk.value = true
    actionMessage.value = 'Image URL copied.'
  } catch {
    actionOk.value = false
    actionMessage.value = 'Could not copy — select from the img src in HTML instead.'
  }
}

async function onFilePick(ev: Event) {
  const input = ev.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  actionMessage.value = ''
  uploading.value = true
  try {
    const formData = new FormData()
    formData.append('file', file)
    formData.append('name', file.name.replace(/\.[^.]+$/, '') || 'Email image')
    const data = await $fetch<{ asset: EmailMarketingAssetItem }>('/api/email-marketing/assets', {
      method: 'POST',
      headers: authHeaders(),
      body: formData,
    })
    if (data.asset) {
      assets.value = [data.asset, ...assets.value.filter((x) => x.id !== data.asset.id)]
      actionOk.value = true
      actionMessage.value = `Uploaded “${data.asset.name}”.`
    }
  } catch (e: unknown) {
    actionOk.value = false
    actionMessage.value = getApiErrorMessage(e) || 'Upload failed.'
  } finally {
    uploading.value = false
  }
}

async function generateImage() {
  actionMessage.value = ''
  generating.value = true
  try {
    const data = await $fetch<{ asset: EmailMarketingAssetItem }>('/api/email-marketing/assets/generate', {
      method: 'POST',
      headers: authHeaders(),
      body: { prompt: aiPrompt.value.trim() },
    })
    if (data.asset) {
      assets.value = [data.asset, ...assets.value]
      actionOk.value = true
      actionMessage.value = `Generated “${data.asset.name}”. Click Insert when ready.`
    }
  } catch (e: unknown) {
    actionOk.value = false
    actionMessage.value = getApiErrorMessage(e) || 'Generation failed.'
  } finally {
    generating.value = false
  }
}

async function remove(a: EmailMarketingAssetItem) {
  if (!import.meta.client) return
  if (!window.confirm(`Delete “${a.name}” from your library? Links already sent in old campaigns may break.`)) return
  deletingId.value = a.id
  try {
    await $fetch(`/api/email-marketing/assets/${encodeURIComponent(a.id)}`, {
      method: 'DELETE',
      headers: authHeaders(),
    })
    assets.value = assets.value.filter((x) => x.id !== a.id)
    actionOk.value = true
    actionMessage.value = 'Deleted.'
  } catch (e: unknown) {
    actionOk.value = false
    actionMessage.value = getApiErrorMessage(e) || 'Delete failed.'
  } finally {
    deletingId.value = null
  }
}

onMounted(() => {
  void loadAssets()
})
</script>