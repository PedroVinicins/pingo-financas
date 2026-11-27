<script setup lang="ts">
import { ref } from 'vue'
import { BellRing, CalendarDays, CheckCircle2, CircleDollarSign, ReceiptText, Trash2 } from 'lucide-vue-next'
import { decimalToCents, useFinanceStore } from '../stores/financeStore'
import { formatCurrencyCents } from '../services/currency'
import type { RecurringRule } from '../types/finance'
import ConfirmDialog from './ConfirmDialog.vue'

const store = useFinanceStore()
const error = ref('')
const settlingId = ref('')
const removingRule = ref<RecurringRule | null>(null)
const removing = ref(false)

function money(value: bigint) {
  return formatCurrencyCents(value, store.preferences.currency)
}
function ruleMoney(rule: RecurringRule) { return money(decimalToCents(rule.amount)) }
function categoryName(rule: RecurringRule) {
  return store.categories.find((item) => item.id === rule.categoryId)?.name ?? 'Sem categoria'
}
function dueDate(rule: RecurringRule) { return rule.nextDueDate.split('-').reverse().join('/') }

async function settle(rule: RecurringRule) {
  error.value = ''
  settlingId.value = rule.id
  try { await store.settleRecurringRule(rule.id) }
  catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Não foi possível confirmar.'
    store.reportError(cause, 'Não foi possível confirmar.')
  }
  finally { settlingId.value = '' }
}
async function confirmRemoval() {
  if (!removingRule.value) return
  removing.value = true
  try {
    await store.removeRecurringRule(removingRule.value.id)
    removingRule.value = null
    store.showFeedback('Compromisso mensal removido.', 'success')
  } catch (cause) { store.reportError(cause, 'Não foi possível remover a recorrência.') }
  finally { removing.value = false }
}
</script>

<template>
  <section class="overflow-hidden rounded-[20px] bg-surface">
    <!-- Cabeçalho -->
    <div class="flex items-start justify-between gap-3 px-5 pt-5">
      <div class="min-w-0">
        <p class="text-[11px] font-bold uppercase tracking-[0.12em] text-brand">Agenda do Piloto Mensal</p>
        <h3 class="mt-1 text-[19px] font-semibold text-ink">Próximos pingos e boletos</h3>
        <p class="mt-1 text-[12px] leading-relaxed text-subtle">
          Para cadastrar: Adicionar transação → Piloto mensal.
        </p>
      </div>
      <span class="grid size-10 shrink-0 place-items-center rounded-[12px] bg-brand-soft text-brand">
        <CalendarDays :size="19" />
      </span>
    </div>

    <!-- Resumo -->
    <div class="grid grid-cols-2 gap-3 px-5 pb-5 pt-4">
      <div class="rounded-[16px] bg-danger-soft p-4">
        <div class="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.12em] text-danger">
          <ReceiptText :size="14" /> Contas por mês
        </div>
        <p class="mt-2 text-[20px] font-semibold text-ink">{{ money(store.fixedMonthlyCommitmentCents) }}</p>
      </div>
      <div class="rounded-[16px] bg-positive-soft p-4">
        <div class="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.12em] text-positive">
          <CircleDollarSign :size="14" /> Rendas previstas
        </div>
        <p class="mt-2 text-[20px] font-semibold text-ink">{{ money(store.expectedMonthlyIncomeCents) }}</p>
      </div>
    </div>

    <!-- Precisa de confirmação -->
    <div
      v-if="store.dueRecurringRules.length"
      class="border-y border-warning/30 bg-warning/10 px-5 py-5"
    >
      <div class="mb-3 flex items-center gap-2 text-[13px] font-semibold text-warning">
        <BellRing :size="17" /> Precisa da sua confirmação
      </div>
      <div class="grid gap-3">
        <article
          v-for="rule in store.dueRecurringRules"
          :key="rule.id"
          class="rounded-[16px] border border-line bg-surface p-4"
        >
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              <p class="truncate text-[14px] font-semibold text-ink">{{ rule.description }}</p>
              <p class="mt-0.5 truncate text-[12px] text-subtle">
                Dia {{ rule.dayOfMonth }} · {{ categoryName(rule) }} · {{ ruleMoney(rule) }}
              </p>
            </div>
            <span
              class="shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase"
              :class="rule.kind === 'income' ? 'bg-positive-soft text-positive' : 'bg-danger-soft text-danger'"
            >
              {{ rule.kind === 'income' ? 'Renda' : 'Conta' }}
            </span>
          </div>
          <button
            type="button"
            class="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-[12px] text-[13px] font-semibold transition"
            :class="
              rule.kind === 'income'
                ? 'bg-positive text-white hover:bg-positive/90'
                : 'bg-ink text-white hover:bg-ink/90'
            "
            :disabled="settlingId === rule.id"
            @click="settle(rule)"
          >
            <CheckCircle2 :size="16" />
            {{ settlingId === rule.id ? 'Confirmando…' : rule.kind === 'income' ? 'Opa, já pingou!' : 'Essa dívida eu já paguei' }}
          </button>
        </article>
      </div>
      <p class="mt-3 text-[12px] leading-relaxed text-warning">
        Sem resposta por 3 dias? A despesa será registrada automaticamente apenas se houver saldo.
      </p>
    </div>

    <!-- Lista de recorrências -->
    <div v-if="store.recurringRules.length" class="divide-y divide-line">
      <article
        v-for="rule in store.recurringRules"
        :key="rule.id"
        class="flex items-center gap-3 px-5 py-4"
      >
        <span
          class="grid size-10 shrink-0 place-items-center rounded-[12px]"
          :class="rule.kind === 'income' ? 'bg-positive-soft text-positive' : 'bg-brand-soft text-brand'"
        >
          <CalendarDays :size="18" />
        </span>
        <div class="min-w-0 flex-1">
          <p class="truncate text-[14px] font-semibold text-ink">{{ rule.description }}</p>
          <p class="truncate text-[12px] text-subtle">
            Próximo: {{ dueDate(rule) }} · {{ ruleMoney(rule) }}
            <span v-if="rule.reminderEnabled"> · 🔔</span>
          </p>
        </div>
        <button
          type="button"
          class="grid size-10 place-items-center rounded-[10px] text-subtle transition hover:bg-danger-soft hover:text-danger"
          :aria-label="`Remover recorrência ${rule.description}`"
          @click="removingRule = rule"
        >
          <Trash2 :size="16" />
        </button>
      </article>
    </div>
    <p v-else class="px-5 pb-6 text-[13px] text-subtle">
      Nenhum compromisso mensal ainda. O Pingo está estranhando essa paz toda. 👀
    </p>

    <!-- Erro -->
    <p v-if="error" class="mx-5 mb-5 rounded-[12px] bg-danger-soft p-3 text-[13px] font-medium text-danger">
      {{ error }}
    </p>
  </section>

  <ConfirmDialog
    v-if="removingRule"
    title="Remover compromisso?"
    :message="`“${removingRule.description}” não aparecerá mais na agenda mensal. Transações já registradas serão mantidas.`"
    confirm-label="Remover compromisso"
    :busy="removing"
    @cancel="removingRule = null"
    @confirm="confirmRemoval"
  />
</template>