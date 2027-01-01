/// <reference path="../pb_data/types.d.ts" />
/**
 * Production PocketBase skips JS migrations on boot and cannot PATCH collections
 * while pb_migrations is mounted read-only. crm_contact_points.kind was created
 * with call/email/meeting/note only, so scheduled report logging of kind
 * "report_sent" fails validation.
 *
 * Apply with PocketBase stopped:
 *   ./infra/run-pb-migration.sh 1798900100_crm_contact_points_report_sent_kind.js
 */
migrate((db) => {
  const dao = new Dao(db)
  let collection
  try {
    collection = dao.findCollectionByNameOrId('crm_contact_points')
  } catch (e) {
    console.log('[migration] crm_contact_points missing; skip report_sent kind')
    return
  }

  const field = collection.schema.getFieldByName('kind')
  if (!field || !field.options) {
    console.log('[migration] crm_contact_points.kind missing; skip')
    return
  }
  const values = Array.isArray(field.options.values) ? field.options.values.slice() : []
  const needed = [
    'call',
    'email',
    'meeting',
    'note',
    'report_sent',
    'proposal_created',
    'proposal_sent',
    'proposal_viewed',
    'proposal_accepted',
    'proposal_declined',
    'proposal_superseded',
    'marketing_unsubscribed',
    'marketing_resubscribed',
  ]
  let changed = false
  for (const v of needed) {
    if (values.indexOf(v) === -1) {
      values.push(v)
      changed = true
    }
  }
  if (!changed) return
  field.options.values = values
  dao.saveCollection(collection)
}, (db) => {
  // Keep report_sent; older timelines may already use it.
})
