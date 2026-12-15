#!/usr/bin/env node
/**
 * Create PocketBase collection `email_marketing_assets` (per-workspace email image library).
 * Run: node scripts/add-email-marketing-assets-collection.mjs
 */
import { readFileSync, existsSync } from 'fs'
import { dirname, join } from 'path'
import { fileURLToPath } from 'url'

function loadEnvFile(envPath) {
  if (!existsSync(envPath)) return
  const content = readFileSync(envPath, 'utf8')
  for (const line of content.split('\n')) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/)
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '').trim()
  }
}

const scriptDir = dirname(fileURLToPath(import.meta.url))
loadEnvFile(join(scriptDir, '..', '.env'))
loadEnvFile(join(scriptDir, '..', '..', '..', 'infra', '.env'))

const PB_URL = (process.env.POCKETBASE_URL || process.env.PB_URL || 'http://127.0.0.1:8090').replace(/\/+$/, '')
const ADMIN_EMAIL = process.env.POCKETBASE_ADMIN_EMAIL || process.env.PB_ADMIN_EMAIL
const ADMIN_PASSWORD = process.env.POCKETBASE_ADMIN_PASSWORD || process.env.PB_ADMIN_PASSWORD

if (!ADMIN_EMAIL || !ADMIN_PASSWORD) {
  console.error('Set PB_ADMIN_EMAIL and PB_ADMIN_PASSWORD.')
  process.exit(1)
}

async function auth() {
  const res = await fetch(`${PB_URL}/api/admins/auth-with-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identity: ADMIN_EMAIL, password: ADMIN_PASSWORD }),
  })
  if (!res.ok) throw new Error(await res.text())
  const data = await res.json()
  return data.token
}

async function listCollections(token) {
  const listRes = await fetch(`${PB_URL}/api/collections?perPage=500`, { headers: { Authorization: token } })
  if (!listRes.ok) throw new Error(`List collections failed: ${await listRes.text()}`)
  const raw = await listRes.json()
  return Array.isArray(raw) ? raw : raw.items || []
}

function isNameExistsError(err) {
  const s = String(err?.message || err || '')
  return /validation_collection_name_exists|Collection name must be unique/i.test(s)
}

async function postCollection(token, payload) {
  const res = await fetch(`${PB_URL}/api/collections`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: token },
    body: JSON.stringify(payload),
  })
  const text = await res.text()
  if (res.ok) return
  let detail = text
  try {
    detail = JSON.stringify(JSON.parse(text), null, 2)
  } catch {
    /* keep raw */
  }
  const err = new Error(`HTTP ${res.status} creating ${payload.name}:\n${detail}`)
  err.status = res.status
  throw err
}

async function ensureCollection(token, payload) {
  const cols = await listCollections(token)
  if (cols.some((c) => c.name === payload.name)) {
    console.log(`${payload.name} already exists.`)
    return
  }
  try {
    await postCollection(token, payload)
    console.log(`Created collection: ${payload.name}`)
  } catch (e1) {
    if (isNameExistsError(e1)) {
      console.log(`Collection already exists: ${payload.name}`)
      return
    }
    if (payload.indexes?.length) {
      console.warn(`Create with indexes failed; retrying without indexes.`)
      await postCollection(token, { ...payload, indexes: [] })
      console.log(`Created collection: ${payload.name} (without indexes)`)
      return
    }
    throw e1
  }
}

async function main() {
  const token = await auth()
  const collections = await listCollections(token)
  const usersCol = collections.find((c) => c.name === 'users')
  if (!usersCol) {
    console.error('users collection required.')
    process.exit(1)
  }

  await ensureCollection(token, {
    name: 'email_marketing_assets',
    type: 'base',
    listRule: '',
    viewRule: '',
    createRule: '',
    updateRule: '',
    deleteRule: '',
    schema: [
      {
        name: 'created_by',
        type: 'relation',
        required: true,
        options: { collectionId: usersCol.id, maxSelect: 1, cascadeDelete: false },
      },
      { name: 'name', type: 'text', required: true, options: { min: 1, max: 200 } },
      { name: 'alt_text', type: 'text', required: false, options: { min: 0, max: 500 } },
      {
        name: 'file',
        type: 'file',
        required: true,
        options: {
          maxSelect: 1,
          maxSize: 2097152,
          mimeTypes: ['image/jpeg', 'image/png', 'image/gif', 'image/webp'],
        },
      },
      { name: 'public_token', type: 'text', required: true, options: { min: 12, max: 80 } },
      {
        name: 'source',
        type: 'select',
        required: true,
        options: { maxSelect: 1, values: ['upload', 'generated'] },
      },
    ],
    indexes: [
      'CREATE UNIQUE INDEX idx_email_marketing_assets_token ON email_marketing_assets (public_token)',
      'CREATE INDEX idx_email_marketing_assets_owner ON email_marketing_assets (created_by)',
    ],
  })

  console.log('Done.')
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})