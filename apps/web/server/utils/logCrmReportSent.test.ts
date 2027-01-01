import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import type PocketBase from 'pocketbase'
import { ClientResponseError } from 'pocketbase'
import { crmHappenedAt, logCrmReportSent } from './logCrmReportSent'

describe('crm report_sent kind migration', () => {
  it('adds report_sent to crm_contact_points.kind', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const mig = readFileSync(
      join(here, '../../../pb/pb_migrations/1798900100_crm_contact_points_report_sent_kind.js'),
      'utf8',
    )
    expect(mig).toContain("findCollectionByNameOrId('crm_contact_points')")
    expect(mig).toContain("'report_sent'")
  })
})

describe('logCrmReportSent', () => {
  it('normalizes happened_at to ISO', () => {
    expect(crmHappenedAt('2027-01-01T14:00:00.000Z')).toBe('2027-01-01T14:00:00.000Z')
  })

  it('creates a report_sent contact point for a site-linked client', async () => {
    const create = vi.fn().mockResolvedValue({ id: 'cp1' })
    const update = vi.fn().mockResolvedValue({})
    const getFullList = vi.fn().mockResolvedValue([{ id: 'client1', email: 'a@b.co', site: 'site1' }])
    const pb = {
      collection: (name: string) => {
        if (name === 'crm_clients') return { getFullList, update }
        if (name === 'crm_contact_points') return { create }
        return {}
      },
    } as unknown as PocketBase

    await logCrmReportSent(pb, {
      crmOwnerId: 'owner1',
      siteId: 'site1',
      recipientEmail: 'reports@example.com',
      reportLabel: 'Scheduled report: VMA',
    })

    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        client: 'client1',
        kind: 'report_sent',
        summary: 'Scheduled report: VMA',
      }),
    )
    expect(update).toHaveBeenCalledWith('client1', expect.objectContaining({ last_activity_at: expect.any(String) }))
  })

  it('logs the PocketBase validation detail when kind is rejected', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const create = vi.fn().mockRejectedValue(
      new ClientResponseError({
        status: 400,
        response: {
          message: 'Something went wrong while processing your request.',
          data: { kind: { code: 'validation_invalid_value', message: 'Invalid value report_sent.' } },
        },
      }),
    )
    const pb = {
      collection: (name: string) => {
        if (name === 'crm_clients') {
          return {
            getFullList: vi.fn().mockResolvedValue([{ id: 'client1', email: 'a@b.co', site: 'site1' }]),
            update: vi.fn(),
          }
        }
        if (name === 'crm_contact_points') return { create }
        return {}
      },
    } as unknown as PocketBase

    await logCrmReportSent(pb, {
      crmOwnerId: 'owner1',
      siteId: 'site1',
      recipientEmail: 'a@b.co',
      reportLabel: 'Scheduled report',
    })

    expect(warn).toHaveBeenCalledWith(
      '[crm] log report_sent failed',
      expect.objectContaining({
        error: expect.stringContaining('kind: Invalid value report_sent.'),
      }),
    )
    warn.mockRestore()
  })
})
