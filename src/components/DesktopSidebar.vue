<script setup lang="ts">
import { BarChart3, House, Plus, Settings2, UserRound, WalletCards } from 'lucide-vue-next'
import type { PrimaryView } from './MobileBottomNav.vue'

const props = defineProps<{ activeView: PrimaryView; displayName: string }>()
const emit = defineEmits<{ navigate: [view: PrimaryView]; add: [] }>()

const items = [
  { id: 'accounts' as const, label: 'Contas', icon: WalletCards },
  { id: 'home' as const, label: 'Início', icon: House },
  { id: 'analytics' as const, label: 'Análises', icon: BarChart3 },
  { id: 'settings' as const, label: 'Ajustes', icon: Settings2 },
]

const initial = (props.displayName || '?').trim().charAt(0).toUpperCase()
</script>

<template>
  <aside class="fixed inset-y-0 left-0 z-40 hidden w-60 border-r border-slate-200 bg-white/70 px-5 py-6 backdrop-blur-lg dark:border-slate-800 dark:bg-surface/80 lg:flex lg:flex-col">
    <!-- Logo -->
    <button
      type="button"
      class="flex min-h-12 items-center gap-3 rounded-[14px] text-left"
      aria-label="Ir para o início"
      @click="emit('navigate', 'home')"
    >
      <img src="/pingo-icon.svg" alt="" class="size-10 rounded-[12px]" />
      <span class="text-[17px] font-bold tracking-[-0.02em] text-ink">
        pingo<span class="text-brand">.</span>
      </span>
    </button>

    <!-- Botão "Nova transação" -->
    <button
      type="button"
      class="mt-6 flex min-h-12 items-center justify-center gap-2 rounded-[14px] bg-brand px-4 text-[14px] font-semibold text-white shadow-sm transition hover:bg-brand-pressed"
      @click="emit('add')"
    >
      <Plus :size="18" /> Nova transação
    </button>

    <!-- Navegação -->
    <nav class="mt-6 grid gap-1" aria-label="Navegação principal">
      <button
        v-for="item in items"
        :key="item.id"
        type="button"
        class="flex min-h-12 items-center gap-3 rounded-[12px] px-3 text-[14px] transition"
        :class="
          activeView === item.id
            ? 'bg-brand-soft font-semibold text-brand'
            : 'font-medium text-subtle hover:bg-muted hover:text-ink'
        "
        :aria-current="activeView === item.id ? 'page' : undefined"
        @click="emit('navigate', item.id)"
      >
        <component :is="item.icon" :size="19" aria-hidden="true" /> {{ item.label }}
      </button>
    </nav>

    <!-- Perfil -->
    <button
      type="button"
      class="mt-auto flex min-h-14 items-center gap-3 rounded-[14px] p-2.5 text-left transition hover:bg-muted"
      @click="emit('navigate', 'settings')"
    >
      <span class="grid size-10 shrink-0 place-items-center rounded-full bg-brand-soft text-[15px] font-semibold uppercase text-brand">
        <UserRound v-if="!props.displayName?.trim()" :size="18" />
        <template v-else>{{ initial }}</template>
      </span>
      <span class="min-w-0">
        <strong class="block truncate text-[14px] font-semibold text-ink">{{ displayName || 'Você' }}</strong>
        <span class="block text-[12px] text-subtle">Meu perfil</span>
      </span>
    </button>
  </aside>
</template>
