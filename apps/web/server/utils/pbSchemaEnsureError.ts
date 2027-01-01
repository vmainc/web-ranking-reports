/** Production PocketBase mounts pb_migrations read-only, so Admin API collection updates fail. */
export function isReadOnlyPbMigrationsError(e: unknown): boolean {
  const msg = e instanceof Error ? e.message : String(e ?? '')
  const data = e && typeof e === 'object' && 'data' in e ? JSON.stringify((e as { data?: unknown }).data) : ''
  const blob = `${msg} ${data}`.toLowerCase()
  return (
    blob.includes('read-only file system') ||
    blob.includes('failed to save automigrate') ||
    blob.includes('automigrate file')
  )
}

export function logReadOnlySchemaEnsure(scope: string, migrationHint: string, e: unknown): void {
  const detail = e instanceof Error ? e.message : String(e ?? 'unknown')
  console.warn(
    `[${scope}] PocketBase schema could not be updated at runtime (${detail}). ` +
      `Production pb_migrations is read-only. Stop PocketBase and apply ${migrationHint} with migrate up.`,
  )
}
