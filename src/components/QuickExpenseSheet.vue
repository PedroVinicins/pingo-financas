<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, ref } from 'vue'
import { Banknote, Check, ChevronDown, CreditCard, Plus, Zap } from 'lucide-vue-next'
import type { Category, DebitCard, NewTransactionInput } from '../types/finance'
import { useFinanceStore } from '../stores/financeStore'
import { localizedDecimalToStorage } from '../services/localizedNumber'
import { localDateKey, localDateTimeKey } from '../services/recurringDates'
import LocalizedNumberInput from './LocalizedNumberInput.vue'
import CategoryIcon from './CategoryIcon.vue'
import { useKeyboardAwareModal } from '../services/mobileViewport'
import AppModal from './AppModal.vue'

const props = defineProps<{
  categories: Category[]
  cards: DebitCard[]
  recentCategoryIds?: string[]
  initialCardId?: string
}>()

const emit = defineEmits<{ close: []; save: [input: NewTransactionInput] }>()
const store = useFinanceStore()
const { overlayStyle, contentStyle, keepFocusedFieldVisible } = useKeyboardAwareModal()
const amountInput = ref<InstanceType<typeof LocalizedNumberInput> | null>(null)
const expenseCategories = computed(() => props.categories.filter((item) => item.kind === 'expense'))
const defaultCategory = props.recentCategoryIds?.[0]
  ?? props.categories.find((item) => item.kind === 'expense' && item.name.toLowerCase().includes('alimenta'))?.id
  ?? props.categories.find((item) => item.kind === 'expense')?.id
  ?? ''
const defaultCard = props.initialCardId && props.cards.some((item) => item.id === props.initialCardId && !item.isFrozen)
  ? props.initialCardId
  : props.cards.find((item) => item.isDefault && !item.isFrozen)?.id ?? ''

const form = reactive({
  amount: '',
  categoryId: defaultCategory,
  debitCardId: defaultCard,
  description: '',
  showDetails: false,
})
const showNewCategory = ref(false)
const categoryError = ref('')
const formError = ref('')
const categoryDraft = reactive({ name: '', color: '#10B981' })

const quickCategories = computed(() => {
  const ids = [...(props.recentCategoryIds ?? []), ...expenseCategories.value.map((item) => item.id)]
  return [...new Set(ids)]
    .map((id) => expenseCategories.value.find((item) => item.id === id))
    .filter(Boolean) as Category[]
})

const selectableCards = computed(() => props.cards.filter((card) => !card.isFrozen))

onMounted(async () => {
  await nextTick()
  amountInput.value?.focus()
})

function setAmount(value: string) {
  form.amount = value
  amountInput.value?.focus()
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
  if (!form.categoryId) { formError.value = 'Escolha uma categoria.'; return }
  const category = props.categories.find((item) => item.id === form.categoryId)

  const occurredAt = new Date()
  emit('save', {
    kind: 'expense',
    amount,
    date: localDateKey(occurredAt),
    occurredAt: localDateTimeKey(occurredAt),
    categoryId: form.categoryId,
    debitCardId: form.debitCardId || null,
    description: form.description.trim() || category?.name || 'Compra rápida',
    recurrence: 'variable',
  })
}

async function createCategory() {
  categoryError.value = ''
  try {
    const category = await store.createCategory({
      kind: 'expense',
      name: categoryDraft.name,
      icon: 'tag',
      color: categoryDraft.color,
    })
    form.categoryId = category.id
    categoryDraft.name = ''
    showNewCategory.value = false
  } catch (error) {
    categoryError.value = error instanceof Error ? error.message : 'Não foi possível criar a categoria'
  }
}
</script>

<template>
  <AppModal
    as="form"
    aria-labelledby="quick-expense-title"
    variant="stacked"
    grabber
    footer-sticky
    root-class="keyboard-aware-modal z-[70]"
    panel-class="sm:max-w-lg"
    :root-style="overlayStyle"
    :panel-style="contentStyle"
    @close="emit('close')"
    @submit="submit"
    @focusin="keepFocusedFieldVisible"
  >
    <!-- Header iOS -->
    <template #header>
      <button
        type="button"
        class="text-[15px] font-normal text-brand"
        @click="emit('close')"
      >
        Cancelar
      </button>
      <h2 id="quick-expense-title" class="text-[17px] font-semibold text-ink">Despesa rápida</h2>
      <button
        type="submit"
        class="text-[15px] font-semibold text-brand"
      >
        Registrar
      </button>
    </template>

    <!-- Corpo -->
    <div class="grid gap-5 px-4 pb-6 pt-3">
      <!-- Eyebrow -->
      <div class="flex items-center gap-2 px-1">
        <Zap :size="15" fill="currentColor" class="text-positive" />
        <span class="text-[11px] font-bold uppercase tracking-[0.12em] text-positive">Gasto rápido</span>
      </div>

      <!-- Valor -->
      <section class="rounded-[20px] bg-canvas px-4 py-6 text-center">
        <div class="flex items-center justify-center gap-1.5">
          <span class="text-[28px] font-semibold text-subtle">R$</span>
          <LocalizedNumberInput
            ref="amountInput"
            v-model="form.amount"
            placeholder="0,00"
            class="min-w-0 max-w-[70%] bg-transparent text-center text-[36px] font-semibold tracking-[-0.03em] text-ink placeholder:text-subtle focus:outline-none"
          />
        </div>
        <div class="mt-4 grid grid-cols-4 gap-2">
          <button
            v-for="value in ['5,00', '10,00', '20,00', '50,00']"
            :key="value"
            type="button"
            class="min-h-9 rounded-[10px] bg-surface py-1.5 text-[12px] font-semibold text-ink shadow-sm transition hover:bg-muted/60"
            @click="setAmount(value)"
          >
            R$ {{ value.replace(',00', '') }}
          </button>
        </div>
      </section>

      <!-- Categoria -->
      <section>
        <p class="mb-2 px-1 text-[11px] font-bold uppercase tracking-[0.12em] text-subtle">Categoria</p>
        <div class="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <button
            v-for="category in quickCategories"
            :key="category.id"
            type="button"
            class="flex shrink-0 items-center gap-2 rounded-[14px] border px-3 py-2 text-[13px] font-semibold transition"
            :class="
              form.categoryId === category.id
                ? 'border-brand bg-brand-soft text-brand'
                : 'border-line bg-surface text-ink'
            "
            @click="form.categoryId = category.id"
          >
            <CategoryIcon :category="category" :size="16" /> {{ category.name }}
          </button>
          <button
            type="button"
            class="inline-flex shrink-0 items-center gap-1 rounded-[14px] border border-dashed border-brand px-3 py-2 text-[13px] font-semibold text-brand"
            @click="showNewCategory = !showNewCategory"
          >
            <Plus :size="14" /> Nova
          </button>
        </div>

        <!-- Nova categoria inline -->
        <div v-if="showNewCategory" class="mt-2 grid grid-cols-[1fr_auto_auto] gap-2 rounded-[14px] bg-brand-soft p-2">
          <input
            v-model="categoryDraft.name"
            maxlength="40"
            placeholder="Ex.: Academia"
            class="min-w-0 rounded-[10px] border border-brand/25 bg-surface px-3 py-2 text-[14px] text-ink focus:border-brand focus:outline-none"
            @keyup.enter.prevent="createCategory"
          />
          <input
            v-model="categoryDraft.color"
            type="color"
            class="h-10 w-11 rounded-[10px] border border-brand/25 bg-surface p-1"
            aria-label="Cor da categoria"
          />
          <button
            type="button"
            class="rounded-[10px] bg-brand px-3 text-[14px] font-semibold text-white"
            aria-label="Salvar categoria"
            @click="createCategory"
          >
            <Check :size="16" />
          </button>
          <p v-if="categoryError" class="col-span-3 px-1 text-[11px] font-semibold text-danger">{{ categoryError }}</p>
        </div>
      </section>

      <!-- Cartão -->
      <section>
        <p class="mb-2 px-1 text-[11px] font-bold uppercase tracking-[0.12em] text-subtle">Cartão</p>
        <div class="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <button
            type="button"
            class="flex shrink-0 items-center gap-2 rounded-[14px] border px-3 py-2 text-[13px] font-semibold transition"
            :class="
              !form.debitCardId
                ? 'border-brand bg-brand-soft text-brand'
                : 'border-line bg-surface text-ink'
            "
            @click="form.debitCardId = ''"
          >
            <Banknote :size="16" /> PIX / saldo
          </button>
          <button
            v-for="card in selectableCards"
            :key="card.id"
            type="button"
            class="flex shrink-0 items-center gap-2 rounded-[14px] border px-3 py-2 text-[13px] font-semibold transition"
            :class="
              form.debitCardId === card.id
                ? 'border-brand bg-brand-soft text-brand'
                : 'border-line bg-surface text-ink'
            "
            @click="form.debitCardId = card.id"
          >
            <CreditCard :size="16" /> {{ card.emoji || '' }} {{ card.name }} · {{ card.lastFour }}
          </button>
        </div>
      </section>

      <!-- Mais detalhes -->
      <section>
        <button
          type="button"
          class="flex w-full items-center justify-between rounded-[16px] bg-surface px-4 py-3 text-left transition hover:bg-muted/60"
          @click="form.showDetails = !form.showDetails"
        >
          <span class="truncate text-[14px] font-semibold text-ink">
            {{ form.description || 'Mais detalhes' }}
          </span>
          <ChevronDown
            :size="16"
            class="text-subtle transition-transform"
            :class="form.showDetails ? 'rotate-180' : ''"
          />
        </button>
        <input
          v-if="form.showDetails"
          v-model="form.description"
          maxlength="160"
          placeholder="Ex.: doce na saída da escola"
          class="mt-2 w-full rounded-[14px] border border-line bg-canvas px-4 py-3 text-[14px] text-ink placeholder:text-subtle focus:border-brand focus:outline-none"
        />
      </section>

      <!-- Erro -->
      <p v-if="formError" class="rounded-[12px] bg-danger-soft p-3 text-[13px] font-medium text-danger" role="alert">
        {{ formError }}
      </p>
    </div>

    <!-- Rodapé sticky -->
    <template #footer>
      <button
        type="submit"
        class="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-[14px] bg-brand px-5 text-[15px] font-semibold text-white transition hover:bg-brand-pressed"
      >
        <Check :size="18" /> Registrar gasto
      </button>
    </template>
  </AppModal>
</template>