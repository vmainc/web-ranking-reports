import type { LocationQuery, Router } from 'vue-router'

type QueryPatch = Record<string, string | undefined>

let pending: LocationQuery | null = null
let scheduled = false

/** Merge query updates so two tables on the same page can persist sort without clobbering each other. */
export function patchRouteQuery(router: Router, current: LocationQuery, patch: QueryPatch) {
  pending = { ...(pending ?? current) }
  for (const [key, value] of Object.entries(patch)) {
    if (value == null || value === '') delete pending[key]
    else pending[key] = value
  }
  if (scheduled) return
  scheduled = true
  queueMicrotask(() => {
    const next = pending
    pending = null
    scheduled = false
    if (!next) return
    void router.replace({ query: next })
  })
}
