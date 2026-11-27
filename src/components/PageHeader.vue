<script setup lang="ts">
import { Plus } from 'lucide-vue-next'

withDefaults(defineProps<{
  eyebrow?: string
  title: string
  description?: string
  addLabel?: string
}>(), {
  eyebrow: '',
  description: '',
  addLabel: '',
})
const emit = defineEmits<{ add: [] }>()
</script>

<template>
  <header class="flex min-w-0 items-end justify-between gap-4">
    <div class="min-w-0">
      <p v-if="eyebrow" class="text-[13px] font-semibold text-brand">{{ eyebrow }}</p>
      <h1 class="truncate text-[clamp(1.75rem,4vw,2.5rem)] font-bold tracking-[-0.035em] text-ink">
        {{ title }}
      </h1>
      <p v-if="description" class="mt-1 max-w-2xl text-[13px] leading-relaxed text-subtle">
        {{ description }}
      </p>
    </div>
    <button
      v-if="addLabel"
      type="button"
      class="hidden min-h-11 shrink-0 items-center gap-2 rounded-[12px] bg-brand px-4 text-[14px] font-semibold text-white transition hover:bg-brand-pressed sm:flex"
      @click="emit('add')"
    >
      <Plus :size="18" aria-hidden="true" /> {{ addLabel }}
    </button>
    <slot />
  </header>
</template>