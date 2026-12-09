#!/usr/bin/env node
/**
 * Reassign PocketBase records from one app user to another (sites, subscriptions, CRM `user`, etc.).
 *
 * Usage:
 *   cd apps/web
 *   POCKETBASE_URL=https://pb.webrankingreports.com \
 *   POCKETBASE_ADMIN_EMAIL=... POCKETBASE_ADMIN_PASSWORD=... \
 *   FROM_EMAIL=someone@example.com TO_EMAIL=doughigson@gmail.com \
 *   node scripts/reassign-user-ownership.mjs
 *
 * Dry run: DRY_RUN=1 node scripts/reassign-user-ownership.mjs ...
 */

import PocketBase from 'pocketbase';
import { readFileSync, existsSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

function loadEnv() {
  const dir = dirname(fileURLToPath(import.meta.url));
  const envPath = join(dir, '..', '.env');
  if (!existsSync(envPath)) return;
  const content = readFileSync(envPath, 'utf8');
  for (const line of content.split('\n')) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '').trim();
  }
}
loadEnv();

const PB_URL = (process.env.POCKETBASE_URL || process.env.PB_URL || 'http://127.0.0.1:8090').replace(/\/+$/, '');
const ADMIN_EMAIL = process.env.POCKETBASE_ADMIN_EMAIL || process.env.PB_ADMIN_EMAIL;
const ADMIN_PASSWORD = process.env.POCKETBASE_ADMIN_PASSWORD || process.env.PB_ADMIN_PASSWORD;
const FROM_EMAIL = (process.env.FROM_EMAIL || '').trim().toLowerCase();
const TO_EMAIL = (process.env.TO_EMAIL || '').trim().toLowerCase();
const DRY_RUN = process.env.DRY_RUN === '1' || process.env.DRY_RUN === 'true';
const DEMOTE_FROM_USER = process.env.DEMOTE_FROM_USER !== '0';

if (!ADMIN_EMAIL || !ADMIN_PASSWORD || !FROM_EMAIL || !TO_EMAIL) {
  console.error('Set POCKETBASE_ADMIN_*, FROM_EMAIL, TO_EMAIL');
  process.exit(1);
}

const pb = new PocketBase(PB_URL);

async function adminAuth() {
  const res = await fetch(`${PB_URL}/api/admins/auth-with-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identity: ADMIN_EMAIL, password: ADMIN_PASSWORD }),
  });
  const data = await res.json();
  if (!res.ok) {
    console.error('Admin auth failed', data);
    process.exit(1);
  }
  pb.authStore.save(data.token, data.admin);
}

async function userByEmail(email) {
  const filter = `email="${email.replace(/"/g, '\\"')}"`;
  const list = await pb.collection('users').getList(1, 1, { filter });
  return list.items?.[0] || null;
}

async function reassignCollection(name, fromId, toId) {
  try {
    const rows = await pb.collection(name).getFullList({ filter: `user = "${fromId}"` });
    if (!rows.length) return 0;
    let moved = 0;
    for (const row of rows) {
      if (DRY_RUN) {
        console.log(`[dry] ${name} ${row.id} user ${fromId} -> ${toId}`);
        moved += 1;
        continue;
      }
      try {
        await pb.collection(name).update(row.id, { user: toId });
        moved += 1;
      } catch (e) {
        const code = e?.response?.data?.user?.code || e?.data?.user?.code;
        if (name === 'subscriptions' && code === 'validation_not_unique') {
          console.warn(`${name} ${row.id}: target user already has a subscription — deleting redundant row`);
          await pb.collection(name).delete(row.id);
          moved += 1;
        } else {
          console.warn(`${name} ${row.id}:`, e?.message || e);
        }
      }
    }
    return moved;
  } catch (e) {
    if (String(e?.message || e).includes("wasn't found")) return 0;
    console.warn(`${name}:`, e?.message || e);
    return 0;
  }
}

async function mergeAppSettingsOwnerKeys(fromId, toId) {
  const rows = await pb.collection('app_settings').getFullList();
  let touched = 0;
  for (const row of rows) {
    const val = row.value;
    if (!val || typeof val !== 'object' || Array.isArray(val)) continue;
    if (!(fromId in val)) continue;
    const next = { ...val };
    const fromData = next[fromId];
    if (toId in next && Array.isArray(next[toId]) && Array.isArray(fromData)) {
      next[toId] = [...fromData, ...next[toId]].slice(0, 50);
    } else if (!(toId in next)) {
      next[toId] = fromData;
    }
    delete next[fromId];
    touched += 1;
    if (DRY_RUN) console.log(`[dry] app_settings ${row.key}: move owner key ${fromId} -> ${toId}`);
    else await pb.collection('app_settings').update(row.id, { value: next });
  }
  return touched;
}

async function main() {
  await adminAuth();
  const fromUser = await userByEmail(FROM_EMAIL);
  const toUser = await userByEmail(TO_EMAIL);
  if (!fromUser || !toUser) {
    console.error('User not found', { from: !!fromUser, to: !!toUser });
    process.exit(1);
  }
  const fromId = fromUser.id;
  const toId = toUser.id;
  console.log(`Reassign ${FROM_EMAIL} (${fromId}) -> ${TO_EMAIL} (${toId})${DRY_RUN ? ' [DRY RUN]' : ''}`);

  const collections = [
    'sites',
    'subscriptions',
    'crm_clients',
    'crm_sales',
    'crm_boards',
    'crm_tasks',
    'crm_outsourcing',
    'crm_intake',
    'crm_contact_points',
    'website_audit_leads',
    'email_accounts',
    'agency_planner_goals',
  ];

  let total = 0;
  for (const name of collections) {
    const n = await reassignCollection(name, fromId, toId);
    if (n) console.log(`${name}: ${n}`);
    total += n;
  }
  const settings = await mergeAppSettingsOwnerKeys(fromId, toId);
  if (settings) console.log(`app_settings owner keys merged: ${settings}`);

  if (DEMOTE_FROM_USER && fromId !== toId) {
    const patch = { agency_owner: toId, account_type: 'member' };
    if (DRY_RUN) console.log('[dry] demote from user', patch);
    else await pb.collection('users').update(fromId, patch);
    console.log('Demoted former owner to team member under new owner.');
  }

  console.log(`Done. Records updated: ${total}, settings keys: ${settings}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});