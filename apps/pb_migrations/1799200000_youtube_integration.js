/// <reference path="../pb_data/types.d.ts" />
/**
 * YouTube channel reporting:
 * - integrations.provider gains "youtube" (per-site OAuth tokens + selected channel)
 * - social collections accept provider "google", platform "youtube", asset "youtube_channel"
 *
 * Production applies this with PocketBase stopped:
 *   ./infra/run-pb-migration.sh 1799200000_youtube_integration.js
 *
 * Idempotent: appends missing select values; skips a collection that is not created yet.
 */
migrate((db) => {
  const dao = new Dao(db)

  function addSelectValues(collectionName, fieldName, extra) {
    let collection
    try {
      collection = dao.findCollectionByNameOrId(collectionName)
    } catch (e) {
      console.log('[migration] ' + collectionName + ' missing; skip ' + fieldName)
      return
    }
    const field = collection.schema.getFieldByName(fieldName)
    if (!field || !field.options) {
      console.log('[migration] ' + collectionName + '.' + fieldName + ' missing; skip')
      return
    }
    const values = Array.isArray(field.options.values) ? field.options.values.slice() : []
    let changed = false
    for (let i = 0; i < extra.length; i++) {
      if (values.indexOf(extra[i]) === -1) {
        values.push(extra[i])
        changed = true
      }
    }
    if (!changed) return
    field.options.values = values
    dao.saveCollection(collection)
  }

  addSelectValues('integrations', 'provider', ['youtube', 'google_calendar', 'google_local_services_ads'])

  const socialProviders = ['google']
  const socialPlatforms = ['youtube']
  const socialAssets = ['youtube_channel']
  const socialCollections = ['site_social_connections', 'social_metric_snapshots', 'social_posts']
  for (let i = 0; i < socialCollections.length; i++) {
    addSelectValues(socialCollections[i], 'provider', socialProviders)
    addSelectValues(socialCollections[i], 'platform', socialPlatforms)
    addSelectValues(socialCollections[i], 'asset_type', socialAssets)
  }
}, (db) => {
  // Keep the new select values; existing YouTube rows may already use them.
})
