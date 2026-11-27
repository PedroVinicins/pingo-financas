<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { BellRing, CalendarClock, PiggyBank, Plus, ReceiptText, Trash2 } from 'lucide-vue-next'
import { useFinanceStore } from '../stores/financeStore'
import { localizedDecimalToStorage, storageDecimalToLocalized } from '../services/localizedNumber'
import LocalizedNumberInput from './LocalizedNumberInput.vue'
import CategoryIcon from './CategoryIcon.vue'
import AppModal from './AppModal.vue'
import AppSwitch from './AppSwitch.vue'
import { localDateKey } from '../services/recurringDates'
import { useKeyboardAwareModal } from '../services/mobileViewport'
import type {
  Category,
  DebitCard,
  NewRecurringRuleInput,
  NewTransactionInput,
  TransactionType,
  RecurrenceType,
  Transaction,
  Vault,
} from '../types/finance'

const props = withDefaults(defineProps<{
  categories: Category[]
  cards: DebitCard[]
  vaults?: Vault[]
  transaction?: Transaction | null
  initialKind?: TransactionType
  initialFlow?: 'transaction' | 'recurring' | 'vault'
}>(), { vaults: () => [], transaction: null, initialKind: 'expense', initialFlow: 'transaction' })
const store = useFinanceStore()
const { overlayStyle, contentStyle, keepFocusedFieldVisible } = useKeyboardAwareModal()
const emit = defineEmits<{
  close: []
  save: [input: NewTransactionInput]
  saveRecurring: [input: NewRecurringRuleInput]
  sendToVault: [input: { vaultId: string; amount: string }]
  delete: [transaction: Transaction]
}>()

const initialKind = (props.transaction?.kind ?? props.initialKind) as TransactionType
const defaultCardId = initialKind === 'expense'
  ? props.cards.find((card) => card.isDefault && !card.isFrozen)?.id ?? ''
  : ''
const defaultCategoryId = props.categories.find((category) => category.kind === initialKind)?.id ?? ''

const now = new Date()
const form = reactive({
  flow: props.initialFlow as 'transaction' | 'recurring' | 'vault',
  kind: initialKind,
  amount: props.transaction ? storageDecimalToLocalized(props.transaction.amount) : '',
  date: props.transaction?.date ?? localDateKey(new Date()),
  time: props.transaction?.occurredAt?.slice(11, 16)
    ?? `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`,
  categoryId: props.transaction?.categoryId ?? defaultCategoryId,
  debitCardId: props.transaction?.debitCardId ?? defaultCardId,
  description: props.transaction?.description ?? '',
  recurrence: (props.transaction?.recurrence ?? 'variable') as RecurrenceType,
  dayOfMonth: 0,
  reminderEnabled: true,
  vaultId: props.vaults[0]?.id ?? '',
})

const showNewCategory = ref(false)
const categoryError = ref('')
const formError = ref('')
const categoryDraft = reactive({ name: '', color: '#10B981', icon: initialKind === 'income' ? 'hand-coins' : 'tag' })
const expenseIconOptions = [
  ['tag', 'Geral'], ['utensils', 'Alimentação'], ['house', 'Casa'], ['car', 'Carro'],
  ['shopping-cart', 'Mercado'], ['shirt', 'Roupas'], ['paw-print', 'Pets'], ['dumbbell', 'Academia'],
  ['plane', 'Viagem'], ['smartphone', 'Celular'], ['heart-pulse', 'Saúde'], ['graduation-cap', 'Estudos'],
] as const
const incomeIconOptions = [
  ['hand-coins', 'Pagamento'], ['badge-dollar-sign', 'Salário'], ['briefcase-business', 'Trabalho'],
  ['store', 'Vendas'], ['trending-up', 'Investimento'], ['gift', 'Presente'],
  ['landmark', 'Banco'], ['wallet-cards', 'Reembolso'], ['piggy-bank', 'Reserva'],
] as const
const categoryIconOptions = computed(() => form.kind === 'income' ? incomeIconOptions : expenseIconOptions)
const filteredCategories = computed(() => props.categories.filter((category) => category.kind === form.kind))
const selectedCategory = computed(() => filteredCategories.value.find((category) => category.id === form.categoryId) ?? null)
const dayOptions = Array.from({ length: 31 }, (_, index) => index + 1)
const descriptionPlaceholder = computed(() => {
  if (form.flow === 'recurring') return form.kind === 'income' ? 'Ex.: Salário da Saga' : 'Ex.: Internet ou Netflix'
  return form.kind === 'income' ? 'Ex.: Salário de agosto' : 'Ex.: Mercado'
})

watch(() => form.kind, (kind) => {
  if (kind === 'income') form.debitCardId = ''
  form.categoryId = props.categories.find((category) => category.kind === kind)?.id ?? ''
  showNewCategory.value = false
  categoryError.value = ''
  categoryDraft.icon = kind === 'income' ? 'hand-coins' : 'tag'
})

async function createCategory() {
  categoryError.value = ''
  try {
    const category = await store.createCategory({
      kind: form.kind,
      name: categoryDraft.name,
      icon: categoryDraft.icon,
      color: categoryDraft.color,
    })
    form.categoryId = category.id
    categoryDraft.name = ''
    showNewCategory.value = false
  } catch (error) {
    categoryError.value = error instanceof Error ? error.message : 'Não foi possível criar a categoria'
  }
}

function submit() {
  formError.value = ''
  let amount: string
  try {
    amount = localizedDecimalToStorage(form.amount)
  } catch {
    formError.value = 'Digite um valor válido.'
    return
  }
  if (Number(amount) <= 0) { formError.value = 'O valor precisa ser maior que zero.'; return }
  if (!props.transaction && form.flow === 'vault') {
    if (!form.vaultId) { formError.value = 'Crie ou escolha um Porquinho para receber o valor.'; return }
    emit('sendToVault', { vaultId: form.vaultId, amount })
    return
  }
  if (!form.description.trim()) { formError.value = 'Dê um nome para esta movimentação.'; return }
  if (!form.categoryId) { formError.value = 'Escolha uma categoria.'; return }

  const selectedCard = props.cards.find((card) => card.id === form.debitCardId)
  if (selectedCard?.isFrozen) { formError.value = 'Esse cartão está congelado.'; return }

  if (!props.transaction && form.flow === 'recurring') {
    if (form.dayOfMonth < 1) { formError.value = 'Escolha o dia do mês.'; return }
    emit('saveRecurring', {
      kind: form.kind,
      amount,
      dayOfMonth: form.dayOfMonth,
      categoryId: form.categoryId,
      debitCardId: form.kind === 'expense' ? form.debitCardId || null : null,
      description: form.description.trim(),
      reminderEnabled: form.reminderEnabled,
    })
    return
  }

  emit('save', {
    kind: form.kind,
    amount,
    date: form.date,
    occurredAt: form.time ? `${form.date}T${form.time}:00` : null,
    categoryId: form.categoryId || null,
    debitCardId: form.kind === 'expense' ? form.debitCardId || null : null,
    description: form.description.trim(),
    recurrence: form.recurrence,
  })
}
</script>

<template>
  <AppModal
    as="form"
    aria-labelledby="transaction-modal-title"
    variant="stacked"
    grabber
    footer-sticky
    root-class="keyboard-aware-modal z-50"
    panel-class="sm:max-w-[560px]"
    :root-style="overlayStyle"
    :panel-style="contentStyle"
    @close="emit('close')"
    @submit="submit"
    @focusin="keepFocusedFieldVisible"
  >
    <!-- Header iOS: Cancelar | Nova transação | Salvar -->
    <template #header>
      <button
        type="button"
        class="text-[15px] font-normal text-brand"
        @click="emit('close')"
      >
        Cancelar
      </button>
      <h2 id="transaction-modal-title" class="text-[17px] font-semibold text-ink">
        {{ transaction ? 'Editar transação' : 'Nova transação' }}
      </h2>
      <button
        type="submit"
        class="text-[15px] font-semibold text-brand"
      >
        Salvar
      </button>
    </template>

    <!-- Corpo rolável -->
    <div class="grid gap-5 px-4 pb-6 pt-3">
      <!-- Valor grande centralizado -->
      <section class="rounded-[20px] bg-canvas px-4 py-5 text-center">
        <p class="text-[11px] font-bold uppercase tracking-[0.12em] text-subtle">Valor</p>
        <LocalizedNumberInput
          v-model="form.amount"
          placeholder="R$ 0,00"
          class="mt-2 w-full bg-transparent text-center text-[36px] font-semibold tracking-[-0.03em] text-ink placeholder:text-subtle focus:outline-none"
        />
      </section>

      <!-- Alternância Saída / Entrada (oculta no fluxo cofre) -->
      <section v-if="form.flow !== 'vault'">
        <div class="grid grid-cols-2 gap-1 rounded-[14px] bg-muted p-1">
          <button
            type="button"
            class="min-h-11 rounded-[10px] px-3 text-[13px] font-semibold transition"
            :class="form.kind === 'expense' ? 'bg-surface text-ink shadow-sm' : 'text-subtle'"
            @click="form.kind = 'expense'"
          >
            Saída
          </button>
          <button
            type="button"
            class="min-h-11 rounded-[10px] px-3 text-[13px] font-semibold transition"
            :class="form.kind === 'income' ? 'bg-surface text-ink shadow-sm' : 'text-subtle'"
            @click="form.kind = 'income'"
          >
            Entrada
          </button>
        </div>
      </section>

      <!-- Seletor de fluxo (só quando não é edição) -->
      <section v-if="!transaction">
        <p class="mb-2 px-1 text-[11px] font-bold uppercase tracking-[0.12em] text-subtle">Como o Pingo deve cuidar disso?</p>
        <div class="grid grid-cols-3 gap-2">
          <button
            type="button"
            class="flex flex-col items-start gap-1 rounded-[16px] border p-3 text-left transition"
            :class="form.flow === 'transaction' ? 'border-brand bg-brand-soft' : 'border-line bg-surface'"
            @click="form.flow = 'transaction'"
          >
            <ReceiptText :size="18" :class="form.flow === 'transaction' ? 'text-brand' : 'text-ink'" />
            <strong class="text-[13px] font-semibold text-ink">Transação</strong>
            <span class="text-[11px] text-subtle">Altera o saldo</span>
          </button>
          <button
            type="button"
            class="flex flex-col items-start gap-1 rounded-[16px] border p-3 text-left transition"
            :class="form.flow === 'recurring' ? 'border-brand bg-brand-soft' : 'border-line bg-surface'"
            @click="form.flow = 'recurring'"
          >
            <CalendarClock :size="18" :class="form.flow === 'recurring' ? 'text-brand' : 'text-ink'" />
            <strong class="text-[13px] font-semibold text-ink">Recorrente</strong>
            <span class="text-[11px] text-subtle">Piloto mensal</span>
          </button>
          <button
            type="button"
            class="flex flex-col items-start gap-1 rounded-[16px] border p-3 text-left transition"
            :class="form.flow === 'vault' ? 'border-brand bg-brand-soft' : 'border-line bg-surface'"
            @click="form.flow = 'vault'"
          >
            <PiggyBank :size="18" :class="form.flow === 'vault' ? 'text-brand' : 'text-ink'" />
            <strong class="text-[13px] font-semibold text-ink">Cofre</strong>
            <span class="text-[11px] text-subtle">Protege saldo</span>
          </button>
        </div>
      </section>

      <!-- Lista agrupada: campos -->
      <section>
        <div class="overflow-hidden rounded-[20px] bg-surface">
          <!-- Data -->
          <label v-if="form.flow === 'transaction' || transaction" class="flex items-center gap-3 border-b border-line px-4 py-3">
            <span class="w-28 shrink-0 text-[15px] text-ink">Data</span>
            <input
              v-model="form.date"
              type="date"
              class="min-w-0 flex-1 bg-transparent text-right text-[15px] text-ink focus:outline-none"
            />
          </label>
          <!-- Hora -->
          <label v-if="form.flow === 'transaction' || transaction" class="flex items-center gap-3 border-b border-line px-4 py-3">
            <span class="w-28 shrink-0 text-[15px] text-ink">Hora</span>
            <input
              v-model="form.time"
              type="time"
              class="min-w-0 flex-1 bg-transparent text-right text-[15px] text-ink focus:outline-none"
            />
          </label>
          <!-- Descrição -->
          <label v-if="form.flow !== 'vault'" class="flex items-center gap-3 border-b border-line px-4 py-3">
            <span class="w-28 shrink-0 text-[15px] text-ink">Descrição</span>
            <input
              v-model="form.description"
              maxlength="160"
              :placeholder="descriptionPlaceholder"
              class="min-w-0 flex-1 bg-transparent text-right text-[15px] text-ink placeholder:text-subtle focus:outline-none"
            />
          </label>
          <!-- Categoria -->
          <div v-if="form.flow !== 'vault'" class="flex items-center gap-3 border-b border-line px-4 py-3">
            <span class="w-28 shrink-0 text-[15px] text-ink">Categoria</span>
            <div class="flex min-w-0 flex-1 items-center justify-end gap-2">
              <button
                type="button"
                class="inline-flex items-center gap-1 text-[13px] font-semibold text-brand"
                @click="showNewCategory = !showNewCategory"
              >
                <Plus :size="14" /> Nova
              </button>
              <CategoryIcon :category="selectedCategory" :kind="form.kind" :size="18" />
              <select
                v-model="form.categoryId"
                class="min-w-0 bg-transparent text-right text-[15px] text-ink focus:outline-none"
              >
                <option value="" disabled>Selecione</option>
                <option v-for="category in filteredCategories" :key="category.id" :value="category.id">{{ category.name }}</option>
              </select>
            </div>
          </div>
          <!-- Cartão (só gasto) -->
          <label v-if="form.kind === 'expense' && form.flow !== 'vault'" class="flex items-center gap-3 border-b border-line px-4 py-3">
            <span class="w-28 shrink-0 text-[15px] text-ink">Cartão</span>
            <select
              v-model="form.debitCardId"
              class="min-w-0 flex-1 bg-transparent text-right text-[15px] text-ink focus:outline-none"
            >
              <option value="">Saldo / PIX / dinheiro</option>
              <option v-for="card in props.cards" :key="card.id" :value="card.id" :disabled="card.isFrozen">
                {{ card.name }} •••• {{ card.lastFour }}{{ card.isFrozen ? ' (congelado)' : '' }}
              </option>
            </select>
          </label>
          <!-- Recorrência (transação) -->
          <label v-if="form.flow === 'transaction' || transaction" class="flex items-center gap-3 border-b border-line px-4 py-3 last:border-b-0">
            <span class="w-28 shrink-0 text-[15px] text-ink">Recorrência</span>
            <select
              v-model="form.recurrence"
              class="min-w-0 flex-1 bg-transparent text-right text-[15px] text-ink focus:outline-none"
            >
              <option value="variable">Variável</option>
              <option value="fixed">Fixa</option>
            </select>
          </label>
          <!-- Dia do mês (recorrente) -->
          <label v-if="form.flow === 'recurring'" class="flex items-center gap-3 border-b border-line px-4 py-3">
            <span class="w-28 shrink-0 text-[15px] text-ink">Dia do mês</span>
            <select
              v-model.number="form.dayOfMonth"
              class="min-w-0 flex-1 bg-transparent text-right text-[15px] text-ink focus:outline-none"
            >
              <option :value="0" disabled>Escolha o vencimento</option>
              <option v-for="day in dayOptions" :key="day" :value="day">Dia {{ day }}</option>
            </select>
          </label>
          <!-- Cofre de destino -->
          <label v-if="!transaction && form.flow === 'vault'" class="flex items-center gap-3 border-b border-line px-4 py-3 last:border-b-0">
            <span class="w-28 shrink-0 text-[15px] text-ink">Cofre</span>
            <select
              v-model="form.vaultId"
              class="min-w-0 flex-1 bg-transparent text-right text-[15px] text-ink focus:outline-none"
            >
              <option value="" disabled>{{ vaults.length ? 'Escolha o Porquinho' : 'Nenhum Porquinho criado' }}</option>
              <option v-for="vault in vaults" :key="vault.id" :value="vault.id">
                {{ vault.emoji ?? '🐷' }} {{ vault.name }}
              </option>
            </select>
          </label>
          <!-- Toggle lembrete (recorrente) -->
          <div v-if="!transaction && form.flow === 'recurring'" class="flex items-center justify-between gap-3 border-t border-line px-4 py-3">
            <div class="flex min-w-0 items-center gap-2">
              <BellRing :size="16" class="shrink-0 text-brand" />
              <span class="text-[15px] text-ink">Lembrar antes do vencimento</span>
            </div>
            <AppSwitch v-model="form.reminderEnabled" label="Lembrar antes do vencimento" />
          </div>
        </div>
        <p v-if="form.flow === 'vault'" class="mt-2 px-1 text-[12px] text-subtle">
          O valor sai do saldo disponível e entra na reserva na mesma operação. Seu patrimônio total não muda.
        </p>
      </section>

      <!-- Nova categoria inline -->
      <section v-if="showNewCategory && form.flow !== 'vault'">
        <div class="grid gap-3 rounded-[16px] border border-brand/25 bg-brand-soft p-4">
          <div>
            <p class="text-[15px] font-semibold text-ink">Nova categoria de {{ form.kind === 'income' ? 'entrada' : 'despesa' }}</p>
            <p class="text-[12px] text-subtle">Ela ficará disponível nos próximos lançamentos.</p>
          </div>
          <div class="grid grid-cols-[1fr_auto] gap-2">
            <input
              v-model="categoryDraft.name"
              maxlength="40"
              :placeholder="form.kind === 'income' ? 'Ex.: Comissão' : 'Ex.: Academia'"
              class="min-h-11 min-w-0 rounded-[12px] border border-brand/25 bg-surface px-3 text-[15px] text-ink focus:border-brand focus:outline-none"
              @keyup.enter.prevent="createCategory"
            />
            <input
              v-model="categoryDraft.color"
              type="color"
              class="h-11 w-12 rounded-[12px] border border-brand/25 bg-surface p-1"
              aria-label="Cor da categoria"
            />
          </div>
          <div>
            <p class="mb-2 text-[11px] font-bold uppercase tracking-[0.12em] text-subtle">Ícone</p>
            <div class="grid grid-cols-4 gap-2 sm:grid-cols-6" role="radiogroup" :aria-label="`Ícone da categoria de ${form.kind === 'income' ? 'entrada' : 'gasto'}`">
              <button
                v-for="option in categoryIconOptions"
                :key="option[0]"
                type="button"
                class="grid h-14 place-items-center rounded-[12px] border"
                :class="categoryDraft.icon === option[0] ? 'border-brand bg-surface ring-2 ring-brand/20' : 'border-transparent bg-surface/70'"
                role="radio"
                :aria-checked="categoryDraft.icon === option[0]"
                :aria-label="option[1]"
                @click="categoryDraft.icon = option[0]"
              >
                <CategoryIcon :category="{ name: option[1], icon: option[0], color: categoryDraft.color }" :kind="form.kind" :size="18" />
              </button>
            </div>
          </div>
          <p v-if="categoryError" class="text-[12px] font-semibold text-danger">{{ categoryError }}</p>
          <button
            type="button"
            class="min-h-11 rounded-[12px] bg-brand px-3 text-[14px] font-semibold text-white"
            @click="createCategory"
          >
            Adicionar categoria
          </button>
        </div>
      </section>

      <!-- Banner do Piloto Mensal -->
      <div v-if="!transaction && form.flow === 'recurring'" class="rounded-[16px] bg-hero p-4 text-white">
        <div class="flex items-start gap-3">
          <div class="grid size-9 shrink-0 place-items-center rounded-[10px] bg-brand font-semibold text-white">P</div>
          <p class="text-[13px] font-medium leading-relaxed">
            Relaxa: eu anoto a data, mas não encosto no seu saldo antes da hora. Porquinho responsável tem limites. 😌
          </p>
        </div>
      </div>

      <!-- Erro -->
      <p v-if="formError" class="rounded-[12px] bg-danger-soft p-3 text-[13px] font-medium text-danger" role="alert">
        {{ formError }}
      </p>
    </div>

    <!-- Rodapé sticky -->
    <template #footer>
      <div class="flex gap-2" :class="transaction ? '' : ''">
        <button
          v-if="transaction"
          type="button"
          class="grid h-12 w-12 shrink-0 place-items-center rounded-[14px] border border-line bg-surface text-danger"
          :aria-label="`Excluir ${transaction.description}`"
          @click="emit('delete', transaction)"
        >
          <Trash2 :size="18" />
        </button>
        <button
          type="submit"
          class="min-h-12 flex-1 rounded-[14px] bg-brand px-5 text-[15px] font-semibold text-white transition hover:bg-brand-pressed"
        >
          {{ transaction ? 'Salvar alterações' : form.flow === 'recurring' ? 'Ligar Piloto Mensal' : form.flow === 'vault' ? 'Enviar para o Porquinho' : 'Salvar transação' }}
        </button>
      </div>
    </template>
  </AppModal>
</template>
