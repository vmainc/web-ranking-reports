import { addDaysYmd } from '~/server/services/social/metrics/aggregateInsights'
import type { DateRange } from '~/server/services/social/types'

/** Graph since/until are Unix seconds. Date-only strings are midnight UTC; `until` is exclusive. */
export function graphUnixRange(range: DateRange): { since: string; until: string } {
  const start = `${range.start.slice(0, 10)}T00:00:00.000Z`
  const untilExclusive = `${addDaysYmd(range.end.slice(0, 10), 1)}T00:00:00.000Z`
  return {
    since: String(Math.floor(Date.parse(start) / 1000)),
    until: String(Math.floor(Date.parse(untilExclusive) / 1000)),
  }
}

export function postCreatedInRange(createdTime: string | undefined, range: DateRange): boolean {
  const day = (createdTime || '').slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false
  return day >= range.start.slice(0, 10) && day <= range.end.slice(0, 10)
}
