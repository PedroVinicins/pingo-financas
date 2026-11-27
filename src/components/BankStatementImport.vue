<script setup lang="ts">
import { computed, ref } from 'vue'
import { AlertCircle, CheckCircle2, CreditCard, FileSpreadsheet, FileUp, Landmark } from 'lucide-vue-next'
import type {
  BankMovementType, BankStatementImportInput, Category, DebitCard, NewDebitCardInput,
  ParsedBankStatement, ParsedBankStatementTransaction, SupportedStatementBank, Transaction,
  TransactionType,
} from '../types/finance'
import {
  duplicateStatementRows, parseBankStatementFile, statementFormatLabel, SUPPORTED_STATEMENT_BANKS,
} from '../services/bankStatement'
import { useFinanceStore } from '../stores/financeStore'
import { formatCurrencyValue } from '../services/currency'
import { useKeyboardAwareModal } from '../services/mobileViewport'
import AddDebitCardModal from './AddDebitCardModal.vue'
import AppModal from './AppModal.vue'

const props = defineProps<{ categories: Category[]; cards: DebitCard[]; transactions: Transaction[]; busy?: boolean }>()
const emit = defineEmits<{ close: []; import: [input: BankStatementImportInput] }>()
const store = useFinanceStore()
const statement = ref<ParsedBankStatement | null>(null)
const duplicates = ref<boolean[]>([])
const selected = ref<boolean[]>([])
const refundLinks = ref<Record<number, string>>({})
const directionOverrides = ref<Record<number, TransactionType>>({})
const expenseCategoryId = ref('')
const incomeCategoryId = ref('')
const suggestedCardId = ref('')
const balanceMode = ref<'preserve' | 'reconcile'>('reconcile')
const parsing = ref(false)
const error = ref('')
const showCardCreator = ref(false)
const cardSaving = ref(false)
const cardSaveError = ref('')
const selectedBank = ref<SupportedStatementBank>('inter')
const { overlayStyle, contentStyle, keepFocusedFieldVisible } = useKeyboardAwareModal()

const expenseCategories = computed(() => props.categories.filter((item) => item.kind === 'expense'))
const incomeCategories = computed(() => props.categories.filter((item) => item.kind === 'income'))
const selectedCount = computed(() => selected.value.filter(Boolean).length)
const duplicateCount = computed(() => duplicates.value.filter(Boolean).length)
const internalCount = computed(() => statement.value?.transactions.filter((item) => item.isInternalTransfer).length ?? 0)
const reviewCount = computed(() => statement.value?.transactions.filter((item) => item.requiresReview).length ?? 0)
const reviewRows = computed(() => statement.value?.transactions
  .map((item, index) => ({ item, index }))
  .filter(({ item }) => item.requiresReview) ?? [])
const statementDate = computed(() => statement.value?.transactions.reduce(
  (latest, item) => item.date > latest ? item.date : latest, '',
) ?? '')
const hasNewerTransactions = computed(() => props.transactions.some((item) => item.date > statementDate.value))
const statementPeriod = computed(() => statementDate.value.slice(0, 7))
const closingBalanceDate = computed(() => statement.value?.closingBalanceDate || statementDate.value)
const currentPeriod = computed(() => {
  const today = new Date()
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`
})
const isHistoricalStatement = computed(() => Boolean(closingBalanceDate.value)
  && (closingBalanceDate.value.slice(0, 7) < currentPeriod.value || hasNewerTransactions.value))
const hasExpenses = computed(() => statement.value?.transactions.some(
  (item, index) => selected.value[index] && effectiveKind(item, index) === 'expense',
) ?? false)
const hasIncomes = computed(() => statement.value?.transactions.some(
  (item, index) => selected.value[index] && effectiveKind(item, index) === 'income',
) ?? false)
const hasCardSuggestions = computed(() => statement.value?.transactions.some(
  (item, index) => selected.value[index] && item.kind === 'expense' && item.suggestedCardLink,
) ?? false)
const hasUsableClosingBalance = computed(() => statement.value?.closingBalance !== null
  && Number(statement.value?.closingBalance) >= 0)
const canImport = computed(() => selectedCount.value > 0
  && !statement.value?.transactions.some((item, index) =>
    selected.value[index] && item.requiresReview && !directionOverrides.value[index])
  && (!hasExpenses.value || Boolean(expenseCategoryId.value))
  && (!hasIncomes.value || Boolean(incomeCategoryId.value)))

function money(value: string) { return formatCurrencyValue(value, store.preferences.currency) }
function date(value: string) { return new Intl.DateTimeFormat('pt-BR').format(new Date(`${value}T12:00:00`)) }
function moment(dateValue: string, occurredAt: string | null) {
  if (!occurredAt) return date(dateValue)
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
  }).format(new Date(occurredAt))
}
function movementLabel(type: BankMovementType) {
  return ({
    pix_sent: 'Pix enviado', pix_received: 'Pix recebido', salary: 'Salário',
    debit_purchase: 'Compra no débito', credit_purchase: 'Compra no crédito',
    card_purchase: 'Compra no cartão', vault_withdrawal: 'Resgate do Porquinho',
    vault_deposit: 'Aplicação no Porquinho', refund: 'Estorno ou reembolso',
    transfer_sent: 'Transferência enviada', transfer_received: 'Transferência recebida',
    fee: 'Tarifa bancária', other: 'Outra movimentação',
  })[type]
}
function importRecommendation(item: ParsedBankStatementTransaction) {
  if (item.movementType === 'pix_sent' || item.movementType === 'pix_received') return 'Recomendado: PIX · sem cartão'
  if (item.suggestedCardLink) return 'Recomendado: vincular cartão'
  if (item.movementType === 'salary') return 'Recomendado: entrada · sem cartão'
  if (item.movementType === 'transfer_sent' || item.movementType === 'transfer_received') return 'Recomendado: transferência · sem cartão'
  if (item.movementType === 'fee') return 'Recomendado: tarifa · sem cartão'
  return 'Recomendado: revisar · sem cartão'
}
function normalizedName(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR')
}
function categoryWithName(kind: 'income' | 'expense', names: string[]) {
  return props.categories.find((category) => category.kind === kind
    && names.includes(normalizedName(category.name)))?.id
}
function effectiveKind(item: ParsedBankStatementTransaction, index: number): TransactionType {
  return item.requiresReview ? directionOverrides.value[index] ?? item.kind : item.kind
}
function classificationFor(item: ParsedBankStatementTransaction, index: number) {
  return item.requiresReview ? directionOverrides.value[index] ?? null : item.classification
}
function categoryIdFor(item: ParsedBankStatementTransaction, index: number) {
  const kind = effectiveKind(item, index)
  if (kind === 'income') {
    if (item.classification === 'refund') {
      return categoryWithName('income', ['reembolsos', 'estornos']) || incomeCategoryId.value
    }
    if (item.movementType === 'salary') {
      return categoryWithName('income', ['salario']) || incomeCategoryId.value
    }
    return categoryWithName('income', ['outras entradas']) || incomeCategoryId.value
  }
  if (['debit_purchase', 'credit_purchase', 'card_purchase'].includes(item.movementType)) {
    return categoryWithName('expense', ['compras']) || expenseCategoryId.value
  }
  if (item.movementType === 'fee') {
    return categoryWithName('expense', ['contas']) || expenseCategoryId.value
  }
  return expenseCategoryId.value
}
function categoryNameFor(item: ParsedBankStatementTransaction, index = statement.value?.transactions.indexOf(item) ?? -1) {
  return props.categories.find((category) => category.id === categoryIdFor(item, index))?.name ?? 'Sem categoria'
}
function chooseDefaults() {
  expenseCategoryId.value = categoryWithName('expense', ['compras']) ?? expenseCategories.value[0]?.id ?? ''
  incomeCategoryId.value = categoryWithName('income', ['outras entradas']) ?? incomeCategories.value[0]?.id ?? ''
  suggestedCardId.value = props.cards.find((item) => item.isDefault && !item.isFrozen)?.id ?? ''
}
function clearStatement() {
  statement.value = null
  duplicates.value = []
  selected.value = []
  refundLinks.value = {}
  directionOverrides.value = {}
  error.value = ''
}
async function loadFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  parsing.value = true
  error.value = ''
  statement.value = null
  try {
    const parsed = await parseBankStatementFile(file, selectedBank.value)
    statement.value = parsed
    duplicates.value = duplicateStatementRows(parsed.transactions, props.transactions)
    selected.value = duplicates.value.map((duplicate, index) =>
      !duplicate && !parsed.transactions[index].isInternalTransfer && !parsed.transactions[index].requiresReview)
    refundLinks.value = {}
    directionOverrides.value = {}
    balanceMode.value = isHistoricalStatement.value || !hasUsableClosingBalance.value ? 'preserve' : 'reconcile'
    chooseDefaults()
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Não foi possível ler este extrato.'
  } finally {
    parsing.value = false
    input.value = ''
  }
}
function submit() {
  if (!statement.value || !canImport.value) return
  emit('import', {
    transactions: statement.value.transactions.flatMap((item, index) => selected.value[index] ? [{
      kind: effectiveKind(item, index),
      classification: classificationFor(item, index) ?? effectiveKind(item, index),
      amount: item.amount,
      date: item.date,
      occurredAt: item.occurredAt,
      categoryId: categoryIdFor(item, index),
      debitCardId: item.kind === 'expense' && item.suggestedCardLink ? suggestedCardId.value || null : null,
      description: item.description,
      relatedTransactionId: classificationFor(item, index) === 'refund' ? refundLinks.value[index] || null : null,
      sourceBank: item.sourceBank ?? selectedBank.value,
      externalId: item.externalId,
      recurrence: 'variable' as const,
    }] : []),
    closingBalance: balanceMode.value === 'reconcile' && hasUsableClosingBalance.value
      ? statement.value.closingBalance
      : null,
    preserveCurrentBalance: balanceMode.value === 'preserve',
    statementPeriod: closingBalanceDate.value.slice(0, 7) || statementPeriod.value || null,
    statementClosingBalance: statement.value.closingBalance,
  })
}
function selectNewRows() {
  if (!statement.value) return
  selected.value = duplicates.value.map((duplicate, index) => !duplicate
    && !statement.value!.transactions[index].isInternalTransfer
    && !statement.value!.transactions[index].requiresReview)
}
function refundCandidates(item: ParsedBankStatementTransaction) {
  const amount = item.amount.replace(',', '.')
  return props.transactions.filter((transaction) =>
    (transaction.classification ?? transaction.kind) === 'expense'
    && transaction.amount.replace(',', '.') === amount)
}
function transactionLabel(transaction: Transaction) {
  return `${date(transaction.date)} · ${transaction.description}`
}
async function createCard(input: NewDebitCardInput) {
  if (cardSaving.value) return
  cardSaving.value = true
  cardSaveError.value = ''
  try {
    const card = await store.createDebitCard(input)
    suggestedCardId.value = card.id
    showCardCreator.value = false
    store.showFeedback('Cartão criado e selecionado para as compras importadas.', 'success')
  } catch (cause) {
    cardSaveError.value = cause instanceof Error ? cause.message : 'Não foi possível cadastrar o cartão.'
  } finally { cardSaving.value = false }
}
</script>

<template>
  <AppModal
    as="form"
    aria-labelledby="bank-import-title"
    variant="stacked"
    grabber
    footer-sticky
    root-class="keyboard-aware-modal z-[100]"
    panel-class="sm:max-w-3xl"
    :root-style="overlayStyle"
    :panel-style="contentStyle"
    :closeable="!busy"
    data-no-page-swipe
    @close="emit('close')"
    @submit="submit"
    @focusin="keepFocusedFieldVisible"
  >
    <!-- Header iOS -->
    <template #header>
      <button
        type="button"
        :disabled="busy"
        class="text-[15px] font-normal text-brand disabled:opacity-40"
        @click="emit('close')"
      >
        Cancelar
      </button>
      <h2 id="bank-import-title" class="text-[17px] font-semibold text-ink">Importar extrato</h2>
      <span class="w-14" aria-hidden="true"></span>
    </template>

    <!-- Corpo rolável -->
    <div class="grid gap-5 px-4 pb-6 pt-3">
      <!-- Cabeçalho informativo -->
      <header class="flex items-start gap-3 px-1">
        <span class="grid size-11 shrink-0 place-items-center rounded-[14px] bg-brand-soft text-brand">
          <FileSpreadsheet :size="20" />
        </span>
        <div class="min-w-0">
          <p class="text-[11px] font-bold uppercase tracking-[0.12em] text-brand">Conferência bancária</p>
          <p class="mt-1 text-[13px] leading-relaxed text-subtle">
            CSV, OFX/QFX, TXT e PDF textual. Tudo é lido neste dispositivo.
          </p>
        </div>
      </header>

      <!-- Banco -->
      <section>
        <p class="mb-2 px-1 text-[11px] font-bold uppercase tracking-[0.12em] text-subtle">Banco do extrato</p>
        <div class="grid gap-2 sm:grid-cols-2">
          <label
            v-for="bank in SUPPORTED_STATEMENT_BANKS"
            :key="bank.id"
            class="flex cursor-pointer items-start gap-3 rounded-[16px] border p-3 transition"
            :class="selectedBank === bank.id ? 'border-brand bg-brand-soft' : 'border-line bg-surface'"
          >
            <input
              v-model="selectedBank"
              type="radio"
              name="statement-bank"
              :value="bank.id"
              class="mt-1 accent-[color:var(--pingo-brand)]"
              :disabled="parsing || busy"
              @change="clearStatement"
            />
            <span class="min-w-0">
              <span class="flex items-center gap-2">
                <strong class="block text-[15px] font-semibold text-ink">{{ bank.label }}</strong>
                <span v-if="bank.beta" class="rounded-full bg-warning/20 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-warning">Beta</span>
              </span>
              <span class="mt-0.5 block text-[12px] text-subtle">{{ bank.hint }}</span>
            </span>
          </label>
        </div>
        <p class="mt-3 px-1 text-[12px] leading-relaxed text-subtle">
          Escolha o banco antes do arquivo para aplicar a leitura e as classificações adequadas ao extrato.
        </p>
        <p v-if="selectedBank === 'nubank'" class="mt-3 rounded-[12px] bg-warning/15 p-3 text-[12px] font-semibold leading-relaxed text-warning">
          Nubank está em beta. Confira valores e tipos na prévia antes de importar.
        </p>
      </section>

      <!-- Upload -->
      <label class="flex min-h-32 cursor-pointer flex-col items-center justify-center gap-2 rounded-[20px] border-2 border-dashed border-line bg-canvas px-4 py-6 text-center transition hover:border-brand">
        <FileUp :size="26" class="text-brand" />
        <strong class="text-[15px] font-semibold text-ink">
          {{ parsing ? 'Lendo extrato…' : statement ? 'Escolher outro arquivo' : 'Escolher extrato do banco' }}
        </strong>
        <span class="text-[12px] text-subtle">
          {{ selectedBank === 'inter' ? 'CSV, TSV, TXT, OFX, QFX ou PDF' : 'CSV do extrato da conta' }} · até 12 MB
        </span>
        <span v-if="statement" class="max-w-full truncate text-[11px] font-semibold text-brand">
          {{ statement.fileName }}
        </span>
        <input
          type="file"
          class="sr-only"
          :disabled="parsing || busy"
          @change="loadFile"
        />
      </label>

      <!-- Erro -->
      <p v-if="error" class="flex gap-2 rounded-[12px] bg-danger-soft p-3 text-[13px] font-medium text-danger" role="alert">
        <AlertCircle :size="18" class="shrink-0" /> {{ error }}
      </p>

      <template v-if="statement">
        <!-- Resumo -->
        <section class="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div class="rounded-[14px] bg-surface p-3">
            <p class="text-[10px] font-bold uppercase tracking-[0.12em] text-subtle">Formato</p>
            <p class="mt-1 text-[15px] font-semibold text-ink">{{ statementFormatLabel(statement.format) }}</p>
          </div>
          <div class="rounded-[14px] bg-surface p-3">
            <p class="text-[10px] font-bold uppercase tracking-[0.12em] text-subtle">Para importar</p>
            <p class="mt-1 text-[15px] font-semibold text-positive">{{ selectedCount }}</p>
          </div>
          <div class="rounded-[14px] bg-surface p-3">
            <p class="text-[10px] font-bold uppercase tracking-[0.12em] text-subtle">Internas</p>
            <p class="mt-1 text-[15px] font-semibold text-vault">{{ internalCount }}</p>
          </div>
          <div class="rounded-[14px] bg-surface p-3">
            <p class="text-[10px] font-bold uppercase tracking-[0.12em] text-subtle">Já existem</p>
            <p class="mt-1 text-[15px] font-semibold text-ink">{{ duplicateCount }}</p>
          </div>
        </section>

        <p v-for="warning in statement.warnings" :key="warning" class="px-1 text-[12px] font-semibold text-warning">{{ warning }}</p>
        <p v-if="reviewCount" class="rounded-[12px] bg-warning/15 p-3 text-[12px] font-semibold text-warning">
          {{ reviewCount }} lançamento(s) sem direção confiável ficaram desmarcados. Confira e selecione manualmente os que deseja importar.
        </p>
        <p v-if="statement.skippedRows" class="px-1 text-[12px] text-subtle">
          {{ statement.skippedRows }} linha(s) ignoradas por não corresponderem a um lançamento válido.
        </p>

        <!-- Classificação inteligente -->
        <section class="rounded-[20px] bg-surface p-4">
          <h3 class="text-[15px] font-semibold text-ink">Classificação inteligente</h3>
          <p class="mt-1 text-[12px] leading-relaxed text-subtle">
            Salário, compras, tarifas e outras entradas recebem a categoria adequada. Use as opções abaixo como padrão para Pix, transferências e casos não identificados.
          </p>
          <p class="mt-3 rounded-[12px] bg-brand-soft p-3 text-[12px] font-semibold leading-relaxed text-brand">
            Modo seguro recomendado: PAYMENT e OTHER ficam sem cartão. O Pingo só sugere cartão quando o extrato diz explicitamente cartão, débito ou crédito.
          </p>
          <div class="mt-3 grid gap-3 sm:grid-cols-2">
            <label v-if="statement.transactions.some((item) => item.kind === 'expense' && !item.isInternalTransfer)" class="grid gap-1 text-[12px] font-semibold text-subtle">
              Padrão para outras saídas
              <select v-model="expenseCategoryId" class="h-11 rounded-[12px] border border-line bg-canvas px-3 text-[14px] text-ink focus:border-brand focus:outline-none">
                <option v-for="category in expenseCategories" :key="category.id" :value="category.id">{{ category.name }}</option>
              </select>
            </label>
            <label v-if="statement.transactions.some((item) => item.kind === 'income' && !item.isInternalTransfer)" class="grid gap-1 text-[12px] font-semibold text-subtle">
              Padrão para outras entradas
              <select v-model="incomeCategoryId" class="h-11 rounded-[12px] border border-line bg-canvas px-3 text-[14px] text-ink focus:border-brand focus:outline-none">
                <option v-for="category in incomeCategories" :key="category.id" :value="category.id">{{ category.name }}</option>
              </select>
            </label>
          </div>
        </section>

        <!-- Aplicações e resgates -->
        <section v-if="internalCount" class="rounded-[20px] bg-vault-soft p-4">
          <h3 class="text-[15px] font-semibold text-vault">Aplicações e resgates reconhecidos</h3>
          <p class="mt-1 text-[12px] leading-relaxed text-subtle">
            Essas movimentações apenas levam dinheiro entre a conta e o Porquinho. O Pingo as deixa fora de receitas e gastos para não distorcer seus relatórios; o saldo final do banco continua sendo conciliado.
          </p>
        </section>

        <!-- Cartão sugerido -->
        <section v-if="hasCardSuggestions" class="rounded-[20px] bg-warning/10 p-4">
          <div class="flex items-start gap-3">
            <CreditCard :size="20" class="mt-0.5 shrink-0 text-warning" />
            <div class="min-w-0 flex-1">
              <h3 class="text-[15px] font-semibold text-ink">Compras no débito ou crédito encontradas</h3>
              <p class="mt-1 text-[12px] leading-relaxed text-subtle">
                Selecione o cartão para mandar essas compras direto ao histórico dele. Se ainda não estiver na Pingo Wallet, você pode cadastrá-lo sem perder esta importação.
              </p>
            </div>
          </div>
          <label v-if="cards.length" class="mt-3 grid gap-1 text-[12px] font-semibold text-subtle">
            Cartão sugerido
            <select v-model="suggestedCardId" class="h-11 rounded-[12px] border border-line bg-canvas px-3 text-[14px] text-ink focus:border-brand focus:outline-none">
              <option value="">Importar sem vínculo</option>
              <option v-for="card in cards" :key="card.id" :value="card.id" :disabled="card.isFrozen">
                {{ card.name }} · •••• {{ card.lastFour }}{{ card.isFrozen ? ' (congelado)' : '' }}
              </option>
            </select>
          </label>
          <button
            type="button"
            class="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-[12px] bg-brand px-4 text-[14px] font-semibold text-white sm:w-auto"
            @click="cardSaveError = ''; showCardCreator = true"
          >
            <CreditCard :size="17" /> {{ cards.length ? 'Cadastrar outro cartão' : 'Cadastrar cartão agora' }}
          </button>
        </section>

        <!-- Saldo -->
        <section class="rounded-[20px] bg-positive-soft p-4">
          <div class="flex items-start gap-3">
            <Landmark :size="19" class="mt-0.5 shrink-0 text-positive" />
            <div>
              <h3 class="text-[15px] font-semibold text-ink">
                {{ isHistoricalStatement ? 'Como tratar o saldo deste mês antigo?' : 'Deseja atualizar o saldo atual?' }}
              </h3>
              <p class="mt-1 text-[12px] leading-relaxed text-subtle">
                {{ isHistoricalStatement
                  ? 'O Pingo registra as entradas e saídas neste mês. Escolha se o saldo de hoje deve continuar igual ou receber o valor final do extrato.'
                  : 'Você pode usar o saldo final informado pelo banco ou manter o saldo atual do Pingo.' }}
              </p>
            </div>
          </div>
          <div class="mt-3 grid gap-2">
            <label
              class="flex cursor-pointer items-start gap-3 rounded-[12px] border p-3"
              :class="balanceMode === 'preserve' ? 'border-positive bg-surface' : 'border-line bg-surface'"
            >
              <input v-model="balanceMode" type="radio" value="preserve" class="mt-1 accent-[color:var(--pingo-positive)]" />
              <span>
                <strong class="block text-[13px] font-semibold text-ink">Manter meu saldo atual</strong>
                <span class="mt-1 block text-[11px] text-subtle">Importa somente o mês do extrato e não mexe no dinheiro disponível hoje.</span>
              </span>
            </label>
            <label
              v-if="statement.closingBalance !== null"
              class="flex cursor-pointer items-start gap-3 rounded-[12px] border p-3"
              :class="balanceMode === 'reconcile' ? 'border-positive bg-surface' : 'border-line bg-surface'"
            >
              <input v-model="balanceMode" type="radio" value="reconcile" class="mt-1 accent-[color:var(--pingo-positive)]" :disabled="!hasUsableClosingBalance" />
              <span>
                <strong class="block text-[13px] font-semibold text-ink">Atualizar saldo atual para {{ money(statement.closingBalance) }}</strong>
                <span class="mt-1 block text-[11px] text-subtle">
                  {{ hasUsableClosingBalance
                    ? `Usa o saldo informado pelo banco em ${date(closingBalanceDate)}.`
                    : 'O saldo do extrato está negativo e não pode atualizar o saldo atual.' }}
                </span>
              </span>
            </label>
          </div>
        </section>

        <!-- Prévia dos lançamentos -->
        <section class="overflow-hidden rounded-[20px] bg-surface">
          <div class="flex items-center justify-between gap-3 px-4 py-3">
            <div>
              <h3 class="text-[15px] font-semibold text-ink">Prévia dos lançamentos</h3>
              <p class="text-[11px] text-subtle">Toque para incluir ou retirar</p>
            </div>
            <button type="button" class="shrink-0 text-[12px] font-semibold text-brand" @click="selectNewRows">
              Selecionar novos
            </button>
          </div>
          <div class="max-h-[22rem] divide-y divide-line overflow-y-auto overscroll-contain">
            <div
              v-for="(item, index) in statement.transactions"
              :key="`${item.date}-${index}`"
              class="px-4 py-3"
              :class="duplicates[index] || item.isInternalTransfer ? 'opacity-55' : ''"
            >
              <label class="flex min-w-0 items-center gap-3">
                <input
                  v-model="selected[index]"
                  type="checkbox"
                  class="size-4 shrink-0 accent-[color:var(--pingo-positive)]"
                  :disabled="duplicates[index] || item.isInternalTransfer"
                />
                <span class="min-w-0 flex-1">
                  <strong class="block truncate text-[14px] font-semibold text-ink">{{ item.description }}</strong>
                  <span class="mt-0.5 block truncate text-[11px] text-subtle">
                    {{ moment(item.date, item.occurredAt) }} · {{ movementLabel(item.movementType) }}
                    <template v-if="!item.isInternalTransfer"> · {{ categoryNameFor(item) }}</template>
                    <template v-if="item.isInternalTransfer"> · Transferência interna</template>
                    <template v-if="duplicates[index]"> · Já está no Pingo</template>
                    <template v-if="item.requiresReview"> · Direção precisa de revisão</template>
                    <template v-if="item.classification === 'transfer'"> · fora dos indicadores de renda/gastos</template>
                  </span>
                  <span v-if="!item.isInternalTransfer && !duplicates[index]" class="mt-1 block truncate text-[10px] font-semibold text-brand">
                    {{ importRecommendation(item) }}
                  </span>
                </span>
                <strong
                  class="max-w-[38%] shrink-0 truncate text-right text-[13px] font-semibold tabular-nums"
                  :title="money(item.amount)"
                  :class="item.isInternalTransfer ? 'text-vault' : item.kind === 'income' ? 'text-positive' : 'text-danger'"
                >
                  {{ item.kind === 'income' ? '+' : '-' }}{{ money(item.amount) }}
                </strong>
              </label>
              <label v-if="item.classification === 'refund' && refundCandidates(item).length" class="ml-7 mt-2 grid gap-1 text-[11px] font-semibold text-subtle">
                Vincular à compra original (opcional)
                <select v-model="refundLinks[index]" class="h-10 rounded-[10px] border border-line bg-canvas px-2 text-[12px] text-ink focus:border-brand focus:outline-none">
                  <option value="">Manter reembolso separado</option>
                  <option v-for="candidate in refundCandidates(item)" :key="candidate.id" :value="candidate.id">{{ transactionLabel(candidate) }}</option>
                </select>
              </label>
            </div>
          </div>
        </section>

        <!-- Revisão de direção -->
        <section v-if="reviewRows.length" class="rounded-[20px] bg-warning/10 p-4">
          <h3 class="text-[15px] font-semibold text-warning">Defina a direção antes de importar</h3>
          <p class="mt-1 text-[12px] text-subtle">
            O arquivo não informa se cada valor é entrada ou saída. Nenhum desses lançamentos será importado sem sua escolha.
          </p>
          <label v-for="row in reviewRows" :key="row.index" class="mt-3 grid gap-1 text-[12px] font-semibold text-ink">
            {{ moment(row.item.date, row.item.occurredAt) }} · {{ row.item.description }} · {{ money(row.item.amount) }}
            <select
              v-model="directionOverrides[row.index]"
              class="h-10 rounded-[10px] border border-line bg-canvas px-3 text-[14px] text-ink focus:border-brand focus:outline-none"
              @change="selected[row.index] = true"
            >
              <option value="">Escolha entrada ou saída</option>
              <option value="income">Entrada</option>
              <option value="expense">Saída</option>
            </select>
          </label>
        </section>

        <div v-if="duplicateCount" class="flex gap-2 px-1 text-[12px] text-subtle">
          <CheckCircle2 :size="16" class="shrink-0 text-positive" />
          <p>Quando disponível, o Pingo compara o identificador do banco; sem ele, usa data, tipo, valor e descrição.</p>
        </div>
      </template>
    </div>

    <!-- Rodapé sticky -->
    <template #footer>
      <button
        type="submit"
        :disabled="busy || !canImport"
        class="min-h-12 w-full rounded-[14px] bg-brand px-5 text-[15px] font-semibold text-white transition hover:bg-brand-pressed disabled:cursor-not-allowed disabled:opacity-40"
      >
        {{ busy ? 'Importando…' : `Importar ${selectedCount} lançamento${selectedCount === 1 ? '' : 's'}` }}
      </button>
    </template>
  </AppModal>

  <AddDebitCardModal
    v-if="showCardCreator"
    elevated
    :existing-cards-count="cards.length"
    :busy="cardSaving"
    :save-error="cardSaveError"
    @close="showCardCreator = false"
    @save="createCard"
  />
</template>