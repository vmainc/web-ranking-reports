/// <reference path="../pb_data/types.d.ts" />
/**
 * Optional per-site report brand colors. Empty / missing → agency Report branding.
 *
 * Production PocketBase skips JS migrations on boot and cannot PATCH collections
 * while pb_migrations is mounted read-only. Apply with PocketBase stopped:
 *   ./infra/run-pb-migration.sh 1799000000_sites_report_branding.js
 */
migrate((db) => {
  const dao = new Dao(db)
  let sites
  try {
    sites = dao.findCollectionByNameOrId('sites')
  } catch (e) {
    console.log('[migration] sites missing; skip report_branding')
    return
  }
  if (sites.schema.getFieldByName('report_branding')) return
  sites.schema.addField(new SchemaField({
    system: false,
    id: 'siterepbrand1',
    name: 'report_branding',
    type: 'json',
    required: false,
    presentable: false,
    unique: false,
    options: { maxSize: 2000 },
  }))
  dao.saveCollection(sites)
}, (db) => {
  const dao = new Dao(db)
  let sites
  try {
    sites = dao.findCollectionByNameOrId('sites')
  } catch (e) {
    return
  }
  const field = sites.schema.getFieldByName('report_branding')
  if (!field) return
  sites.schema.removeField(field.id)
  dao.saveCollection(sites)
})
