<script setup lang="ts">
defineProps<{ title: string }>()
</script>

<template>
  <section>
    <h2 class="mb-2 px-1 text-[11px] font-bold uppercase tracking-[0.14em] text-subtle">{{ title }}</h2>
    <div class="overflow-hidden rounded-[20px] border border-line/60 bg-surface shadow-card">
      <slot />
    </div>
  </section>
</template>
