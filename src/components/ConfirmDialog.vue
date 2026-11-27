<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { AlertTriangle } from 'lucide-vue-next'
import AppModal from './AppModal.vue'

withDefaults(defineProps<{
  title: string
  message: string
  confirmLabel?: string
  busy?: boolean
}>(), {
  confirmLabel: 'Confirmar',
  busy: false,
})

const emit = defineEmits<{ cancel: []; confirm: [] }>()
const cancelButton = ref<HTMLButtonElement | null>(null)
onMounted(() => cancelButton.value?.focus())
</script>

<template>
  <AppModal
    role="alertdialog"
    aria-labelledby="confirm-dialog-title"
    root-class="z-[110]"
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
        <h2 id="confirm-dialog-title" class="mt-4 text-[19px] font-semibold text-ink">{{ title }}</h2>
        <p class="mt-2 max-w-sm text-[13px] leading-relaxed text-subtle">{{ message }}</p>
      </div>

      <!-- Ações -->
      <div class="grid grid-cols-2 gap-2">
        <button
          ref="cancelButton"
          type="button"
          :disabled="busy"
          class="min-h-12 rounded-[14px] bg-muted px-4 text-[15px] font-semibold text-ink transition hover:bg-muted/80 disabled:opacity-50"
          @click="emit('cancel')"
        >
          Cancelar
        </button>
        <button
          type="button"
          :disabled="busy"
          class="min-h-12 rounded-[14px] bg-danger px-4 text-[15px] font-semibold text-white transition hover:bg-danger/90 disabled:opacity-50"
          @click="emit('confirm')"
        >
          {{ busy ? 'Aguarde…' : confirmLabel }}
        </button>
      </div>
    </div>
  </AppModal>
</template>