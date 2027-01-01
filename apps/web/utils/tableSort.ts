export type SortDirection = 'asc' | 'desc'

export type TableSortState<K extends string = string> = {
  key: K
  dir: SortDirection
}

export type SortValueKind = 'string' | 'timestamp' | 'frequency' | 'status'

/** Cadence order: shortest interval first. Unknown values sort after known ones. */
export const FREQUENCY_SORT_ORDER: Record<string, number> = {
  daily: 0,
  weekly: 1,
  biweekly: 2,
  monthly: 3,
  quarterly: 4,
  yearly: 5,
}

/** Active schedules sort before paused ones when ascending. */
export const STATUS_SORT_ORDER: Record<string, number> = {
  active: 0,
  paused: 1,
}

const EMPTY_DISPLAY_VALUES = new Set(['', '—', '–', '-'])

export function isEmptySortValue(value: unknown): boolean {
  if (value == null) return true
  if (typeof value === 'number') return Number.isNaN(value)
  if (typeof value === 'boolean') return false
  if (typeof value === 'string') return EMPTY_DISPLAY_VALUES.has(value.trim())
  return false
}

export function timestampMs(value: unknown): number | null {
  if (isEmptySortValue(value)) return null
  if (value instanceof Date) {
    const t = value.getTime()
    return Number.isNaN(t) ? null : t
  }
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  const t = new Date(String(value)).getTime()
  return Number.isNaN(t) ? null : t
}

function compareEmptyLast(aEmpty: boolean, bEmpty: boolean): number | null {
  if (aEmpty && bEmpty) return 0
  if (aEmpty) return 1
  if (bEmpty) return -1
  return null
}

function applyDirection(cmp: number, dir: SortDirection): number {
  return dir === 'desc' ? -cmp : cmp
}

export function compareStrings(a: unknown, b: unknown, dir: SortDirection): number {
  const emptyCmp = compareEmptyLast(isEmptySortValue(a), isEmptySortValue(b))
  if (emptyCmp !== null) return emptyCmp
  const cmp = String(a).localeCompare(String(b), undefined, { sensitivity: 'base', numeric: true })
  return applyDirection(cmp, dir)
}

export function compareTimestamps(a: unknown, b: unknown, dir: SortDirection): number {
  const at = timestampMs(a)
  const bt = timestampMs(b)
  const emptyCmp = compareEmptyLast(at == null, bt == null)
  if (emptyCmp !== null) return emptyCmp
  return applyDirection((at as number) - (bt as number), dir)
}

function rankFromMap(value: unknown, order: Record<string, number>): number | null {
  if (isEmptySortValue(value)) return null
  const key = String(value).trim().toLowerCase()
  if (!key) return null
  if (Object.prototype.hasOwnProperty.call(order, key)) return order[key]
  return Object.keys(order).length + 1
}

export function compareFrequency(a: unknown, b: unknown, dir: SortDirection): number {
  const ar = rankFromMap(a, FREQUENCY_SORT_ORDER)
  const br = rankFromMap(b, FREQUENCY_SORT_ORDER)
  const emptyCmp = compareEmptyLast(ar == null, br == null)
  if (emptyCmp !== null) return emptyCmp
  if (ar !== br) return applyDirection((ar as number) - (br as number), dir)
  return compareStrings(a, b, dir)
}

export function scheduleStatusValue(isActive: boolean | null | undefined): 'active' | 'paused' {
  return isActive === false ? 'paused' : 'active'
}

export function compareStatus(a: unknown, b: unknown, dir: SortDirection): number {
  const ar = rankFromMap(a, STATUS_SORT_ORDER)
  const br = rankFromMap(b, STATUS_SORT_ORDER)
  const emptyCmp = compareEmptyLast(ar == null, br == null)
  if (emptyCmp !== null) return emptyCmp
  if (ar !== br) return applyDirection((ar as number) - (br as number), dir)
  return compareStrings(a, b, dir)
}

export function compareByKind(a: unknown, b: unknown, dir: SortDirection, kind: SortValueKind): number {
  if (kind === 'timestamp') return compareTimestamps(a, b, dir)
  if (kind === 'frequency') return compareFrequency(a, b, dir)
  if (kind === 'status') return compareStatus(a, b, dir)
  return compareStrings(a, b, dir)
}

export function sortRows<T>(
  rows: readonly T[],
  getValue: (row: T) => unknown,
  dir: SortDirection,
  kind: SortValueKind = 'string',
): T[] {
  return [...rows].sort((a, b) => compareByKind(getValue(a), getValue(b), dir, kind))
}

export function nextSortState<K extends string>(
  current: TableSortState<K>,
  clickedKey: K,
  defaultDir: SortDirection = 'asc',
): TableSortState<K> {
  if (current.key === clickedKey) {
    return { key: clickedKey, dir: current.dir === 'asc' ? 'desc' : 'asc' }
  }
  return { key: clickedKey, dir: defaultDir }
}

export function parseSortDirection(value: unknown): SortDirection | null {
  return value === 'asc' || value === 'desc' ? value : null
}

export function parseTableSort<K extends string>(
  key: unknown,
  dir: unknown,
  allowedKeys: readonly K[],
): TableSortState<K> | null {
  if (typeof key !== 'string' || !allowedKeys.includes(key as K)) return null
  const parsedDir = parseSortDirection(dir)
  if (!parsedDir) return null
  return { key: key as K, dir: parsedDir }
}

export function parseStoredTableSort<K extends string>(
  raw: string | null | undefined,
  allowedKeys: readonly K[],
): TableSortState<K> | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as { key?: unknown; dir?: unknown }
    return parseTableSort(parsed?.key, parsed?.dir, allowedKeys)
  } catch {
    return null
  }
}

export function serializeTableSort(state: TableSortState): string {
  return JSON.stringify({ key: state.key, dir: state.dir })
}

export function ariaSortValue(
  columnKey: string,
  activeKey: string,
  dir: SortDirection,
): 'ascending' | 'descending' | 'none' {
  if (columnKey !== activeKey) return 'none'
  return dir === 'asc' ? 'ascending' : 'descending'
}
