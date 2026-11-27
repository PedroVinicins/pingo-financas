<script setup lang="ts">
import { reactive, ref } from 'vue'
import { Landmark, PiggyBank, ShieldCheck } from 'lucide-vue-next'
import type { AutomaticReserveMode, AutomaticReserveRule, MonthlyReserveRule, NewVaultInput, VaultType } from '../types/finance'
import { localizedDecimalToStorage } from '../services/localizedNumber'
import LocalizedNumberInput from './LocalizedNumberInput.vue'
import AppModal from './AppModal.vue'
import AppSwitch from './AppSwitch.vue'

defineProps<{ availableBalance: string }>()
const emit = defineEmits<{
  close: []
  save: [
    input: NewVaultInput,
    automatic: Omit<AutomaticReserveRule, 'vaultId'>,
    monthly: Omit<MonthlyReserveRule, 'vaultId'>,
  ]
}>()
const error = ref('')
const form = reactive({
  name: 'Reserva de emergência',
  institution: '',
  type: 'piggy_bank' as VaultType,
  transferNow: true,
  initialBalance: '',
  targetAmount: '',
  annualYieldRate: '',
  color: '#F97316',
  emoji: '🐷',
  automaticEnabled: false,
  automaticMode: 'percentage' as AutomaticReserveMode,
  automaticValue: '10,00',
  monthlyEnabled: false,
  monthlyMode: 'fixed' as AutomaticReserveMode,
  monthlyValue: '50,00',
  monthlyDay: Math.min(28, new Date().getDate()),
})

const colors = [
  { value: '#F97316', label: 'Laranja' },
  { value: '#8B5CF6', label: 'Roxo' },
  { value: '#0EA5E9', label: 'Azul' },
  { value: '#10B981', label: 'Verde' },
  { value: '#F43F5E', label: 'Rosa' },
  { value: '#0F172A', label: 'Grafite' },
]

function decimal(value: string, allowZero = false) {
  let normalized: string
  try {
    normalized = localizedDecimalToStorage(value)
  } catch {
    return null
  }
  if (allowZero ? Number(normalized) < 0 : Number(normalized) <= 0) return null
  return normalized
}

function submit() {
  error.value = ''
  const initialBalance = form.transferNow ? decimal(form.initialBalance) : '0.00'
  const targetAmount = form.targetAmount.trim() ? decimal(form.targetAmount) : null
  const annualYieldRate = form.annualYieldRate.trim() ? decimal(form.annualYieldRate, true) : null
  const automaticValue = decimal(form.automaticValue)
  const monthlyValue = decimal(form.monthlyValue)
  if (!form.name.trim() || !form.institution.trim()) error.value = 'Preencha o nome e a instituição.'
  else if (initialBalance === null || targetAmount === null && form.targetAmount.trim() || annualYieldRate === null && form.annualYieldRate.trim()) error.value = 'Confira os valores informados.'
  else if (annualYieldRate && Number(annualYieldRate) > 1000) error.value = 'A rentabilidade anual deve ser menor que 1.000%.'
  else if (form.automaticEnabled && automaticValue === null) error.value = 'Confira a reserva feita ao receber uma entrada.'
  else if (form.automaticMode === 'percentage' && automaticValue && Number(automaticValue) > 100) error.value = 'A porcentagem por entrada deve ser de no máximo 100%.'
  else if (form.monthlyEnabled && monthlyValue === null) error.value = 'Confira o valor da reserva mensal.'
  else if (form.monthlyMode === 'percentage' && monthlyValue && Number(monthlyValue) > 100) error.value = 'A porcentagem mensal deve ser de no máximo 100%.'
  else if (!Number.isInteger(form.monthlyDay) || form.monthlyDay < 1 || form.monthlyDay > 28) error.value = 'Escolha um dia entre 1 e 28.'
  else emit('save', {
    name: form.name.trim(), institution: form.institution.trim(), type: form.type,
    initialBalance, targetAmount, annualYieldRate, color: form.color, emoji: form.emoji || null,
  }, {
    enabled: form.automaticEnabled, mode: form.automaticMode, value: automaticValue ?? '10.00',
  }, {
    enabled: form.monthlyEnabled, mode: form.monthlyMode, value: monthlyValue ?? '50.00',
    dayOfMonth: form.monthlyDay, lastProcessedPeriod: null,
  })
}
</script>

<template>
  <AppModal
    as="form"
    aria-labelledby="add-vault-title"
    variant="stacked"
    grabber
    footer-sticky
    root-class="z-[70]"
    panel-class="sm:max-w-xl"
    @close="emit('close')"
    @submit="submit"
  >
    <!-- Header iOS: Cancelar | Criar porquinho | Salvar -->
    <template #header>
      <button
        type="button"
        class="text-[15px] font-normal text-brand"
        @click="emit('close')"
      >
        Cancelar
      </button>
      <h2 id="add-vault-title" class="text-[17px] font-semibold text-ink">Criar porquinho</h2>
      <button
        type="submit"
        class="text-[15px] font-semibold text-brand"
      >
        Salvar
      </button>
    </template>

    <!-- Corpo rolável -->
    <div class="grid gap-5 px-4 pb-6 pt-3">
      <!-- Aviso -->
      <div class="flex gap-3 rounded-[16px] bg-vault-soft p-4 text-[13px] leading-relaxed text-ink">
        <ShieldCheck :size="18" class="mt-0.5 shrink-0 text-vault" />
        <p>O Pingo apenas organiza os valores. Ele não movimenta dinheiro no banco.</p>
      </div>

      <!-- Prévia do porquinho -->
      <section>
        <p class="mb-2 px-1 text-[11px] font-bold uppercase tracking-[0.12em] text-subtle">Prévia</p>
        <div
          class="rounded-[20px] p-5 text-white shadow-card"
          :style="{ background: `linear-gradient(135deg, ${form.color}, ${form.color}B8)` }"
        >
          <div class="flex items-center justify-between">
            <span class="text-4xl">{{ form.emoji || '🐷' }}</span>
            <PiggyBank :size="24" class="opacity-70" />
          </div>
          <p class="mt-5 text-[11px] font-bold uppercase tracking-[0.12em] text-white/70">Meu cofre</p>
          <p class="mt-1 text-2xl font-semibold">{{ form.name || 'Meu porquinho' }}</p>
          <p class="mt-1 text-[13px] text-white/70">{{ form.institution || 'Minha instituição' }}</p>
        </div>
      </section>

      <!-- Lista agrupada: dados -->
      <section>
        <div class="overflow-hidden rounded-[20px] bg-surface">
          <label class="flex items-center gap-3 border-b border-line px-4 py-3">
            <span class="w-28 shrink-0 text-[15px] text-ink">Nome</span>
            <input
              v-model="form.name"
              maxlength="50"
              placeholder="Reserva de emergência"
              class="min-w-0 flex-1 bg-transparent text-right text-[15px] text-ink placeholder:text-subtle focus:outline-none"
            />
          </label>
          <label class="flex items-center gap-3 border-b border-line px-4 py-3">
            <span class="w-28 shrink-0 text-[15px] text-ink">Instituição</span>
            <input
              v-model="form.institution"
              maxlength="60"
              placeholder="Nubank"
              class="min-w-0 flex-1 bg-transparent text-right text-[15px] text-ink placeholder:text-subtle focus:outline-none"
            />
          </label>
          <label class="flex items-center gap-3 border-b border-line px-4 py-3">
            <span class="w-28 shrink-0 text-[15px] text-ink">Tipo</span>
            <select
              v-model="form.type"
              class="min-w-0 flex-1 bg-transparent text-right text-[15px] text-ink focus:outline-none"
            >
              <option value="piggy_bank">Porquinho</option>
              <option value="box">Caixinha</option>
              <option value="savings">Poupança</option>
              <option value="investment">Investimento</option>
              <option value="cash">Dinheiro físico</option>
            </select>
          </label>
          <label class="flex items-center gap-3 border-b border-line px-4 py-3">
            <span class="w-28 shrink-0 text-[15px] text-ink">Meta</span>
            <LocalizedNumberInput
              v-model="form.targetAmount"
              placeholder="R$ 1.800,00"
              class="min-w-0 flex-1 bg-transparent text-right text-[15px] text-ink placeholder:text-subtle focus:outline-none"
            />
          </label>
          <label class="flex items-center gap-3 px-4 py-3 last:border-b-0">
            <span class="w-28 shrink-0 text-[15px] text-ink">Rentabilidade</span>
            <LocalizedNumberInput
              v-model="form.annualYieldRate"
              placeholder="10,5%"
              class="min-w-0 flex-1 bg-transparent text-right text-[15px] text-ink placeholder:text-subtle focus:outline-none"
            />
          </label>
        </div>
      </section>

      <!-- Como começar -->
      <section>
        <p class="mb-2 px-1 text-[11px] font-bold uppercase tracking-[0.12em] text-subtle">Como o porquinho deve começar?</p>
        <div class="grid grid-cols-2 gap-1 rounded-[14px] bg-muted p-1">
          <button
            type="button"
            class="min-h-11 rounded-[10px] px-3 text-[13px] font-semibold transition"
            :class="form.transferNow ? 'bg-surface text-ink shadow-sm' : 'text-subtle'"
            @click="form.transferNow = true"
          >
            Transferir agora
          </button>
          <button
            type="button"
            class="min-h-11 rounded-[10px] px-3 text-[13px] font-semibold transition"
            :class="!form.transferNow ? 'bg-surface text-ink shadow-sm' : 'text-subtle'"
            @click="form.transferNow = false"
          >
            Criar vazio
          </button>
        </div>

        <div v-if="form.transferNow" class="mt-3 overflow-hidden rounded-[20px] bg-surface">
          <div class="flex items-center gap-3 px-4 py-3">
            <span class="w-28 shrink-0 text-[15px] text-ink">Valor inicial</span>
            <LocalizedNumberInput
              v-model="form.initialBalance"
              placeholder="R$ 0,00"
              class="min-w-0 flex-1 bg-transparent text-right text-[15px] font-semibold text-ink placeholder:text-subtle focus:outline-none"
            />
          </div>
          <p class="flex items-center gap-1.5 border-t border-line px-4 py-3 text-[12px] text-subtle">
            <Landmark :size="13" /> Disponível na conta: {{ availableBalance }}
          </p>
        </div>
        <div v-else class="mt-3 flex items-center gap-2 rounded-[16px] bg-muted p-3 text-[12px] text-subtle">
          <PiggyBank :size="17" />
          <p>O porquinho será criado com R$ 0,00. Você poderá transferir depois.</p>
        </div>
      </section>

      <!-- Reserva automática -->
      <section>
        <div class="overflow-hidden rounded-[20px] bg-surface">
          <div class="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
            <div class="min-w-0">
              <p class="text-[15px] text-ink">Reserva automática</p>
              <p class="text-[12px] text-subtle">A partir da próxima entrada, o Pingo separa automaticamente uma parte.</p>
            </div>
            <AppSwitch v-model="form.automaticEnabled" label="Reserva automática" />
          </div>
          <div v-if="form.automaticEnabled" class="grid gap-3 px-4 py-3">
            <div class="grid grid-cols-2 gap-1 rounded-[14px] bg-muted p-1">
              <button
                type="button"
                class="min-h-10 rounded-[10px] px-2 text-[13px] font-semibold transition"
                :class="form.automaticMode === 'percentage' ? 'bg-surface text-ink shadow-sm' : 'text-subtle'"
                @click="form.automaticMode = 'percentage'"
              >
                %
              </button>
              <button
                type="button"
                class="min-h-10 rounded-[10px] px-2 text-[13px] font-semibold transition"
                :class="form.automaticMode === 'fixed' ? 'bg-surface text-ink shadow-sm' : 'text-subtle'"
                @click="form.automaticMode = 'fixed'"
              >
                R$
              </button>
            </div>
            <LocalizedNumberInput
              v-model="form.automaticValue"
              :placeholder="form.automaticMode === 'percentage' ? '10,00' : '50,00'"
              class="h-11 w-full rounded-[12px] border border-line bg-canvas px-3 text-right text-[15px] font-semibold text-ink focus:border-brand focus:outline-none"
            />
          </div>
        </div>
      </section>

      <!-- Reserva mensal -->
      <section>
        <div class="overflow-hidden rounded-[20px] bg-surface">
          <div class="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
            <div class="min-w-0">
              <p class="text-[15px] text-ink">Reserva mensal</p>
              <p class="text-[12px] text-subtle">Agenda a primeira reserva para o próximo dia escolhido. Ativar não transfere o valor agora.</p>
            </div>
            <AppSwitch v-model="form.monthlyEnabled" label="Reserva mensal" />
          </div>
          <div v-if="form.monthlyEnabled" class="grid gap-3 px-4 py-3">
            <div class="grid grid-cols-2 gap-1 rounded-[14px] bg-muted p-1">
              <button
                type="button"
                class="min-h-10 rounded-[10px] px-2 text-[13px] font-semibold transition"
                :class="form.monthlyMode === 'fixed' ? 'bg-surface text-ink shadow-sm' : 'text-subtle'"
                @click="form.monthlyMode = 'fixed'"
              >
                R$
              </button>
              <button
                type="button"
                class="min-h-10 rounded-[10px] px-2 text-[13px] font-semibold transition"
                :class="form.monthlyMode === 'percentage' ? 'bg-surface text-ink shadow-sm' : 'text-subtle'"
                @click="form.monthlyMode = 'percentage'"
              >
                % do saldo
              </button>
            </div>
            <div class="grid grid-cols-[1fr_100px] gap-3">
              <LocalizedNumberInput
                v-model="form.monthlyValue"
                :placeholder="form.monthlyMode === 'percentage' ? '10,00' : '50,00'"
                class="h-11 w-full rounded-[12px] border border-line bg-canvas px-3 text-right text-[15px] font-semibold text-ink focus:border-brand focus:outline-none"
              />
              <label class="grid gap-1">
                <span class="text-[11px] font-bold uppercase tracking-[0.12em] text-subtle">Dia</span>
                <input
                  v-model.number="form.monthlyDay"
                  type="number"
                  min="1"
                  max="28"
                  class="h-11 w-full rounded-[12px] border border-line bg-canvas px-3 text-center text-[15px] font-semibold text-ink focus:border-brand focus:outline-none"
                />
              </label>
            </div>
          </div>
        </div>
      </section>

      <!-- Cor -->
      <section>
        <p class="mb-2 px-1 text-[11px] font-bold uppercase tracking-[0.12em] text-subtle">Cor</p>
        <div class="flex flex-wrap gap-3">
          <button
            v-for="color in colors"
            :key="color.value"
            type="button"
            class="grid size-11 place-items-center rounded-full transition"
            :class="form.color === color.value ? 'ring-2 ring-brand ring-offset-2 ring-offset-surface' : ''"
            :aria-label="color.label"
            :aria-pressed="form.color === color.value"
            @click="form.color = color.value"
          >
            <span class="block size-9 rounded-full" :style="{ backgroundColor: color.value }" />
          </button>
        </div>
      </section>

      <!-- Emoji -->
      <section>
        <label class="flex items-center gap-3 rounded-[20px] bg-surface px-4 py-3">
          <span class="w-28 shrink-0 text-[15px] text-ink">Emoji</span>
          <input
            v-model="form.emoji"
            maxlength="4"
            class="min-w-0 flex-1 bg-transparent text-right text-xl text-ink focus:outline-none"
            aria-label="Emoji do cofre"
          />
        </label>
      </section>

      <!-- Erro -->
      <p v-if="error" class="rounded-[12px] bg-danger-soft p-3 text-[13px] font-medium text-danger" role="alert">
        {{ error }}
      </p>
    </div>

    <!-- Rodapé sticky -->
    <template #footer>
      <button
        type="submit"
        class="min-h-12 w-full rounded-[14px] bg-brand px-5 text-[15px] font-semibold text-white transition hover:bg-brand-pressed"
      >
        {{ form.transferNow ? 'Criar e transferir' : 'Criar porquinho vazio' }}
      </button>
    </template>
  </AppModal>
</template>