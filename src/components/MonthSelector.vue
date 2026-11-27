<script setup lang="ts">
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-vue-next'
import { computed, onBeforeUnmount, ref, watch } from 'vue'

const props = defineProps<{ year: number; month: number }>()
const emit = defineEmits<{ change: [year: number, month: number] }>()
const open = ref(false)
const root = ref<HTMLElement | null>(null)
const months = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ']
const label = computed(() => months[props.month - 1] ?? '')

function select(month: number) {
  emit('change', props.year, month)
  open.value = false
}
function moveYear(offset: number) {
  emit('change', props.year + offset, props.month)
}

function onPointerDown(event: PointerEvent) {
  if (!open.value) return
  if (root.value && !root.value.contains(event.target as Node)) open.value = false
}

watch(open, (isOpen) => {
  if (isOpen) document.addEventListener('pointerdown', onPointerDown)
  else document.removeEventListener('pointerdown', onPointerDown)
})

onBeforeUnmount(() => document.removeEventListener('pointerdown', onPointerDown))
</script>

<template>
  <div ref="root" class="relative" data-no-page-swipe>
    <!-- Trigger -->
    <button
      type="button"
      class="flex min-h-11 items-center gap-1.5 rounded-[10px] border border-line bg-surface px-4 text-[12px] font-semibold tracking-[0.06em] text-ink shadow-sm transition hover:bg-muted/60"
      :aria-expanded="open"
      aria-haspopup="dialog"
      @click="open = !open"
    >
      <span>{{ label }}</span>
      <span class="hidden text-subtle sm:inline">{{ year }}</span>
      <ChevronDown :size="14" class="text-subtle transition-transform" :class="open ? 'rotate-180' : ''" aria-hidden="true" />
    </button>

    <!-- Popover -->
    <Transition
      enter-active-class="transition duration-200 ease-out"
      enter-from-class="-translate-y-1 opacity-0"
      leave-active-class="transition duration-150 ease-in"
      leave-to-class="-translate-y-1 opacity-0"
    >
      <section
        v-if="open"
        role="dialog"
        aria-modal="false"
        aria-label="Selecionar mês e ano"
        class="absolute right-0 top-12 z-50 w-[280px] rounded-[20px] border border-line bg-surface p-3 shadow-float"
      >
        <!-- Navegação de ano -->
        <div class="flex items-center justify-between">
          <button
            type="button"
            class="grid size-10 place-items-center rounded-[10px] text-ink transition hover:bg-muted"
            aria-label="Ano anterior"
            @click="moveYear(-1)"
          >
            <ChevronLeft :size="18" />
          </button>
          <strong class="text-[15px] font-semibold text-ink">{{ year }}</strong>
          <button
            type="button"
            class="grid size-10 place-items-center rounded-[10px] text-ink transition hover:bg-muted"
            aria-label="Próximo ano"
            @click="moveYear(1)"
          >
            <ChevronRight :size="18" />
          </button>
        </div>

        <!-- Grade de meses -->
        <div class="mt-2 grid grid-cols-4 gap-1">
          <button
            v-for="(name, index) in months"
            :key="name"
            type="button"
            class="min-h-10 rounded-[10px] text-[12px] font-semibold transition"
            :class="
              month === index + 1
                ? 'bg-brand text-white'
                : 'text-subtle hover:bg-muted hover:text-ink'
            "
            @click="select(index + 1)"
          >
            {{ name }}
          </button>
        </div>
      </section>
    </Transition>
  </div>
</template>