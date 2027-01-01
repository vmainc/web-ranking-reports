import { describe, expect, it } from 'vitest'
import {
  ariaSortValue,
  compareFrequency,
  compareStatus,
  compareStrings,
  compareTimestamps,
  nextSortState,
  parseStoredTableSort,
  parseTableSort,
  scheduleStatusValue,
  sortRows,
  timestampMs,
} from '~/utils/tableSort'

describe('tableSort empty values', () => {
  it('keeps empty strings and em dashes last in both directions', () => {
    const rows = ['Zulu', '—', 'Alpha', '', null]
    expect(sortRows(rows, (r) => r, 'asc')).toEqual(['Alpha', 'Zulu', '—', '', null])
    expect(sortRows(rows, (r) => r, 'desc')).toEqual(['Zulu', 'Alpha', '—', '', null])
  })

  it('keeps missing timestamps last in both directions', () => {
    const rows = [
      { id: 'late', at: '2026-12-01T10:00:00.000Z' },
      { id: 'missing', at: '' },
      { id: 'early', at: '2026-01-02T08:00:00.000Z' },
      { id: 'dash', at: '—' },
    ]
    expect(sortRows(rows, (r) => r.at, 'asc', 'timestamp').map((r) => r.id)).toEqual([
      'early',
      'late',
      'missing',
      'dash',
    ])
    expect(sortRows(rows, (r) => r.at, 'desc', 'timestamp').map((r) => r.id)).toEqual([
      'late',
      'early',
      'missing',
      'dash',
    ])
  })
})

describe('tableSort timestamps', () => {
  it('sorts by actual time rather than locale display strings', () => {
    // Locale strings can sort 1/2/26 before 12/1/25; timestamps must not.
    const dec = '2025-12-01T09:49:00.000Z'
    const jan = '2026-01-02T09:49:00.000Z'
    expect(compareTimestamps(dec, jan, 'asc')).toBeLessThan(0)
    expect(compareTimestamps(jan, dec, 'desc')).toBeLessThan(0)
    expect(timestampMs(jan)).toBeGreaterThan(timestampMs(dec) as number)
  })

  it('treats invalid dates as empty', () => {
    expect(timestampMs('not-a-date')).toBeNull()
    expect(compareTimestamps('not-a-date', '2026-01-01T00:00:00.000Z', 'asc')).toBeGreaterThan(0)
  })
})

describe('tableSort frequency and status', () => {
  it('orders frequency by cadence, not alphabetically', () => {
    const rows = ['monthly', 'daily', 'weekly', '']
    expect(sortRows(rows, (r) => r, 'asc', 'frequency')).toEqual(['daily', 'weekly', 'monthly', ''])
    expect(sortRows(rows, (r) => r, 'desc', 'frequency')).toEqual(['monthly', 'weekly', 'daily', ''])
    expect(compareFrequency('weekly', 'monthly', 'asc')).toBeLessThan(0)
    // Alphabetical order would put monthly before weekly.
    expect('monthly'.localeCompare('weekly')).toBeLessThan(0)
  })

  it('orders Active before Paused when ascending', () => {
    expect(scheduleStatusValue(false)).toBe('paused')
    expect(scheduleStatusValue(true)).toBe('active')
    expect(scheduleStatusValue(undefined)).toBe('active')
    expect(compareStatus('active', 'paused', 'asc')).toBeLessThan(0)
    expect(sortRows(['paused', 'active', 'paused'], (r) => r, 'desc', 'status')).toEqual([
      'paused',
      'paused',
      'active',
    ])
  })
})

describe('tableSort strings and state helpers', () => {
  it('compares names case-insensitively', () => {
    expect(compareStrings('alpha', 'Bravo', 'asc')).toBeLessThan(0)
    expect(compareStrings('Bravo', 'alpha', 'desc')).toBeLessThan(0)
  })

  it('toggles direction on the same column and resets to ascending on a new column', () => {
    expect(nextSortState({ key: 'nextRun', dir: 'asc' }, 'nextRun')).toEqual({ key: 'nextRun', dir: 'desc' })
    expect(nextSortState({ key: 'nextRun', dir: 'desc' }, 'site')).toEqual({ key: 'site', dir: 'asc' })
  })

  it('parses stored and query sort state and ignores invalid values', () => {
    const keys = ['report', 'site', 'nextRun'] as const
    expect(parseTableSort('site', 'desc', keys)).toEqual({ key: 'site', dir: 'desc' })
    expect(parseTableSort('actions', 'asc', keys)).toBeNull()
    expect(parseStoredTableSort('{"key":"report","dir":"asc"}', keys)).toEqual({ key: 'report', dir: 'asc' })
    expect(parseStoredTableSort('{bad', keys)).toBeNull()
    expect(ariaSortValue('site', 'site', 'desc')).toBe('descending')
    expect(ariaSortValue('report', 'site', 'desc')).toBe('none')
  })
})
