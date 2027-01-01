/// <reference path="../pb_data/types.d.ts" />
/**
 * Agency Planner saves. Nuxt writes through the admin SDK; collection rules stay locked.
 *
 * Production applies this with PocketBase stopped:
 *   ./infra/run-pb-migration.sh 1799000100_created_agency_plans.js
 *
 * Idempotent: creates the collection when missing; otherwise adds any missing fields.
 */
migrate((db) => {
  const dao = new Dao(db)

  let users
  try {
    users = dao.findCollectionByNameOrId('users')
  } catch (e) {
    users = dao.findCollectionByNameOrId('_pb_users_auth_')
  }

  function fieldDefs() {
    return [
      {
        system: false,
        id: 'apluser00001',
        name: 'user',
        type: 'relation',
        required: true,
        presentable: false,
        unique: false,
        options: {
          collectionId: users.id,
          cascadeDelete: false,
          minSelect: null,
          maxSelect: 1,
          displayFields: ['email', 'name'],
        },
      },
      {
        system: false,
        id: 'aplinput0001',
        name: 'input_data',
        type: 'json',
        required: true,
        presentable: false,
        unique: false,
        options: { maxSize: 200000 },
      },
      {
        system: false,
        id: 'aplgoals0001',
        name: 'goals',
        type: 'json',
        required: true,
        presentable: false,
        unique: false,
        options: { maxSize: 200000 },
      },
      {
        system: false,
        id: 'aplstrat0001',
        name: 'strategy',
        type: 'text',
        required: true,
        presentable: false,
        unique: false,
        options: { min: 1, max: 20000, pattern: '' },
      },
      {
        system: false,
        id: 'aplexec00001',
        name: 'execution_plan',
        type: 'json',
        required: true,
        presentable: false,
        unique: false,
        options: { maxSize: 500000 },
      },
      {
        system: false,
        id: 'aplquick0001',
        name: 'quick_wins',
        type: 'json',
        required: false,
        presentable: false,
        unique: false,
        options: { maxSize: 200000 },
      },
      {
        system: false,
        id: 'aplrawresp01',
        name: 'raw_response',
        type: 'text',
        required: false,
        presentable: false,
        unique: false,
        options: { min: null, max: 120000, pattern: '' },
      },
    ]
  }

  let existing
  try {
    existing = dao.findCollectionByNameOrId('agency_plans')
  } catch (e) {
    existing = null
  }

  if (existing) {
    const schema = existing.schema
    let changed = false
    for (const def of fieldDefs()) {
      if (schema.getFieldByName(def.name)) continue
      schema.addField(new SchemaField(def))
      changed = true
    }
    if (changed) dao.saveCollection(existing)
    return
  }

  const collection = new Collection({
    id: 'agencyplanswrr1',
    created: '2027-01-01 18:00:00.000Z',
    updated: '2027-01-01 18:00:00.000Z',
    name: 'agency_plans',
    type: 'base',
    system: false,
    listRule: null,
    viewRule: null,
    createRule: null,
    updateRule: null,
    deleteRule: null,
    schema: fieldDefs(),
    indexes: ['CREATE INDEX idx_agency_plans_user ON agency_plans (user)'],
  })
  dao.saveCollection(collection)
}, (db) => {
  const dao = new Dao(db)
  try {
    const col = dao.findCollectionByNameOrId('agency_plans')
    dao.deleteCollection(col)
  } catch (_) {}
})
