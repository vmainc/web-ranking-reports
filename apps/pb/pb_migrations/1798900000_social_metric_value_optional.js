/// <reference path="../pb_data/types.d.ts" />
/**
 * PocketBase treats 0 as blank on required number fields, so
 * social_metric_snapshots.value rejected legitimate zeros (posts=0, unfollows=0, …)
 * with validation_required. That aborted Facebook sync before posts were stored.
 *
 * Production applies this with PocketBase stopped:
 *   ./infra/run-pb-migration.sh 1798900000_social_metric_value_optional.js
 *
 * social_posts number fields are already optional. confidence is already optional.
 */
migrate((db) => {
  const dao = new Dao(db)
  let collection
  try {
    collection = dao.findCollectionByNameOrId('social_metric_snapshots')
  } catch (e) {
    console.log('[migration] social_metric_snapshots missing; skip value.required')
    return
  }

  const field = collection.schema.getFieldByName('value')
  if (!field) {
    console.log('[migration] social_metric_snapshots.value missing; skip')
    return
  }
  if (field.required === false) return
  field.required = false
  dao.saveCollection(collection)
}, (db) => {
  const dao = new Dao(db)
  let collection
  try {
    collection = dao.findCollectionByNameOrId('social_metric_snapshots')
  } catch (e) {
    return
  }
  const field = collection.schema.getFieldByName('value')
  if (!field) return
  field.required = true
  dao.saveCollection(collection)
})
