<script setup lang="ts">
defineProps<{ modelValue: boolean; label: string; disabled?: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()
</script>

<template>
  <button
    type="button"
    role="switch"
    :aria-label="label"
    :aria-checked="modelValue"
    :aria-disabled="disabled || undefined"
    :disabled="disabled"
    class="pingo-switch relative h-7 w-12 shrink-0 rounded-full transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-40"
    :class="modelValue ? 'bg-brand' : 'bg-line'"
    @click.stop="emit('update:modelValue', !modelValue)"
  >
    <span
      class="absolute top-0.5 size-6 rounded-full bg-white shadow-sm transition-[left] duration-200 ease-out"
      :class="modelValue ? 'left-[1.375rem]' : 'left-0.5'"
    />
  </button>
</template>

<style scoped>
/* Área de toque expandida (44×44 mínimo) sem alterar o visual */
.pingo-switch::before {
  content: '';
  position: absolute;
  inset: -8px -6px;
  border-radius: 999px;
}
</style>