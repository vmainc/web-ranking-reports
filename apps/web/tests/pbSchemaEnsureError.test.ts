import { describe, expect, it } from 'vitest'
import { isReadOnlyPbMigrationsError } from '~/server/utils/pbSchemaEnsureError'

describe('isReadOnlyPbMigrationsError', () => {
  it('detects PocketBase automigrate failures on a read-only migrations dir', () => {
    expect(
      isReadOnlyPbMigrationsError(
        new Error('failed to save automigrate file: open /pb_data/pb_migrations/123.js: read-only file system'),
      ),
    ).toBe(true)
  })

  it('ignores unrelated errors', () => {
    expect(isReadOnlyPbMigrationsError(new Error('collection not found'))).toBe(false)
  })
})
