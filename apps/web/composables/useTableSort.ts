import {
  ariaSortValue,
  nextSortState,
  parseStoredTableSort,
  parseTableSort,
  serializeTableSort,
  type SortDirection,
  type TableSortState,
} from '~/utils/tableSort'
import { patchRouteQuery } from '~/utils/routeQueryPatch'

export function useTableSort<K extends string>(options: {
  allowedKeys: readonly K[]
  defaultKey: K
  defaultDir?: SortDirection
  storageKey: string
  queryKey: string
  queryDir: string
}) {
  const defaultDir = options.defaultDir ?? 'asc'
  const route = useRoute()
  const router = useRouter()

  const sortKey = ref<K>(options.defaultKey) as Ref<K>
  const sortDir = ref<SortDirection>(defaultDir)

  function applyState(state: TableSortState<K>) {
    sortKey.value = state.key
    sortDir.value = state.dir
  }

  function readQueryState(): TableSortState<K> | null {
    return parseTableSort(route.query[options.queryKey], route.query[options.queryDir], options.allowedKeys)
  }

  function readStoredState(): TableSortState<K> | null {
    if (!import.meta.client) return null
    try {
      return parseStoredTableSort(localStorage.getItem(options.storageKey), options.allowedKeys)
    } catch {
      return null
    }
  }

  function persist(state: TableSortState<K>) {
    if (import.meta.client) {
      try {
        localStorage.setItem(options.storageKey, serializeTableSort(state))
      } catch {
        /* ignore quota / private mode */
      }
    }
    if (route.query[options.queryKey] === state.key && route.query[options.queryDir] === state.dir) return
    patchRouteQuery(router, route.query, {
      [options.queryKey]: state.key,
      [options.queryDir]: state.dir,
    })
  }

  function restore(includeStorage: boolean) {
    const fromQuery = readQueryState()
    if (fromQuery) {
      applyState(fromQuery)
      if (includeStorage) persist(fromQuery)
      return
    }
    if (includeStorage) {
      const fromStore = readStoredState()
      if (fromStore) {
        applyState(fromStore)
        persist(fromStore)
        return
      }
    }
    applyState({ key: options.defaultKey, dir: defaultDir })
  }

  function toggleSort(key: K) {
    if (!options.allowedKeys.includes(key)) return
    const next = nextSortState({ key: sortKey.value, dir: sortDir.value }, key)
    applyState(next)
    persist(next)
  }

  function ariaSort(key: string) {
    return ariaSortValue(key, sortKey.value, sortDir.value)
  }

  restore(false)

  onMounted(() => {
    restore(true)
  })

  watch(
    () => [route.query[options.queryKey], route.query[options.queryDir]] as const,
    () => {
      const fromQuery = readQueryState()
      if (!fromQuery) return
      if (fromQuery.key === sortKey.value && fromQuery.dir === sortDir.value) return
      applyState(fromQuery)
      if (import.meta.client) {
        try {
          localStorage.setItem(options.storageKey, serializeTableSort(fromQuery))
        } catch {
          /* ignore */
        }
      }
    },
  )

  return { sortKey, sortDir, toggleSort, ariaSort }
}
