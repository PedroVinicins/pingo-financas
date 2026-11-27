<script setup lang="ts">
import { CreditCard, FileUp } from 'lucide-vue-next'
import AppModal from './AppModal.vue'
const emit = defineEmits<{ close: []; card: []; live: [] }>()
</script>

<template>
  <AppModal
    aria-labelledby="wallet-entry-title"
    grabber
    root-class="z-[85]"
    panel-class="sm:max-w-md"
    @close="emit('close')"
  >
    <!-- Corpo -->
    <div class="grid gap-5 px-4 pb-6 pt-3">
      <!-- Cabeçalho -->
      <header class="px-1">
        <p class="text-[11px] font-bold uppercase tracking-[0.12em] text-brand">Novo na carteira</p>
        <h2 id="wallet-entry-title" class="mt-1 text-[22px] font-semibold tracking-tight text-ink">
          O que deseja adicionar?
        </h2>
      </header>

      <!-- Lista de ações -->
      <section>
        <div class="overflow-hidden rounded-[20px] bg-surface">
          <!-- Cartão de débito -->
          <button
            type="button"
            class="flex w-full items-center gap-3 border-b border-line px-4 py-4 text-left transition hover:bg-muted/60"
            @click="emit('card')"
          >
            <span class="grid size-11 shrink-0 place-items-center rounded-[14px] bg-brand-soft text-brand">
              <CreditCard :size="20" />
            </span>
            <span class="min-w-0 flex-1">
              <strong class="block text-[15px] font-semibold text-ink">Cartão de débito</strong>
              <span class="mt-0.5 block text-[13px] leading-snug text-subtle">
                Apelido, banco, últimos quatro dígitos, limite e aparência.
              </span>
            </span>
            <span class="text-subtle" aria-hidden="true">›</span>
          </button>

          <!-- Ingresso, documento ou QR -->
          <button
            type="button"
            class="flex w-full items-center gap-3 px-4 py-4 text-left transition hover:bg-muted/60"
            @click="emit('live')"
          >
            <span class="grid size-11 shrink-0 place-items-center rounded-[14px] bg-brand-soft text-brand">
              <FileUp :size="20" />
            </span>
            <span class="min-w-0 flex-1">
              <strong class="block text-[15px] font-semibold text-ink">Ingresso, documento ou QR</strong>
              <span class="mt-0.5 block text-[13px] leading-snug text-subtle">
                Um cartão ao vivo com imagem ou PDF disponível offline.
              </span>
            </span>
            <span class="text-subtle" aria-hidden="true">›</span>
          </button>
        </div>
      </section>

      <!-- Cancelar -->
      <button
        type="button"
        class="min-h-12 w-full rounded-[14px] bg-surface text-[15px] font-semibold text-brand transition hover:bg-muted/60"
        @click="emit('close')"
      >
        Cancelar
      </button>
    </div>
  </AppModal>
</template>