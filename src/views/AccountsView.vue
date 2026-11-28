<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { CreditCard, PiggyBank, Plus } from 'lucide-vue-next'
import { useFinanceStore } from '../stores/financeStore'
import WalletView from './WalletView.vue'
import VaultsView from './VaultsView.vue'

type Section = 'wallet' | 'vaults'

const props = withDefaults(defineProps<{
  focusCardId?: string
  initialSection?: Section
}>(), { initialSection: 'wallet' })

const emit = defineEmits<{ quickExpense: [cardId?: string] }>()

const store = useFinanceStore()
const section = ref<Section>(props.initialSection)
const tabRefs = ref<Record<Section, HTMLButtonElement | null>>({ wallet: null, vaults: null })
const walletView = ref<{ openEntryMenu: () => void } | null>(null)

// Cabeçalho "vivo": ganha vidro e borda assim que a página rola (igual ao Início)
const scrolled = ref(false)
const topSentinel = ref<HTMLElement | null>(null)
let scrollObserver: IntersectionObserver | undefined

const tabs = computed(() => [
  { id: 'wallet' as const, label: 'Carteira', icon: CreditCard, count: store.debitCards?.length ?? 0 },
  { id: 'vaults' as const, label: 'Porquinhos', icon: PiggyBank, count: store.vaults?.length ?? 0 },
])

watch(() => props.initialSection, (value) => { section.value = value })

function select(next: Section, focus = false) {
  section.value = next
  if (focus) void nextTick(() => tabRefs.value[next]?.focus())
}
// Setas esquerda/direita, Home e End trocam de aba (padrão de acessibilidade para tabs)
function onTabKeydown(event: KeyboardEvent) {
  const order: Section[] = ['wallet', 'vaults']
  const index = order.indexOf(section.value)
  if (event.key === 'ArrowRight') select(order[(index + 1) % order.length], true)
  else if (event.key === 'ArrowLeft') select(order[(index - 1 + order.length) % order.length], true)
  else if (event.key === 'Home') select(order[0], true)
  else if (event.key === 'End') select(order[order.length - 1], true)
  else return
  event.preventDefault()
}

onMounted(() => {
  if (topSentinel.value && 'IntersectionObserver' in window) {
    scrollObserver = new IntersectionObserver(([entry]) => { scrolled.value = !entry.isIntersecting })
    scrollObserver.observe(topSentinel.value)
  }
})
onBeforeUnmount(() => scrollObserver?.disconnect())
</script>

<template>
  <div>
    <div ref="topSentinel" class="h-px" aria-hidden="true"></div>

    <!-- Cabeçalho: título grande + controle segmentado com indicador deslizante -->
    <div
      class="sticky top-0 z-30 -mt-px border-b transition-[background-color,border-color,backdrop-filter] duration-200"
      :class="scrolled
        ? 'border-[rgb(var(--color-border)/0.8)] bg-[rgb(var(--color-background)/0.82)] backdrop-blur-xl backdrop-saturate-150'
        : 'border-transparent bg-transparent'"
    >
      <div class="mx-auto grid w-full max-w-[1260px] gap-3 px-4 pb-3 pt-[calc(0.75rem+env(safe-area-inset-top))] sm:px-6 lg:px-10">
        <div class="flex items-center gap-3">
          <h1 class="min-w-0 flex-1 truncate text-[26px] font-bold leading-tight tracking-[-0.03em] text-ink">Contas</h1>
          <button
            v-if="section === 'wallet'"
            type="button"
            class="pingo-interactive grid size-11 shrink-0 place-items-center rounded-full bg-brand text-white shadow-sm"
            aria-label="Adicionar à carteira"
            @click="walletView?.openEntryMenu()"
          >
            <Plus :size="21" stroke-width="2.4" aria-hidden="true" />
          </button>
        </div>
        <div
          class="relative grid w-full max-w-sm grid-cols-2 rounded-[12px] bg-muted p-1"
          role="tablist"
          aria-label="Seções de contas"
          @keydown="onTabKeydown"
        >
          <!-- Indicador: desliza entre as duas abas -->
          <span
            class="pointer-events-none absolute inset-y-1 left-1 w-[calc(50%-4px)] rounded-[9px] bg-surface shadow-sm ring-1 ring-black/5 transition-transform duration-200 ease-out"
            :class="section === 'vaults' ? 'translate-x-full' : 'translate-x-0'"
            aria-hidden="true"
          ></span>
          <button
            v-for="tab in tabs"
            :id="`accounts-tab-${tab.id}`"
            :key="tab.id"
            :ref="(el) => { tabRefs[tab.id] = el as HTMLButtonElement | null }"
            type="button"
            role="tab"
            class="relative z-10 inline-flex min-h-10 items-center justify-center gap-1.5 rounded-[9px] px-3.5 text-[13px] font-semibold transition-colors duration-200"
            :class="section === tab.id ? 'text-ink' : 'text-subtle hover:text-ink'"
            :aria-selected="section === tab.id"
            :aria-controls="`accounts-panel-${tab.id}`"
            :tabindex="section === tab.id ? 0 : -1"
            @click="select(tab.id)"
          >
            <component :is="tab.icon" :size="15" />
            {{ tab.label }}
            <span
              v-if="tab.count > 0"
              class="min-w-[18px] rounded-full px-1.5 text-center text-[11px] font-bold tabular-nums leading-[18px]"
              :class="section === tab.id ? 'bg-brand-soft text-brand' : 'bg-black/5 text-subtle'"
            >{{ tab.count }}</span>
          </button>
        </div>
      </div>
    </div>

    <!-- Conteúdo da aba ativa -->
    <div
      :id="`accounts-panel-${section}`"
      role="tabpanel"
      :aria-labelledby="`accounts-tab-${section}`"
    >
      <WalletView
        v-if="section === 'wallet'"
        ref="walletView"
        :focus-card-id="focusCardId"
        @quick-expense="emit('quickExpense', $event)"
      />
      <VaultsView v-else />
    </div>
  </div>
</template>
