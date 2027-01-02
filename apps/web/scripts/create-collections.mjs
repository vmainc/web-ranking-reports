#!/usr/bin/env node
/**
 * Create PocketBase collections (sites, integrations, reports) via Admin API.
 * Run once after PocketBase is up and you have an admin account.
 *
 * Usage:
 *   cd apps/web
 *   node scripts/create-collections.mjs
 * (Reads POCKETBASE_URL or PB_URL, POCKETBASE_ADMIN_EMAIL or PB_ADMIN_EMAIL, POCKETBASE_ADMIN_PASSWORD or PB_ADMIN_PASSWORD from .env or env.)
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

if (!ADMIN_EMAIL || !ADMIN_PASSWORD) {
  console.error('Set POCKETBASE_ADMIN_EMAIL and POCKETBASE_ADMIN_PASSWORD (or PB_ADMIN_EMAIL and PB_ADMIN_PASSWORD).');
  process.exit(1);
}

const pb = new PocketBase(PB_URL);

async function adminAuth() {
  const url = `${PB_URL}/api/admins/auth-with-password`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identity: ADMIN_EMAIL, password: ADMIN_PASSWORD }),
  });
  const body = await res.text();
  let data = {};
  try {
    data = body ? JSON.parse(body) : {};
  } catch (_) {}
  if (!res.ok) {
    console.error('Admin login failed. HTTP', res.status, res.statusText);
    console.error('Response:', body || '(empty)');
    console.error('\nUse the email and password for the PocketBase Admin UI (http://127.0.0.1:8090/_/).');
    process.exit(1);
  }
  pb.authStore.save(data.token, data.admin);
}

async function main() {
  try {
    await adminAuth();
  } catch (e) {
    console.error('Admin login failed:', e.message);
    if (e.cause) console.error('Cause:', e.cause);
    process.exit(1);
  }

  const collections = await pb.collections.getFullList();
  const hasSites = collections.some((c) => c.name === 'sites');
  const hasIntegrations = collections.some((c) => c.name === 'integrations');
  const hasReports = collections.some((c) => c.name === 'reports');
  const hasAppSettings = collections.some((c) => c.name === 'app_settings');
  const hasDashboardSettings = collections.some((c) => c.name === 'site_dashboard_settings');
  const hasRankKeywords = collections.some((c) => c.name === 'rank_keywords');
  const hasRankKeywordSnapshots = collections.some((c) => c.name === 'rank_keyword_snapshots');
  const hasKeywordRankings = collections.some((c) => c.name === 'keyword_rankings');
  const hasLeadForms = collections.some((c) => c.name === 'lead_forms');
  const hasLeadSubmissions = collections.some((c) => c.name === 'lead_submissions');
  const hasCrmClients = collections.some((c) => c.name === 'crm_clients');
  const hasCrmSales = collections.some((c) => c.name === 'crm_sales');
  const hasCrmContactPoints = collections.some((c) => c.name === 'crm_contact_points');
  const hasCrmOutsourcing = collections.some((c) => c.name === 'crm_outsourcing');
  const hasCrmIntake = collections.some((c) => c.name === 'crm_intake');
  const hasAgency = collections.some((c) => c.name === 'agency');

  const usersCol = collections.find((c) => c.name === 'users');
  if (!usersCol) {
    console.error('Could not find "users" collection. Is PocketBase set up?');
    process.exit(1);
  }

  let sites = collections.find((c) => c.name === 'sites');
  if (!sites) {
  sites = await pb.collections.create({
    name: 'sites',
    type: 'base',
    listRule: '@request.auth.id != "" && user = @request.auth.id',
    viewRule: '@request.auth.id != "" && user = @request.auth.id',
    createRule: '@request.auth.id != ""',
    updateRule: 'user = @request.auth.id',
    deleteRule: 'user = @request.auth.id',
    schema: [
      { name: 'user', type: 'relation', required: true, options: { collectionId: usersCol.id, maxSelect: 1, cascadeDelete: true } },
      { name: 'name', type: 'text', required: true, options: { min: 1, max: 255 } },
      { name: 'domain', type: 'text', required: true, options: { min: 1, max: 255 } },
      { name: 'logo', type: 'file', required: false, options: { maxSelect: 1, maxSize: 2097152 } },
      { name: 'site_audit_result', type: 'json', required: false },
    ],
    indexes: ['CREATE INDEX idx_sites_user ON sites (user)'],
  });
  console.log('Created collection: sites');
  } else {
    // Ensure existing sites collection has logo and site_audit_result (run even when all collections exist)
    try {
      const sitesFull = await pb.collections.getOne(sites.id);
      const rawFields = sitesFull.schema ?? sitesFull.fields ?? [];
      const fields = Array.isArray(rawFields) ? [...rawFields] : [];
      let updated = false;
      if (!fields.some((f) => f && f.name === 'logo')) {
        fields.push({ name: 'logo', type: 'file', required: false, options: { maxSelect: 1, maxSize: 2097152 } });
        updated = true;
      }
      if (!fields.some((f) => f && f.name === 'site_audit_result')) {
        fields.push({ name: 'site_audit_result', type: 'json', required: false });
        updated = true;
      }
      if (!fields.some((f) => f && f.name === 'backlinks_snapshot')) {
        fields.push({ name: 'backlinks_snapshot', type: 'json', required: false });
        updated = true;
      }
      if (!fields.some((f) => f && f.name === 'ai_visibility_snapshot')) {
        fields.push({ name: 'ai_visibility_snapshot', type: 'json', required: false });
        updated = true;
      }
      if (!fields.some((f) => f && f.name === 'ai_visibility_history')) {
        fields.push({ name: 'ai_visibility_history', type: 'json', required: false });
        updated = true;
      }
      if (!fields.some((f) => f && f.name === 'ai_visibility_monthly_refresh')) {
        fields.push({ name: 'ai_visibility_monthly_refresh', type: 'bool', required: false });
        updated = true;
      }
      if (!fields.some((f) => f && f.name === 'rank_tracking_config')) {
        fields.push({ name: 'rank_tracking_config', type: 'json', required: false, options: { maxSize: 200000 } });
        updated = true;
      }
      if (updated) {
        await pb.collections.update(sites.id, { schema: fields });
        console.log('Updated sites collection schema (logo, site_audit_result, backlinks_snapshot, ai_visibility_snapshot, etc.)');
      }
    } catch (e) {
      console.warn('Could not update sites schema (logo/site_audit_result). Run: node scripts/add-sites-logo-field.mjs. Error:', e?.message || e);
      // Continue so lead_forms / lead_submissions can still be created
    }
  }
  const sitesColId = sites.id;

  if (hasRankKeywords) {
    try {
      const rkCol = collections.find((c) => c.name === 'rank_keywords');
      if (rkCol) {
        const rkFull = await pb.collections.getOne(rkCol.id);
        const rawFields = rkFull.schema ?? rkFull.fields ?? [];
        const fields = Array.isArray(rawFields) ? [...rawFields] : [];
        if (!fields.some((f) => f && f.name === 'search_volume')) {
          fields.push({ name: 'search_volume', type: 'number', required: false });
          await pb.collections.update(rkCol.id, { schema: fields });
          console.log('Updated rank_keywords collection schema (search_volume)');
        }
      }
    } catch (e) {
      console.warn('Could not update rank_keywords schema (search_volume). Error:', e?.message || e);
    }
  }

  if (hasSites && hasIntegrations && hasReports && hasAppSettings && hasDashboardSettings && hasRankKeywords && hasRankKeywordSnapshots && hasKeywordRankings && hasLeadForms && hasLeadSubmissions && hasCrmClients && hasCrmSales && hasCrmContactPoints && hasCrmOutsourcing && hasCrmIntake && hasAgency) {
    console.log('All collections already exist. Skipping.');
    return;
  }

  const token = pb.authStore.token;

  if (!hasIntegrations) {
    const integrationsBody = {
      name: 'integrations',
      type: 'base',
      listRule: '@request.auth.id != "" && site.user = @request.auth.id',
      viewRule: '@request.auth.id != "" && site.user = @request.auth.id',
      createRule: '@request.auth.id != "" && site.user = @request.auth.id',
      updateRule: 'site.user = @request.auth.id',
      deleteRule: 'site.user = @request.auth.id',
      schema: [
        { name: 'site', type: 'relation', required: true, options: { collectionId: sitesColId, maxSelect: 1, cascadeDelete: true } },
        { name: 'provider', type: 'select', required: true, options: { values: ['google_analytics', 'google_search_console', 'lighthouse', 'google_business_profile', 'google_ads', 'google_local_services_ads', 'google_calendar', 'youtube', 'woocommerce', 'bing_webmaster'], maxSelect: 1 } },
        { name: 'status', type: 'select', required: true, options: { values: ['disconnected', 'pending', 'connected', 'error'], maxSelect: 1 } },
        { name: 'connected_at', type: 'date', required: false },
        { name: 'config_json', type: 'json', required: false, options: { maxSize: 2000000 } },
      ],
      indexes: ['CREATE UNIQUE INDEX idx_integrations_site_provider ON integrations (site, provider)'],
    };
    const r1 = await fetch(`${PB_URL}/api/collections`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: token },
      body: JSON.stringify(integrationsBody),
    });
    if (!r1.ok) {
      const t = await r1.text();
      throw new Error(`integrations: ${r1.status} ${t}`);
    }
    console.log('Created collection: integrations');
  }

  if (!hasReports) {
    const reportsBody = {
      name: 'reports',
      type: 'base',
      listRule: '@request.auth.id != "" && site.user = @request.auth.id',
      viewRule: '@request.auth.id != "" && site.user = @request.auth.id',
      createRule: '@request.auth.id != "" && site.user = @request.auth.id',
      updateRule: 'site.user = @request.auth.id',
      deleteRule: 'site.user = @request.auth.id',
      schema: [
        { name: 'site', type: 'relation', required: true, options: { collectionId: sitesColId, maxSelect: 1, cascadeDelete: true } },
        { name: 'type', type: 'text', required: true, options: { min: 1, max: 64 } },
        { name: 'period_start', type: 'date', required: true },
        { name: 'period_end', type: 'date', required: true },
        { name: 'payload_json', type: 'json', required: false, options: { maxSize: 2000000 } },
      ],
      indexes: ['CREATE INDEX idx_reports_site ON reports (site)'],
    };
    const r2 = await fetch(`${PB_URL}/api/collections`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: token },
      body: JSON.stringify(reportsBody),
    });
    if (!r2.ok) {
      const t = await r2.text();
      throw new Error(`reports: ${r2.status} ${t}`);
    }
    console.log('Created collection: reports');
  }

  if (!hasAppSettings) {
    const appSettingsBody = {
      name: 'app_settings',
      type: 'base',
      listRule: '',
      viewRule: '',
      createRule: '',
      updateRule: '',
      deleteRule: '',
      schema: [
        { name: 'key', type: 'text', required: true, options: { min: 1, max: 255 } },
        { name: 'value', type: 'json', required: false, options: { maxSize: 2000000 } },
      ],
      indexes: ['CREATE UNIQUE INDEX idx_app_settings_key ON app_settings (key)'],
    };
    const r3 = await fetch(`${PB_URL}/api/collections`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: pb.authStore.token },
      body: JSON.stringify(appSettingsBody),
    });
    if (!r3.ok) {
      const t = await r3.text();
      throw new Error(`app_settings: ${r3.status} ${t}`);
    }
    console.log('Created collection: app_settings');
  }

  if (!hasAgency) {
    const agencyBody = {
      name: 'agency',
      type: 'base',
      listRule: '',
      viewRule: '',
      createRule: '',
      updateRule: '',
      deleteRule: '',
      schema: [
        { name: 'logo', type: 'file', required: false, options: { maxSelect: 1, maxSize: 2097152 } },
      ],
    };
    const rAgency = await fetch(`${PB_URL}/api/collections`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: pb.authStore.token },
      body: JSON.stringify(agencyBody),
    });
    if (!rAgency.ok) {
      const t = await rAgency.text();
      throw new Error(`agency: ${rAgency.status} ${t}`);
    }
    console.log('Created collection: agency');
  }

  if (!hasDashboardSettings) {
    const dashboardBody = {
      name: 'site_dashboard_settings',
      type: 'base',
      listRule: '@request.auth.id != "" && site.user = @request.auth.id',
      viewRule: '@request.auth.id != "" && site.user = @request.auth.id',
      createRule: '@request.auth.id != "" && site.user = @request.auth.id',
      updateRule: 'site.user = @request.auth.id',
      deleteRule: 'site.user = @request.auth.id',
      schema: [
        { name: 'site', type: 'relation', required: true, options: { collectionId: sitesColId, maxSelect: 1, cascadeDelete: true } },
        { name: 'layout_json', type: 'json', required: true, options: { maxSize: 500000 } },
        { name: 'updated_at', type: 'date', required: false },
      ],
      indexes: ['CREATE UNIQUE INDEX idx_site_dashboard_settings_site ON site_dashboard_settings (site)'],
    };
    const r4 = await fetch(`${PB_URL}/api/collections`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: pb.authStore.token },
      body: JSON.stringify(dashboardBody),
    });
    if (!r4.ok) {
      const t = await r4.text();
      throw new Error(`site_dashboard_settings: ${r4.status} ${t}`);
    }
    console.log('Created collection: site_dashboard_settings');
  }

  if (!hasRankKeywords) {
    const rankKeywordsBody = {
      name: 'rank_keywords',
      type: 'base',
      listRule: '@request.auth.id != "" && site.user = @request.auth.id',
      viewRule: '@request.auth.id != "" && site.user = @request.auth.id',
      createRule: '@request.auth.id != "" && site.user = @request.auth.id',
      updateRule: 'site.user = @request.auth.id',
      deleteRule: 'site.user = @request.auth.id',
      schema: [
        { name: 'site', type: 'relation', required: true, options: { collectionId: sitesColId, maxSelect: 1, cascadeDelete: true } },
        { name: 'keyword', type: 'text', required: true, options: { min: 1, max: 700 } },
        { name: 'search_volume', type: 'number', required: false },
        { name: 'last_result_json', type: 'json', required: false, options: { maxSize: 100000 } },
      ],
      indexes: ['CREATE INDEX idx_rank_keywords_site ON rank_keywords (site)'],
    };
    const r5 = await fetch(`${PB_URL}/api/collections`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: pb.authStore.token },
      body: JSON.stringify(rankKeywordsBody),
    });
    if (!r5.ok) {
      const t = await r5.text();
      throw new Error(`rank_keywords: ${r5.status} ${t}`);
    }
    console.log('Created collection: rank_keywords');
  }

  if (!hasRankKeywordSnapshots) {
    const allCols = await pb.collections.getFullList();
    const rkCol = allCols.find((c) => c.name === 'rank_keywords');
    if (!rkCol) {
      console.warn('Skip rank_keyword_snapshots: rank_keywords collection not found.');
    } else {
      const snapBody = {
        name: 'rank_keyword_snapshots',
        type: 'base',
        listRule: '@request.auth.id != "" && rank_keyword.site.user = @request.auth.id',
        viewRule: '@request.auth.id != "" && rank_keyword.site.user = @request.auth.id',
        createRule: '@request.auth.id != "" && @request.auth.id = ""',
        updateRule: '@request.auth.id != "" && @request.auth.id = ""',
        deleteRule: '@request.auth.id != "" && rank_keyword.site.user = @request.auth.id',
        schema: [
          {
            name: 'rank_keyword',
            type: 'relation',
            required: true,
            options: { collectionId: rkCol.id, maxSelect: 1, cascadeDelete: true },
          },
          { name: 'position', type: 'number', required: true, options: { min: 0, max: null, noDecimal: true } },
          { name: 'fetched_at', type: 'date', required: true },
          { name: 'url', type: 'text', required: false, options: { min: 0, max: 2000 } },
          { name: 'location_code', type: 'number', required: false, options: { min: 0, max: null, noDecimal: true } },
          { name: 'location_name', type: 'text', required: false, options: { min: 0, max: 255 } },
          { name: 'language_code', type: 'text', required: false, options: { min: 0, max: 16 } },
          { name: 'device', type: 'text', required: false, options: { min: 0, max: 32 } },
          { name: 'os', type: 'text', required: false, options: { min: 0, max: 32 } },
          { name: 'search_engine', type: 'text', required: false, options: { min: 0, max: 32 } },
        ],
        indexes: ['CREATE INDEX idx_rank_keyword_snapshots_kw ON rank_keyword_snapshots (rank_keyword)'],
      };
      const rSnap = await fetch(`${PB_URL}/api/collections`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: pb.authStore.token },
        body: JSON.stringify(snapBody),
      });
      if (!rSnap.ok) {
        const t = await rSnap.text();
        console.warn(`rank_keyword_snapshots: ${rSnap.status} ${t}`);
      } else {
        console.log('Created collection: rank_keyword_snapshots');
      }
    }
  }

  if (!hasKeywordRankings) {
    const krBody = {
      name: 'keyword_rankings',
      type: 'base',
      listRule: '@request.auth.id != "" && site.user = @request.auth.id',
      viewRule: '@request.auth.id != "" && site.user = @request.auth.id',
      createRule: '',
      updateRule: '',
      deleteRule: '@request.auth.id != "" && site.user = @request.auth.id',
      schema: [
        { name: 'site', type: 'relation', required: true, options: { collectionId: sitesColId, maxSelect: 1, cascadeDelete: true } },
        { name: 'keyword', type: 'text', required: true, options: { min: 1, max: 700 } },
        { name: 'rank', type: 'number', required: true, options: { min: 0, max: null, noDecimal: true } },
        { name: 'previous_rank', type: 'number', required: false, options: { min: 0, max: null, noDecimal: true } },
        { name: 'change', type: 'number', required: false, options: { noDecimal: true } },
        {
          name: 'direction',
          type: 'select',
          required: true,
          options: { values: ['up', 'down', 'same'], maxSelect: 1 },
        },
        { name: 'checked_at', type: 'date', required: true },
        { name: 'location_code', type: 'number', required: false, options: { min: 0, max: null, noDecimal: true } },
        { name: 'location_name', type: 'text', required: false, options: { min: 0, max: 255 } },
        { name: 'language_code', type: 'text', required: false, options: { min: 0, max: 16 } },
        { name: 'device', type: 'text', required: false, options: { min: 0, max: 32 } },
        { name: 'os', type: 'text', required: false, options: { min: 0, max: 32 } },
        { name: 'search_engine', type: 'text', required: false, options: { min: 0, max: 32 } },
      ],
      indexes: [
        'CREATE INDEX idx_keyword_rankings_site_keyword_checked ON keyword_rankings (site, keyword, checked_at)',
      ],
    };
    const rKr = await fetch(`${PB_URL}/api/collections`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: pb.authStore.token },
      body: JSON.stringify(krBody),
    });
    if (!rKr.ok) {
      const t = await rKr.text();
      console.warn(`keyword_rankings: ${rKr.status} ${t}`);
    } else {
      console.log('Created collection: keyword_rankings');
    }
  }

  if (!hasLeadForms) {
    const leadFormsBody = {
      name: 'lead_forms',
      type: 'base',
      listRule: '@request.auth.id != "" && site.user = @request.auth.id',
      viewRule: '@request.auth.id != "" && site.user = @request.auth.id',
      createRule: '@request.auth.id != "" && site.user = @request.auth.id',
      updateRule: 'site.user = @request.auth.id',
      deleteRule: 'site.user = @request.auth.id',
      schema: [
        { name: 'site', type: 'relation', required: true, options: { collectionId: sitesColId, maxSelect: 1, cascadeDelete: true } },
        { name: 'name', type: 'text', required: true, options: { min: 1, max: 255 } },
        { name: 'status', type: 'select', required: true, options: { values: ['draft', 'published'], maxSelect: 1 } },
        { name: 'fields_json', type: 'json', required: false, options: { maxSize: 500000 } },
        { name: 'conditional_json', type: 'json', required: false, options: { maxSize: 100000 } },
        { name: 'settings_json', type: 'json', required: false, options: { maxSize: 50000 } },
      ],
      indexes: ['CREATE INDEX idx_lead_forms_site ON lead_forms (site)'],
    };
    const rLf = await fetch(`${PB_URL}/api/collections`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: pb.authStore.token },
      body: JSON.stringify(leadFormsBody),
    });
    if (!rLf.ok) {
      const t = await rLf.text();
      throw new Error(`lead_forms: ${rLf.status} ${t}`);
    }
    console.log('Created collection: lead_forms');
  }

  let leadFormsColId = null;
  if (!hasLeadForms) {
    const list = await pb.collections.getFullList();
    const lf = list.find((c) => c.name === 'lead_forms');
    leadFormsColId = lf?.id ?? null;
  } else {
    leadFormsColId = collections.find((c) => c.name === 'lead_forms')?.id ?? null;
  }

  if (!hasLeadSubmissions && leadFormsColId) {
    const leadSubmissionsBody = {
      name: 'lead_submissions',
      type: 'base',
      listRule: '@request.auth.id != "" && form.site.user = @request.auth.id',
      viewRule: '@request.auth.id != "" && form.site.user = @request.auth.id',
      createRule: '',
      updateRule: 'form.site.user = @request.auth.id',
      deleteRule: 'form.site.user = @request.auth.id',
      schema: [
        { name: 'form', type: 'relation', required: true, options: { collectionId: leadFormsColId, maxSelect: 1, cascadeDelete: true } },
        { name: 'submitted_at', type: 'date', required: true },
        { name: 'lead_name', type: 'text', required: false, options: { max: 500 } },
        { name: 'lead_email', type: 'text', required: false, options: { max: 500 } },
        { name: 'lead_phone', type: 'text', required: false, options: { max: 100 } },
        { name: 'lead_website', type: 'text', required: false, options: { max: 2000 } },
        { name: 'payload_json', type: 'json', required: false, options: { maxSize: 500000 } },
        { name: 'status', type: 'select', required: true, options: { values: ['new', 'processing', 'ready', 'error', 'archived'], maxSelect: 1 } },
        { name: 'audit_json', type: 'json', required: false, options: { maxSize: 2000000 } },
        { name: 'error_text', type: 'text', required: false, options: { max: 10000 } },
      ],
      indexes: ['CREATE INDEX idx_lead_submissions_form ON lead_submissions (form)', 'CREATE INDEX idx_lead_submissions_status ON lead_submissions (status)'],
    };
    const rLs = await fetch(`${PB_URL}/api/collections`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: pb.authStore.token },
      body: JSON.stringify(leadSubmissionsBody),
    });
    if (!rLs.ok) {
      const t = await rLs.text();
      throw new Error(`lead_submissions: ${rLs.status} ${t}`);
    }
    console.log('Created collection: lead_submissions');
  }

  if (!hasCrmClients) {
    const crmClientsBody = {
      name: 'crm_clients',
      type: 'base',
      listRule: 'user = @request.auth.id',
      viewRule: 'user = @request.auth.id',
      createRule: '@request.auth.id != ""',
      updateRule: 'user = @request.auth.id',
      deleteRule: 'user = @request.auth.id',
      schema: [
        { name: 'user', type: 'relation', required: true, options: { collectionId: usersCol.id, maxSelect: 1, cascadeDelete: true } },
        { name: 'name_prefix', type: 'text', required: false, options: { max: 30 } },
        { name: 'first_name', type: 'text', required: false, options: { max: 120 } },
        { name: 'last_name', type: 'text', required: false, options: { max: 120 } },
        { name: 'name', type: 'text', required: true, options: { min: 1, max: 255 } },
        { name: 'email', type: 'text', required: false, options: { max: 255 } },
        { name: 'phone', type: 'text', required: false, options: { max: 100 } },
        { name: 'business_phone', type: 'text', required: false, options: { max: 100 } },
        { name: 'cell_phone', type: 'text', required: false, options: { max: 100 } },
        { name: 'company', type: 'text', required: false, options: { max: 255 } },
        { name: 'website', type: 'text', required: false, options: { max: 500 } },
        { name: 'status', type: 'select', required: true, options: { values: ['lead', 'client', 'partner', 'vendor', 'archived'], maxSelect: 1 } },
        { name: 'notes', type: 'text', required: false, options: { max: 10000 } },
      ],
      indexes: ['CREATE INDEX idx_crm_clients_user ON crm_clients (user)', 'CREATE INDEX idx_crm_clients_status ON crm_clients (status)'],
    };
    const rCrmC = await fetch(`${PB_URL}/api/collections`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: pb.authStore.token },
      body: JSON.stringify(crmClientsBody),
    });
    if (!rCrmC.ok) {
      const t = await rCrmC.text();
      throw new Error(`crm_clients: ${rCrmC.status} ${t}`);
    }
    console.log('Created collection: crm_clients');
  }

  let crmClientsColId = collections.find((c) => c.name === 'crm_clients')?.id ?? null;
  if (!crmClientsColId && !hasCrmClients) {
    const list = await pb.collections.getFullList();
    crmClientsColId = list.find((c) => c.name === 'crm_clients')?.id ?? null;
  }

  if (!hasCrmSales && crmClientsColId) {
    const crmSalesBody = {
      name: 'crm_sales',
      type: 'base',
      listRule: 'user = @request.auth.id',
      viewRule: 'user = @request.auth.id',
      createRule: '@request.auth.id != ""',
      updateRule: 'user = @request.auth.id',
      deleteRule: 'user = @request.auth.id',
      schema: [
        { name: 'user', type: 'relation', required: true, options: { collectionId: usersCol.id, maxSelect: 1, cascadeDelete: true } },
        { name: 'client', type: 'relation', required: true, options: { collectionId: crmClientsColId, maxSelect: 1, cascadeDelete: true } },
        { name: 'title', type: 'text', required: true, options: { min: 1, max: 255 } },
        { name: 'amount', type: 'number', required: false },
        { name: 'status', type: 'select', required: true, options: { values: ['open', 'won', 'lost'], maxSelect: 1 } },
        { name: 'closed_at', type: 'date', required: false },
        { name: 'notes', type: 'text', required: false, options: { max: 5000 } },
      ],
      indexes: ['CREATE INDEX idx_crm_sales_user ON crm_sales (user)', 'CREATE INDEX idx_crm_sales_client ON crm_sales (client)'],
    };
    const rCrmS = await fetch(`${PB_URL}/api/collections`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: pb.authStore.token },
      body: JSON.stringify(crmSalesBody),
    });
    if (!rCrmS.ok) {
      const t = await rCrmS.text();
      throw new Error(`crm_sales: ${rCrmS.status} ${t}`);
    }
    console.log('Created collection: crm_sales');
  }

  if (!hasCrmContactPoints && crmClientsColId) {
    const crmContactPointsBody = {
      name: 'crm_contact_points',
      type: 'base',
      listRule: 'user = @request.auth.id',
      viewRule: 'user = @request.auth.id',
      createRule: '@request.auth.id != ""',
      updateRule: 'user = @request.auth.id',
      deleteRule: 'user = @request.auth.id',
      schema: [
        { name: 'user', type: 'relation', required: true, options: { collectionId: usersCol.id, maxSelect: 1, cascadeDelete: true } },
        { name: 'client', type: 'relation', required: true, options: { collectionId: crmClientsColId, maxSelect: 1, cascadeDelete: true } },
        { name: 'kind', type: 'select', required: true, options: { values: ['call', 'email', 'meeting', 'note', 'report_sent'], maxSelect: 1 } },
        { name: 'happened_at', type: 'date', required: true },
        { name: 'summary', type: 'text', required: false, options: { max: 5000 } },
      ],
      indexes: ['CREATE INDEX idx_crm_contact_points_user ON crm_contact_points (user)', 'CREATE INDEX idx_crm_contact_points_client ON crm_contact_points (client)'],
    };
    const rCrmCp = await fetch(`${PB_URL}/api/collections`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: pb.authStore.token },
      body: JSON.stringify(crmContactPointsBody),
    });
    if (!rCrmCp.ok) {
      const t = await rCrmCp.text();
      throw new Error(`crm_contact_points: ${rCrmCp.status} ${t}`);
    }
    console.log('Created collection: crm_contact_points');
  }

  if (!hasCrmOutsourcing && crmClientsColId) {
    const crmOutsourcingBody = {
      name: 'crm_outsourcing',
      type: 'base',
      listRule: 'user = @request.auth.id',
      viewRule: 'user = @request.auth.id',
      createRule: '@request.auth.id != ""',
      updateRule: 'user = @request.auth.id',
      deleteRule: 'user = @request.auth.id',
      schema: [
        { name: 'user', type: 'relation', required: true, options: { collectionId: usersCol.id, maxSelect: 1, cascadeDelete: true } },
        { name: 'client', type: 'relation', required: true, options: { collectionId: crmClientsColId, maxSelect: 1, cascadeDelete: true } },
        { name: 'order_date', type: 'date', required: true },
        { name: 'service', type: 'text', required: true, options: { min: 1, max: 500 } },
        { name: 'order_id', type: 'text', required: false, options: { max: 100 } },
        { name: 'invoice_id', type: 'text', required: false, options: { max: 100 } },
        { name: 'currency', type: 'text', required: false, options: { max: 10 } },
        { name: 'total', type: 'number', required: true },
        { name: 'notes', type: 'text', required: false, options: { max: 2000 } },
      ],
      indexes: ['CREATE INDEX idx_crm_outsourcing_user ON crm_outsourcing (user)', 'CREATE INDEX idx_crm_outsourcing_client ON crm_outsourcing (client)'],
    };
    const rCrmO = await fetch(`${PB_URL}/api/collections`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: pb.authStore.token },
      body: JSON.stringify(crmOutsourcingBody),
    });
    if (!rCrmO.ok) {
      const t = await rCrmO.text();
      throw new Error(`crm_outsourcing: ${rCrmO.status} ${t}`);
    }
    console.log('Created collection: crm_outsourcing');
  }

  if (!hasCrmIntake && crmClientsColId) {
    const crmIntakeBody = {
      name: 'crm_intake',
      type: 'base',
      listRule: 'user = @request.auth.id',
      viewRule: 'user = @request.auth.id',
      createRule: '@request.auth.id != ""',
      updateRule: 'user = @request.auth.id',
      deleteRule: 'user = @request.auth.id',
      schema: [
        { name: 'user', type: 'relation', required: true, options: { collectionId: usersCol.id, maxSelect: 1, cascadeDelete: true } },
        { name: 'client', type: 'relation', required: true, options: { collectionId: crmClientsColId, maxSelect: 1, cascadeDelete: true } },
        { name: 'snapshot_at', type: 'date', required: false },
        { name: 'website_url', type: 'text', required: false, options: { max: 500 } },
        { name: 'homepage_notes', type: 'text', required: false, options: { max: 5000 } },
        { name: 'local_visibility_notes', type: 'text', required: false, options: { max: 5000 } },
        { name: 'ads_presence_notes', type: 'text', required: false, options: { max: 5000 } },
        { name: 'analytics_notes', type: 'text', required: false, options: { max: 5000 } },
        { name: 'mobile_speed_notes', type: 'text', required: false, options: { max: 5000 } },
        { name: 'internal_note', type: 'text', required: false, options: { max: 5000 } },
      ],
      indexes: [
        'CREATE INDEX idx_crm_intake_user ON crm_intake (user)',
        'CREATE UNIQUE INDEX idx_crm_intake_client ON crm_intake (client)',
      ],
    };
    const rCrmI = await fetch(`${PB_URL}/api/collections`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: pb.authStore.token },
      body: JSON.stringify(crmIntakeBody),
    });
    if (!rCrmI.ok) {
      const t = await rCrmI.text();
      throw new Error(`crm_intake: ${rCrmI.status} ${t}`);
    }
    console.log('Created collection: crm_intake');
  }

  // Seed app_settings keys so Admin Integrations (OAuth, API keys, etc.) have records to update
  const appSettingsKeys = [
    'google_oauth',
    'pagespeed_api_key',
    'google_ads',
    'apilayer_whois',
    'dataforseo',
    'claude_api',
    'transactional_email_templates',
  ]
  try {
    const allCols = await pb.collections.getFullList()
    if (allCols.some((c) => c.name === 'app_settings')) {
      for (const key of appSettingsKeys) {
        try {
          const list = await pb.collection('app_settings').getFullList({ filter: `key="${key}"` })
          if (list.length === 0) {
            await pb.collection('app_settings').create({ key, value: {} })
            console.log('Seeded app_settings:', key)
          }
        } catch (e) {
          console.warn('Could not seed app_settings key', key, e?.message || e)
        }
      }
    }
  } catch (e) {
    console.warn('Could not seed app_settings:', e?.message || e)
  }

  console.log('Done. Refresh PocketBase Admin → Collections to see all collections.');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
