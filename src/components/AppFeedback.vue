<script setup lang="ts">
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-vue-next'
import { useFinanceStore } from '../stores/financeStore'

const store = useFinanceStore()
</script>

<template>
  <Teleport to="body">
    <Transition
      enter-active-class="transition duration-200 ease-out"
      enter-from-class="translate-y-3 opacity-0 sm:translate-y-0 sm:translate-x-3"
      leave-active-class="transition duration-150 ease-in"
      leave-to-class="translate-y-3 opacity-0 sm:translate-y-0 sm:translate-x-3"
    >
      <aside
        v-if="store.feedback"
        :key="store.feedback.id"
        class="fixed inset-x-4 bottom-[calc(6.5rem+env(safe-area-inset-bottom))] z-[220] mx-auto flex max-w-md items-start gap-3 overflow-hidden rounded-[22px] border border-white/25 bg-surface/85 p-4 shadow-float backdrop-blur-xl sm:inset-x-auto sm:bottom-auto sm:right-6 sm:top-24 sm:mx-0 sm:w-[min(26rem,calc(100vw-3rem))]"
        :class="{
          'border-positive/30 bg-positive-soft': store.feedback.tone === 'success',
          'border-danger/30 bg-danger-soft': store.feedback.tone === 'error',
          'border-brand/30 bg-brand-soft': store.feedback.tone === 'info',
        }"
        role="status"
        aria-live="polite"
      >
        <span
          class="grid size-10 shrink-0 place-items-center rounded-[14px] text-white"
          :class="{
            'bg-positive': store.feedback.tone === 'success',
            'bg-danger': store.feedback.tone === 'error',
            'bg-brand': store.feedback.tone === 'info',
          }"
        >
          <CheckCircle2 v-if="store.feedback.tone === 'success'" :size="20" />
          <AlertTriangle v-else-if="store.feedback.tone === 'error'" :size="20" />
          <Info v-else :size="20" />
        </span>

        <span class="min-w-0 flex-1">
          <strong class="block text-[15px] font-semibold text-ink">
            {{
              store.feedback.title
                ?? (store.feedback.tone === 'success'
                  ? 'Concluído'
                  : store.feedback.tone === 'error'
                    ? 'Não foi possível concluir'
                    : 'Pingo avisa')
            }}
          </strong>
          <p class="mt-0.5 text-[13px] leading-relaxed text-ink/70">
            {{ store.feedback.message }}
          </p>
        </span>

        <button
          class="grid size-8 shrink-0 place-items-center rounded-[10px] text-subtle transition hover:bg-surface/60"
          aria-label="Fechar aviso"
          @click="store.clearFeedback"
        >
          <X :size="16" />
        </button>
      </aside>
    </Transition>
  </Teleport>
</template>
