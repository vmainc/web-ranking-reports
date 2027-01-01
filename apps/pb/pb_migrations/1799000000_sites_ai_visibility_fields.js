/// <reference path="../pb_data/types.d.ts" />
/**
 * DataForSEO snapshot + AI visibility schedule fields on `sites`.
 *
 * Production PocketBase starts with an empty migrations dir and mounts
 * pb_migrations read-only, so Admin API schema updates fail. Apply with
 * PocketBase stopped:
 *   ./infra/run-pb-migration.sh 1799000000_sites_ai_visibility_fields.js
 *
 * Idempotent: skips any field that already exists.
 */
migrate((db) => {
  const dao = new Dao(db)
  let collection
  try {
    collection = dao.findCollectionByNameOrId('sites')
  } catch (e) {
    console.log('[migration] sites collection missing; skip AI visibility fields')
    return
  }

  const schema = collection.schema
  let changed = false

  function addJson(id, name, maxSize) {
    if (schema.getFieldByName(name)) return
    schema.addField(new SchemaField({
      system: false,
      id: id,
      name: name,
      type: 'json',
      required: false,
      presentable: false,
      unique: false,
      options: { maxSize: maxSize },
    }))
    changed = true
  }

  addJson('aivissnap01', 'ai_visibility_snapshot', 2000000)
  addJson('blsnapfld01', 'backlinks_snapshot', 2000000)
  addJson('aivishist01', 'ai_visibility_history', 500000)

  if (!schema.getFieldByName('ai_visibility_monthly_refresh')) {
    schema.addField(new SchemaField({
      system: false,
      id: 'aivismonth1',
      name: 'ai_visibility_monthly_refresh',
      type: 'bool',
      required: false,
      presentable: false,
      unique: false,
      options: {},
    }))
    changed = true
  }

  if (changed) dao.saveCollection(collection)
}, (db) => {
  const dao = new Dao(db)
  let collection
  try {
    collection = dao.findCollectionByNameOrId('sites')
  } catch (e) {
    return
  }
  const schema = collection.schema
  const names = [
    'ai_visibility_snapshot',
    'backlinks_snapshot',
    'ai_visibility_history',
    'ai_visibility_monthly_refresh',
  ]
  let changed = false
  for (const name of names) {
    const field = schema.getFieldByName(name)
    if (!field) continue
    schema.removeField(field.id)
    changed = true
  }
  if (changed) dao.saveCollection(collection)
})
