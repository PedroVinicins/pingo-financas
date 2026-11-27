<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  AlertTriangle, ArrowDownLeft, ArrowUpRight, CalendarClock, ChartPie, Clock3, Flame,
  PiggyBank, Plus, ReceiptText, ShieldCheck, Sparkles, Target, TrendingDown, Wallet,
} from 'lucide-vue-next'
import AddTransactionModal from '../components/AddTransactionModal.vue'
import TransactionList from '../components/TransactionList.vue'
import ConfirmDialog from '../components/ConfirmDialog.vue'
import CategoryIcon from '../components/CategoryIcon.vue'
import { decimalToCents, useFinanceStore } from '../stores/financeStore'
import { analyzeAccount } from '../services/accountAnalysis'
import { privateCurrencyCents } from '../services/currency'
import type { NewRecurringRuleInput, NewTransactionInput, Transaction } from '../types/finance'

const store = useFinanceStore()
const showModal = ref(false)
const editingTransaction = ref<Transaction | null>(null)
const deletingTransaction = ref<Transaction | null>(null)
const deleting = ref(false)

function privateMoney(value: bigint) {
  return privateCurrencyCents(value, store.preferences.currency, store.balanceHidden)
}
const safeSavingsCents = computed(() => store.reportingBalanceCents > 0n ? store.reportingBalanceCents : 0n)
const savingTargetCents = computed(() => store.reportingIncomeCents / 5n)
const remainingTargetCents = computed(() => {
  const remaining = savingTargetCents.value - safeSavingsCents.value
  return remaining > 0n ? remaining : 0n
})
const savingsProgress = computed(() => savingTargetCents.value > 0n
  ? Math.min(100, Number((safeSavingsCents.value * 10_000n) / savingTargetCents.value) / 100)
  : 0)
const currentTransactions = computed(() => store.reportingTransactions)
const expenseRules = computed(() => store.recurringRules
  .filter((rule) => rule.active && rule.kind === 'expense')
  .sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate)))
const accountAnalysis = computed(() => analyzeAccount({
  transactions: store.transactions,
  categories: store.categories,
  year: store.reportingYear,
  month: store.reportingMonth,
  formatMoney: privateMoney,
}))
const incomeCategoryRows = computed(() => accountAnalysis.value.categoryFlows.filter((item) => item.kind === 'income'))
const expenseCategoryRows = computed(() => accountAnalysis.value.categoryFlows.filter((item) => item.kind === 'expense'))
const timeRows = computed(() => accountAnalysis.value.spendingByTime.filter((item) => item.transactionCount > 0))
const pingoRadarMessage = computed(() => accountAnalysis.value.headline)
const largestExpenseCents = computed(() => accountAnalysis.value.largestExpense
  ? decimalToCents(accountAnalysis.value.largestExpense.amount) : 0n)

function alertClass(severity: 'critical' | 'warning' | 'info' | 'positive') {
  return ({
    critical: 'border-danger/30 bg-danger-soft text-danger',
    warning: 'border-warning/30 bg-warning/10 text-warning',
    info: 'border-brand/30 bg-brand-soft text-brand',
    positive: 'border-positive/30 bg-positive-soft text-positive',
  })[severity]
}

async function save(input: NewTransactionInput) {
  try {
    if (editingTransaction.value) await store.editTransaction({ id: editingTransaction.value.id, ...input })
    else await store.createTransaction(input)
    showModal.value = false
    editingTransaction.value = null
  } catch (cause) { store.reportError(cause, 'Não foi possível salvar.') }
}
async function saveRecurring(input: NewRecurringRuleInput) {
  try {
    await store.createRecurringRule(input)
    showModal.value = false
  } catch (cause) { store.reportError(cause, 'Não foi possível ligar o Piloto Mensal.') }
}
function edit(transaction: Transaction) {
  editingTransaction.value = transaction
  showModal.value = true
}
async function confirmDelete() {
  if (!deletingTransaction.value) return
  deleting.value = true
  try {
    await store.deleteTransaction(deletingTransaction.value.id)
    showModal.value = false
    editingTransaction.value = null
    deletingTransaction.value = null
    store.showFeedback('Despesa excluída e indicadores atualizados.', 'success')
  } catch (cause) { store.reportError(cause, 'Não foi possível excluir a transação.') }
  finally { deleting.value = false }
}
function dueDate(value: string) { return value.split('-').reverse().join('/') }
function categoryFor(id: string | null) { return store.categories.find((item) => item.id === id) ?? null }
</script>

<template>
  <main class="mx-auto max-w-[1180px] px-4 pb-28 pt-4 sm:px-6 sm:py-6 lg:px-10 lg:pb-12">
    <!-- Cabeçalho -->
    <header class="mb-5 flex items-end justify-between gap-4">
      <div class="min-w-0">
        <p class="text-[11px] font-bold uppercase tracking-[0.12em] text-brand">Análises</p>
        <h1 class="text-[26px] font-bold tracking-[-0.03em] text-ink sm:text-[30px]">Gastos &amp; economias</h1>
        <p class="mt-1 text-[13px] leading-relaxed text-subtle">
          Descubra para onde o dinheiro foi e quanto conseguiu ficar.
        </p>
      </div>
      <button
        type="button"
        class="hidden min-h-11 shrink-0 items-center gap-2 rounded-[12px] bg-brand px-4 text-[14px] font-semibold text-white transition hover:bg-brand-pressed sm:flex"
        aria-label="Adicionar lançamento"
        @click="showModal = true"
      >
        <Plus :size="17" /> Novo lançamento
      </button>
    </header>

    <!-- Card "Pingo analisou" -->
    <section class="overflow-hidden rounded-[20px] bg-hero p-5 text-white shadow-card sm:p-6">
      <div class="flex items-start gap-3">
        <img src="/pingo-icon.svg" alt="" class="size-10 shrink-0 rounded-[12px]" />
        <div class="min-w-0">
          <p class="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-violet-300">
            <Sparkles :size="12" /> Pingo analisou
          </p>
          <p class="mt-1.5 text-[14px] font-semibold leading-relaxed">{{ pingoRadarMessage }}</p>
        </div>
      </div>
    </section>

    <!-- Resumo -->
    <section class="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      <article class="rounded-[16px] bg-surface p-4 shadow-card">
        <div class="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.1em] text-danger">
          <Flame :size="13" /> Gastou no período
        </div>
        <p class="mt-1.5 truncate text-[18px] font-semibold tabular-nums text-ink">{{ privateMoney(store.reportingExpenseCents) }}</p>
      </article>
      <article class="rounded-[16px] bg-surface p-4 shadow-card">
        <div class="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.1em] text-brand">
          <ArrowDownLeft :size="13" /> Reembolsos
        </div>
        <p class="mt-1.5 truncate text-[18px] font-semibold tabular-nums text-ink">{{ privateMoney(store.reportingRefundCents) }}</p>
      </article>
      <article class="rounded-[16px] bg-surface p-4 shadow-card">
        <div class="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.1em] text-positive">
          <ShieldCheck :size="13" /> Economizou
        </div>
        <p class="mt-1.5 truncate text-[18px] font-semibold tabular-nums text-ink">{{ privateMoney(safeSavingsCents) }}</p>
      </article>
      <article class="rounded-[16px] bg-surface p-4 shadow-card">
        <div class="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.1em] text-vault">
          <PiggyBank :size="13" /> Nos porquinhos
        </div>
        <p class="mt-1.5 truncate text-[18px] font-semibold tabular-nums text-ink">{{ privateMoney(store.vaultTotalCents) }}</p>
      </article>
      <article class="rounded-[16px] bg-surface p-4 shadow-card">
        <div class="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.1em] text-warning">
          <TrendingDown :size="13" /> Média diária
        </div>
        <p class="mt-1.5 truncate text-[18px] font-semibold tabular-nums text-ink">{{ privateMoney(store.reportingDailySpendingAverageCents) }}</p>
      </article>
    </section>

    <!-- Missão 20% -->
    <section class="mt-4 overflow-hidden rounded-[20px] bg-surface shadow-card">
      <div class="grid gap-4 p-5 sm:grid-cols-[1fr_auto] sm:items-center">
        <div class="min-w-0">
          <p class="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-brand">
            <Target :size="13" /> Missão: guardar 20%
          </p>
          <h3 class="mt-1 text-[22px] font-bold tracking-[-0.02em] text-ink">
            {{ savingsProgress.toFixed(0) }}% da missão concluída
          </h3>
          <p v-if="savingTargetCents > 0n" class="mt-1 text-[13px] text-subtle">
            Meta {{ privateMoney(savingTargetCents) }} · faltam {{ privateMoney(remainingTargetCents) }}
          </p>
          <p v-else class="mt-1 text-[13px] text-subtle">
            Registre uma entrada para o Pingo calcular a meta do mês.
          </p>
        </div>
        <div class="grid size-16 place-items-center rounded-[16px] bg-brand-soft text-3xl">🐷</div>
      </div>
      <div class="h-2 bg-muted">
        <div class="h-full rounded-r-full bg-brand transition-all" :style="{ width: `${savingsProgress}%` }" />
      </div>
    </section>

    <!-- Diagnóstico -->
    <section class="mt-4 rounded-[20px] bg-surface p-4 shadow-card sm:p-5">
      <div class="flex items-start justify-between gap-3">
        <div class="min-w-0">
          <p class="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-warning">
            <AlertTriangle :size="13" /> Diagnóstico do período
          </p>
          <h3 class="mt-1 text-[17px] font-semibold text-ink">O que merece sua atenção</h3>
          <p class="mt-1 text-[12px] leading-relaxed text-subtle">
            Sinais calculados pelos registros; não são cobranças nem movimentações bancárias.
          </p>
        </div>
        <span class="shrink-0 rounded-full bg-muted px-2.5 py-1 text-[11px] font-semibold text-subtle">
          {{ accountAnalysis.transactionCount }} registros
        </span>
      </div>
      <div class="mt-4 grid gap-2 lg:grid-cols-2">
        <article
          v-for="alert in accountAnalysis.alerts"
          :key="alert.id"
          class="rounded-[12px] border p-3.5"
          :class="alertClass(alert.severity)"
        >
          <div class="flex items-start gap-2.5">
            <AlertTriangle
              v-if="alert.severity === 'critical' || alert.severity === 'warning'"
              :size="16"
              class="mt-0.5 shrink-0"
            />
            <ShieldCheck v-else :size="16" class="mt-0.5 shrink-0" />
            <div class="min-w-0">
              <h4 class="text-[13px] font-semibold">{{ alert.title }}</h4>
              <p class="mt-0.5 text-[12px] leading-relaxed opacity-85">{{ alert.message }}</p>
            </div>
          </div>
        </article>
      </div>
      <dl v-if="accountAnalysis.expenseCount" class="mt-4 grid grid-cols-2 gap-2 border-t border-line pt-4 lg:grid-cols-4">
        <div class="rounded-[12px] bg-muted p-3">
          <dt class="text-[10px] font-bold uppercase tracking-[0.1em] text-subtle">Média por saída</dt>
          <dd class="mt-1 truncate text-[14px] font-semibold tabular-nums text-ink">{{ privateMoney(accountAnalysis.averageExpenseCents) }}</dd>
        </div>
        <div class="rounded-[12px] bg-muted p-3">
          <dt class="text-[10px] font-bold uppercase tracking-[0.1em] text-subtle">Valor mediano</dt>
          <dd class="mt-1 truncate text-[14px] font-semibold tabular-nums text-ink">{{ privateMoney(accountAnalysis.medianExpenseCents) }}</dd>
        </div>
        <div class="rounded-[12px] bg-muted p-3">
          <dt class="text-[10px] font-bold uppercase tracking-[0.1em] text-subtle">Maior saída</dt>
          <dd class="mt-1 truncate text-[14px] font-semibold tabular-nums text-ink">{{ privateMoney(largestExpenseCents) }}</dd>
        </div>
        <div class="rounded-[12px] bg-muted p-3">
          <dt class="text-[10px] font-bold uppercase tracking-[0.1em] text-subtle">Despesas fixas</dt>
          <dd class="mt-1 truncate text-[14px] font-semibold tabular-nums text-ink">{{ privateMoney(accountAnalysis.fixedExpenseCents) }}</dd>
        </div>
      </dl>
    </section>

    <!-- Categorias conectadas -->
    <section class="mt-4 rounded-[20px] bg-surface p-4 shadow-card sm:p-5">
      <div class="flex items-start justify-between gap-3">
        <div class="min-w-0">
          <p class="text-[11px] font-bold uppercase tracking-[0.12em] text-brand">Categorias conectadas</p>
          <h3 class="mt-1 text-[17px] font-semibold text-ink">De onde veio e para onde foi</h3>
          <p class="mt-1 text-[12px] leading-relaxed text-subtle">
            Reembolsos vinculados reduzem a categoria da compra; transferências ficam fora de renda e gastos.
          </p>
        </div>
        <span class="grid size-9 shrink-0 place-items-center rounded-[10px] bg-brand-soft text-brand">
          <ChartPie :size="18" />
        </span>
      </div>
      <div class="mt-4 grid gap-5 lg:grid-cols-2 lg:gap-6">
        <!-- Entradas -->
        <div>
          <h4 class="flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-[0.1em] text-positive">
            <ArrowDownLeft :size="13" /> Entradas · {{ privateMoney(accountAnalysis.incomeCents) }}
          </h4>
          <div v-if="incomeCategoryRows.length" class="mt-3 grid gap-3">
            <div v-for="row in incomeCategoryRows" :key="row.id">
              <div class="mb-1.5 flex min-w-0 items-center gap-2 text-[13px]">
                <CategoryIcon :category="categoryFor(row.categoryId)" kind="income" :size="16" />
                <span class="min-w-0 flex-1 truncate font-semibold text-ink">
                  {{ row.name }} <small class="text-subtle">· {{ row.transactionCount }}x</small>
                </span>
                <span class="max-w-[48%] shrink-0 truncate text-right font-semibold tabular-nums text-ink" :title="`${privateMoney(row.amountCents)} · ${row.percentage.toFixed(0)}%`">
                  {{ privateMoney(row.amountCents) }} · {{ row.percentage.toFixed(0) }}%
                </span>
              </div>
              <div class="h-1.5 overflow-hidden rounded-full bg-muted">
                <div class="h-full rounded-full" :style="{ width: `${row.percentage}%`, backgroundColor: row.color }" />
              </div>
            </div>
          </div>
          <p v-else class="mt-3 rounded-[12px] bg-muted p-3 text-[12px] text-subtle">Nenhuma entrada categorizada no período.</p>
        </div>

        <!-- Saídas -->
        <div>
          <h4 class="flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-[0.1em] text-danger">
            <ArrowUpRight :size="13" /> Saídas · {{ privateMoney(accountAnalysis.expenseCents) }}
          </h4>
          <div v-if="expenseCategoryRows.length" class="mt-3 grid gap-3">
            <div v-for="row in expenseCategoryRows" :key="row.id">
              <div class="mb-1.5 flex min-w-0 items-center gap-2 text-[13px]">
                <CategoryIcon :category="categoryFor(row.categoryId)" kind="expense" :size="16" />
                <span class="min-w-0 flex-1 truncate font-semibold text-ink">
                  {{ row.name }} <small class="text-subtle">· {{ row.transactionCount }}x</small>
                </span>
                <span class="max-w-[48%] shrink-0 truncate text-right font-semibold tabular-nums text-ink" :title="`${privateMoney(row.amountCents)} · ${row.percentage.toFixed(0)}%`">
                  {{ privateMoney(row.amountCents) }} · {{ row.percentage.toFixed(0) }}%
                </span>
              </div>
              <div class="h-1.5 overflow-hidden rounded-full bg-muted">
                <div class="h-full rounded-full" :style="{ width: `${row.percentage}%`, backgroundColor: row.color }" />
              </div>
            </div>
          </div>
          <p v-else class="mt-3 rounded-[12px] bg-muted p-3 text-[12px] text-subtle">Nenhuma saída categorizada no período.</p>
        </div>
      </div>
    </section>

    <!-- Horários + Piloto Mensal -->
    <div class="mt-4 grid gap-4 lg:grid-cols-[1.1fr_.9fr]">
      <section class="min-w-0 rounded-[20px] bg-surface p-4 shadow-card sm:p-5">
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0">
            <p class="flex min-w-0 items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-brand">
              <Clock3 :size="13" /> <span class="truncate">Horários das saídas</span>
            </p>
            <h3 class="mt-1 text-[17px] font-semibold text-ink">Quando o dinheiro saiu</h3>
          </div>
          <span class="shrink-0 text-[11px] font-semibold text-subtle">{{ accountAnalysis.expenseCount }} saídas</span>
        </div>
        <div v-if="timeRows.length" class="mt-4 grid gap-3">
          <div v-for="row in timeRows" :key="row.id">
            <div class="mb-1.5 flex min-w-0 items-center justify-between gap-3 text-[13px]">
              <span class="min-w-0 truncate font-semibold text-ink">
                {{ row.label }} <small class="text-subtle">· {{ row.transactionCount }}x</small>
              </span>
              <span class="max-w-[58%] truncate text-right font-semibold tabular-nums text-ink" :title="`${privateMoney(row.amountCents)} · ${row.percentage.toFixed(0)}%`">
                {{ privateMoney(row.amountCents) }} · {{ row.percentage.toFixed(0) }}%
              </span>
            </div>
            <div class="h-1.5 overflow-hidden rounded-full bg-muted">
              <div class="h-full rounded-full bg-brand" :style="{ width: `${row.percentage}%` }" />
            </div>
          </div>
        </div>
        <p v-else class="mt-3 rounded-[12px] bg-muted p-3 text-[12px] text-subtle">
          Registre saídas com data e hora para enxergar os períodos de maior gasto.
        </p>
        <div v-if="accountAnalysis.largestExpense" class="mt-4 min-w-0 rounded-[12px] border border-line p-3">
          <p class="text-[10px] font-bold uppercase tracking-[0.1em] text-subtle">Maior impacto individual</p>
          <p class="mt-1 truncate text-[13px] font-semibold text-ink" :title="accountAnalysis.largestExpense.description">
            {{ accountAnalysis.largestExpense.description }}
          </p>
          <p class="mt-1 truncate text-[12px] text-brand" :title="`${privateMoney(largestExpenseCents)} · ${accountAnalysis.largestExpense.occurredAt?.slice(11, 16) ?? 'hora não informada'}`">
            {{ privateMoney(largestExpenseCents) }} · {{ accountAnalysis.largestExpense.occurredAt?.slice(11, 16) ?? 'hora não informada' }}
          </p>
        </div>
      </section>

      <section class="rounded-[20px] bg-surface p-4 shadow-card sm:p-5">
        <p class="text-[11px] font-bold uppercase tracking-[0.12em] text-brand">Piloto Mensal</p>
        <h3 class="mt-1 text-[17px] font-semibold text-ink">Contas no radar</h3>
        <div v-if="expenseRules.length" class="mt-3 divide-y divide-line">
          <div v-for="rule in expenseRules" :key="rule.id" class="flex items-center gap-3 py-3">
            <span class="grid size-9 shrink-0 place-items-center rounded-[10px] bg-brand-soft text-brand">
              <CalendarClock :size="15" />
            </span>
            <div class="min-w-0 flex-1">
              <p class="truncate text-[13px] font-semibold text-ink">{{ rule.description }}</p>
              <p class="text-[11px] text-subtle">{{ dueDate(rule.nextDueDate) }}</p>
            </div>
            <strong class="text-[13px] font-semibold tabular-nums text-ink">{{ privateMoney(decimalToCents(rule.amount)) }}</strong>
          </div>
        </div>
        <p v-else class="mt-3 rounded-[12px] bg-muted p-3 text-[12px] text-subtle">
          Nenhuma conta recorrente. Suspeito… mas gostei. 👀
        </p>
        <div class="mt-3 rounded-[12px] bg-brand-soft p-3">
          <div class="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.1em] text-brand">
            <Wallet :size="13" /> Compromisso previsto
          </div>
          <p class="mt-1.5 text-[18px] font-semibold tabular-nums text-brand">{{ privateMoney(store.fixedMonthlyCommitmentCents) }}</p>
        </div>
      </section>
    </div>

    <!-- Fluxo completo -->
    <section class="mt-4 overflow-hidden rounded-[20px] bg-surface shadow-card">
      <div class="flex items-start justify-between gap-3 border-b border-line p-4 sm:p-5">
        <div class="min-w-0">
          <p class="text-[11px] font-bold uppercase tracking-[0.12em] text-subtle">Fluxo completo</p>
          <h3 class="mt-1 text-[17px] font-semibold text-ink">Entradas e saídas recentes</h3>
        </div>
        <span class="grid size-9 shrink-0 place-items-center rounded-[10px] bg-brand-soft text-brand">
          <ReceiptText :size="17" />
        </span>
      </div>
      <TransactionList
        :transactions="currentTransactions.slice(0, 10)"
        :categories="store.categories"
        :cards="store.debitCards"
        editable
        @edit="edit"
      />
    </section>

    <!-- FAB -->
    <button
      type="button"
      class="fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] right-4 z-40 grid size-14 place-items-center rounded-full bg-brand text-white shadow-float sm:hidden"
      aria-label="Adicionar lançamento"
      @click="showModal = true"
    >
      <Plus :size="24" stroke-width="2.5" />
    </button>
  </main>

  <AddTransactionModal v-if="showModal" :categories="store.categories" :cards="store.debitCards" :transaction="editingTransaction" @close="showModal = false; editingTransaction = null" @save="save" @save-recurring="saveRecurring" @delete="deletingTransaction = $event" />
  <ConfirmDialog v-if="deletingTransaction" title="Excluir transação?" :message="`“${deletingTransaction.description}” será removida e os indicadores do mês serão recalculados.`" confirm-label="Excluir transação" :busy="deleting" @cancel="deletingTransaction = null" @confirm="confirmDelete" />
</template>