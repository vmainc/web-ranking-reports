/** Last delivery column: prefer last_delivery_at, fall back to last_run_at. */
export function scheduleDeliveryAt(row: {
  last_delivery_at?: string | null
  last_run_at?: string | null
}): string {
  const delivery = typeof row.last_delivery_at === 'string' ? row.last_delivery_at.trim() : ''
  if (delivery) return delivery
  const run = typeof row.last_run_at === 'string' ? row.last_run_at.trim() : ''
  return run
}
