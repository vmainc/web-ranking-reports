#!/usr/bin/env node
/**
 * Marketing unsubscribe: `marketing_email_suppressions` + crm_contact_points kind.
 * Run from apps/web: node scripts/add-marketing-unsubscribe-collections.mjs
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
  return (await res.json()).token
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
    /* keep */
  }
  const err = new Error(`HTTP ${res.status} creating ${payload.name}:\n${detail}`)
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
    if (isNameExistsError(e1)) return
    const after = await listCollections(token)
    if (after.some((c) => c.name === payload.name)) {
      console.warn(`Create reported error but ${payload.name} exists; continuing.`)
      return
    }
    if (payload.indexes?.length) {
      console.warn(`Create with indexes failed; retrying without indexes.\n`, String(e1.message || e1).slice(0, 800))
      await postCollection(token, { ...payload, indexes: [] })
      console.log(`Created collection: ${payload.name} (without indexes)`)
      return
    }
    throw e1
  }
}

async function main() {
  const token = await auth()
  let collections = await listCollections(token)

  const usersCol = collections.find((c) => c.name === 'users')
  const crmCol = collections.find((c) => c.name === 'crm_clients')
  const contactPoints = collections.find((c) => c.name === 'crm_contact_points')

  if (!usersCol || !crmCol) {
    console.error('users and crm_clients collections required.')
    process.exit(1)
  }

  // Skip unique (user, email) index — flaky on some PB versions; app enforces upsert by filter.
  await ensureCollection(token, {
    name: 'marketing_email_suppressions',
    type: 'base',
    listRule: '',
    viewRule: '',
    createRule: '',
    updateRule: '',
    deleteRule: '',
    schema: [
      {
        name: 'user',
        type: 'relation',
        required: true,
        options: { collectionId: usersCol.id, maxSelect: 1, cascadeDelete: true },
      },
      { name: 'email', type: 'text', required: true, options: { min: 3, max: 320 } },
      { name: 'unsubscribed_at', type: 'text', required: true, options: { min: 10, max: 40 } },
      {
        name: 'client',
        type: 'relation',
        required: false,
        options: { collectionId: crmCol.id, maxSelect: 1, cascadeDelete: false },
      },
      {
        name: 'source',
        type: 'select',
        required: false,
        options: { maxSelect: 1, values: ['link', 'admin'] },
      },
    ],
    indexes: ['CREATE INDEX idx_mkt_sup_user ON marketing_email_suppressions (user)'],
  })

  collections = await listCollections(token)

  if (contactPoints) {
    const schema = Array.isArray(contactPoints.schema) ? contactPoints.schema : []
    const kindField = schema.find((f) => f?.name === 'kind')
    if (kindField?.options?.values && Array.isArray(kindField.options.values)) {
      const values = kindField.options.values
      const toAdd = ['marketing_unsubscribed', 'marketing_resubscribed']
      let changed = false
      for (const v of toAdd) {
        if (!values.includes(v)) {
          values.push(v)
          changed = true
        }
      }
      if (changed) {
        const patchRes = await fetch(`${PB_URL}/api/collections/${contactPoints.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: token },
          body: JSON.stringify({ schema }),
        })
        if (!patchRes.ok) throw new Error(await patchRes.text())
        console.log('Updated crm_contact_points.kind with marketing_unsubscribed / marketing_resubscribed')
      } else {
        console.log('crm_contact_points.kind already includes marketing kinds.')
      }
    }
  } else {
    console.warn('crm_contact_points not found — add marketing kinds when CRM is installed.')
  }
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})