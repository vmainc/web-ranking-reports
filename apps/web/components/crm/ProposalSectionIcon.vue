<template>
  <svg
    class="proposal-section-icon"
    :class="`proposal-section-icon--${kind}`"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.75"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <!-- overview -->
    <template v-if="kind === 'overview'">
      <path d="M4 19V5" />
      <path d="M4 19h16" />
      <path d="M8 15V9" />
      <path d="M12 15V7" />
      <path d="M16 15v-5" />
    </template>
    <!-- investment -->
    <template v-else-if="kind === 'investment'">
      <rect x="3" y="7" width="18" height="13" rx="2" />
      <path d="M7 7V5.5A2.5 2.5 0 0 1 9.5 3h5A2.5 2.5 0 0 1 17 5.5V7" />
      <path d="M12 12v4" />
      <path d="M10 14h4" />
    </template>
    <!-- snapshot -->
    <template v-else-if="kind === 'snapshot'">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8v4l2.5 2.5" />
    </template>
    <!-- terms -->
    <template v-else-if="kind === 'terms'">
      <path d="M8 4h9a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h1" />
      <path d="M9 4v16" />
      <path d="M13 9h4" />
      <path d="M13 13h4" />
      <path d="M13 17h3" />
    </template>
    <!-- accept -->
    <template v-else-if="kind === 'accept'">
      <path d="M9 12l2 2 4-4" />
      <circle cx="12" cy="12" r="9" />
    </template>
    <!-- recurring -->
    <template v-else-if="kind === 'recurring'">
      <path d="M4 4v5h5" />
      <path d="M20 20v-5h-5" />
      <path d="M20 9a7 7 0 0 0-11.5-2.3L7 9" />
      <path d="M4 15a7 7 0 0 0 11.5 2.3L17 15" />
    </template>
    <!-- onetime -->
    <template v-else>
      <path d="M12 3l2.4 4.8L20 9l-3.8 3.7L17.6 18 12 15.8 6.4 18l1.4-5.3L4 9l5.6-1.2L12 3z" />
    </template>
  </svg>
</template>

<script setup lang="ts">
export type ProposalSectionIconKind =
  | 'overview'
  | 'investment'
  | 'snapshot'
  | 'terms'
  | 'accept'
  | 'recurring'
  | 'onetime'

defineProps<{ kind: ProposalSectionIconKind }>()
</script>

<style scoped>
.proposal-section-icon {
  width: 1.15rem;
  height: 1.15rem;
  flex-shrink: 0;
}
</style>