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
    class="fixed inset-x-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-40 grid grid-cols-4 rounded-full border border-white/20 bg-surface/85 p-1.5 shadow-[0_10px_30px_rgba(0,0,0,0.08)] backdrop-blur-xl lg:hidden"
    aria-label="Navegação principal"
  >
    <button
      v-for="item in items"
      :key="item.id"
      type="button"
      class="grid min-h-12 min-w-0 place-items-center content-center gap-1 rounded-full px-1 text-[11px] transition duration-200 ease-out"
      :class="
        activeView === item.id
          ? 'font-semibold text-brand'
          : 'font-medium text-subtle'
      "
      :aria-current="activeView === item.id ? 'page' : undefined"
      @click="emit('navigate', item.id)"
    >
      <component
        :is="item.icon"
        :size="20"
        :stroke-width="activeView === item.id ? 2.2 : 1.8"
        :class="activeView === item.id ? 'scale-105' : 'scale-100'"
        aria-hidden="true"
      />
      <span class="truncate">{{ item.label }}</span>
    </button>
  </nav>
</template>
