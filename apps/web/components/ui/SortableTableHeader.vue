<template>
  <th
    scope="col"
    class="px-4 py-3 text-xs font-medium uppercase tracking-wide text-surface-500 sm:px-6"
    :class="align === 'right' ? 'text-right' : 'text-left'"
    :aria-sort="sortable ? ariaSort : undefined"
  >
    <button
      v-if="sortable"
      type="button"
      class="inline-flex max-w-full items-center gap-1 rounded-sm text-inherit hover:text-primary-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500"
      :class="align === 'right' ? 'ml-auto' : ''"
      :aria-label="sortButtonLabel"
      @click="$emit('sort')"
    >
      <span class="whitespace-nowrap" :class="active ? 'font-semibold text-surface-800' : ''">{{ label }}</span>
      <span
        class="inline-block w-3 shrink-0 text-center text-[10px] leading-none"
        :class="active ? 'text-primary-600' : 'text-surface-500'"
        aria-hidden="true"
      >
        {{ indicator }}
      </span>
    </button>
    <span v-else class="whitespace-nowrap">{{ label }}</span>
  </th>
</template>

<script setup lang="ts">
import type { SortDirection } from '~/utils/tableSort'

const props = withDefaults(
  defineProps<{
    label: string
    sortable?: boolean
    active?: boolean
    direction?: SortDirection
    ariaSort?: 'ascending' | 'descending' | 'none'
    align?: 'left' | 'right'
  }>(),
  {
    sortable: true,
    active: false,
    direction: 'asc',
    ariaSort: 'none',
    align: 'left',
  },
)

defineEmits<{
  sort: []
}>()

const indicator = computed(() => {
  if (!props.active) return '↕'
  return props.direction === 'asc' ? '▲' : '▼'
})

const sortButtonLabel = computed(() => {
  if (!props.active) return `Sort by ${props.label}`
  const next = props.direction === 'asc' ? 'descending' : 'ascending'
  return `Sort by ${props.label}, currently ${props.direction === 'asc' ? 'ascending' : 'descending'}. Activate to sort ${next}.`
})
</script>
