<script setup lang="ts">
import { computed, nextTick, ref, watch, watchEffect } from 'vue'
import {
  Building2, CalendarDays, Check, FileText, Link2, Palette, Plus, QrCode,
  ReceiptText, Smartphone, Snowflake, Star, Trash2, WalletCards, Zap,
} from 'lucide-vue-next'
import AddDebitCardModal from '../components/AddDebitCardModal.vue'
import CardStyleEditor from '../components/CardStyleEditor.vue'
import DebitCardVisual from '../components/DebitCardVisual.vue'
import TransactionList from '../components/TransactionList.vue'
import ConfirmDialog from '../components/ConfirmDialog.vue'
import AddDigitalWalletItemModal from '../components/AddDigitalWalletItemModal.vue'
import AddWalletEntryMenu from '../components/AddWalletEntryMenu.vue'
import AddTransactionModal from '../components/AddTransactionModal.vue'
import MediaLightbox from '../components/MediaLightbox.vue'
import AppModal from '../components/AppModal.vue'
import { decimalToCents, useFinanceStore } from '../stores/financeStore'
import { privateCurrencyCents } from '../services/currency'
import { quickWalletLink, requestCardHomeShortcut } from '../services/quickLaunch'
import type {
  DigitalWalletItem, NewDebitCardInput, NewDigitalWalletItemInput, NewTransactionInput,
  Transaction, UpdateDebitCardStyleInput,
} from '../types/finance'

const HISTORY_PREVIEW = 8

const props = defineProps<{ focusCardId?: string }>()
const emit = defineEmits<{ quickExpense: [cardId: string] }>()
const store = useFinanceStore()
const showAddCard = ref(false)
const showAddMenu = ref(false)
const showStyleEditor = ref(false)
const selectedCardId = ref('')
const selectedWalletItemId = ref('')
const copied = ref(false)
const shortcutBusy = ref(false)
const showRemoveConfirmation = ref(false)
const removing = ref(false)
const manualShortcut = ref('')
const shortcutInput = ref<HTMLInputElement | null>(null)
const showAddWalletItem = ref(false)
const cardSaving = ref(false)
const cardSaveError = ref('')
const walletItemSaving = ref(false)
const walletItemSaveError = ref('')
const removingWalletItem = ref<DigitalWalletItem | null>(null)
const editingTransaction = ref<Transaction | null>(null)
const deletingTransaction = ref<Transaction | null>(null)
const deletingTransactionBusy = ref(false)
const previewingWalletItem = ref<DigitalWalletItem | null>(null)
const showAllHistory = ref(false)

// Classes reaproveitadas (mesmo visual do Início)
const groupCard = 'overflow-hidden rounded-[16px] bg-surface shadow-card'
const sectionTitle = 'text-[12px] font-bold uppercase tracking-[0.12em] text-subtle'

watchEffect(() => {
  if (store.digitalWalletItems.some((item) => item.id === selectedWalletItemId.value)) return
  if (store.debitCards.some((card) => card.id === selectedCardId.value)) return
  if (store.debitCards.length) selectedCardId.value = store.defaultDebitCard?.id ?? store.debitCards[0].id
  else if (store.digitalWalletItems.length) selectedWalletItemId.value = store.digitalWalletItems[0].id
})
watch(() => props.focusCardId, (id) => {
  if (id && store.debitCards.some((card) => card.id === id)) selectCard(id)
}, { immediate: true })
// Ao trocar de cartão, o histórico volta ao resumo curto
watch(selectedCardId, () => { showAllHistory.value = false })

const selectedCard = computed(() => store.debitCards.find((card) => card.id === selectedCardId.value) ?? null)
const selectedWalletItem = computed(() => store.digitalWalletItems.find((item) => item.id === selectedWalletItemId.value) ?? null)
const walletEntriesCount = computed(() => store.debitCards.length + store.digitalWalletItems.length)
const selectedTransactions = computed(() => selectedCard.value ? store.getTransactionsForCard(selectedCard.value.id) : [])
const visibleTransactions = computed(() => showAllHistory.value
  ? selectedTransactions.value
  : selectedTransactions.value.slice(0, HISTORY_PREVIEW))
const monthSpentCents = computed(() => selectedCard.value ? store.currentMonthExpensesByDebitCard.get(selectedCard.value.id) ?? 0n : 0n)
const totalSpentCents = computed(() => selectedCard.value ? store.expensesByDebitCard.get(selectedCard.value.id) ?? 0n : 0n)
const averagePurchaseCents = computed(() => selectedTransactions.value.length ? totalSpentCents.value / BigInt(selectedTransactions.value.length) : 0n)
const monthLimitCents = computed(() => selectedCard.value?.monthlySpendingLimit ? decimalToCents(selectedCard.value.monthlySpendingLimit) : null)
const limitProgress = computed(() => {
  const limit = monthLimitCents.value
  if (!limit || limit <= 0n) return 0
  return Math.min(100, Number((monthSpentCents.value * 10_000n) / limit) / 100)
})
const limitTone = computed(() => limitProgress.value >= 100 ? 'bg-red-500' : limitProgress.value >= 80 ? 'bg-amber-500' : 'bg-brand')

function money(value: bigint | null) {
  if (value === null) return '—'
  return privateCurrencyCents(value, store.preferences.currency, store.balanceHidden)
}
function selectCard(id: string) { selectedCardId.value = id; selectedWalletItemId.value = '' }
function selectWalletItem(id: string) { selectedWalletItemId.value = id; selectedCardId.value = '' }
function isImageItem(item: DigitalWalletItem) { return Boolean(item.fileDataUrl && item.mimeType?.startsWith('image/')) }
function openWalletItem(item: DigitalWalletItem) {
  selectWalletItem(item.id)
  if (isImageItem(item)) previewingWalletItem.value = item
}
function addDebitCardChoice() { showAddMenu.value = false; cardSaveError.value = ''; showAddCard.value = true }
function addLiveCardChoice() { showAddMenu.value = false; walletItemSaveError.value = ''; showAddWalletItem.value = true }
function closeAddCard() { if (!cardSaving.value) showAddCard.value = false }
function closeAddWalletItem() { if (!walletItemSaving.value) showAddWalletItem.value = false }

async function addCard(input: NewDebitCardInput) {
  if (cardSaving.value) return
  cardSaving.value = true
  cardSaveError.value = ''
  try {
    const card = await store.createDebitCard(input)
    selectCard(card.id)
    showAddCard.value = false
    store.showFeedback('Cartão adicionado à carteira.', 'success')
  } catch (cause) {
    cardSaveError.value = store.reportError(cause, 'Não foi possível adicionar o cartão.')
  } finally { cardSaving.value = false }
}
async function saveStyle(input: UpdateDebitCardStyleInput) {
  try { await store.updateCardStyle(input); showStyleEditor.value = false }
  catch (cause) { store.reportError(cause, 'Não foi possível personalizar o cartão.') }
}
async function toggleFrozen() {
  if (!selectedCard.value) return
  try {
    const frozen = !selectedCard.value.isFrozen
    await store.setCardFrozen(selectedCard.value.id, frozen)
    store.showFeedback(frozen ? 'Cartão congelado no Pingo.' : 'Cartão liberado para novos lançamentos.', 'success')
  } catch (cause) { store.reportError(cause, 'Não foi possível alterar o cartão.') }
}
async function makeDefault() {
  if (!selectedCard.value) return
  try { await store.makeDefaultCard(selectedCard.value.id); store.showFeedback('Cartão principal atualizado.', 'success') }
  catch (cause) { store.reportError(cause, 'Não foi possível definir o cartão principal.') }
}
async function removeCard() {
  if (!selectedCard.value) return
  removing.value = true
  try {
    await store.removeDebitCard(selectedCard.value.id)
    showRemoveConfirmation.value = false
    store.showFeedback('Cartão removido; as compras continuam no histórico geral.', 'success')
  } catch (cause) { store.reportError(cause, 'Não foi possível remover o cartão.') }
  finally { removing.value = false }
}
async function createHomeShortcut() {
  if (!selectedCard.value) return
  shortcutBusy.value = true
  const link = quickWalletLink(selectedCard.value.id)
  try {
    const result = await requestCardHomeShortcut(selectedCard.value.id, selectedCard.value.name)
    if (result.requested) {
      navigator.vibrate?.(45)
      copied.value = true
      store.showFeedback(`Confirme no Android para adicionar “${selectedCard.value.name}” à tela inicial.`, 'success')
      window.setTimeout(() => { copied.value = false }, 2500)
      return
    }
    await navigator.clipboard.writeText(link)
    copied.value = true
    store.showFeedback(
      result.supported
        ? 'O launcher não aceitou o atalho; o link da Carteira foi copiado.'
        : 'Atalho nativo indisponível; o link da Carteira foi copiado.',
      'info',
    )
  } catch (cause) {
    manualShortcut.value = link
    await nextTick()
    shortcutInput.value?.focus()
    shortcutInput.value?.select()
    store.reportError(cause, 'Não foi possível criar o atalho na tela inicial.')
  } finally {
    shortcutBusy.value = false
  }
  window.setTimeout(() => { copied.value = false }, 1800)
}
async function addWalletItem(input: NewDigitalWalletItemInput) {
  if (walletItemSaving.value) return
  walletItemSaving.value = true
  walletItemSaveError.value = ''
  try {
    const item = await store.createDigitalWalletItem(input)
    selectWalletItem(item.id)
    showAddWalletItem.value = false
    store.showFeedback('Item guardado na carteira deste dispositivo.', 'success')
  } catch (cause) {
    walletItemSaveError.value = store.reportError(cause, 'Não foi possível guardar o item.')
  } finally { walletItemSaving.value = false }
}
async function deleteWalletItem() {
  if (!removingWalletItem.value) return
  try {
    await store.removeDigitalWalletItem(removingWalletItem.value.id)
    selectedWalletItemId.value = ''
    removingWalletItem.value = null
    store.showFeedback('Item removido da carteira.', 'success')
  } catch (cause) { store.reportError(cause, 'Não foi possível remover o item.') }
}
async function saveTransaction(input: NewTransactionInput) {
  if (!editingTransaction.value) return
  try {
    await store.editTransaction({ id: editingTransaction.value.id, ...input })
    editingTransaction.value = null
    store.showFeedback('Valor, data e detalhes da compra atualizados.', 'success')
  } catch (cause) { store.reportError(cause, 'Não foi possível editar a compra.') }
}
async function confirmTransactionDelete() {
  if (!deletingTransaction.value) return
  deletingTransactionBusy.value = true
  try {
    await store.deleteTransaction(deletingTransaction.value.id)
    deletingTransaction.value = null
    editingTransaction.value = null
    store.showFeedback('Compra removida e saldos recalculados.', 'success')
  } catch (cause) { store.reportError(cause, 'Não foi possível excluir a compra.') }
  finally { deletingTransactionBusy.value = false }
}
function walletKindLabel(kind: DigitalWalletItem['kind']) {
  return ({ ticket: 'Ingresso', document: 'Documento', qr_code: 'QR Code', other: 'Outro' })[kind]
}
function displayDate(value: string) {
  return new Intl.DateTimeFormat('pt-BR').format(new Date(`${value}T12:00:00`))
}
</script>

<template>
  <main class="mx-auto max-w-[1260px] px-4 pb-28 pt-2 sm:px-6 lg:px-10 lg:pb-12">
    <!-- O título "Contas" já vem da tela pai; aqui fica só a descrição e a ação principal -->
    <h2 class="sr-only">Sua carteira</h2>
    <div class="flex items-center justify-between gap-4">
      <p class="min-w-0 text-[13px] leading-relaxed text-subtle">
        Cartões de pagamento, ingressos, documentos e QR Codes no mesmo lugar.
      </p>
      <button
        type="button"
        class="pingo-interactive hidden h-10 shrink-0 items-center gap-2 rounded-[11px] bg-brand px-4 text-[13px] font-semibold text-white sm:inline-flex"
        @click="showAddMenu = true"
      >
        <Plus :size="16" /> Novo cartão
      </button>
    </div>

    <template v-if="walletEntriesCount">
      <!-- Carrossel -->
      <section class="mt-4" aria-label="Cartões e itens da carteira">
        <div class="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-5 pt-1 sm:mx-0 sm:px-0" data-no-page-swipe>
          <!-- Cartões de débito -->
          <button
            v-for="card in store.debitCards"
            :key="card.id"
            type="button"
            class="w-[82vw] max-w-[340px] shrink-0 snap-center text-left transition duration-200 ease-out"
            :class="selectedCardId === card.id ? 'translate-y-0 opacity-100' : 'translate-y-1 scale-[.97] opacity-55'"
            :aria-pressed="selectedCardId === card.id"
            @click="selectCard(card.id)"
          >
            <DebitCardVisual :card="card" />
          </button>

          <!-- Itens ao vivo -->
          <button
            v-for="item in store.digitalWalletItems"
            :key="item.id"
            type="button"
            class="relative aspect-[1.586/1] w-[82vw] max-w-[340px] shrink-0 snap-center overflow-hidden rounded-[24px] text-left shadow-float transition duration-200 ease-out"
            :class="selectedWalletItemId === item.id ? 'opacity-100' : 'scale-[.97] opacity-60'"
            :aria-label="isImageItem(item) ? `Abrir imagem de ${item.title}` : `Selecionar ${item.title}`"
            @click="openWalletItem(item)"
          >
            <img
              v-if="isImageItem(item)"
              :src="item.fileDataUrl ?? undefined"
              :alt="`Capa de ${item.title}`"
              class="absolute inset-0 size-full object-cover"
            />
            <span
              class="absolute inset-0"
              :class="isImageItem(item)
                ? 'bg-gradient-to-t from-black/75 via-black/25 to-black/10'
                : 'bg-gradient-to-br from-violet-600 via-violet-600 to-indigo-700'"
            />
            <span class="relative flex h-full min-w-0 flex-col justify-between p-5 text-white">
              <span class="flex items-start justify-between gap-3">
                <span class="grid size-11 shrink-0 place-items-center rounded-[14px] bg-white/20 backdrop-blur-sm">
                  <QrCode v-if="item.kind === 'qr_code'" :size="22" />
                  <FileText v-else :size="22" />
                </span>
                <span class="shrink-0 rounded-full bg-black/30 px-2 py-1 text-[10px] font-bold uppercase tracking-wider backdrop-blur-sm">
                  Ao vivo
                </span>
              </span>
              <span class="min-w-0">
                <span class="block truncate text-[11px] font-bold uppercase tracking-[0.12em] text-white/75">
                  {{ walletKindLabel(item.kind) }}
                </span>
                <strong class="mt-1 block truncate text-[17px] font-semibold" :title="item.title">{{ item.title }}</strong>
                <span class="mt-1 block truncate text-[12px] text-white/75" :title="item.issuer || 'Disponível offline'">
                  {{ item.issuer || 'Disponível offline' }}
                </span>
              </span>
            </span>
          </button>

          <!-- Adicionar -->
          <button
            type="button"
            class="pingo-interactive grid aspect-[1.586/1] w-[70vw] max-w-[280px] shrink-0 snap-center place-items-center rounded-[24px] border-2 border-dashed border-line bg-surface text-subtle transition hover:border-brand hover:bg-brand-soft hover:text-brand"
            @click="showAddMenu = true"
          >
            <span class="grid place-items-center gap-2 text-[13px] font-semibold">
              <Plus :size="22" /> Adicionar à carteira
            </span>
          </button>
        </div>
      </section>

      <!-- ===== Cartão de débito selecionado ===== -->
      <template v-if="selectedCard">
        <!-- Histórico logo após a seleção da conta para ficar visível sem passar pelos ajustes do cartão -->
        <section class="mt-1 min-w-0" aria-labelledby="wallet-history-title">
          <div class="mb-2 flex items-end justify-between gap-3 px-1">
            <div class="min-w-0">
              <h3 id="wallet-history-title" class="truncate text-[16px] font-semibold tracking-[-0.02em] text-ink">Histórico da conta</h3>
              <p class="mt-0.5 truncate text-[12px] text-subtle">
                {{ selectedTransactions.length }} {{ selectedTransactions.length === 1 ? 'compra' : 'compras' }} com {{ selectedCard.name }}
              </p>
            </div>
            <button
              v-if="selectedTransactions.length > HISTORY_PREVIEW"
              type="button"
              class="min-h-10 shrink-0 px-1 text-[13px] font-semibold text-brand hover:underline"
              @click="showAllHistory = !showAllHistory"
            >
              {{ showAllHistory ? 'Ver menos' : `Ver todas (${selectedTransactions.length})` }}
            </button>
          </div>

          <div v-if="selectedTransactions.length" :class="groupCard">
            <TransactionList
              :transactions="visibleTransactions"
              :categories="store.categories"
              :cards="store.debitCards"
              editable
              @edit="editingTransaction = $event"
            />
          </div>
          <div v-else class="grid place-items-center rounded-[16px] bg-surface px-6 py-8 text-center shadow-card">
            <div class="max-w-xs">
              <span class="mx-auto grid size-11 place-items-center rounded-[14px] bg-brand-soft text-brand"><ReceiptText :size="21" /></span>
              <h4 class="mt-3 text-[15px] font-semibold text-ink">Nenhum lançamento nesta conta</h4>
              <p class="mt-1 text-[13px] text-subtle">As compras registradas com “{{ selectedCard.name }}” aparecem aqui.</p>
              <button
                type="button"
                :disabled="selectedCard.isFrozen"
                class="pingo-interactive mt-3 h-10 rounded-[11px] bg-brand px-4 text-[13px] font-semibold text-white disabled:opacity-40"
                @click="emit('quickExpense', selectedCard.id)"
              >
                Registrar um gasto
              </button>
            </div>
          </div>
        </section>

        <!-- Identificação + números -->
        <section :class="groupCard">
          <div class="flex items-start justify-between gap-3 p-4 sm:p-5">
            <div class="min-w-0">
              <div class="flex items-center gap-2">
                <h3 class="truncate text-[19px] font-semibold tracking-[-0.02em] text-ink">{{ selectedCard.name }}</h3>
                <Star v-if="selectedCard.isDefault" :size="15" class="shrink-0 text-brand" fill="currentColor" aria-label="Cartão principal" />
              </div>
              <p class="truncate text-[12px] text-subtle">{{ selectedCard.issuer }} · •••• {{ selectedCard.lastFour }}</p>
            </div>
            <span
              v-if="selectedCard.isFrozen"
              class="inline-flex shrink-0 items-center gap-1 rounded-full bg-brand-soft px-2.5 py-1 text-[11px] font-semibold text-brand"
            >
              <Snowflake :size="12" /> Congelado
            </span>
          </div>

          <div class="grid grid-cols-2 gap-2 px-4 pb-4 sm:grid-cols-4 sm:px-5 sm:pb-5">
            <div class="min-w-0 overflow-hidden rounded-[12px] bg-muted p-3">
              <p class="truncate text-[11px] font-bold uppercase tracking-[0.1em] text-subtle">Este mês</p>
              <p class="mt-1 truncate text-[15px] font-semibold tabular-nums text-ink" :title="money(monthSpentCents)">{{ money(monthSpentCents) }}</p>
            </div>
            <div class="min-w-0 overflow-hidden rounded-[12px] bg-muted p-3">
              <p class="truncate text-[11px] font-bold uppercase tracking-[0.1em] text-subtle">Média/compra</p>
              <p class="mt-1 truncate text-[15px] font-semibold tabular-nums text-ink" :title="money(averagePurchaseCents)">{{ money(averagePurchaseCents) }}</p>
            </div>
            <div class="min-w-0 overflow-hidden rounded-[12px] bg-muted p-3">
              <p class="truncate text-[11px] font-bold uppercase tracking-[0.1em] text-subtle">Compras</p>
              <p class="mt-1 truncate text-[15px] font-semibold tabular-nums text-ink">{{ selectedTransactions.length }}</p>
            </div>
            <div class="min-w-0 overflow-hidden rounded-[12px] bg-muted p-3">
              <p class="truncate text-[11px] font-bold uppercase tracking-[0.1em] text-subtle">Total gasto</p>
              <p class="mt-1 truncate text-[15px] font-semibold tabular-nums text-ink" :title="money(totalSpentCents)">{{ money(totalSpentCents) }}</p>
            </div>
          </div>

          <div v-if="monthLimitCents" class="px-4 pb-4 sm:px-5 sm:pb-5">
            <div class="mb-1.5 flex justify-between text-[12px] font-semibold">
              <span class="text-ink">Controle mensal</span>
              <span class="tabular-nums text-subtle">{{ limitProgress.toFixed(0) }}%</span>
            </div>
            <div
              class="h-1.5 overflow-hidden rounded-full bg-muted"
              role="progressbar"
              aria-label="Limite mensal do cartão usado"
              :aria-valuenow="Math.round(limitProgress)"
              aria-valuemin="0"
              aria-valuemax="100"
            >
              <div class="h-full rounded-full transition-[width,background-color] duration-500 ease-out" :class="limitTone" :style="{ width: `${limitProgress}%` }" />
            </div>
          </div>

          <!-- Ações rápidas em linha -->
          <div class="grid grid-cols-4 gap-1 border-t border-line px-2 py-3">
            <button
              type="button"
              :disabled="selectedCard.isFrozen"
              class="pingo-interactive flex flex-col items-center gap-1.5 rounded-[12px] px-1 py-1.5 disabled:opacity-40"
              @click="emit('quickExpense', selectedCard.id)"
            >
              <span class="grid size-10 place-items-center rounded-full bg-brand-soft text-brand"><Zap :size="17" /></span>
              <span class="text-[11px] font-semibold text-ink">Gasto</span>
            </button>
            <button
              type="button"
              class="pingo-interactive flex flex-col items-center gap-1.5 rounded-[12px] px-1 py-1.5"
              @click="showStyleEditor = true"
            >
              <span class="grid size-10 place-items-center rounded-full bg-brand-soft text-brand"><Palette :size="17" /></span>
              <span class="text-[11px] font-semibold text-ink">Estilo</span>
            </button>
            <button
              type="button"
              class="pingo-interactive flex flex-col items-center gap-1.5 rounded-[12px] px-1 py-1.5"
              @click="toggleFrozen"
            >
              <span class="grid size-10 place-items-center rounded-full bg-sky-500/15 text-sky-500"><Snowflake :size="17" /></span>
              <span class="text-[11px] font-semibold text-ink">{{ selectedCard.isFrozen ? 'Liberar' : 'Congelar' }}</span>
            </button>
            <button
              type="button"
              :disabled="shortcutBusy"
              class="pingo-interactive flex flex-col items-center gap-1.5 rounded-[12px] px-1 py-1.5 disabled:opacity-50"
              @click="createHomeShortcut"
            >
              <span class="grid size-10 place-items-center rounded-full bg-brand-soft text-brand"><Smartphone :size="17" /></span>
              <span class="text-[11px] font-semibold text-ink">{{ shortcutBusy ? 'Criando…' : copied ? 'Pedido' : 'Atalho' }}</span>
            </button>
          </div>
        </section>

        <!-- Resumo da conta e ferramentas do cartão -->
        <div class="mt-4 grid gap-4">
          <div class="grid min-w-0 content-start gap-4">
            <aside class="rounded-[16px] bg-hero p-5 text-white shadow-card">
              <Building2 :size="20" aria-hidden="true" />
              <p class="mt-5 text-[11px] font-bold uppercase tracking-[0.12em] text-white/55">Saldo da conta</p>
              <p class="mt-1 truncate text-[28px] font-bold tabular-nums tracking-[-0.03em]">{{ money(store.balanceCents) }}</p>
              <p class="mt-3 text-[12px] leading-relaxed text-white/55">
                O Pingo não cria um saldo artificial para cada cartão. Todo gasto reduz o mesmo caixa.
              </p>
            </aside>

            <!-- Ajustes do cartão: ações menos frequentes ficam por último -->
            <section aria-label="Ajustes do cartão">
              <h3 class="mb-2 px-1" :class="sectionTitle">Ajustes do cartão</h3>
              <div class="divide-y divide-line" :class="groupCard">
                <button
                  v-if="!selectedCard.isDefault"
                  type="button"
                  class="flex min-h-[52px] w-full items-center gap-3 px-4 text-left transition hover:bg-muted"
                  @click="makeDefault"
                >
                  <span class="grid size-9 shrink-0 place-items-center rounded-[10px] bg-brand-soft text-brand"><Check :size="16" /></span>
                  <span class="min-w-0 flex-1 text-[14px] font-semibold text-ink">Tornar principal</span>
                </button>
                <button
                  type="button"
                  class="flex min-h-[52px] w-full items-center gap-3 px-4 text-left transition hover:bg-muted"
                  @click="showRemoveConfirmation = true"
                >
                  <span class="grid size-9 shrink-0 place-items-center rounded-[10px] bg-red-500/15 text-red-500"><Trash2 :size="16" /></span>
                  <span class="min-w-0 flex-1 text-[14px] font-semibold text-red-500">Remover cartão</span>
                </button>
              </div>
              <p class="mt-2 px-1 text-[11px] leading-relaxed text-subtle">
                “Atalho” pede ao Android para criar um ícone deste cartão. Ele abre a Carteira diretamente no cartão escolhido.
              </p>
            </section>
          </div>
        </div>
      </template>

      <!-- ===== Item ao vivo selecionado ===== -->
      <section v-else-if="selectedWalletItem" :class="groupCard">
        <button
          v-if="isImageItem(selectedWalletItem)"
          type="button"
          class="block max-h-[420px] w-full overflow-hidden bg-muted"
          :aria-label="`Ampliar ${selectedWalletItem.title}`"
          @click="previewingWalletItem = selectedWalletItem"
        >
          <img :src="selectedWalletItem.fileDataUrl ?? undefined" :alt="selectedWalletItem.title" class="mx-auto max-h-[420px] w-full object-contain" />
        </button>
        <div v-else class="grid min-h-56 place-items-center bg-brand-soft text-brand">
          <QrCode v-if="selectedWalletItem.kind === 'qr_code'" :size="72" />
          <FileText v-else :size="72" />
        </div>
        <div class="p-4 sm:p-5">
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              <span class="text-[11px] font-bold uppercase tracking-[0.12em] text-brand">
                Cartão ao vivo · {{ walletKindLabel(selectedWalletItem.kind) }}
              </span>
              <h3 class="mt-1 truncate text-[19px] font-semibold tracking-[-0.02em] text-ink" :title="selectedWalletItem.title">{{ selectedWalletItem.title }}</h3>
              <p v-if="selectedWalletItem.issuer" class="mt-1 truncate text-[13px] text-subtle" :title="selectedWalletItem.issuer">{{ selectedWalletItem.issuer }}</p>
            </div>
            <button
              type="button"
              class="pingo-interactive grid size-10 shrink-0 place-items-center rounded-[10px] bg-red-500/15 text-red-500"
              :aria-label="`Remover ${selectedWalletItem.title}`"
              @click="removingWalletItem = selectedWalletItem"
            >
              <Trash2 :size="17" />
            </button>
          </div>
          <p v-if="selectedWalletItem.expiresAt" class="mt-4 flex items-center gap-2 text-[13px] font-semibold text-amber-500">
            <CalendarDays :size="16" /> Válido até {{ displayDate(selectedWalletItem.expiresAt) }}
          </p>
          <p v-if="selectedWalletItem.qrValue" class="mt-4 break-all rounded-[12px] bg-muted p-3 font-mono text-[12px] text-ink">{{ selectedWalletItem.qrValue }}</p>
          <p v-if="selectedWalletItem.notes" class="mt-4 text-[13px] leading-relaxed text-subtle">{{ selectedWalletItem.notes }}</p>
          <button
            v-if="isImageItem(selectedWalletItem)"
            type="button"
            class="pingo-interactive mt-5 w-full rounded-[14px] bg-brand px-4 py-3 text-[15px] font-semibold text-white"
            @click="previewingWalletItem = selectedWalletItem"
          >
            Ver imagem em tela cheia
          </button>
          <a
            v-else-if="selectedWalletItem.fileDataUrl"
            :href="selectedWalletItem.fileDataUrl"
            :download="selectedWalletItem.fileName || selectedWalletItem.title"
            class="mt-5 block rounded-[14px] bg-brand px-4 py-3 text-center text-[15px] font-semibold text-white"
          >
            Abrir arquivo
          </a>
          <p class="mt-4 text-[11px] leading-relaxed text-subtle">
            Este cartão fica somente neste dispositivo e está disponível offline.
          </p>
        </div>
      </section>
    </template>

    <!-- Estado vazio da carteira -->
    <section v-else class="mt-6 grid min-h-[340px] place-items-center rounded-[16px] border border-dashed border-line bg-surface p-8 text-center shadow-card">
      <div class="max-w-sm">
        <div class="mx-auto grid size-16 place-items-center rounded-[20px] bg-brand-soft text-brand">
          <WalletCards :size="28" />
        </div>
        <h3 class="mt-5 text-[19px] font-semibold tracking-[-0.02em] text-ink">Monte sua Pingo Wallet</h3>
        <p class="mt-1 text-[13px] text-subtle">Adicione um cartão de débito, ingresso, documento ou QR Code.</p>
        <button
          type="button"
          class="pingo-interactive mt-5 rounded-[14px] bg-brand px-5 py-3 text-[15px] font-semibold text-white"
          @click="showAddMenu = true"
        >
          Adicionar primeiro cartão
        </button>
      </div>
    </section>

    <!-- Botão flutuante (somente mobile) -->
    <button
      type="button"
      class="pingo-interactive fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] right-4 z-40 grid size-14 place-items-center rounded-full bg-brand text-white shadow-float sm:hidden"
      aria-label="Novo cartão"
      @click="showAddMenu = true"
    >
      <Plus :size="24" stroke-width="2.5" />
    </button>
  </main>

  <!-- Modais -->
  <AddWalletEntryMenu v-if="showAddMenu" @close="showAddMenu = false" @card="addDebitCardChoice" @live="addLiveCardChoice" />
  <AddDebitCardModal v-if="showAddCard" :existing-cards-count="store.debitCards.length" :busy="cardSaving" :save-error="cardSaveError" @close="closeAddCard" @save="addCard" />
  <CardStyleEditor v-if="showStyleEditor && selectedCard" :card="selectedCard" @close="showStyleEditor = false" @save="saveStyle" />
  <ConfirmDialog v-if="showRemoveConfirmation && selectedCard" title="Remover cartão?" :message="`“${selectedCard.name}” sairá da carteira. As despesas já registradas continuarão no histórico geral, sem vínculo com o cartão.`" confirm-label="Remover cartão" :busy="removing" @cancel="showRemoveConfirmation = false" @confirm="removeCard" />
  <AddDigitalWalletItemModal v-if="showAddWalletItem" :busy="walletItemSaving" :save-error="walletItemSaveError" @close="closeAddWalletItem" @save="addWalletItem" />
  <ConfirmDialog v-if="removingWalletItem" title="Remover da carteira?" :message="`“${removingWalletItem.title}” e seu arquivo local serão apagados deste dispositivo.`" confirm-label="Remover item" @cancel="removingWalletItem = null" @confirm="deleteWalletItem" />
  <!-- :vaults é passado aqui como no Início; sem ele o modal de edição pode falhar ao abrir -->
  <AddTransactionModal v-if="editingTransaction" :categories="store.categories" :cards="store.debitCards" :vaults="store.vaults" :transaction="editingTransaction" @close="editingTransaction = null" @save="saveTransaction" @delete="deletingTransaction = $event" />
  <ConfirmDialog v-if="deletingTransaction" title="Excluir compra?" :message="`“${deletingTransaction.description}” será removida e os saldos serão recalculados.`" confirm-label="Excluir compra" :busy="deletingTransactionBusy" @cancel="deletingTransaction = null" @confirm="confirmTransactionDelete" />
  <MediaLightbox v-if="previewingWalletItem?.fileDataUrl" :src="previewingWalletItem.fileDataUrl" :title="previewingWalletItem.title" :file-name="previewingWalletItem.fileName" @close="previewingWalletItem = null" />

  <AppModal v-if="manualShortcut" aria-labelledby="shortcut-dialog-title" variant="stacked" grabber root-class="z-[110]" panel-class="sm:max-w-md" @close="manualShortcut = ''">
    <div class="grid gap-5 px-4 pb-6 pt-3">
      <header class="flex items-center gap-3 px-1">
        <span class="grid size-10 shrink-0 place-items-center rounded-[12px] bg-brand-soft text-brand">
          <Link2 :size="19" />
        </span>
        <div class="min-w-0">
          <p class="text-[11px] font-bold uppercase tracking-[0.12em] text-brand">Atalho</p>
          <p id="shortcut-dialog-title" class="mt-0.5 text-[15px] font-semibold text-ink">Copiar atalho</p>
        </div>
      </header>
      <p class="px-1 text-[13px] leading-relaxed text-subtle">
        A cópia automática foi bloqueada. Selecione o endereço abaixo para copiá-lo manualmente.
      </p>
      <input
        ref="shortcutInput"
        :value="manualShortcut"
        readonly
        class="h-12 w-full rounded-[12px] border border-line bg-muted px-3 font-mono text-[13px] text-ink"
        aria-label="Endereço do atalho"
        @focus="($event.target as HTMLInputElement).select()"
      />
      <button
        type="button"
        class="pingo-interactive min-h-12 w-full rounded-[14px] bg-brand px-4 text-[15px] font-semibold text-white"
        @click="manualShortcut = ''"
      >
        Concluir
      </button>
    </div>
  </AppModal>
</template>
