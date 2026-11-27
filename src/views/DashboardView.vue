<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import {
  ArrowDownLeft, ArrowRightLeft, ArrowUpRight, CalendarClock, ChevronRight, EyeOff, FileUp,
  Gauge, GripVertical, Landmark, LayoutGrid, Maximize2, Pencil, PiggyBank, Plus, ShieldCheck,
  Sparkles, TrendingDown,
} from 'lucide-vue-next'
import { centsToDecimal, decimalToCents, useFinanceStore } from '../stores/financeStore'
import { privateCurrencyCents } from '../services/currency'
import type {
  BankStatementImportInput, DashboardWidgetId, DashboardWidgetSize, NewRecurringRuleInput,
  NewTransactionInput, Transaction, TransactionType,
} from '../types/finance'
import { cloneDashboardLayout, DASHBOARD_WIDGETS } from '../services/dashboardLayout'
import { greetingForHour } from '../services/deviceExperience'
import BalanceHeroCard from '../components/BalanceHeroCard.vue'
import MonthSelector from '../components/MonthSelector.vue'
import TransactionList from '../components/TransactionList.vue'
import AddTransactionModal from '../components/AddTransactionModal.vue'
import EditBalanceModal from '../components/EditBalanceModal.vue'
import RecurringSection from '../components/RecurringSection.vue'
import ConfirmDialog from '../components/ConfirmDialog.vue'
import BankStatementImport from '../components/BankStatementImport.vue'
import CategoryIcon from '../components/CategoryIcon.vue'

const store = useFinanceStore()
const emit = defineEmits<{
  newTransaction: [kind?: TransactionType, flow?: 'transaction' | 'recurring' | 'vault']
  navigate: [view: 'accounts' | 'home' | 'analytics' | 'settings']
}>()
const showModal = ref(false)
const showBalanceEditor = ref(false)
const showStatementImport = ref(false)
const importingStatement = ref(false)
const customizing = ref(false)
const draggingWidget = ref<DashboardWidgetId | null>(null)
const touchDropTarget = ref<DashboardWidgetId | null>(null)
const dragOffset = ref({ x: 0, y: 0 })
let pointerOrigin: { x: number; y: number } | null = null
const editingTransaction = ref<Transaction | null>(null)
const showAllHistory = ref(false)
const deletingTransaction = ref<Transaction | null>(null)
const deleting = ref(false)

// Cabeçalho "vivo": ganha vidro e borda assim que a página rola
const scrolled = ref(false)
const topSentinel = ref<HTMLElement | null>(null)
let scrollObserver: IntersectionObserver | undefined

// Classes reaproveitadas (evita repetição e mantém o visual consistente)
const groupCard = 'overflow-hidden rounded-[16px] bg-surface shadow-card'
const sectionTitle = 'text-[12px] font-bold uppercase tracking-[0.12em] text-subtle'

function privateMoney(value: bigint) { return privateCurrencyCents(value, store.preferences.currency, store.balanceHidden) }
function widgetVisible(id: DashboardWidgetId) { return store.dashboardLayout.widgets.find((item) => item.id === id)?.visible !== false }
function widgetClass(size: DashboardWidgetSize) {
  return size === 'small' ? 'col-span-1 xl:col-span-3' : size === 'medium' ? 'col-span-2 xl:col-span-6' : 'col-span-2 xl:col-span-12'
}

const displayName = computed(() => store.preferences.displayName || 'Você')
const greeting = computed(() => store.preferences.greetingEnabled ? greetingForHour(new Date().getHours()) : 'Seu resumo')
const monthLabel = computed(() => new Intl.DateTimeFormat('pt-BR', { month: 'short', year: 'numeric' })
  .format(new Date(store.reportingYear, store.reportingMonth - 1, 1)).replace('.', ''))
const heroBalance = computed(() => store.reportingPeriodIsPast
  ? store.reportingClosingBalanceCents
  : store.availableBalanceCents)
const heroBalanceLabel = computed(() => store.reportingPeriodIsPast
  ? store.reportingClosingBalanceConfirmed
    ? 'Saldo informado pelo extrato no fim do mês'
    : 'Estimativa histórica dos lançamentos'
  : 'Saldo disponível')
const visibleOptionalWidgets = computed(() => store.dashboardLayout.widgets.filter((item) =>
  item.visible && !['available_balance', 'net_worth', 'history'].includes(item.id)))
const hiddenWidgets = computed(() => store.dashboardLayout.widgets.filter((item) => !item.visible))
const historyTransactions = computed(() => showAllHistory.value ? store.sortedTransactions : store.sortedTransactions.slice(0, 5))
const categoryRows = computed(() => {
  const totals = new Map<string, bigint>()
  for (const transaction of store.reportingTransactions) {
    if ((transaction.classification ?? transaction.kind) !== 'expense' || !transaction.categoryId) continue
    totals.set(transaction.categoryId, (totals.get(transaction.categoryId) ?? 0n) + decimalToCents(transaction.amount))
  }
  for (const refund of store.reportingTransactions.filter((item) =>
    item.classification === 'refund' && item.relatedTransactionId)) {
    const original = store.transactions.find((item) => item.id === refund.relatedTransactionId)
    if (!original?.categoryId) continue
    totals.set(original.categoryId, (totals.get(original.categoryId) ?? 0n) - decimalToCents(refund.amount))
  }
  const positiveTotals = [...totals.entries()].filter(([, amount]) => amount > 0n)
  const total = positiveTotals.reduce((sum, [, value]) => sum + value, 0n)
  return positiveTotals.sort((a, b) => Number(b[1] - a[1])).slice(0, 3).map(([id, amount]) => ({
    id, amount, category: store.categories.find((item) => item.id === id),
    percentage: total > 0n ? Number((amount * 10_000n) / total) / 100 : 0,
  }))
})
const budgetProgress = computed<number | null>(() => {
  if (!store.preferences.monthlyBudget) return null
  try {
    const limit = decimalToCents(store.preferences.monthlyBudget)
    return limit > 0n ? Number((store.reportingExpenseCents * 10_000n) / limit) / 100 : null
  } catch { return null }
})
const monthlyBudgetLabel = computed(() => {
  if (!store.preferences.monthlyBudget) return null
  try { return privateMoney(decimalToCents(store.preferences.monthlyBudget)) }
  catch { return null }
})
// A barra do limite avisa visualmente: normal, perto do teto (80%) e estourado (100%)
const budgetTone = computed(() => (budgetProgress.value ?? 0) >= 100 ? 'bg-red-500'
  : (budgetProgress.value ?? 0) >= 80 ? 'bg-amber-500' : 'bg-brand')
const savingsLabel = computed(() => store.reportingBalanceCents >= 0n ? 'Economia no mês' : 'Déficit no mês')
const scoreLabel = computed(() => store.financialHealthScore >= 80 ? 'Excelente' : store.financialHealthScore >= 60 ? 'Boa' : store.financialHealthScore >= 40 ? 'Em atenção' : 'Precisa de cuidado')

// Cada ação carrega o próprio comportamento (sem comparar textos de rótulo)
const primaryActions = [
  { label: 'Gasto', icon: ArrowUpRight, tone: 'bg-rose-500/15 text-rose-500', run: () => emit('newTransaction', 'expense', 'transaction') },
  { label: 'Entrada', icon: ArrowDownLeft, tone: 'bg-emerald-500/15 text-emerald-500', run: () => emit('newTransaction', 'income', 'transaction') },
  { label: 'Transferir', icon: ArrowRightLeft, tone: 'bg-sky-500/15 text-sky-500', run: () => emit('newTransaction', 'expense', 'vault') },
]
const utilityActions = [
  { label: 'Importar extrato', icon: FileUp, run: () => { showStatementImport.value = true } },
  { label: 'Corrigir saldo atual', icon: Pencil, run: () => { showBalanceEditor.value = true } },
]

function changePeriod(year: number, month: number) { store.setReportingPeriod(year, month) }
async function save(input: NewTransactionInput) {
  try {
    if (editingTransaction.value) await store.editTransaction({ id: editingTransaction.value.id, ...input })
    else await store.createTransaction(input)
    showModal.value = false; editingTransaction.value = null
  } catch (cause) { store.reportError(cause, 'Não foi possível salvar.') }
}
async function saveRecurring(input: NewRecurringRuleInput) {
  try { await store.createRecurringRule(input); showModal.value = false }
  catch (cause) { store.reportError(cause, 'Não foi possível ligar o Piloto Mensal.') }
}
async function sendToVault(input: { vaultId: string; amount: string }) {
  try { await store.moveVaultMoney({ id: input.vaultId, kind: 'deposit', amount: input.amount }); showModal.value = false }
  catch (cause) { store.reportError(cause, 'Não foi possível enviar o valor ao Porquinho.') }
}
function edit(transaction: Transaction) { editingTransaction.value = transaction; showModal.value = true }
async function confirmDelete() {
  if (!deletingTransaction.value) return
  deleting.value = true
  try { await store.deleteTransaction(deletingTransaction.value.id); deletingTransaction.value = null; store.showFeedback('Transação excluída e saldos recalculados.', 'success') }
  catch (cause) { store.reportError(cause, 'Não foi possível excluir a transação.') }
  finally { deleting.value = false }
}
async function editBalance(amount: string) {
  try { await store.setAvailableBalance(amount); showBalanceEditor.value = false }
  catch (cause) { store.reportError(cause, 'Não foi possível ajustar o saldo.') }
}
async function importStatement(input: BankStatementImportInput) {
  importingStatement.value = true
  try {
    const count = await store.importBankStatement(input)
    if (count === 0) throw new Error('Nenhum lançamento novo foi importado. Revise a seleção e tente novamente.')
    const newest = input.transactions.reduce((latest, item) => item.date > latest ? item.date : latest, '')
    if (newest) {
      const [year, month] = newest.split('-').map(Number)
      store.setReportingPeriod(year, month)
    }
    showStatementImport.value = false
    const balanceResult = input.preserveCurrentBalance
      ? ' Seu saldo atual foi mantido.'
      : input.closingBalance !== null ? ' Seu saldo atual foi atualizado.' : ''
    store.showFeedback(
      `${count} lançamento${count === 1 ? '' : 's'} entrou${count === 1 ? '' : 'ram'} no histórico e o mês importado foi aberto.${balanceResult}`,
      'success', undefined, 'Extrato importado',
    )
  } catch (cause) { store.reportError(cause, 'Não foi possível importar o extrato.') }
  finally { importingStatement.value = false }
}
function persistLayout(change: (layout: ReturnType<typeof cloneDashboardLayout>) => void) {
  const next = cloneDashboardLayout(store.dashboardLayout)
  change(next)
  void store.saveDashboard(next).catch((cause) => store.reportError(cause, 'Não foi possível salvar o painel.'))
}
function moveWidget(from: DashboardWidgetId, to: DashboardWidgetId) {
  if (from === to) return
  persistLayout((layout) => {
    const fromIndex = layout.widgets.findIndex((item) => item.id === from)
    const toIndex = layout.widgets.findIndex((item) => item.id === to)
    if (fromIndex < 0 || toIndex < 0) return
    const [item] = layout.widgets.splice(fromIndex, 1)
    layout.widgets.splice(toIndex, 0, item)
  })
}
function cycleSize(id: DashboardWidgetId) {
  const sizes: DashboardWidgetSize[] = ['small', 'medium', 'large']
  persistLayout((layout) => {
    const widget = layout.widgets.find((item) => item.id === id)
    if (widget) widget.size = sizes[(sizes.indexOf(widget.size) + 1) % sizes.length]
  })
}
function setVisibility(id: DashboardWidgetId, visible: boolean) {
  persistLayout((layout) => {
    const widget = layout.widgets.find((item) => item.id === id)
    if (widget) widget.visible = visible
  })
}
function hideBalanceBlock() {
  persistLayout((layout) => {
    for (const widget of layout.widgets) {
      if (widget.id === 'available_balance' || widget.id === 'net_worth') widget.visible = false
    }
  })
}
function dragStart(id: DashboardWidgetId, event: DragEvent) {
  draggingWidget.value = id
  touchDropTarget.value = id
  event.dataTransfer?.setData('text/plain', id)
  if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move'
}
function dropWidget(id: DashboardWidgetId, event: DragEvent) {
  const from = event.dataTransfer?.getData('text/plain') as DashboardWidgetId
  if (from) moveWidget(from, id)
  draggingWidget.value = null
  touchDropTarget.value = null
}
function dragEnd() { draggingWidget.value = null; touchDropTarget.value = null }
function pointerStart(id: DashboardWidgetId, event: PointerEvent) {
  if (event.pointerType === 'mouse') return
  event.preventDefault()
  draggingWidget.value = id
  touchDropTarget.value = id
  pointerOrigin = { x: event.clientX, y: event.clientY }
  dragOffset.value = { x: 0, y: 0 }
  ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
  window.addEventListener('pointermove', pointerMove, { passive: false })
  window.addEventListener('pointerup', pointerEnd)
  window.addEventListener('pointercancel', pointerEnd)
}
function pointerMove(event: PointerEvent) {
  if (!draggingWidget.value || !pointerOrigin) return
  event.preventDefault()
  dragOffset.value = { x: event.clientX - pointerOrigin.x, y: event.clientY - pointerOrigin.y }
  const target = document.elementsFromPoint(event.clientX, event.clientY)
    .map((element) => element.closest<HTMLElement>('[data-dashboard-widget]'))
    .find((element) => element?.dataset.dashboardWidget !== draggingWidget.value)
  const id = target?.dataset.dashboardWidget as DashboardWidgetId | undefined
  if (id) touchDropTarget.value = id
}
function pointerEnd() {
  const from = draggingWidget.value
  const to = touchDropTarget.value
  if (from && to && from !== to) moveWidget(from, to)
  stopPointerTracking()
}
function stopPointerTracking() {
  draggingWidget.value = null
  touchDropTarget.value = null
  pointerOrigin = null
  dragOffset.value = { x: 0, y: 0 }
  window.removeEventListener('pointermove', pointerMove)
  window.removeEventListener('pointerup', pointerEnd)
  window.removeEventListener('pointercancel', pointerEnd)
}
function widgetDragStyle(id: DashboardWidgetId) {
  if (draggingWidget.value !== id || !pointerOrigin) return undefined
  return {
    transform: `translate3d(${dragOffset.value.x}px, ${dragOffset.value.y}px, 0) scale(1.03)`,
    transition: 'none',
  }
}
function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && customizing.value) customizing.value = false
}

onMounted(() => {
  window.addEventListener('keydown', handleKeydown)
  if (topSentinel.value && 'IntersectionObserver' in window) {
    scrollObserver = new IntersectionObserver(([entry]) => { scrolled.value = !entry.isIntersecting })
    scrollObserver.observe(topSentinel.value)
  }
})
onBeforeUnmount(() => {
  stopPointerTracking()
  window.removeEventListener('keydown', handleKeydown)
  scrollObserver?.disconnect()
})
</script>

<template>
  <main class="mx-auto max-w-[1180px] px-4 pb-28 sm:px-6 lg:px-10 lg:pb-12">
    <div ref="topSentinel" class="h-px" aria-hidden="true"></div>

    <!-- Cabeçalho: grande no topo, vira barra de vidro ao rolar -->
    <header
      class="sticky top-0 z-30 -mx-4 mb-4 -mt-px flex min-w-0 items-center gap-3 border-b px-4 pb-3 pt-[calc(0.75rem+env(safe-area-inset-top))] transition-[background-color,border-color,backdrop-filter] duration-200 sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10"
      :class="scrolled
        ? 'border-[rgb(var(--color-border)/0.8)] bg-[rgb(var(--color-background)/0.8)] backdrop-blur-xl backdrop-saturate-150'
        : 'border-transparent bg-transparent'"
    >
      <div class="min-w-0 flex-1">
        <p class="truncate text-[13px] font-medium leading-tight text-subtle">{{ greeting }}</p>
        <h1 class="truncate text-[26px] font-bold leading-tight tracking-[-0.03em] text-ink">{{ displayName }}</h1>
      </div>
      <div class="flex shrink-0 items-center gap-2">
        <MonthSelector :year="store.reportingYear" :month="store.reportingMonth" @change="changePeriod" />
        <button
          type="button"
          class="pingo-interactive hidden h-10 items-center gap-1.5 rounded-[11px] px-3 text-[13px] font-semibold sm:inline-flex"
          :class="customizing ? 'bg-brand text-white' : 'bg-surface text-brand shadow-sm'"
          :aria-pressed="customizing"
          @click="customizing = !customizing"
        >
          <LayoutGrid :size="15" /> {{ customizing ? 'Concluir' : 'Personalizar' }}
        </button>
        <!-- No mobile quem cria é o botão flutuante; aqui só de sm para cima -->
        <button
          type="button"
          class="pingo-interactive hidden size-10 shrink-0 place-items-center rounded-full bg-brand text-white shadow-sm sm:grid"
          aria-label="Nova transação"
          @click="emit('newTransaction', 'expense', 'transaction')"
        >
          <Plus :size="20" stroke-width="2.5" />
        </button>
      </div>
    </header>

    <!-- Painel de personalização -->
    <Transition
      enter-active-class="transition duration-200 ease-out"
      enter-from-class="-translate-y-1 opacity-0"
      leave-active-class="transition duration-150 ease-in"
      leave-to-class="-translate-y-1 opacity-0"
    >
      <div v-if="customizing" class="mb-5 rounded-[16px] border border-line bg-surface p-4 shadow-card">
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0">
            <strong class="text-[15px] font-semibold text-ink">Personalizar início</strong>
            <p class="mt-0.5 text-[12px] leading-relaxed text-subtle">
              Arraste para reordenar, altere o tamanho ou oculte. Tudo é salvo automaticamente.
            </p>
          </div>
          <button
            type="button"
            class="pingo-interactive h-10 shrink-0 rounded-[11px] bg-brand px-4 text-[13px] font-semibold text-white"
            @click="customizing = false"
          >
            Concluir
          </button>
        </div>
        <div v-if="hiddenWidgets.length" class="mt-3 flex flex-wrap gap-1.5">
          <button
            v-for="widget in hiddenWidgets"
            :key="widget.id"
            type="button"
            class="pingo-interactive inline-flex h-9 items-center gap-1.5 rounded-full bg-muted px-3 text-[12px] font-semibold text-ink"
            @click="setVisibility(widget.id, true)"
          >
            <Plus :size="13" /> {{ DASHBOARD_WIDGETS[widget.id].label }}
          </button>
        </div>
      </div>
    </Transition>

    <!-- Saldo + Acesso rápido -->
    <section class="grid grid-cols-1 gap-4 xl:grid-cols-12">
      <div v-if="widgetVisible('available_balance') || widgetVisible('net_worth')" class="min-w-0 xl:col-span-8">
        <div v-if="customizing" class="mb-2 flex items-center gap-2 rounded-[12px] bg-surface p-2 shadow-card">
          <span class="grid size-10 place-items-center rounded-[10px] bg-brand-soft text-brand"><GripVertical :size="17" /></span>
          <strong class="min-w-0 flex-1 truncate text-[13px] font-semibold text-ink">Saldo e patrimônio</strong>
          <button
            type="button"
            class="pingo-interactive grid size-10 place-items-center rounded-[10px] text-subtle hover:bg-muted"
            aria-label="Ocultar saldo"
            @click="hideBalanceBlock"
          >
            <EyeOff :size="16" />
          </button>
        </div>
        <BalanceHeroCard
          :balance="privateMoney(heroBalance)"
          :balance-label="heroBalanceLabel"
          :month="monthLabel"
          :income="privateMoney(store.reportingIncomeCents)"
          :expense="privateMoney(store.reportingExpenseCents)"
          :net-worth="widgetVisible('net_worth') && store.reportingPeriodIsCurrent ? privateMoney(store.balanceCents) : ''"
          :hidden="store.balanceHidden"
          :budget-progress="budgetProgress"
          @toggle-privacy="store.toggleBalanceVisibility"
          @details="emit('navigate', 'analytics')"
        />
      </div>

      <aside class="min-w-0 xl:col-span-4">
        <div class="mb-2 flex items-center justify-between px-1">
          <h2 :class="sectionTitle">Acesso rápido</h2>
          <span v-if="budgetProgress !== null" class="text-[12px] font-semibold tabular-nums text-subtle">
            {{ Math.round(budgetProgress) }}% do limite usado
          </span>
        </div>

        <!-- Três ações principais lado a lado -->
        <div class="grid grid-cols-3 gap-2">
          <button
            v-for="action in primaryActions"
            :key="action.label"
            type="button"
            class="pingo-interactive flex flex-col items-center gap-2 rounded-[16px] bg-surface px-2 py-3.5 shadow-card"
            @click="action.run()"
          >
            <span class="grid size-10 place-items-center rounded-full" :class="action.tone"><component :is="action.icon" :size="18" stroke-width="2.4" /></span>
            <span class="text-[12px] font-semibold text-ink">{{ action.label }}</span>
          </button>
        </div>

        <!-- Utilitários em lista agrupada -->
        <div class="mt-2 divide-y divide-line" :class="groupCard">
          <button
            v-for="action in utilityActions"
            :key="action.label"
            type="button"
            class="flex min-h-[52px] w-full items-center gap-3 px-4 text-left transition hover:bg-muted active:bg-muted"
            @click="action.run()"
          >
            <span class="grid size-9 shrink-0 place-items-center rounded-[10px] bg-brand-soft text-brand"><component :is="action.icon" :size="16" /></span>
            <span class="min-w-0 flex-1 truncate text-[14px] font-semibold text-ink">{{ action.label }}</span>
            <ChevronRight :size="16" class="shrink-0 text-subtle" aria-hidden="true" />
          </button>
        </div>

        <button
          type="button"
          class="pingo-interactive mt-3 inline-flex h-11 w-full items-center justify-center gap-2 rounded-[12px] bg-surface text-[13px] font-semibold text-brand shadow-sm sm:hidden"
          @click="customizing = !customizing"
        >
          <LayoutGrid :size="15" /> {{ customizing ? 'Concluir' : 'Personalizar início' }}
        </button>
      </aside>
    </section>

    <!-- Histórico + Resumo -->
    <section class="mt-8 grid grid-cols-1 gap-4 xl:grid-cols-8">
      <article v-if="widgetVisible('history')" class="min-w-0 xl:col-span-5">
        <div class="mb-2 flex items-center justify-between gap-3 px-1">
          <h2 class="truncate" :class="sectionTitle">{{ showAllHistory ? 'Histórico completo' : 'Recentes' }}</h2>
          <button
            v-if="store.sortedTransactions.length > 5"
            type="button"
            class="min-h-10 shrink-0 px-1 text-[13px] font-semibold text-brand hover:underline"
            @click="showAllHistory = !showAllHistory"
          >
            {{ showAllHistory ? 'Ver menos' : 'Ver todas' }}
          </button>
        </div>
        <div :class="groupCard">
          <TransactionList
            :transactions="historyTransactions"
            :categories="store.categories"
            :cards="store.debitCards"
            editable
            @edit="edit"
          />
        </div>
      </article>

      <aside class="min-w-0 xl:col-span-3">
        <h2 class="mb-2 px-1" :class="sectionTitle">Resumo do mês</h2>
        <div :class="groupCard">
          <div class="border-b border-line px-4 py-4">
            <p class="text-[12px] font-medium text-subtle">{{ savingsLabel }}</p>
            <p
              class="mt-0.5 truncate text-[26px] font-bold tabular-nums tracking-[-0.03em]"
              :class="store.reportingBalanceCents >= 0n ? 'text-ink' : 'text-red-500'"
            >
              {{ privateMoney(store.reportingBalanceCents) }}
            </p>
          </div>
          <div v-if="budgetProgress !== null && monthlyBudgetLabel" class="border-b border-line px-4 py-3.5">
            <div class="mb-2 flex min-w-0 justify-between gap-3 text-[13px]">
              <span class="text-subtle">Limite mensal</span>
              <strong class="truncate font-semibold tabular-nums text-ink">{{ monthlyBudgetLabel }}</strong>
            </div>
            <div
              class="h-1.5 overflow-hidden rounded-full bg-muted"
              role="progressbar"
              aria-label="Limite mensal usado"
              :aria-valuenow="Math.min(Math.round(budgetProgress), 100)"
              aria-valuemin="0"
              aria-valuemax="100"
            >
              <div
                class="h-full rounded-full transition-[width,background-color] duration-500 ease-out"
                :class="budgetTone"
                :style="{ width: `${Math.min(budgetProgress, 100)}%` }"
              />
            </div>
          </div>
          <template v-if="categoryRows.length">
            <div
              v-for="row in categoryRows"
              :key="row.id"
              class="flex min-w-0 items-center gap-3 border-b border-line px-4 py-3 text-[13px] last:border-b-0"
            >
              <CategoryIcon :category="row.category" kind="expense" :size="15" />
              <span class="min-w-0 flex-1 truncate font-semibold text-ink">{{ row.category?.name ?? 'Sem categoria' }}</span>
              <span class="shrink-0 text-[12px] tabular-nums text-subtle">{{ Math.round(row.percentage) }}%</span>
              <strong class="shrink-0 font-semibold tabular-nums text-ink">{{ privateMoney(row.amount) }}</strong>
            </div>
          </template>
          <p v-else class="px-4 py-4 text-[13px] text-subtle">Nenhuma movimentação neste mês.</p>
        </div>
      </aside>
    </section>

    <!-- Widgets opcionais -->
    <TransitionGroup
      v-if="visibleOptionalWidgets.length"
      tag="section"
      appear
      class="mt-6 grid grid-cols-2 gap-4 xl:grid-cols-12"
      enter-active-class="transition duration-200 ease-out"
      enter-from-class="translate-y-2 opacity-0"
      leave-active-class="transition duration-150 ease-in"
      leave-to-class="translate-y-2 opacity-0"
      move-class="transition-transform duration-300 ease-out"
    >
      <div
        v-for="widget in visibleOptionalWidgets"
        :key="widget.id"
        :data-dashboard-widget="widget.id"
        class="relative min-w-0 will-change-transform transition-[filter,opacity,box-shadow] duration-200 ease-out"
        :class="[
          widgetClass(widget.size),
          draggingWidget === widget.id ? 'z-40 cursor-grabbing opacity-95 drop-shadow-xl' : '',
          touchDropTarget === widget.id && draggingWidget !== widget.id ? 'rounded-[20px] ring-2 ring-brand ring-offset-4 ring-offset-canvas' : '',
        ]"
        :style="widgetDragStyle(widget.id)"
        @dragenter.prevent="touchDropTarget = widget.id"
        @dragover.prevent
        @drop="dropWidget(widget.id, $event)"
      >
        <div
          v-if="customizing"
          class="mb-2 flex items-center gap-2 rounded-[12px] bg-surface p-2 shadow-card"
          :class="draggingWidget === widget.id ? 'ring-2 ring-brand' : ''"
        >
          <button
            type="button"
            draggable="true"
            class="grid size-10 touch-none cursor-grab place-items-center rounded-[10px] bg-brand-soft text-brand active:cursor-grabbing active:scale-95"
            :aria-label="`Arrastar ${DASHBOARD_WIDGETS[widget.id].label}`"
            @dragstart="dragStart(widget.id, $event)"
            @dragend="dragEnd"
            @pointerdown="pointerStart(widget.id, $event)"
          >
            <GripVertical :size="17" />
          </button>
          <strong class="min-w-0 flex-1 truncate text-[13px] font-semibold text-ink">
            {{ DASHBOARD_WIDGETS[widget.id].label }}
          </strong>
          <button
            type="button"
            class="pingo-interactive inline-flex h-10 items-center gap-1 rounded-[10px] bg-muted px-2.5 text-[11px] font-semibold text-ink"
            :aria-label="`Alterar tamanho de ${DASHBOARD_WIDGETS[widget.id].label}`"
            @click="cycleSize(widget.id)"
          >
            <Maximize2 :size="13" /> {{ widget.size === 'small' ? 'P' : widget.size === 'medium' ? 'M' : 'G' }}
          </button>
          <button
            type="button"
            class="pingo-interactive grid size-10 place-items-center rounded-[10px] text-subtle hover:bg-muted"
            :aria-label="`Ocultar ${DASHBOARD_WIDGETS[widget.id].label}`"
            @click="setVisibility(widget.id, false)"
          >
            <EyeOff :size="16" />
          </button>
        </div>

        <article v-if="widget.id === 'vault_total'" class="p-4" :class="groupCard">
          <span class="grid size-9 place-items-center rounded-[10px] bg-pink-500/15 text-pink-500"><PiggyBank :size="16" /></span>
          <p class="mt-4 text-[12px] font-medium text-subtle">Nos porquinhos</p>
          <p class="mt-0.5 truncate text-[22px] font-semibold tabular-nums tracking-[-0.025em] text-ink">{{ privateMoney(store.vaultTotalCents) }}</p>
        </article>
        <article v-else-if="widget.id === 'month_expenses'" class="p-4" :class="groupCard">
          <span class="grid size-9 place-items-center rounded-[10px] bg-rose-500/15 text-rose-500"><TrendingDown :size="16" /></span>
          <p class="mt-4 text-[12px] font-medium text-subtle">Gastos no período</p>
          <p class="mt-0.5 truncate text-[22px] font-semibold tabular-nums tracking-[-0.025em] text-ink">{{ privateMoney(store.reportingExpenseCents) }}</p>
        </article>
        <!-- Gradiente fixo: o branco continua legível mesmo com o violeta claro do tema escuro -->
        <article v-else-if="widget.id === 'daily_budget'" class="overflow-hidden rounded-[16px] bg-gradient-to-br from-violet-600 to-indigo-700 p-4 text-white shadow-card">
          <span class="grid size-9 place-items-center rounded-[10px] bg-white/20"><CalendarClock :size="16" /></span>
          <p class="mt-4 text-[12px] font-medium text-white/75">Posso gastar hoje</p>
          <p class="mt-0.5 truncate text-[22px] font-semibold tabular-nums tracking-[-0.025em]">{{ privateMoney(store.dailyBudgetCents) }}</p>
        </article>
        <article v-else-if="widget.id === 'month_balance'" class="p-4" :class="groupCard">
          <span class="grid size-9 place-items-center rounded-[10px] bg-emerald-500/15 text-emerald-500"><Landmark :size="16" /></span>
          <p class="mt-4 text-[12px] font-medium text-subtle">Resultado do período</p>
          <p class="mt-0.5 truncate text-[22px] font-semibold tabular-nums tracking-[-0.025em] text-ink">{{ privateMoney(store.reportingBalanceCents) }}</p>
        </article>
        <div v-else-if="widget.id === 'recurring'"><RecurringSection /></div>
        <article v-else-if="widget.id === 'insights'" class="p-4" :class="groupCard">
          <div class="flex items-center gap-3">
            <span class="grid size-9 place-items-center rounded-[10px] bg-amber-500/15 text-amber-500"><Gauge :size="16" /></span>
            <div class="min-w-0">
              <p class="text-[12px] font-medium text-subtle">Leituras do Pingo</p>
              <h3 class="truncate text-[15px] font-semibold tracking-[-0.01em] text-ink">Saúde financeira</h3>
            </div>
          </div>
          <div class="mt-4 grid grid-cols-2 gap-3">
            <div class="rounded-[12px] bg-muted p-3">
              <ShieldCheck :size="15" class="text-subtle" />
              <p class="mt-2 text-[22px] font-semibold tabular-nums tracking-[-0.03em] text-ink">
                {{ store.financialHealthScore }}<span class="text-[12px] font-medium text-subtle">/100</span>
              </p>
              <p class="text-[12px] font-semibold text-brand">{{ scoreLabel }}</p>
            </div>
            <div class="rounded-[12px] bg-muted p-3">
              <Sparkles :size="15" class="text-subtle" />
              <p class="mt-2 truncate text-[15px] font-semibold tabular-nums tracking-[-0.02em] text-ink">{{ privateMoney(store.fixedMonthlyCommitmentCents) }}</p>
              <p class="text-[12px] text-subtle">Fixos previstos</p>
            </div>
          </div>
        </article>
      </div>
    </TransitionGroup>

    <!-- Estado vazio -->
    <section
      v-if="!widgetVisible('available_balance') && !widgetVisible('net_worth') && !widgetVisible('history') && !visibleOptionalWidgets.length"
      class="mt-8 grid min-h-64 place-items-center rounded-[16px] bg-surface p-8 text-center shadow-card"
    >
      <div>
        <span class="mx-auto grid size-12 place-items-center rounded-[14px] bg-brand-soft text-brand">
          <LayoutGrid :size="22" />
        </span>
        <h2 class="mt-4 text-[19px] font-semibold tracking-[-0.02em] text-ink">Seu início está vazio</h2>
        <p class="mt-1 text-[13px] text-subtle">Reative apenas os blocos que você quer acompanhar.</p>
        <button
          type="button"
          class="pingo-interactive mt-4 h-11 rounded-[12px] bg-brand px-5 text-[14px] font-semibold text-white"
          @click="customizing = true"
        >
          Personalizar
        </button>
      </div>
    </section>

    <!-- Botão flutuante (somente mobile, acima da barra inferior) -->
    <button
      type="button"
      class="pingo-interactive fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] right-4 z-40 grid size-14 place-items-center rounded-full bg-brand text-white shadow-float sm:hidden"
      aria-label="Nova transação"
      @click="emit('newTransaction', 'expense', 'transaction')"
    >
      <Plus :size="24" stroke-width="2.5" />
    </button>
  </main>

  <AddTransactionModal
    v-if="showModal"
    :categories="store.categories"
    :cards="store.debitCards"
    :vaults="store.vaults"
    :transaction="editingTransaction"
    @close="showModal = false; editingTransaction = null"
    @save="save"
    @save-recurring="saveRecurring"
    @send-to-vault="sendToVault"
    @delete="deletingTransaction = $event"
  />
  <EditBalanceModal
    v-if="showBalanceEditor"
    :current-balance="centsToDecimal(store.availableBalanceCents)"
    @close="showBalanceEditor = false"
    @save="editBalance"
  />
  <ConfirmDialog
    v-if="deletingTransaction"
    title="Excluir transação?"
    :message="`“${deletingTransaction.description}” será removida e os saldos serão recalculados.`"
    confirm-label="Excluir transação"
    :busy="deleting"
    @cancel="deletingTransaction = null"
    @confirm="confirmDelete"
  />
  <BankStatementImport
    v-if="showStatementImport"
    :categories="store.categories"
    :cards="store.debitCards"
    :transactions="store.transactions"
    :busy="importingStatement"
    @close="showStatementImport = false"
    @import="importStatement"
  />
</template>