<script setup lang="ts">
import { BarChart3, House, Settings2, WalletCards } from 'lucide-vue-next'

export type PrimaryView = 'accounts' | 'home' | 'analytics' | 'settings'

defineProps<{ activeView: PrimaryView }>()
const emit = defineEmits<{ navigate: [view: PrimaryView] }>()

const items = [
  { id: 'accounts' as const, label: 'Contas', icon: WalletCards },
  { id: 'home' as const, label: 'Início', icon: House },
  { id: 'analytics' as const, label: 'Análises', icon: BarChart3 },
  { id: 'settings' as const, label: 'Ajustes', icon: Settings2 },
]
</script>

<template>
  <nav
    class="fixed inset-x-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-40 grid grid-cols-4 rounded-[22px] border border-line/90 bg-surface/95 p-1.5 shadow-float backdrop-blur-xl lg:hidden"
    aria-label="Navegação principal"
  >
    <button
      v-for="item in items"
      :key="item.id"
      type="button"
      class="grid min-h-12 min-w-0 place-items-center content-center gap-1 rounded-[16px] px-1 text-[11px] transition"
      :class="
        activeView === item.id
          ? 'bg-brand-soft font-semibold text-brand'
          : 'font-medium text-subtle'
      "
      :aria-current="activeView === item.id ? 'page' : undefined"
      @click="emit('navigate', item.id)"
    >
      <component
        :is="item.icon"
        :size="20"
        :stroke-width="activeView === item.id ? 2.2 : 1.8"
        aria-hidden="true"
      />
      <span class="truncate">{{ item.label }}</span>
    </button>
  </nav>
</template>