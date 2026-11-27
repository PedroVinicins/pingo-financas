<script setup lang="ts">
import { ref } from 'vue'
import { Landmark, ShieldCheck } from 'lucide-vue-next'
import LocalizedNumberInput from './LocalizedNumberInput.vue'
import { localizedDecimalToStorage, storageDecimalToLocalized } from '../services/localizedNumber'
import AppModal from './AppModal.vue'

const props = defineProps<{ currentBalance: string }>()
const emit = defineEmits<{ close: []; save: [amount: string] }>()
const amount = ref(storageDecimalToLocalized(props.currentBalance))
const error = ref('')

function submit() {
  try {
    emit('save', localizedDecimalToStorage(amount.value))
  } catch {
    error.value = 'Informe um saldo válido.'
  }
}
</script>

<template>
  <AppModal
    as="form"
    aria-labelledby="edit-balance-title"
    variant="stacked"
    grabber
    footer-sticky
    root-class="z-[85]"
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
      <h2 id="edit-balance-title" class="text-[17px] font-semibold text-ink">Editar saldo</h2>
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
        <span class="grid size-10 shrink-0 place-items-center rounded-[12px] bg-positive-soft text-positive">
          <Landmark :size="19" />
        </span>
        <div class="min-w-0">
          <p class="text-[11px] font-bold uppercase tracking-[0.12em] text-positive">Correção segura</p>
          <p class="mt-1 text-[13px] leading-relaxed text-subtle">
            Informe quanto existe na conta principal, fora dos porquinhos.
          </p>
        </div>
      </header>

      <!-- Campo de valor grande -->
      <section class="rounded-[20px] bg-canvas px-4 py-6 text-center">
        <p class="text-[11px] font-bold uppercase tracking-[0.12em] text-subtle">Saldo correto</p>
        <LocalizedNumberInput
          v-model="amount"
          autofocus
          placeholder="R$ 0,00"
          class="mt-2 w-full bg-transparent text-center text-[36px] font-semibold tracking-[-0.03em] text-ink placeholder:text-subtle focus:outline-none"
        />
      </section>

      <!-- Aviso de segurança -->
      <div class="flex gap-3 rounded-[16px] bg-positive-soft p-4">
        <ShieldCheck :size="18" class="mt-0.5 shrink-0 text-positive" />
        <p class="text-[12px] leading-relaxed text-ink">
          O Pingo cria um ajuste de conferência. Entradas, despesas e valores guardados continuam intactos.
        </p>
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
        class="min-h-12 w-full rounded-[14px] bg-brand px-5 text-[15px] font-semibold text-white transition hover:bg-brand-pressed"
      >
        Salvar saldo correto
      </button>
    </template>
  </AppModal>
</template>