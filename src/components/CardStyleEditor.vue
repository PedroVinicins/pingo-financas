<script setup lang="ts">
import { computed, reactive } from 'vue'
import { Image, Palette } from 'lucide-vue-next'
import DebitCardVisual from './DebitCardVisual.vue'
import AppModal from './AppModal.vue'
import type { CardBackground, CardPattern, DebitCard, UpdateDebitCardStyleInput } from '../types/finance'

const props = defineProps<{ card: DebitCard }>()
const emit = defineEmits<{ close: []; save: [input: UpdateDebitCardStyleInput] }>()

const palettes = [
  ['Noite', '#020617', '#334155'], ['Açaí', '#581C87', '#BE185D'], ['Amazônia', '#064E3B', '#10B981'],
  ['Oceano', '#0C4A6E', '#2563EB'], ['Manga', '#EA580C', '#F59E0B'], ['Neon', '#312E81', '#06B6D4'],
]
const patterns: { id: CardPattern; label: string }[] = [
  { id: 'soft', label: 'Suave' }, { id: 'waves', label: 'Ondas' }, { id: 'dots', label: 'Pontos' }, { id: 'grid', label: 'Grade' }, { id: 'aurora', label: 'Aurora' },
]
const backgrounds: { id: CardBackground; label: string }[] = [
  { id: 'none', label: 'Sem foto' }, { id: 'amazonia', label: 'Amazônia' },
  { id: 'praia', label: 'Praia' }, { id: 'cidade', label: 'Cidade' },
  { id: 'montanhas', label: 'Montanhas' },
]
const emojis = ['', '💸', '🍊', '🎮', '🚀', '🌴', '🧠', '💜', '⚡', '🐸']
const form = reactive({ colorFrom: props.card.colorFrom, colorTo: props.card.colorTo, pattern: props.card.pattern, backgroundImage: props.card.backgroundImage, emoji: props.card.emoji ?? '' })
const preview = computed<DebitCard>(() => ({ ...props.card, ...form, emoji: form.emoji || null }))

function usePalette(from: string, to: string) { form.colorFrom = from; form.colorTo = to }
function submit() { emit('save', { id: props.card.id, colorFrom: form.colorFrom, colorTo: form.colorTo, pattern: form.pattern, backgroundImage: form.backgroundImage, emoji: form.emoji || null }) }
</script>

<template>
  <AppModal
    as="form"
    aria-labelledby="card-style-title"
    variant="stacked"
    grabber
    footer-sticky
    root-class="z-[75]"
    panel-class="sm:max-w-xl"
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
      <h2 id="card-style-title" class="text-[17px] font-semibold text-ink">Personalizar</h2>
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
      <header class="flex items-center gap-2 px-1">
        <span class="grid size-9 place-items-center rounded-[12px] bg-brand-soft text-brand">
          <Palette :size="18" />
        </span>
        <p class="text-[11px] font-bold uppercase tracking-[0.12em] text-brand">Personalização</p>
      </header>

      <!-- Prévia -->
      <section class="mx-auto w-full max-w-[360px]">
        <DebitCardVisual :card="preview" />
      </section>

      <!-- Cores -->
      <section>
        <p class="mb-2 px-1 text-[11px] font-bold uppercase tracking-[0.12em] text-subtle">Cores</p>
        <div class="grid grid-cols-3 gap-2">
          <button
            v-for="palette in palettes"
            :key="palette[0]"
            type="button"
            class="overflow-hidden rounded-[16px] border bg-surface p-2 text-left transition"
            :class="
              form.colorFrom === palette[1] && form.colorTo === palette[2]
                ? 'border-brand ring-2 ring-brand/20'
                : 'border-line hover:border-subtle'
            "
            @click="usePalette(palette[1], palette[2])"
          >
            <span
              class="mb-2 block h-10 rounded-[10px]"
              :style="{ background: `linear-gradient(135deg, ${palette[1]}, ${palette[2]})` }"
            />
            <span class="px-1 text-[12px] font-semibold text-ink">{{ palette[0] }}</span>
          </button>
        </div>
      </section>

      <!-- Padrão -->
      <section>
        <p class="mb-2 px-1 text-[11px] font-bold uppercase tracking-[0.12em] text-subtle">Padrão</p>
        <div class="flex flex-wrap gap-2">
          <button
            v-for="pattern in patterns"
            :key="pattern.id"
            type="button"
            class="min-h-10 rounded-[10px] border px-3 text-[13px] font-semibold transition"
            :class="
              form.pattern === pattern.id
                ? 'border-brand bg-brand text-white'
                : 'border-line bg-surface text-ink hover:border-subtle'
            "
            @click="form.pattern = pattern.id"
          >
            {{ pattern.label }}
          </button>
        </div>
      </section>

      <!-- Fundo -->
      <section>
        <p class="mb-2 flex items-center gap-2 px-1 text-[11px] font-bold uppercase tracking-[0.12em] text-subtle">
          <Image :size="14" /> Fundo
        </p>
        <div class="grid grid-cols-5 gap-2">
          <button
            v-for="background in backgrounds"
            :key="background.id"
            type="button"
            class="overflow-hidden rounded-[14px] border text-[10px] font-semibold transition"
            :class="
              form.backgroundImage === background.id
                ? 'border-brand ring-2 ring-brand/20'
                : 'border-line'
            "
            @click="form.backgroundImage = background.id"
          >
            <span
              class="block h-10 bg-muted bg-cover bg-center"
              :style="background.id === 'none' ? {} : { backgroundImage: `url(/card-backgrounds/${background.id}.svg)` }"
            />
            <span class="block px-1 py-1.5 text-center text-ink">{{ background.label }}</span>
          </button>
        </div>
      </section>

      <!-- Emoji -->
      <section>
        <p class="mb-2 px-1 text-[11px] font-bold uppercase tracking-[0.12em] text-subtle">Emoji</p>
        <div class="grid grid-cols-5 gap-2">
          <button
            v-for="emoji in emojis"
            :key="emoji || 'none'"
            type="button"
            class="grid h-12 place-items-center rounded-[14px] border text-xl transition"
            :class="
              form.emoji === emoji
                ? 'border-brand bg-brand-soft'
                : 'border-line bg-surface hover:border-subtle'
            "
            :aria-label="emoji ? `Emoji ${emoji}` : 'Sem emoji'"
            :aria-pressed="form.emoji === emoji"
            @click="form.emoji = emoji"
          >
            {{ emoji || '—' }}
          </button>
        </div>
      </section>
    </div>

    <!-- Rodapé sticky -->
    <template #footer>
      <button
        type="submit"
        class="min-h-12 w-full rounded-[14px] bg-brand px-5 text-[15px] font-semibold text-white transition hover:bg-brand-pressed"
      >
        Salvar aparência
      </button>
    </template>
  </AppModal>
</template>