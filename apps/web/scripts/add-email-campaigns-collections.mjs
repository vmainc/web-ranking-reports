#!/usr/bin/env node
/**
 * Create PocketBase collections `email_campaigns` and `email_recipients`.
 * Run: node scripts/add-email-campaigns-collections.mjs
 * Env: PB_URL / POCKETBASE_URL, PB_ADMIN_EMAIL, PB_ADMIN_PASSWORD
 * VPS: ../infra/run-email-campaigns-collections.sh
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
  if (res.ok) return { created: true, body: text }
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
    return 'exists'
  }
  try {
    await postCollection(token, payload)
    console.log(`Created collection: ${payload.name}`)
    return 'created'
  } catch (e1) {
    if (isNameExistsError(e1)) {
      console.log(`Collection already exists: ${payload.name}`)
      return 'exists'
    }
    const after = await listCollections(token)
    if (after.some((c) => c.name === payload.name)) {
      console.warn(`Create reported error but ${payload.name} exists; continuing.`)
      return 'exists'
    }
    if (payload.indexes?.length) {
      console.warn(`Create with indexes failed; retrying without indexes.\n`, String(e1.message || e1).slice(0, 800))
      try {
        await postCollection(token, { ...payload, indexes: [] })
        console.log(`Created collection: ${payload.name} (without indexes)`)
        return 'created'
      } catch (e2) {
        if (isNameExistsError(e2)) return 'exists'
        const after2 = await listCollections(token)
        if (after2.some((c) => c.name === payload.name)) {
          console.warn(`Retry failed but ${payload.name} exists; continuing.`)
          return 'exists'
        }
        throw e2
      }
    }
    throw e1
  }
}

async function main() {
  const token = await auth()
  let collections = await listCollections(token)

  const usersCol = collections.find((c) => c.name === 'users')
  const crmCol = collections.find((c) => c.name === 'crm_clients')
  if (!usersCol || !crmCol) {
    console.error('users and crm_clients collections required.')
    process.exit(1)
  }

  await ensureCollection(token, {
    name: 'email_campaigns',
    type: 'base',
    listRule: '',
    viewRule: '',
    createRule: '',
    updateRule: '',
    deleteRule: '',
    schema: [
      { name: 'name', type: 'text', required: true, options: { min: 1, max: 200 } },
      { name: 'subject', type: 'text', required: true, options: { min: 1, max: 500 } },
      { name: 'body_html', type: 'text', required: true, options: { min: 1, max: 200000 } },
      {
        name: 'status',
        type: 'select',
        required: true,
        options: { maxSelect: 1, values: ['draft', 'scheduled', 'sending', 'sent'] },
      },
      { name: 'send_at', type: 'text', required: false, options: { min: 0, max: 40 } },
      { name: 'sent_at', type: 'text', required: false, options: { min: 0, max: 40 } },
      {
        name: 'created_by',
        type: 'relation',
        required: true,
        options: { collectionId: usersCol.id, maxSelect: 1, cascadeDelete: false },
      },
    ],
    indexes: [
      'CREATE INDEX idx_email_campaigns_created_by ON email_campaigns (created_by)',
      'CREATE INDEX idx_email_campaigns_status_send ON email_campaigns (status, send_at)',
    ],
  })

  collections = await listCollections(token)
  const campaignsCol = collections.find((c) => c.name === 'email_campaigns')
  if (!campaignsCol) {
    console.error('email_campaigns missing after create attempt.')
    process.exit(1)
  }

  await ensureCollection(token, {
    name: 'email_recipients',
    type: 'base',
    listRule: '',
    viewRule: '',
    createRule: '',
    updateRule: '',
    deleteRule: '',
    schema: [
      {
        name: 'campaign',
        type: 'relation',
        required: true,
        options: { collectionId: campaignsCol.id, maxSelect: 1, cascadeDelete: true },
      },
      {
        name: 'contact',
        type: 'relation',
        required: true,
        options: { collectionId: crmCol.id, maxSelect: 1, cascadeDelete: false },
      },
      { name: 'email', type: 'text', required: true, options: { min: 3, max: 320 } },
      {
        name: 'status',
        type: 'select',
        required: true,
        options: { maxSelect: 1, values: ['pending', 'sent', 'failed'] },
      },
      { name: 'sent_at', type: 'text', required: false, options: { min: 0, max: 40 } },
    ],
    indexes: [
      'CREATE INDEX idx_email_recipients_campaign ON email_recipients (campaign)',
      'CREATE INDEX idx_email_recipients_campaign_status ON email_recipients (campaign, status)',
    ],
  })

  console.log('Done.')
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})