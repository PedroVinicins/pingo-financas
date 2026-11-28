<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  ArrowDownToLine, ArrowUpFromLine, Bot, CircleDollarSign, History, Paintbrush, PiggyBank,
  Plus, ShieldCheck, Sparkles, Trash2, TrendingUp,
} from 'lucide-vue-next'
import AddVaultModal from '../components/AddVaultModal.vue'
import VaultMoveSheet from '../components/VaultMoveSheet.vue'
import VaultCustomizeSheet from '../components/VaultCustomizeSheet.vue'
import VaultBalanceCorrectionSheet from '../components/VaultBalanceCorrectionSheet.vue'
import ConfirmDialog from '../components/ConfirmDialog.vue'
import { decimalToCents, useFinanceStore } from '../stores/financeStore'
import { privateCurrencyCents } from '../services/currency'
import type {
  AutomaticReserveRule, MonthlyReserveRule, MoveVaultMoneyInput, NewVaultInput, UpdateVaultInput,
  Vault, VaultMovementType,
} from '../types/finance'

const store = useFinanceStore()
const showAdd = ref(false)
const movingVault = ref<Vault | null>(null)
const customizingVault = ref<Vault | null>(null)
const correctingVault = ref<Vault | null>(null)
const movementKind = ref<VaultMovementType>('deposit')
const confirmingRemoval = ref<Vault | null>(null)
const removing = ref(false)
const totalProjectedYieldCents = computed(() =>
  store.vaults.reduce((total, vault) => total + projectedYield(vault), 0n))

function money(value: bigint) { return privateCurrencyCents(value, store.preferences.currency, store.balanceHidden) }
function projectedYield(vault: Vault) {
  return vault.annualYieldRate ? (decimalToCents(vault.balance) * decimalToCents(vault.annualYieldRate)) / 10_000n : 0n
}
function progress(vault: Vault) {
  if (!vault.targetAmount) return 0
  const target = decimalToCents(vault.targetAmount)
  return target > 0n ? Math.min(100, Number((decimalToCents(vault.balance) * 10_000n) / target) / 100) : 0
}
function openMovement(vault: Vault, kind: VaultMovementType) {
  movingVault.value = vault
  movementKind.value = kind
}
function movementDate(value: string) {
  return new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
    .format(new Date(value))
}
async function addVault(
  input: NewVaultInput,
  automatic: Omit<AutomaticReserveRule, 'vaultId'>,
  monthly: Omit<MonthlyReserveRule, 'vaultId'>,
) {
  try { await store.createVault(input, automatic, monthly); showAdd.value = false }
  catch (cause) { store.reportError(cause, 'Não foi possível criar o cofre.') }
}
async function saveMovement(input: MoveVaultMoneyInput) {
  try { await store.moveVaultMoney(input); movingVault.value = null }
  catch (cause) { store.reportError(cause, 'Não foi possível transferir.') }
}
async function correctBalance(balance: string) {
  if (!correctingVault.value) return
  try {
    await store.correctVaultBalance(correctingVault.value.id, balance)
    correctingVault.value = null
    store.showFeedback('Saldo do porquinho corrigido sem alterar o patrimônio.', 'success')
  } catch (cause) { store.reportError(cause, 'Não foi possível corrigir o saldo.') }
}
async function saveCustomization(vault: UpdateVaultInput, reserve: AutomaticReserveRule, monthly: MonthlyReserveRule) {
  try {
    await store.customizeVault(vault)
    await store.saveAutomaticReserve(reserve)
    await store.saveMonthlyReserve(monthly)
    customizingVault.value = null
    store.showFeedback('Porquinho e reservas automáticas atualizados.', 'success')
  } catch (cause) { store.reportError(cause, 'Não foi possível personalizar.') }
}
async function confirmRemoval() {
  if (!confirmingRemoval.value) return
  removing.value = true
  try {
    await store.removeVault(confirmingRemoval.value.id)
    store.showFeedback('Cofre removido. O saldo voltou a ficar disponível.', 'success')
    confirmingRemoval.value = null
  } catch (cause) { store.reportError(cause, 'Não foi possível remover o cofre.') }
  finally { removing.value = false }
}
</script>

<template>
  <main class="mx-auto max-w-[1260px] px-4 pb-28 pt-4 sm:px-6 sm:py-6 lg:px-10 lg:pb-12">
    <!-- Cabeçalho -->
    <header class="flex items-end justify-between gap-4">
      <div class="min-w-0">
        <p class="text-[11px] font-bold uppercase tracking-[0.12em] text-vault">Pingo Cofres</p>
        <h2 class="text-[26px] font-bold tracking-[-0.03em] text-ink sm:text-[30px]">Porquinhos com personalidade</h2>
        <p class="mt-1 text-[13px] leading-relaxed text-subtle">
          Separe dinheiro sem perder a visão do patrimônio total.
        </p>
      </div>
      <button
        type="button"
        class="hidden min-h-11 shrink-0 items-center gap-2 rounded-[12px] bg-ink px-4 text-[14px] font-semibold text-white transition hover:bg-ink/90 sm:flex"
        @click="showAdd = true"
      >
        <Plus :size="17" /> Novo cofre
      </button>
    </header>

    <!-- Card de total -->
    <section class="mt-5 overflow-hidden rounded-[20px] bg-hero p-5 text-white shadow-card sm:p-6">
      <div class="flex items-start justify-between gap-4">
        <div class="min-w-0">
          <span class="grid size-11 place-items-center rounded-[14px] bg-white/10 text-vault">
            <PiggyBank :size="22" />
          </span>
          <p class="mt-4 text-[11px] font-bold uppercase tracking-[0.12em] text-white/55">Total nos porquinhos</p>
          <h3 class="mt-1 truncate text-[32px] font-bold tracking-[-0.03em] tabular-nums" :title="money(store.vaultTotalCents)">
            {{ money(store.vaultTotalCents) }}
          </h3>
          <p class="mt-3 truncate text-[13px] text-white/55" :title="money(store.availableBalanceCents)">
            Na conta principal: {{ money(store.availableBalanceCents) }}
          </p>
        </div>
        <Sparkles :size="28" class="shrink-0 text-vault" aria-hidden="true" />
      </div>
    </section>

    <!-- Estatísticas -->
    <section class="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
      <div class="rounded-[16px] bg-surface p-4 shadow-card">
        <p class="text-[11px] font-bold uppercase tracking-[0.12em] text-subtle">Porquinhos</p>
        <p class="mt-1 text-[20px] font-semibold tabular-nums text-ink">{{ store.vaults.length }}</p>
      </div>
      <div class="rounded-[16px] bg-surface p-4 shadow-card">
        <p class="text-[11px] font-bold uppercase tracking-[0.12em] text-subtle">Rendimento estimado</p>
        <p class="mt-1 text-[16px] font-semibold tabular-nums text-positive">{{ money(totalProjectedYieldCents) }}/ano</p>
      </div>
      <div class="col-span-2 rounded-[16px] bg-surface p-4 shadow-card sm:col-span-1">
        <p class="text-[11px] font-bold uppercase tracking-[0.12em] text-subtle">Cobertura da reserva</p>
        <p class="mt-1 text-[20px] font-semibold tabular-nums text-ink">{{ store.emergencyFundMonths.toFixed(1) }} meses</p>
      </div>
    </section>

    <!-- Lista de cofres -->
    <section v-if="store.vaults.length" class="mt-5 grid gap-4 md:grid-cols-2">
      <article
        v-for="vault in store.vaults"
        :key="vault.id"
        class="overflow-hidden rounded-[20px] bg-surface shadow-card"
      >
        <div class="h-1.5" :style="{ backgroundColor: vault.color }" />
        <div class="p-4 sm:p-5">
          <!-- Cabeçalho do cofre -->
          <div class="flex items-start justify-between gap-3">
            <div class="flex min-w-0 items-center gap-3">
              <div
                class="grid size-14 shrink-0 place-items-center rounded-[16px] text-3xl"
                :style="{ backgroundColor: `${vault.color}22` }"
              >
                {{ vault.emoji || '🔐' }}
              </div>
              <div class="min-w-0">
                <h3 class="truncate text-[16px] font-semibold text-ink">{{ vault.name }}</h3>
                <p class="truncate text-[12px] text-subtle">{{ vault.institution }}</p>
                <div class="mt-1 flex flex-wrap gap-1">
                  <span
                    v-if="store.getAutomaticReserveRule(vault.id)?.enabled"
                    class="inline-flex items-center gap-1 rounded-full bg-positive-soft px-2 py-0.5 text-[10px] font-semibold text-positive"
                  >
                    <Bot :size="11" /> Ao receber
                  </span>
                  <span
                    v-if="store.getMonthlyReserveRule(vault.id)?.enabled"
                    class="inline-flex items-center gap-1 rounded-full bg-vault-soft px-2 py-0.5 text-[10px] font-semibold text-vault"
                  >
                    <Bot :size="11" /> Todo mês
                  </span>
                </div>
              </div>
            </div>
            <div class="flex shrink-0 gap-1">
              <button
                type="button"
                class="grid size-9 place-items-center rounded-[10px] text-subtle transition hover:bg-vault-soft hover:text-vault"
                :aria-label="`Personalizar ${vault.name}`"
                @click="customizingVault = vault"
              >
                <Paintbrush :size="16" />
              </button>
              <button
                type="button"
                class="grid size-9 place-items-center rounded-[10px] text-subtle transition hover:bg-danger-soft hover:text-danger"
                :aria-label="`Remover ${vault.name}`"
                @click="confirmingRemoval = vault"
              >
                <Trash2 :size="16" />
              </button>
            </div>
          </div>

          <!-- Saldo -->
          <p class="mt-5 text-[11px] font-bold uppercase tracking-[0.12em] text-subtle">Saldo guardado</p>
          <p class="mt-1 text-[26px] font-bold tabular-nums tracking-[-0.03em] text-ink">{{ money(decimalToCents(vault.balance)) }}</p>

          <!-- Meta -->
          <div v-if="vault.targetAmount" class="mt-4">
            <div class="mb-1.5 flex justify-between text-[12px] font-semibold">
              <span class="text-ink">Meta {{ money(decimalToCents(vault.targetAmount)) }}</span>
              <span class="text-subtle">{{ progress(vault).toFixed(0) }}%</span>
            </div>
            <div class="h-1.5 overflow-hidden rounded-full bg-muted">
              <div class="h-full rounded-full" :style="{ width: `${progress(vault)}%`, backgroundColor: vault.color }" />
            </div>
          </div>

          <!-- Rendimento -->
          <div
            v-if="vault.annualYieldRate"
            class="mt-4 flex items-center justify-between rounded-[12px] bg-positive-soft p-3"
          >
            <span class="flex items-center gap-2 text-[13px] font-semibold text-positive">
              <TrendingUp :size="15" /> {{ vault.annualYieldRate }}% a.a.
            </span>
            <span class="text-[12px] font-semibold text-positive">+{{ money(projectedYield(vault)) }}/ano</span>
          </div>

          <!-- Ações -->
          <div class="mt-4 grid grid-cols-2 gap-2">
            <button
              type="button"
              class="pingo-interactive flex min-h-[44px] items-center justify-center gap-2 rounded-[14px] bg-positive px-3 py-2.5 text-[13px] font-semibold text-white"
              @click="openMovement(vault, 'deposit')"
            >
              <ArrowDownToLine :size="16" /> Conta → Cofre
            </button>
            <button
              type="button"
              class="pingo-interactive flex min-h-[44px] items-center justify-center gap-2 rounded-[14px] bg-warning/15 px-3 py-2.5 text-[13px] font-semibold text-warning"
              @click="openMovement(vault, 'withdraw')"
            >
              <ArrowUpFromLine :size="16" /> Cofre → Conta
            </button>
            <button
              type="button"
              class="pingo-interactive col-span-2 flex min-h-[44px] items-center justify-center gap-2 rounded-[14px] bg-vault-soft px-3 py-2.5 text-[13px] font-semibold text-vault"
              @click="correctingVault = vault"
            >
              <CircleDollarSign :size="16" /> Pingou errado? Corrigir valor
            </button>
          </div>

          <!-- Últimas transferências -->
          <div
            v-if="store.getMovementsForVault(vault.id).length"
            class="mt-4 rounded-[12px] bg-muted p-3"
          >
            <p class="mb-2 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.12em] text-subtle">
              <History :size="13" /> Últimas transferências
            </p>
            <div
              v-for="movement in store.getMovementsForVault(vault.id).slice(0, 3)"
              :key="movement.id"
              class="flex items-center justify-between gap-2 py-1 text-[12px]"
            >
              <span class="truncate text-subtle">
                {{ movement.kind === 'deposit' ? 'Guardou' : 'Retirou' }} ·
                {{ movement.source === 'automatic' ? 'automática' : movementDate(movement.occurredAt) }}
              </span>
              <strong :class="movement.kind === 'deposit' ? 'text-positive' : 'text-vault'">
                {{ movement.kind === 'deposit' ? '+' : '-' }}{{ money(decimalToCents(movement.amount)) }}
              </strong>
            </div>
          </div>
        </div>
      </article>
    </section>

    <!-- Estado vazio -->
    <section
      v-else
      class="mt-6 grid min-h-[340px] place-items-center rounded-[20px] border border-dashed border-line bg-surface p-8 text-center shadow-card"
    >
      <div class="max-w-sm">
        <div class="mx-auto grid size-16 place-items-center rounded-[20px] bg-vault-soft text-vault">
          <PiggyBank :size="28" />
        </div>
        <h3 class="mt-5 text-[19px] font-semibold text-ink">Adote seu primeiro porquinho</h3>
        <p class="mt-1 text-[13px] text-subtle">Dê nome, cor, emoji, meta e até uma reserva automática para ele.</p>
        <button
          type="button"
          class="mt-5 rounded-[14px] bg-vault px-5 py-3 text-[15px] font-semibold text-white"
          @click="showAdd = true"
        >
          <Plus :size="16" class="mr-1 inline" /> Adicionar cofre
        </button>
      </div>
    </section>

    <!-- Nota -->
    <aside class="mt-5 flex gap-3 rounded-[16px] bg-surface p-4 text-[13px] leading-relaxed text-subtle shadow-card">
      <ShieldCheck :size="19" class="shrink-0 text-brand" />
      <p><strong class="text-ink">Controle gerenciável:</strong> o Pingo registra a transferência entre conta e cofre, mas não movimenta dinheiro no banco real.</p>
    </aside>

    <!-- FAB -->
    <button
      type="button"
      class="fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] right-4 z-40 grid size-14 place-items-center rounded-full bg-vault text-white shadow-float sm:hidden"
      aria-label="Adicionar cofre"
      @click="showAdd = true"
    >
      <Plus :size="24" stroke-width="2.5" />
    </button>
  </main>

  <AddVaultModal v-if="showAdd" :available-balance="money(store.availableBalanceCents)" @close="showAdd = false" @save="addVault" />
  <VaultMoveSheet v-if="movingVault" :vault="movingVault" :initial-kind="movementKind" :available-balance="money(store.availableBalanceCents)" @close="movingVault = null" @save="saveMovement" />
  <VaultCustomizeSheet v-if="customizingVault" :vault="customizingVault" :automatic-rule="store.getAutomaticReserveRule(customizingVault.id)" :monthly-rule="store.getMonthlyReserveRule(customizingVault.id)" @close="customizingVault = null" @save="saveCustomization" />
  <VaultBalanceCorrectionSheet v-if="correctingVault" :vault="correctingVault" :available-balance="money(store.availableBalanceCents)" @close="correctingVault = null" @save="correctBalance" />
  <ConfirmDialog v-if="confirmingRemoval" title="Remover cofre?" :message="`O saldo de “${confirmingRemoval.name}” voltará para a conta disponível. O histórico deste cofre será removido.`" confirm-label="Remover cofre" :busy="removing" @cancel="confirmingRemoval = null" @confirm="confirmRemoval" />
</template>
