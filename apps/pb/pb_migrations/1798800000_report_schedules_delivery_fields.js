/// <reference path="../pb_data/types.d.ts" />
/**
 * Add report_schedules delivery + email fields used by automated reports.
 * Production PocketBase mounts pb_migrations read-only and starts with
 * pb_migrations_empty, so apply this with PocketBase stopped:
 *   ./infra/run-report-schedules-delivery-migration.sh
 *
 * Safe to re-run: existing fields are left unchanged.
 */
migrate((db) => {
  const dao = new Dao(db)
  let collection
  try {
    collection = dao.findCollectionByNameOrId('report_schedules')
  } catch (e) {
    console.log('[migration] report_schedules missing; skip delivery fields')
    return
  }

  const schema = collection.schema
  const additions = [
    { id: 'rsrptrel01', name: 'report', type: 'relation', options: null },
    { id: 'rsfromem01', name: 'from_email', type: 'text', options: { min: null, max: 320, pattern: '' } },
    { id: 'rstoemail1', name: 'to_email', type: 'text', options: { min: null, max: 320, pattern: '' } },
    { id: 'rssendern1', name: 'sender_name', type: 'text', options: { min: null, max: 120, pattern: '' } },
    { id: 'rsemailsub', name: 'email_subject', type: 'text', options: { min: null, max: 200, pattern: '' } },
    { id: 'rsdelstat1', name: 'last_delivery_status', type: 'text', options: { min: null, max: 40, pattern: '' } },
    { id: 'rsdelerr01', name: 'last_delivery_error', type: 'text', options: { min: null, max: 500, pattern: '' } },
    { id: 'rsdelat001', name: 'last_delivery_at', type: 'text', options: { min: null, max: 40, pattern: '' } },
    { id: 'rsemopen01', name: 'last_email_opened_at', type: 'text', options: { min: null, max: 40, pattern: '' } },
    { id: 'rsrpopen01', name: 'last_report_opened_at', type: 'text', options: { min: null, max: 40, pattern: '' } },
    { id: 'rstrackt01', name: 'last_tracking_token', type: 'text', options: { min: null, max: 120, pattern: '' } },
    { id: 'rsdelrid01', name: 'last_delivery_report_id', type: 'text', options: { min: null, max: 32, pattern: '' } },
  ]

  let reportsId = ''
  try {
    reportsId = dao.findCollectionByNameOrId('reports').id
  } catch (_) {}

  let changed = false
  for (const field of additions) {
    if (schema.getFieldByName(field.name)) continue
    if (field.name === 'report') {
      if (!reportsId) {
        console.log('[migration] reports collection missing; skip report_schedules.report')
        continue
      }
      schema.addField(new SchemaField({
        system: false,
        id: field.id,
        name: 'report',
        type: 'relation',
        required: false,
        presentable: false,
        unique: false,
        options: {
          collectionId: reportsId,
          cascadeDelete: true,
          minSelect: null,
          maxSelect: 1,
          displayFields: null,
        },
      }))
      changed = true
      continue
    }
    schema.addField(new SchemaField({
      system: false,
      id: field.id,
      name: field.name,
      type: field.type,
      required: false,
      presentable: false,
      unique: false,
      options: field.options,
    }))
    changed = true
  }

  if (changed) dao.saveCollection(collection)
}, (db) => {
  const dao = new Dao(db)
  let collection
  try {
    collection = dao.findCollectionByNameOrId('report_schedules')
  } catch (e) {
    return
  }
  const names = [
    'last_delivery_status',
    'last_delivery_error',
    'last_delivery_at',
    'last_email_opened_at',
    'last_report_opened_at',
    'last_tracking_token',
    'last_delivery_report_id',
  ]
  for (const name of names) {
    const field = collection.schema.getFieldByName(name)
    if (field) collection.schema.removeField(field.id)
  }
  return dao.saveCollection(collection)
})
