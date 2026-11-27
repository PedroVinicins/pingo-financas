<script setup lang="ts">
import { computed, ref } from 'vue'
import { ArrowDownToLine, ArrowUpFromLine } from 'lucide-vue-next'
import type { MoveVaultMoneyInput, Vault, VaultMovementType } from '../types/finance'
import { localizedDecimalToStorage } from '../services/localizedNumber'
import LocalizedNumberInput from './LocalizedNumberInput.vue'
import AppModal from './AppModal.vue'

const props = defineProps<{ vault: Vault; initialKind?: VaultMovementType; availableBalance: string }>()
const emit = defineEmits<{ close: []; save: [input: MoveVaultMoneyInput] }>()
const kind = ref<VaultMovementType>(props.initialKind ?? 'deposit')
const amount = ref('')
const error = ref('')

const title = computed(() => kind.value === 'deposit' ? 'Guardar dinheiro' : 'Retirar do cofre')

function submit() {
  let normalized: string
  try {
    normalized = localizedDecimalToStorage(amount.value)
  } catch {
    error.value = 'Informe um valor válido.'
    return
  }
  if (Number(normalized) <= 0) { error.value = 'Informe um valor maior que zero.'; return }
  emit('save', { id: props.vault.id, kind: kind.value, amount: normalized })
}
</script>

<template>
  <AppModal
    as="form"
    aria-labelledby="vault-move-title"
    variant="stacked"
    grabber
    footer-sticky
    root-class="z-[75]"
    panel-class="sm:max-w-md"
    @close="emit('close')"
    @submit="submit"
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
      <h2 id="vault-move-title" class="text-[17px] font-semibold text-ink">{{ title }}</h2>
      <button
        type="submit"
        class="text-[15px] font-semibold text-brand"
      >
        Confirmar
      </button>
    </template>

    <!-- Corpo -->
    <div class="grid gap-5 px-4 pb-6 pt-3">
      <!-- Nome do cofre -->
      <p class="truncate px-1 text-[13px] font-semibold text-vault">{{ vault.name }}</p>

      <!-- Seletor Guardar / Retirar -->
      <section>
        <div class="grid grid-cols-2 gap-1 rounded-[14px] bg-muted p-1">
          <button
            type="button"
            class="flex min-h-11 items-center justify-center gap-2 rounded-[10px] px-3 text-[13px] font-semibold transition"
            :class="
              kind === 'deposit'
                ? 'bg-surface text-ink shadow-sm'
                : 'text-subtle'
            "
            @click="kind = 'deposit'"
          >
            <ArrowDownToLine :size="16" /> Guardar
          </button>
          <button
            type="button"
            class="flex min-h-11 items-center justify-center gap-2 rounded-[10px] px-3 text-[13px] font-semibold transition"
            :class="
              kind === 'withdraw'
                ? 'bg-surface text-ink shadow-sm'
                : 'text-subtle'
            "
            @click="kind = 'withdraw'"
          >
            <ArrowUpFromLine :size="16" /> Retirar
          </button>
        </div>
      </section>

      <!-- Campo de valor -->
      <section class="rounded-[20px] bg-canvas px-4 py-6 text-center">
        <p class="text-[11px] font-bold uppercase tracking-[0.12em] text-subtle">Valor</p>
        <LocalizedNumberInput
          v-model="amount"
          autofocus
          placeholder="R$ 0,00"
          class="mt-2 w-full bg-transparent text-center text-[36px] font-semibold tracking-[-0.03em] text-ink placeholder:text-subtle focus:outline-none"
        />
      </section>

      <!-- Linha informativa -->
      <div
        class="rounded-[16px] p-4 text-[12px] leading-relaxed"
        :class="kind === 'deposit' ? 'bg-positive-soft text-positive' : 'bg-vault-soft text-vault'"
      >
        <strong class="block text-[13px] font-semibold">
          {{ kind === 'deposit' ? 'Conta principal → Porquinho' : 'Porquinho → Conta principal' }}
        </strong>
        <span v-if="kind === 'deposit'">Disponível na conta: {{ availableBalance }}</span>
        <span v-else>O valor retirado volta para o saldo disponível.</span>
      </div>

      <!-- Erro -->
      <p
        v-if="error"
        class="rounded-[12px] bg-danger-soft p-3 text-[13px] font-medium text-danger"
        role="alert"
      >
        {{ error }}
      </p>
    </div>

    <!-- Rodapé sticky -->
    <template #footer>
      <button
        type="submit"
        class="min-h-12 w-full rounded-[14px] px-5 text-[15px] font-semibold text-white transition"
        :class="
          kind === 'deposit'
            ? 'bg-positive hover:bg-positive/90'
            : 'bg-vault hover:bg-vault/90'
        "
      >
        {{ kind === 'deposit' ? 'Guardar no cofre' : 'Retirar do cofre' }}
      </button>
    </template>
  </AppModal>
</template>