import { describe, expect, it } from 'vitest'
import { scheduleDeliveryAt } from '~/utils/reportScheduleDelivery'

describe('scheduleDeliveryAt', () => {
  it('prefers last_delivery_at', () => {
    expect(
      scheduleDeliveryAt({
        last_delivery_at: '2026-12-01T07:15:00.000Z',
        last_run_at: '2026-12-01T07:14:00.000Z',
      }),
    ).toBe('2026-12-01T07:15:00.000Z')
  })

  it('falls back to last_run_at when last_delivery_at is empty', () => {
    expect(scheduleDeliveryAt({ last_delivery_at: '', last_run_at: '2026-12-01T07:14:00.000Z' })).toBe(
      '2026-12-01T07:14:00.000Z',
    )
    expect(scheduleDeliveryAt({ last_run_at: '2026-12-01T07:14:00.000Z' })).toBe('2026-12-01T07:14:00.000Z')
  })

  it('returns empty when neither timestamp exists', () => {
    expect(scheduleDeliveryAt({})).toBe('')
  })
})
