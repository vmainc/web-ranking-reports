#!/usr/bin/env node
/**
 * After `nuxt build`, start the production server and assert HTML has zero
 * `<link rel="prefetch" as="script">` tags for `/_nuxt` assets.
 *
 * Usage (from apps/web):
 *   node scripts/check-no-nuxt-prefetch.mjs
 *   node scripts/check-no-nuxt-prefetch.mjs --base http://127.0.0.1:3000
 */
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'

const scriptDir = dirname(fileURLToPath(import.meta.url))
const webRoot = join(scriptDir, '..')
const serverEntry = join(webRoot, '.output/server/index.mjs')

function argValue(flag) {
  const i = process.argv.indexOf(flag)
  return i >= 0 ? process.argv[i + 1] : ''
}

const LINK_TAG_RE = /<link\b[^>]*>/gi

function attrValue(tagHtml, name) {
  const re = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i')
  const m = re.exec(tagHtml)
  return (m?.[1] ?? m?.[2] ?? m?.[3] ?? '').trim()
}

function isNuxtScriptPrefetchLink(tagHtml) {
  const rel = attrValue(tagHtml, 'rel').toLowerCase()
  if (rel !== 'prefetch') return false
  const asAttr = attrValue(tagHtml, 'as').toLowerCase()
  if (asAttr && asAttr !== 'script') return false
  const href = attrValue(tagHtml, 'href')
  return href.includes('/_nuxt/') || asAttr === 'script'
}

function findPrefetchTags(html) {
  return (html.match(LINK_TAG_RE) || []).filter(isNuxtScriptPrefetchLink)
}

async function fetchHtml(base, path) {
  const res = await fetch(`${base}${path}`, { redirect: 'manual' })
  const html = await res.text()
  return { status: res.status, html }
}

async function waitForHealth(base, attempts = 40) {
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(`${base}/`)
      if (res.ok || res.status === 302 || res.status === 401) return
    } catch {
      /* retry */
    }
    await delay(250)
  }
  throw new Error(`Server at ${base} did not become ready`)
}

async function main() {
  const providedBase = argValue('--base')
  let child = null
  let base = providedBase

  if (!base) {
    if (!existsSync(serverEntry)) {
      throw new Error(`Missing ${serverEntry}. Run npm run build first.`)
    }
    const port = process.env.PREFETCH_CHECK_PORT || '4317'
    base = `http://127.0.0.1:${port}`
    child = spawn(process.execPath, [serverEntry], {
      cwd: webRoot,
      env: {
        ...process.env,
        HOST: '127.0.0.1',
        NITRO_HOST: '127.0.0.1',
        PORT: port,
        NITRO_PORT: port,
        NUXT_PUBLIC_POCKETBASE_URL: process.env.NUXT_PUBLIC_POCKETBASE_URL || 'http://127.0.0.1:8090',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    child.stdout.on('data', () => {})
    child.stderr.on('data', () => {})
  }

  try {
    await waitForHealth(base)
    const paths = ['/', '/auth/login']
    let failed = false
    for (const path of paths) {
      const { status, html } = await fetchHtml(base, path)
      const tags = findPrefetchTags(html)
      console.log(`${path} status=${status} prefetch_script_tags=${tags.length}`)
      if (tags.length) {
        failed = true
        for (const tag of tags) console.error(`  ${tag}`)
      }
      if (!html.includes('/_nuxt/')) {
        console.warn(`  warning: ${path} HTML did not include /_nuxt/ assets`)
      }
    }
    if (failed) {
      throw new Error('Found rel="prefetch" as="script" tags in production HTML')
    }
    console.log('OK: zero Nuxt script prefetch tags')
  } finally {
    if (child) {
      child.kill('SIGTERM')
    }
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e)
  process.exit(1)
})
