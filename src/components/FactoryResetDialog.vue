<script setup lang="ts">
import { computed, ref } from 'vue'
import { AlertTriangle } from 'lucide-vue-next'
import AppModal from './AppModal.vue'

defineProps<{ busy?: boolean }>()
const emit = defineEmits<{ cancel: []; confirm: [] }>()
const confirmation = ref('')
const allowed = computed(() => confirmation.value.trim().toLocaleUpperCase('pt-BR') === 'APAGAR')
</script>

<template>
  <AppModal
    role="alertdialog"
    aria-labelledby="factory-reset-title"
    root-class="z-[120]"
    panel-class="sm:max-w-md"
    :closeable="!busy"
    @close="emit('cancel')"
  >
    <div class="grid gap-5 px-5 pb-6 pt-6 sm:px-6">
      <!-- Cabeçalho: ícone + título + mensagem -->
      <div class="flex flex-col items-center text-center">
        <span class="grid size-14 place-items-center rounded-full bg-danger-soft text-danger">
          <AlertTriangle :size="26" />
        </span>
        <h2 id="factory-reset-title" class="mt-4 text-[19px] font-semibold text-ink">Apagar todo o Pingo?</h2>
        <p class="mt-2 max-w-sm text-[13px] leading-relaxed text-subtle">
          Esta ação apaga permanentemente transações, saldos, categorias criadas, cartões, documentos, porquinhos, automações, alertas e personalizações deste dispositivo.
        </p>
      </div>

      <!-- Confirmação -->
      <label class="grid gap-2">
        <span class="text-[13px] font-semibold text-ink">
          Digite <strong class="text-danger">APAGAR</strong> para confirmar
        </span>
        <input
          v-model="confirmation"
          :disabled="busy"
          autocomplete="off"
          class="h-12 w-full rounded-[12px] border border-line bg-canvas px-3 text-center text-[15px] font-semibold uppercase tracking-[0.2em] text-ink placeholder:font-normal placeholder:normal-case placeholder:tracking-normal placeholder:text-subtle focus:border-danger focus:outline-none focus:ring-2 focus:ring-danger/20 disabled:opacity-50"
          placeholder="APAGAR"
        />
      </label>

      <!-- Ações -->
      <div class="grid grid-cols-2 gap-2">
        <button
          type="button"
          :disabled="busy"
          class="min-h-12 rounded-[14px] bg-muted px-4 text-[15px] font-semibold text-ink transition hover:bg-muted/80 disabled:opacity-50"
          @click="emit('cancel')"
        >
          Cancelar
        </button>
        <button
          type="button"
          :disabled="busy || !allowed"
          class="min-h-12 rounded-[14px] px-4 text-[15px] font-semibold text-white transition"
          :class="
            allowed && !busy
              ? 'bg-danger hover:bg-danger/90 active:bg-danger/80'
              : 'cursor-not-allowed bg-danger/40 text-white/70'
          "
          @click="emit('confirm')"
        >
          {{ busy ? 'Apagando…' : 'Apagar tudo' }}
        </button>
      </div>
    </div>
  </AppModal>
</template>