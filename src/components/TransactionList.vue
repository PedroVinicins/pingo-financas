<script setup lang="ts">
import { Pencil, ReceiptText } from 'lucide-vue-next'
import type { Category, DebitCard, Transaction } from '../types/finance'
import { decimalToCents, useFinanceStore } from '../stores/financeStore'
import { privateCurrencyCents } from '../services/currency'
import CategoryIcon from './CategoryIcon.vue'

const props = withDefaults(defineProps<{
  transactions: Transaction[]
  categories: Category[]
  cards?: DebitCard[]
  editable?: boolean
}>(), {
  cards: () => [],
  editable: false,
})

const emit = defineEmits<{ edit: [transaction: Transaction] }>()
const store = useFinanceStore()

function money(value: string) {
  try {
    return privateCurrencyCents(decimalToCents(value), store.preferences.currency, store.balanceHidden)
  } catch {
    return privateCurrencyCents(0n, store.preferences.currency, store.balanceHidden)
  }
}

function categoryName(categoryId: string | null) {
  return props.categories.find((category) => category.id === categoryId)?.name ?? 'Sem categoria'
}

function categoryFor(categoryId: string | null) {
  return props.categories.find((category) => category.id === categoryId) ?? null
}

function cardName(cardId: string | null) {
  if (!cardId) return null
  const card = props.cards.find((item) => item.id === cardId)
  return card ? `${card.name} ···· ${card.lastFour}` : 'Cartão removido'
}

function dateLabel(transaction: Transaction) {
  const date = new Date(transaction.occurredAt ?? `${transaction.date}T12:00:00`)
  const hasTime = Boolean(transaction.occurredAt)
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit', month: 'short', ...(hasTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  }).format(date).replace('.', '')
}

function classificationLabel(transaction: Transaction) {
  if (transaction.classification === 'refund') return 'Reembolso'
  if (transaction.classification === 'transfer') return 'Transferência'
  return null
}
</script>

<template>
  <div v-if="transactions.length" class="min-w-0 divide-y divide-line">
    <article
      v-for="transaction in transactions"
      :key="transaction.id"
      class="grid min-h-[76px] min-w-0 grid-cols-[2.75rem_minmax(0,1fr)_auto] items-center gap-3 px-3 py-3 sm:px-4"
    >
      <CategoryIcon :category="categoryFor(transaction.categoryId)" :kind="transaction.kind" :size="19" />

      <div class="min-w-0">
        <p class="truncate text-[14px] font-semibold text-ink" :title="transaction.description">
          {{ transaction.description || 'Lançamento' }}
        </p>
        <p class="mt-1 truncate text-[11px] leading-snug text-subtle">
          {{ categoryName(transaction.categoryId) }} · {{ dateLabel(transaction) }}
          <template v-if="cardName(transaction.debitCardId)"> · {{ cardName(transaction.debitCardId) }}</template>
          <template v-if="classificationLabel(transaction)"> · {{ classificationLabel(transaction) }}</template>
        </p>
      </div>

      <div class="flex shrink-0 items-center gap-1.5">
        <strong
          class="max-w-[7.25rem] truncate text-right text-[13px] font-semibold tabular-nums sm:max-w-[10rem] sm:text-[14px]"
          :class="transaction.kind === 'income' ? 'text-positive' : 'text-ink'"
          :title="`${transaction.kind === 'income' ? '+' : '−'}${money(transaction.amount)}`"
        >
          {{ transaction.kind === 'income' ? '+' : '−' }}{{ money(transaction.amount) }}
        </strong>
        <button
          v-if="editable"
          type="button"
          class="pingo-interactive grid size-11 shrink-0 place-items-center rounded-full text-subtle hover:bg-muted hover:text-ink"
          :aria-label="`Editar ${transaction.description}`"
          @click="emit('edit', transaction)"
        >
          <Pencil :size="16" />
        </button>
      </div>
    </article>
  </div>

  <div v-else class="grid min-h-48 place-items-center px-5 py-8 text-center text-subtle">
    <div>
      <ReceiptText class="mx-auto mb-3 text-brand" :size="28" />
      <p class="text-[14px] font-semibold text-ink">Nenhuma transação ainda</p>
      <p class="mt-1 text-[12px]">Os lançamentos aparecerão aqui.</p>
    </div>
  </div>
</template>
