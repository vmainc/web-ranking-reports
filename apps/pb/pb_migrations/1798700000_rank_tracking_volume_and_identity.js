/// <reference path="../pb_data/types.d.ts" />
/**
 * Add rank_keywords.search_volume and ranking-identity columns used by Top Movers / history.
 * Production PocketBase often starts with pb_migrations_empty, so the Nuxt server also
 * ensures these fields through the Admin API.
 */
migrate((db) => {
  const dao = new Dao(db)

  try {
    const rankKeywords = dao.findCollectionByNameOrId('rank_keywords')
    if (!rankKeywords.schema.getFieldByName('search_volume')) {
      rankKeywords.schema.addField(new SchemaField({
        system: false,
        id: 'rkwvol1',
        name: 'search_volume',
        type: 'number',
        required: false,
        presentable: false,
        unique: false,
        options: { min: 0, max: null, noDecimal: true },
      }))
      dao.saveCollection(rankKeywords)
    }
  } catch (e) {
    console.log('[migration] rank_keywords.search_volume:', e)
  }

  const identityFields = [
    { idSuffix: 'locc', name: 'location_code', type: 'number', options: { min: 0, max: null, noDecimal: true } },
    { idSuffix: 'locn', name: 'location_name', type: 'text', options: { min: null, max: 255, pattern: '' } },
    { idSuffix: 'lang', name: 'language_code', type: 'text', options: { min: null, max: 16, pattern: '' } },
    { idSuffix: 'dev', name: 'device', type: 'text', options: { min: null, max: 32, pattern: '' } },
    { idSuffix: 'os', name: 'os', type: 'text', options: { min: null, max: 32, pattern: '' } },
    { idSuffix: 'se', name: 'search_engine', type: 'text', options: { min: null, max: 32, pattern: '' } },
  ]

  function addIdentityFields(collectionName, idPrefix) {
    try {
      const col = dao.findCollectionByNameOrId(collectionName)
      let changed = false
      for (const f of identityFields) {
        if (col.schema.getFieldByName(f.name)) continue
        col.schema.addField(new SchemaField({
          system: false,
          id: (idPrefix + f.idSuffix).slice(0, 16),
          name: f.name,
          type: f.type,
          required: false,
          presentable: false,
          unique: false,
          options: f.options,
        }))
        changed = true
      }
      if (changed) dao.saveCollection(col)
    } catch (e) {
      console.log('[migration] ' + collectionName + ' identity fields:', e)
    }
  }

  addIdentityFields('rank_keyword_snapshots', 'rksv')
  addIdentityFields('keyword_rankings', 'krvl')
}, (db) => {
  const dao = new Dao(db)
  try {
    const rankKeywords = dao.findCollectionByNameOrId('rank_keywords')
    const f = rankKeywords.schema.getFieldByName('search_volume')
    if (f) {
      rankKeywords.schema.removeField(f.id)
      dao.saveCollection(rankKeywords)
    }
  } catch (_) {}
})
