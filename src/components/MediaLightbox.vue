<script setup lang="ts">
import { Download, X } from 'lucide-vue-next'
import AppModal from './AppModal.vue'

defineProps<{ src: string; title: string; fileName?: string | null }>()
const emit = defineEmits<{ close: [] }>()
</script>

<template>
  <AppModal
    :aria-label="`Visualizando ${title}`"
    variant="stacked"
    root-class="z-[150] bg-ink/95 backdrop-blur-xl"
    panel-class="bg-transparent shadow-none"
    @close="emit('close')"
  >
    <div class="grid h-full grid-rows-[auto_minmax(0,1fr)] gap-3 p-3 sm:p-6">
      <!-- Barra superior translúcida -->
      <header class="flex min-w-0 items-center justify-between gap-3 text-white">
        <div class="min-w-0">
          <p class="text-[11px] font-bold uppercase tracking-[0.14em] text-violet-300">Carteira ao vivo</p>
          <h2 class="truncate text-[17px] font-semibold" :title="title">{{ title }}</h2>
        </div>
        <div class="flex shrink-0 gap-2">
          <a
            :href="src"
            :download="fileName || title"
            class="grid size-11 place-items-center rounded-full bg-white/15 text-white transition hover:bg-white/25"
            aria-label="Baixar imagem"
          >
            <Download :size="19" />
          </a>
          <button
            type="button"
            class="grid size-11 place-items-center rounded-full bg-white/15 text-white transition hover:bg-white/25"
            aria-label="Fechar imagem"
            @click="emit('close')"
          >
            <X :size="21" />
          </button>
        </div>
      </header>

      <!-- Imagem centralizada -->
      <div class="grid min-h-0 place-items-center overflow-hidden rounded-[20px] bg-black/40">
        <img :src="src" :alt="title" class="max-h-full max-w-full object-contain" />
      </div>
    </div>
  </AppModal>
</template>
