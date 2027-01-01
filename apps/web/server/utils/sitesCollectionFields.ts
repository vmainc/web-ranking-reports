import type PocketBase from 'pocketbase'

type FieldCarrier =
  | { schema?: Array<{ name?: string }>; fields?: Array<{ name?: string }> }
  | null
  | undefined

export const AI_VISIBILITY_SNAPSHOT_MIGRATION = '1799100000_sites_ai_visibility_fields.js'
export const AGENCY_PLANS_MIGRATION = '1799100100_created_agency_plans.js'

export const AI_VISIBILITY_MIGRATION_HINT =
  `Apply PocketBase migration ${AI_VISIBILITY_SNAPSHOT_MIGRATION} with PocketBase stopped: ./infra/run-pb-migration.sh ${AI_VISIBILITY_SNAPSHOT_MIGRATION}`

export const AGENCY_PLANS_MIGRATION_HINT =
  `Apply PocketBase migration ${AGENCY_PLANS_MIGRATION} with PocketBase stopped: ./infra/run-pb-migration.sh ${AGENCY_PLANS_MIGRATION}`

export async function getCollectionFieldNames(pb: PocketBase, collectionName: string): Promise<Set<string>> {
  const collection = (await pb.collections.getOne(collectionName).catch(() => null)) as FieldCarrier
  const schema = Array.isArray(collection?.schema)
    ? collection.schema
    : Array.isArray(collection?.fields)
      ? collection.fields
      : []
  return new Set(schema.map((f) => String(f?.name || '')).filter(Boolean))
}

export async function assertCollectionExists(pb: PocketBase, collectionName: string, hint: string): Promise<void> {
  const collection = await pb.collections.getOne(collectionName).catch(() => null)
  if (!collection) {
    throw createError({
      statusCode: 503,
      message: `PocketBase collection "${collectionName}" is missing. ${hint}`,
    })
  }
}

export async function assertSitesFieldsExist(pb: PocketBase, fieldNames: string[], hint: string): Promise<void> {
  const fields = await getCollectionFieldNames(pb, 'sites')
  const missing = fieldNames.filter((name) => !fields.has(name))
  if (missing.length) {
    throw createError({
      statusCode: 503,
      message: `PocketBase sites collection is missing ${missing.join(', ')}. ${hint}`,
    })
  }
}
