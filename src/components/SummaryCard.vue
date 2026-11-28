<script setup lang="ts">
defineProps<{
  label: string
  value: string
  hint?: string
}>()
</script>

<template>
  <article class="min-w-0 overflow-hidden rounded-[20px] bg-surface p-5 shadow-card">
    <p class="truncate text-[13px] font-medium text-subtle" :title="label">{{ label }}</p>
    <p class="mt-2 truncate text-[24px] font-semibold tracking-tight tabular-nums text-ink sm:text-[28px]" :title="value">
      {{ value }}
    </p>
    <p v-if="hint" class="mt-2 truncate text-[12px] text-subtle" :title="hint">{{ hint }}</p>
  </article>
</template>
