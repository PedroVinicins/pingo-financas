<script setup lang="ts">
import { reactive, ref } from 'vue'
import { Paintbrush, PiggyBank } from 'lucide-vue-next'
import LocalizedNumberInput from './LocalizedNumberInput.vue'
import { localizedDecimalToStorage, storageDecimalToLocalized } from '../services/localizedNumber'
import type { AutomaticReserveMode, AutomaticReserveRule, MonthlyReserveRule, UpdateVaultInput, Vault } from '../types/finance'
import AppModal from './AppModal.vue'
import AppSwitch from './AppSwitch.vue'

const props = defineProps<{ vault: Vault; automaticRule: AutomaticReserveRule | null; monthlyRule: MonthlyReserveRule | null }>()
const emit = defineEmits<{ close: []; save: [vault: UpdateVaultInput, reserve: AutomaticReserveRule, monthly: MonthlyReserveRule] }>()
const error = ref('')
const form = reactive({
  name: props.vault.name,
  institution: props.vault.institution,
  targetAmount: props.vault.targetAmount ? storageDecimalToLocalized(props.vault.targetAmount) : '',
  annualYieldRate: props.vault.annualYieldRate ? storageDecimalToLocalized(props.vault.annualYieldRate) : '',
  color: props.vault.color,
  emoji: props.vault.emoji ?? '🐷',
  automaticEnabled: props.automaticRule?.enabled ?? false,
  automaticMode: (props.automaticRule?.mode ?? 'percentage') as AutomaticReserveMode,
  automaticValue: props.automaticRule ? storageDecimalToLocalized(props.automaticRule.value) : '10,00',
  monthlyEnabled: props.monthlyRule?.enabled ?? false,
  monthlyMode: (props.monthlyRule?.mode ?? 'fixed') as AutomaticReserveMode,
  monthlyValue: props.monthlyRule ? storageDecimalToLocalized(props.monthlyRule.value) : '50,00',
  monthlyDay: props.monthlyRule?.dayOfMonth ?? 5,
})
const colors = [
  { value: '#F97316', label: 'Laranja' },
  { value: '#F43F5E', label: 'Rosa' },
  { value: '#8B5CF6', label: 'Roxo' },
  { value: '#0EA5E9', label: 'Azul' },
  { value: '#10B981', label: 'Verde' },
  { value: '#EAB308', label: 'Amarelo' },
  { value: '#0F172A', label: 'Grafite' },
]

function optionalDecimal(value: string) {
  return value.trim() ? localizedDecimalToStorage(value) : null
}
function submit() {
  error.value = ''
  try {
    const targetAmount = optionalDecimal(form.targetAmount)
    const annualYieldRate = optionalDecimal(form.annualYieldRate)
    const automaticValue = localizedDecimalToStorage(form.automaticValue)
    const monthlyValue = localizedDecimalToStorage(form.monthlyValue)
    if (!form.name.trim() || !form.institution.trim()) throw new Error('Preencha nome e instituição.')
    if (form.automaticEnabled && Number(automaticValue) <= 0) throw new Error('Informe o valor da reserva automática.')
    if (form.automaticMode === 'percentage' && Number(automaticValue) > 100) throw new Error('A porcentagem máxima é 100%.')
    if (form.monthlyEnabled && Number(monthlyValue) <= 0) throw new Error('Informe o valor da reserva mensal.')
    if (form.monthlyMode === 'percentage' && Number(monthlyValue) > 100) throw new Error('A porcentagem mensal máxima é 100%.')
    if (!Number.isInteger(form.monthlyDay) || form.monthlyDay < 1 || form.monthlyDay > 28) throw new Error('Escolha um dia entre 1 e 28.')
    emit('save', {
      id: props.vault.id,
      name: form.name.trim(),
      institution: form.institution.trim(),
      targetAmount,
      annualYieldRate,
      color: form.color,
      emoji: form.emoji.trim() || null,
    }, {
      vaultId: props.vault.id,
      enabled: form.automaticEnabled,
      mode: form.automaticMode,
      value: automaticValue,
    }, {
      vaultId: props.vault.id,
      enabled: form.monthlyEnabled,
      mode: form.monthlyMode,
      value: monthlyValue,
      dayOfMonth: form.monthlyDay,
      lastProcessedPeriod: props.monthlyRule?.lastProcessedPeriod ?? null,
    })
  } catch (cause) { error.value = cause instanceof Error ? cause.message : 'Confira os dados.' }
}
</script>

<template>
  <AppModal
    as="form"
    aria-labelledby="vault-customize-title"
    variant="stacked"
    grabber
    footer-sticky
    root-class="z-[80]"
    panel-class="sm:max-w-lg"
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
      <h2 id="vault-customize-title" class="text-[17px] font-semibold text-ink">Personalizar</h2>
      <button
        type="submit"
        class="text-[15px] font-semibold text-brand"
      >
        Salvar
      </button>
    </template>

    <!-- Corpo -->
    <div class="grid gap-5 px-4 pb-6 pt-3">
      <!-- Eyebrow -->
      <div class="flex items-center gap-2 px-1">
        <Paintbrush :size="15" class="text-vault" />
        <span class="text-[11px] font-bold uppercase tracking-[0.12em] text-vault">Do seu jeito</span>
      </div>

      <!-- Prévia do cofre -->
      <section>
        <div
          class="rounded-[20px] p-5 text-white shadow-card"
          :style="{ background: `linear-gradient(135deg, ${form.color}, ${form.color}B8)` }"
        >
          <div class="flex items-center justify-between">
            <span class="text-4xl">{{ form.emoji || '🐷' }}</span>
            <PiggyBank :size="22" class="opacity-70" />
          </div>
          <p class="mt-5 text-[11px] font-bold uppercase tracking-[0.12em] text-white/70">Meu cofre</p>
          <p class="mt-1 text-[22px] font-semibold">{{ form.name || 'Meu porquinho' }}</p>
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
              class="min-w-0 flex-1 bg-transparent text-right text-[15px] text-ink focus:outline-none"
            />
          </label>
          <label class="flex items-center gap-3 border-b border-line px-4 py-3">
            <span class="w-28 shrink-0 text-[15px] text-ink">Instituição</span>
            <input
              v-model="form.institution"
              maxlength="60"
              class="min-w-0 flex-1 bg-transparent text-right text-[15px] text-ink focus:outline-none"
            />
          </label>
          <label class="flex items-center gap-3 border-b border-line px-4 py-3">
            <span class="w-28 shrink-0 text-[15px] text-ink">Meta</span>
            <LocalizedNumberInput
              v-model="form.targetAmount"
              placeholder="Opcional"
              class="min-w-0 flex-1 bg-transparent text-right text-[15px] text-ink placeholder:text-subtle focus:outline-none"
            />
          </label>
          <label class="flex items-center gap-3 px-4 py-3 last:border-b-0">
            <span class="w-28 shrink-0 text-[15px] text-ink">Rentabilidade</span>
            <LocalizedNumberInput
              v-model="form.annualYieldRate"
              placeholder="% a.a."
              class="min-w-0 flex-1 bg-transparent text-right text-[15px] text-ink placeholder:text-subtle focus:outline-none"
            />
          </label>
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

      <!-- Reserva automática -->
      <section>
        <div class="overflow-hidden rounded-[20px] bg-surface">
          <div class="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
            <div class="min-w-0">
              <p class="text-[15px] text-ink">Reserva automática</p>
              <p class="text-[12px] text-subtle">Sempre que dinheiro entrar, o Pingo separa uma parte neste porquinho.</p>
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
              <p class="text-[12px] text-subtle">No dia escolhido, separa um valor ou porcentagem do saldo disponível.</p>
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
        Salvar personalização
      </button>
    </template>
  </AppModal>
</template>