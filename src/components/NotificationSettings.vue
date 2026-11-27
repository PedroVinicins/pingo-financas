<script setup lang="ts">
import { ref } from 'vue'
import { Bell, BellOff, Check } from 'lucide-vue-next'
import AppModal from './AppModal.vue'
import {
  disableMoneyReminders,
  enableMoneyReminders,
  loadReminderSettings,
  sendReminderTest,
  type ReminderFrequencyDays,
} from '../services/notifications'

const emit = defineEmits<{ close: [] }>()
const settings = ref(loadReminderSettings())
const frequencyDays = ref<ReminderFrequencyDays>(settings.value.frequencyDays)
const saving = ref(false)
const error = ref('')
const success = ref('')
const frequencyOptions: { days: ReminderFrequencyDays; label: string }[] = [
  { days: 1, label: 'Todo dia' },
  { days: 3, label: '3 dias' },
  { days: 7, label: 'Semanal' },
]

async function enable() {
  saving.value = true
  error.value = ''
  success.value = ''
  try {
    settings.value = await enableMoneyReminders(frequencyDays.value)
    success.value = 'Lembretes ativados com sucesso.'
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Não foi possível ativar os lembretes.'
  } finally {
    saving.value = false
  }
}

async function disable() {
  saving.value = true
  settings.value = await disableMoneyReminders()
  success.value = 'Lembretes desativados.'
  saving.value = false
}

async function test() {
  error.value = ''
  try {
    await sendReminderTest()
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Não foi possível enviar a notificação.'
  }
}
</script>

<template>
  <AppModal
    aria-labelledby="notification-settings-title"
    variant="stacked"
    grabber
    footer-sticky
    root-class="z-[80]"
    panel-class="sm:max-w-md"
    @close="emit('close')"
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
      <h2 id="notification-settings-title" class="text-[17px] font-semibold text-ink">Alertas</h2>
      <span class="w-14" aria-hidden="true"></span>
    </template>

    <!-- Corpo -->
    <div class="grid gap-5 px-4 pb-6 pt-3">
      <!-- Cabeçalho informativo -->
      <header class="flex items-center gap-3 px-1">
        <span class="grid size-10 shrink-0 place-items-center rounded-[12px] bg-positive-soft text-positive">
          <Bell :size="19" />
        </span>
        <div class="min-w-0">
          <p class="text-[11px] font-bold uppercase tracking-[0.12em] text-positive">Alertas do Pingo</p>
          <p class="mt-1 text-[13px] font-semibold text-ink">Não esqueça de atualizar</p>
        </div>
      </header>

      <p class="px-1 text-[13px] leading-relaxed text-subtle">
        Receba lembretes como “Você mexeu no seu dinheiro?” e abra o Pingo para registrar entradas e despesas.
      </p>

      <!-- Frequência -->
      <section>
        <p class="mb-2 px-1 text-[11px] font-bold uppercase tracking-[0.12em] text-subtle">Frequência</p>
        <div class="grid grid-cols-3 gap-1 rounded-[14px] bg-muted p-1">
          <button
            v-for="option in frequencyOptions"
            :key="option.days"
            type="button"
            class="min-h-11 rounded-[10px] px-2 text-[13px] font-semibold transition"
            :class="
              frequencyDays === option.days
                ? 'bg-surface text-ink shadow-sm'
                : 'text-subtle'
            "
            @click="frequencyDays = option.days"
          >
            {{ option.label }}
          </button>
        </div>
      </section>

      <!-- Status -->
      <div class="flex items-center gap-2 rounded-[16px] bg-surface p-4 text-[13px]">
        <span
          class="grid size-8 shrink-0 place-items-center rounded-full"
          :class="settings.enabled ? 'bg-positive-soft text-positive' : 'bg-muted text-subtle'"
        >
          <Check v-if="settings.enabled" :size="16" />
          <BellOff v-else :size="16" />
        </span>
        <span class="text-ink">
          {{ settings.enabled ? 'Lembretes estão ativos neste dispositivo.' : 'Lembretes estão desativados.' }}
        </span>
      </div>

      <!-- Feedback -->
      <p v-if="error" class="rounded-[12px] bg-danger-soft p-3 text-[13px] font-medium text-danger" role="alert">
        {{ error }}
      </p>
      <p v-if="success" class="rounded-[12px] bg-positive-soft p-3 text-[13px] font-medium text-positive" role="status">
        {{ success }}
      </p>

      <!-- Ações secundárias -->
      <div class="grid gap-2">
        <button
          type="button"
          class="flex min-h-11 w-full items-center justify-center gap-2 rounded-[14px] bg-surface px-4 text-[14px] font-semibold text-brand transition hover:bg-muted/60"
          @click="test"
        >
          <Bell :size="16" /> Enviar notificação de teste
        </button>
        <button
          type="button"
          class="flex min-h-11 w-full items-center justify-center gap-2 rounded-[14px] bg-surface px-4 text-[14px] font-semibold text-danger transition hover:bg-danger-soft disabled:opacity-40"
          :disabled="!settings.enabled || saving"
          @click="disable"
        >
          <BellOff :size="16" /> Desativar lembretes
        </button>
      </div>

      <p class="px-1 text-center text-[12px] text-subtle">
        Na Web, o navegador precisa estar aberto. No Android, o sistema agenda o lembrete.
      </p>
    </div>

    <!-- Rodapé sticky -->
    <template #footer>
      <button
        type="button"
        :disabled="saving"
        class="min-h-12 w-full rounded-[14px] bg-brand px-5 text-[15px] font-semibold text-white transition hover:bg-brand-pressed disabled:cursor-wait disabled:opacity-50"
        @click="enable"
      >
        {{ saving ? 'Salvando…' : settings.enabled ? 'Atualizar lembretes' : 'Ativar lembretes' }}
      </button>
    </template>
  </AppModal>
</template>