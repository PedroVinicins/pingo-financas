<script setup lang="ts">
import { ChevronRight } from 'lucide-vue-next'

withDefaults(defineProps<{
  label: string
  description?: string
  value?: string
  clickable?: boolean
  disabled?: boolean
  danger?: boolean
  showChevron?: boolean
  valueClass?: string
}>(), {
  description: '',
  value: '',
  clickable: false,
  disabled: false,
  danger: false,
  showChevron: undefined,
  valueClass: '',
})

const emit = defineEmits<{ activate: [] }>()
</script>

<template>
  <div
    class="group flex min-h-[3.65rem] w-full min-w-0 items-center gap-3 border-b border-line px-4 text-left last:border-b-0"
    :class="[
      clickable && !disabled ? 'cursor-pointer transition hover:bg-muted/70' : '',
      disabled ? 'opacity-45' : '',
      danger ? 'text-danger' : '',
    ]"
    :role="clickable && !disabled ? 'button' : undefined"
    :tabindex="clickable && !disabled ? 0 : undefined"
    :aria-disabled="disabled || undefined"
    @click="clickable && !disabled && emit('activate')"
    @keydown.enter.prevent="clickable && !disabled && emit('activate')"
    @keydown.space.prevent="clickable && !disabled && emit('activate')"
  >
    <!-- Ícone (opcional) -->
    <slot name="icon" />

    <!-- Label + descrição -->
    <span class="min-w-0 flex-1 py-2.5">
      <strong class="block truncate text-[14px] font-semibold text-ink">{{ label }}</strong>
      <span v-if="description" class="mt-0.5 block text-[12px] leading-snug text-subtle">
        {{ description }}
      </span>
    </span>

    <!-- Valor (opcional) -->
    <span
      v-if="value"
      class="max-w-[45%] shrink-0 truncate text-right text-[13px]"
      :class="valueClass || 'text-subtle'"
      :title="value"
    >
      {{ value }}
    </span>

    <!-- Controle customizado (switch, select, etc.) -->
    <slot name="control" />

    <!-- Chevron (padrão: aparece quando clickable) -->
    <ChevronRight
      v-if="(showChevron ?? clickable) && !disabled"
      :size="17"
      class="shrink-0 text-subtle"
      aria-hidden="true"
    />
  </div>
</template>