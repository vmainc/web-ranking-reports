import type PocketBase from 'pocketbase'
import { isReadOnlyPbMigrationsError, logReadOnlySchemaEnsure } from '~/server/utils/pbSchemaEnsureError'

type SchemaField = {
  name?: string
  type?: string
  required?: boolean
  options?: Record<string, unknown>
}

type CollectionSchema = {
  id: string
  schema?: SchemaField[]
  fields?: SchemaField[]
}

const IDENTITY_FIELDS: SchemaField[] = [
  { name: 'location_code', type: 'number', required: false, options: { min: 0, max: null, noDecimal: true } },
  { name: 'location_name', type: 'text', required: false, options: { min: null, max: 255, pattern: '' } },
  { name: 'language_code', type: 'text', required: false, options: { min: null, max: 16, pattern: '' } },
  { name: 'device', type: 'text', required: false, options: { min: null, max: 32, pattern: '' } },
  { name: 'os', type: 'text', required: false, options: { min: null, max: 32, pattern: '' } },
  { name: 'search_engine', type: 'text', required: false, options: { min: null, max: 32, pattern: '' } },
]

async function ensureCollectionFields(
  pb: PocketBase,
  collectionName: string,
  additions: SchemaField[],
): Promise<void> {
  const col = (await pb.collections.getOne(collectionName)) as CollectionSchema
  const raw = Array.isArray(col.schema) ? col.schema : Array.isArray(col.fields) ? col.fields : []
  const fields = [...raw]
  let changed = false
  for (const field of additions) {
    if (!field.name) continue
    if (fields.some((f) => f && f.name === field.name)) continue
    fields.push(field)
    changed = true
  }
  if (!changed) return
  const payload: Record<string, unknown> = { schema: fields }
  if (Array.isArray(col.fields)) payload.fields = fields
  try {
    await pb.collections.update(col.id, payload)
  } catch (e) {
    if (isReadOnlyPbMigrationsError(e)) {
      logReadOnlySchemaEnsure(
        'rank-tracking',
        'apps/pb/pb_migrations/1798700000_rank_tracking_volume_and_identity.js',
        e,
      )
      return
    }
    throw e
  }
}

/**
 * Production PocketBase starts with an empty migrations dir, so JS migrations
 * under apps/pb/pb_migrations are not applied on restart. Try the Admin API,
 * but production mounts pb_migrations read-only — then log and continue.
 */
export async function ensureRankTrackingSchema(pb: PocketBase): Promise<void> {
  try {
    await ensureCollectionFields(pb, 'rank_keywords', [
      { name: 'search_volume', type: 'number', required: false },
    ])
    await ensureCollectionFields(pb, 'keyword_rankings', IDENTITY_FIELDS)
    await ensureCollectionFields(pb, 'rank_keyword_snapshots', IDENTITY_FIELDS)
  } catch (e) {
    if (isReadOnlyPbMigrationsError(e)) {
      logReadOnlySchemaEnsure(
        'rank-tracking',
        'apps/pb/pb_migrations/1798700000_rank_tracking_volume_and_identity.js',
        e,
      )
      return
    }
    throw e
  }
}

/** @deprecated Use ensureRankTrackingSchema */
export async function ensureRankKeywordSearchVolumeField(pb: PocketBase): Promise<void> {
  await ensureRankTrackingSchema(pb)
}
