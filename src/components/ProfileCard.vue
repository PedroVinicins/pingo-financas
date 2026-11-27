<script setup lang="ts">
import { ChevronRight } from 'lucide-vue-next'

defineProps<{ name: string }>()
const emit = defineEmits<{ edit: [] }>()
</script>

<template>
  <button
    type="button"
    class="flex min-h-20 w-full min-w-0 items-center gap-4 rounded-[20px] bg-surface p-4 text-left shadow-card transition hover:bg-muted/40"
    @click="emit('edit')"
  >
    <span class="grid size-12 shrink-0 place-items-center rounded-full bg-brand-soft text-[17px] font-semibold uppercase text-brand">
      {{ name.slice(0, 1) || '?' }}
    </span>
    <span class="min-w-0 flex-1">
      <strong class="block truncate text-[15px] font-semibold text-ink">{{ name || 'Você' }}</strong>
      <span class="mt-0.5 block text-[12px] text-subtle">Toque para editar</span>
    </span>
    <ChevronRight :size="19" class="shrink-0 text-subtle" aria-hidden="true" />
  </button>
</template>