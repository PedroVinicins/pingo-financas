<script setup lang="ts">
import { ref } from 'vue'
import { CircleDollarSign, Landmark } from 'lucide-vue-next'
import type { Vault } from '../types/finance'
import { localizedDecimalToStorage, storageDecimalToLocalized } from '../services/localizedNumber'
import LocalizedNumberInput from './LocalizedNumberInput.vue'
import AppModal from './AppModal.vue'

const props = defineProps<{ vault: Vault; availableBalance: string }>()
const emit = defineEmits<{ close: []; save: [balance: string] }>()
const balance = ref(storageDecimalToLocalized(props.vault.balance))
const error = ref('')

function submit() {
  try {
    const normalized = localizedDecimalToStorage(balance.value)
    if (normalized === props.vault.balance) throw new Error('O saldo já está com esse valor.')
    emit('save', normalized)
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Informe um saldo válido.'
  }
}
</script>

<template>
  <AppModal
    as="form"
    aria-labelledby="vault-balance-title"
    variant="stacked"
    grabber
    footer-sticky
    root-class="z-[82]"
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
      <h2 id="vault-balance-title" class="text-[17px] font-semibold text-ink">Corrigir valor</h2>
      <button
        type="submit"
        class="text-[15px] font-semibold text-brand"
      >
        Salvar
      </button>
    </template>

    <!-- Corpo -->
    <div class="grid gap-5 px-4 pb-6 pt-3">
      <!-- Cabeçalho informativo -->
      <header class="flex items-center gap-3 px-1">
        <span class="grid size-10 shrink-0 place-items-center rounded-[12px] bg-vault-soft text-vault">
          <CircleDollarSign :size="19" />
        </span>
        <div class="min-w-0">
          <p class="truncate text-[11px] font-bold uppercase tracking-[0.12em] text-vault">
            {{ vault.name }}
          </p>
          <p class="mt-0.5 text-[15px] font-semibold text-ink">Pingou errado? Corrigir valor</p>
        </div>
      </header>

      <p class="px-1 text-[13px] leading-relaxed text-subtle">
        Informe quanto existe de verdade no porquinho. O Pingo transfere apenas a diferença entre a conta principal e o porquinho, sem alterar seu patrimônio total.
      </p>

      <!-- Campo de saldo -->
      <section class="rounded-[20px] bg-canvas px-4 py-6 text-center">
        <p class="text-[11px] font-bold uppercase tracking-[0.12em] text-subtle">Saldo correto</p>
        <LocalizedNumberInput
          v-model="balance"
          autofocus
          placeholder="R$ 0,00"
          class="mt-2 w-full bg-transparent text-center text-[36px] font-semibold tracking-[-0.03em] text-ink placeholder:text-subtle focus:outline-none"
        />
      </section>

      <!-- Disponível na conta -->
      <p class="flex items-center gap-1.5 px-1 text-[12px] text-subtle">
        <Landmark :size="13" /> Disponível na conta: {{ availableBalance }}
      </p>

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
        class="min-h-12 w-full rounded-[14px] bg-brand px-5 text-[15px] font-semibold text-white transition hover:bg-brand-pressed"
      >
        Salvar saldo correto
      </button>
    </template>
  </AppModal>
</template>