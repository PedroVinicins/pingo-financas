<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import type { CardBackground, CardNetwork, CardPattern, NewDebitCardInput } from '../types/finance'
import { localizedDecimalToStorage } from '../services/localizedNumber'
import LocalizedNumberInput from './LocalizedNumberInput.vue'
import AppModal from './AppModal.vue'
import AppSwitch from './AppSwitch.vue'

const props = withDefaults(defineProps<{
  existingCardsCount: number
  busy?: boolean
  saveError?: string
  elevated?: boolean
}>(), { busy: false, saveError: '', elevated: false })
const emit = defineEmits<{
  close: []
  save: [input: NewDebitCardInput]
}>()

const error = ref('')

const palettes = [
  { name: 'Grafite', from: '#0F172A', to: '#334155' },
  { name: 'Laranja', from: '#F97316', to: '#C2410C' },
  { name: 'Esmeralda', from: '#059669', to: '#065F46' },
  { name: 'Azul', from: '#2563EB', to: '#1E3A8A' },
  { name: 'Violeta', from: '#7C3AED', to: '#4C1D95' },
  { name: 'Rosa Neon', from: '#E11D48', to: '#881337' },
]

const backgrounds: { id: CardBackground; label: string }[] = [
  { id: 'none', label: 'Sem foto' },
  { id: 'amazonia', label: 'Amazônia' },
  { id: 'praia', label: 'Praia' },
  { id: 'cidade', label: 'Cidade' },
  { id: 'montanhas', label: 'Montanhas' },
]

const networks: { id: CardNetwork; label: string }[] = [
  { id: 'mastercard', label: 'Mastercard' },
  { id: 'visa', label: 'Visa' },
  { id: 'elo', label: 'Elo' },
]

const form = reactive({
  name: '',
  issuer: '',
  holderName: '',
  lastFour: '',
  network: 'mastercard' as CardNetwork,
  palette: 0,
  monthlySpendingLimit: '',
  pattern: 'soft' as CardPattern,
  backgroundImage: 'none' as CardBackground,
  emoji: '',
  isDefault: props.existingCardsCount === 0,
})

const selectedPalette = computed(() => palettes[form.palette])

function submit() {
  if (props.busy) return
  error.value = ''
  const lastFour = form.lastFour.replace(/\D/g, '')

  if (!form.name.trim()) {
    error.value = 'Informe um apelido para o cartão.'
    return
  }
  if (!form.issuer.trim()) {
    error.value = 'Informe o banco ou emissor do cartão.'
    return
  }
  if (!form.holderName.trim()) {
    error.value = 'Informe o nome do titular.'
    return
  }
  if (!/^\d{4}$/.test(lastFour)) {
    error.value = 'Informe exatamente os 4 últimos dígitos do cartão.'
    return
  }

  let limit = ''
  if (form.monthlySpendingLimit.trim()) {
    try {
      limit = localizedDecimalToStorage(form.monthlySpendingLimit)
    } catch {
      error.value = 'Valor de limite inválido.'
      return
    }
    if (Number(limit) <= 0) {
      error.value = 'O limite de controle deve ser maior que zero.'
      return
    }
  }

  emit('save', {
    name: form.name.trim(),
    issuer: form.issuer.trim(),
    holderName: form.holderName.trim(),
    lastFour,
    network: form.network,
    colorFrom: selectedPalette.value.from,
    colorTo: selectedPalette.value.to,
    pattern: form.pattern,
    backgroundImage: form.backgroundImage,
    emoji: form.emoji || null,
    isDefault: form.isDefault,
    monthlySpendingLimit: limit || null,
  })
}
</script>

<template>
  <AppModal
    as="form"
    aria-labelledby="add-card-title"
    variant="stacked"
    grabber
    footer-sticky
    :root-class="elevated ? 'z-[120]' : 'z-50'"
    panel-class="sm:max-w-xl"
    :closeable="!busy"
    @close="emit('close')"
    @submit="submit"
  >
    <!-- Header iOS: Cancelar | Novo cartão | Salvar -->
    <template #header>
      <button
        type="button"
        :disabled="busy"
        class="text-[15px] font-normal text-brand disabled:opacity-40"
        @click="emit('close')"
      >
        Cancelar
      </button>
      <h2 id="add-card-title" class="text-[17px] font-semibold text-ink">Novo cartão</h2>
      <button
        type="submit"
        :disabled="busy"
        class="text-[15px] font-semibold text-brand disabled:opacity-40"
      >
        Salvar
      </button>
    </template>

    <!-- Corpo rolável -->
    <div class="grid gap-6 px-4 pb-6 pt-2">
      <!-- Prévia pequena -->
      <section>
        <p class="mb-2 px-1 text-[11px] font-bold uppercase tracking-[0.12em] text-subtle">Prévia</p>
        <div
          class="relative flex h-40 w-full flex-col justify-between overflow-hidden rounded-[20px] p-4 text-white shadow-card"
          :style="{
            background: form.backgroundImage === 'none'
              ? `linear-gradient(135deg, ${selectedPalette.from}, ${selectedPalette.to})`
              : `url(/card-backgrounds/${form.backgroundImage}.svg) center/cover`,
          }"
        >
          <div class="flex items-start justify-between">
            <div class="min-w-0">
              <p class="truncate text-[11px] font-medium opacity-80">{{ form.issuer || 'BANCO' }}</p>
              <p class="truncate text-base font-semibold tracking-wide">{{ form.name || 'Apelido do cartão' }}</p>
            </div>
            <div class="flex items-center gap-2">
              <span v-if="form.emoji" class="text-xl">{{ form.emoji }}</span>
              <span class="rounded-md bg-white/20 px-2 py-0.5 text-[10px] font-bold uppercase backdrop-blur-md">
                {{ form.network }}
              </span>
            </div>
          </div>
          <p class="font-mono text-base tracking-[0.2em] opacity-90">••••  {{ form.lastFour || '0000' }}</p>
          <div class="flex items-end justify-between">
            <p class="font-mono text-[11px] uppercase tracking-wider opacity-80">
              {{ form.holderName || 'SEU NOME' }}
            </p>
            <span
              v-if="form.isDefault"
              class="rounded-full bg-white/25 px-2 py-0.5 text-[10px] font-bold backdrop-blur-sm"
            >
              Padrão
            </span>
          </div>
        </div>
      </section>

      <!-- Lista agrupada: dados do cartão -->
      <section>
        <div class="overflow-hidden rounded-[20px] bg-surface">
          <label class="flex items-center gap-3 border-b border-line px-4 py-3">
            <span class="w-32 shrink-0 text-[15px] text-ink">Apelido</span>
            <input
              v-model="form.name"
              maxlength="40"
              placeholder="Nubank"
              class="min-w-0 flex-1 bg-transparent text-right text-[15px] text-ink placeholder:text-subtle focus:outline-none"
            />
          </label>
          <label class="flex items-center gap-3 border-b border-line px-4 py-3">
            <span class="w-32 shrink-0 text-[15px] text-ink">Banco ou emissor</span>
            <input
              v-model="form.issuer"
              maxlength="60"
              placeholder="Nu Pagamentos"
              class="min-w-0 flex-1 bg-transparent text-right text-[15px] text-ink placeholder:text-subtle focus:outline-none"
            />
          </label>
          <label class="flex items-center gap-3 border-b border-line px-4 py-3">
            <span class="w-32 shrink-0 text-[15px] text-ink">Nome do titular</span>
            <input
              v-model="form.holderName"
              maxlength="80"
              placeholder="Senhor Vinicius"
              class="min-w-0 flex-1 bg-transparent text-right text-[15px] uppercase text-ink placeholder:text-subtle focus:outline-none"
            />
          </label>
          <label class="flex items-center gap-3 border-b border-line px-4 py-3">
            <span class="w-32 shrink-0 text-[15px] text-ink">Últimos 4 dígitos</span>
            <input
              v-model="form.lastFour"
              inputmode="numeric"
              maxlength="4"
              placeholder="4821"
              class="min-w-0 flex-1 bg-transparent text-right font-mono text-[15px] tracking-[0.2em] text-ink placeholder:text-subtle focus:outline-none"
            />
          </label>
          <div class="flex items-center gap-3 border-b border-line px-4 py-3">
            <span class="w-32 shrink-0 text-[15px] text-ink">Limite de controle</span>
            <LocalizedNumberInput
              v-model="form.monthlySpendingLimit"
              placeholder="R$ 1.000,00"
              class="min-w-0 flex-1 bg-transparent text-right text-[15px] text-ink placeholder:text-subtle focus:outline-none"
            />
          </div>
          <label class="flex items-center justify-between gap-3 px-4 py-3">
            <span class="text-[15px] text-ink">Usar como padrão</span>
            <AppSwitch v-model="form.isDefault" label="Usar como padrão" />
          </label>
        </div>
      </section>

      <!-- Bandeira: seletor segmentado -->
      <section>
        <p class="mb-2 px-1 text-[11px] font-bold uppercase tracking-[0.12em] text-subtle">Bandeira</p>
        <div class="grid grid-cols-3 gap-1 rounded-[14px] bg-muted p-1">
          <button
            v-for="network in networks"
            :key="network.id"
            type="button"
            class="min-h-11 rounded-[10px] px-2 text-[13px] font-semibold transition"
            :class="form.network === network.id ? 'bg-surface text-ink shadow-sm' : 'text-subtle'"
            @click="form.network = network.id"
          >
            {{ network.label }}
          </button>
        </div>
      </section>

      <!-- Cores -->
      <section>
        <p class="mb-2 px-1 text-[11px] font-bold uppercase tracking-[0.12em] text-subtle">Cor do cartão</p>
        <div class="flex flex-wrap gap-3">
          <button
            v-for="(palette, index) in palettes"
            :key="palette.name"
            type="button"
            class="grid size-11 place-items-center rounded-full transition"
            :class="form.palette === index ? 'ring-2 ring-brand ring-offset-2 ring-offset-surface' : ''"
            :aria-label="palette.name"
            :aria-pressed="form.palette === index"
            @click="form.palette = index"
          >
            <span
              class="block size-9 rounded-full"
              :style="{ background: `linear-gradient(135deg, ${palette.from}, ${palette.to})` }"
            />
          </button>
        </div>
      </section>

      <!-- Fundo -->
      <section>
        <p class="mb-2 px-1 text-[11px] font-bold uppercase tracking-[0.12em] text-subtle">Fundo</p>
        <div class="grid grid-cols-5 gap-2">
          <button
            v-for="background in backgrounds"
            :key="background.id"
            type="button"
            class="overflow-hidden rounded-[14px] border text-[10px] font-semibold transition"
            :class="form.backgroundImage === background.id ? 'border-brand ring-2 ring-brand/20' : 'border-line'"
            @click="form.backgroundImage = background.id"
          >
            <span
              class="block h-10 bg-muted bg-cover bg-center"
              :style="background.id === 'none' ? {} : { backgroundImage: `url(/card-backgrounds/${background.id}.svg)` }"
            />
            <span class="block px-1 py-1.5 text-center">{{ background.label }}</span>
          </button>
        </div>
      </section>

      <!-- Textura e sticker -->
      <section class="grid grid-cols-2 gap-3">
        <label class="grid gap-1.5">
          <span class="px-1 text-[11px] font-bold uppercase tracking-[0.12em] text-subtle">Textura</span>
          <select
            v-model="form.pattern"
            class="h-11 rounded-[12px] border border-line bg-surface px-3 text-[15px] text-ink focus:border-brand focus:outline-none"
          >
            <option value="soft">Suave</option>
            <option value="waves">Ondas</option>
            <option value="dots">Pontos</option>
            <option value="grid">Grade</option>
            <option value="aurora">Aurora</option>
          </select>
        </label>
        <label class="grid gap-1.5">
          <span class="px-1 text-[11px] font-bold uppercase tracking-[0.12em] text-subtle">Emoji</span>
          <select
            v-model="form.emoji"
            class="h-11 rounded-[12px] border border-line bg-surface px-3 text-[15px] text-ink focus:border-brand focus:outline-none"
          >
            <option value="">Sem emoji</option>
            <option>💸</option>
            <option>🍊</option>
            <option>🎮</option>
            <option>🚀</option>
            <option>🌴</option>
            <option>🧠</option>
            <option>⚡</option>
            <option>💎</option>
            <option>👑</option>
            <option>🔥</option>
          </select>
        </label>
      </section>

      <!-- Erro -->
      <p
        v-if="error || saveError"
        class="rounded-[12px] bg-danger-soft p-3 text-[13px] font-medium text-danger"
        role="alert"
      >
        {{ error || saveError }}
      </p>
    </div>

    <!-- Rodapé sticky -->
    <template #footer>
      <button
        type="submit"
        :disabled="busy"
        class="min-h-12 w-full rounded-[14px] bg-brand px-5 text-[15px] font-semibold text-white transition hover:bg-brand-pressed disabled:cursor-wait disabled:opacity-50"
      >
        {{ busy ? 'Salvando…' : 'Adicionar cartão' }}
      </button>
    </template>
  </AppModal>
</template>
