<script setup lang="ts">
import { computed } from 'vue'
import { RotateCcw, Search, SlidersHorizontal } from 'lucide-vue-next'
import { useFinanceStore } from '../stores/financeStore'
import type { TransactionFilters, TransactionType } from '../types/finance'

const store = useFinanceStore()
const months = Array.from({ length: 12 }, (_, index) => ({
  value: index + 1,
  label: new Intl.DateTimeFormat('pt-BR', { month: 'long' })
    .format(new Date(2026, index, 1)).replace(/^./, (letter) => letter.toUpperCase()),
}))
const years = computed(() => [...new Set(store.transactions.map((item) => Number(item.date.slice(0, 4))))]
  .filter(Number.isFinite)
  .sort((a, b) => b - a))
const availableCategories = computed(() => store.categories.filter((category) =>
  !store.filters.kind || category.kind === store.filters.kind))

function update(patch: Partial<TransactionFilters>) {
  const next = { ...store.filters, ...patch }
  for (const key of Object.keys(next) as (keyof TransactionFilters)[]) {
    if (next[key] === '' || next[key] === undefined) delete next[key]
  }
  if (patch.kind && store.filters.categoryId) {
    const category = store.categories.find((item) => item.id === store.filters.categoryId)
    if (category?.kind !== patch.kind) delete next.categoryId
  }
  store.setFilters(next)
}

function numberValue(value: string) { return value ? Number(value) : undefined }
</script>

<template>
  <section class="rounded-[16px] bg-canvas p-3">
    <!-- Título -->
    <div class="flex items-center gap-2 px-1 text-[11px] font-bold uppercase tracking-[0.12em] text-subtle">
      <SlidersHorizontal :size="13" /> Buscar e filtrar
    </div>

    <!-- Grid de filtros -->
    <div class="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-[1.5fr_.65fr_.65fr_.9fr_auto]">
      <!-- Busca -->
      <label class="relative block">
        <span class="sr-only">Buscar transação</span>
        <Search
          class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-subtle"
          :size="15"
          aria-hidden="true"
        />
        <input
          :value="store.filters.query ?? ''"
          type="search"
          placeholder="Descrição, categoria ou cartão"
          class="h-11 w-full rounded-[10px] border border-line bg-surface pl-9 pr-3 text-[14px] text-ink placeholder:text-subtle focus:border-brand focus:outline-none"
          @input="update({ query: ($event.target as HTMLInputElement).value })"
        />
      </label>

      <!-- Tipo -->
      <label>
        <span class="sr-only">Tipo</span>
        <select
          :value="store.filters.kind ?? ''"
          class="h-11 w-full rounded-[10px] border border-line bg-surface px-3 text-[14px] font-semibold text-ink focus:border-brand focus:outline-none"
          @change="update({ kind: (($event.target as HTMLSelectElement).value || undefined) as TransactionType | undefined })"
        >
          <option value="">Entradas e despesas</option>
          <option value="expense">Só despesas</option>
          <option value="income">Só entradas</option>
        </select>
      </label>

      <!-- Mês -->
      <label>
        <span class="sr-only">Mês</span>
        <select
          :value="store.filters.month ?? ''"
          class="h-11 w-full rounded-[10px] border border-line bg-surface px-3 text-[14px] font-semibold text-ink focus:border-brand focus:outline-none"
          @change="update({ month: numberValue(($event.target as HTMLSelectElement).value) })"
        >
          <option value="">Todos os meses</option>
          <option v-for="month in months" :key="month.value" :value="month.value">{{ month.label }}</option>
        </select>
      </label>

      <!-- Categoria -->
      <label>
        <span class="sr-only">Categoria</span>
        <select
          :value="store.filters.categoryId ?? ''"
          class="h-11 w-full rounded-[10px] border border-line bg-surface px-3 text-[14px] font-semibold text-ink focus:border-brand focus:outline-none"
          @change="update({ categoryId: ($event.target as HTMLSelectElement).value || undefined })"
        >
          <option value="">Todas as categorias</option>
          <option v-for="category in availableCategories" :key="category.id" :value="category.id">{{ category.name }}</option>
        </select>
      </label>

      <!-- Limpar -->
      <button
        v-if="store.hasActiveFilters"
        type="button"
        class="inline-flex h-11 items-center justify-center gap-2 rounded-[10px] border border-line bg-surface px-3 text-[13px] font-semibold text-subtle transition hover:border-danger/30 hover:text-danger"
        @click="store.setFilters({})"
      >
        <RotateCcw :size="14" /> Limpar
      </button>
    </div>

    <!-- Chips de ano -->
    <div v-if="years.length > 1" class="mt-2 flex flex-wrap gap-1.5">
      <button
        type="button"
        class="rounded-full px-3 py-1 text-[12px] font-semibold transition"
        :class="
          store.filters.year === undefined
            ? 'bg-ink text-white'
            : 'bg-surface text-subtle hover:bg-muted'
        "
        @click="update({ year: undefined })"
      >
        Todos os anos
      </button>
      <button
        v-for="year in years"
        :key="year"
        type="button"
        class="rounded-full px-3 py-1 text-[12px] font-semibold transition"
        :class="
          store.filters.year === year
            ? 'bg-ink text-white'
            : 'bg-surface text-subtle hover:bg-muted'
        "
        @click="update({ year })"
      >
        {{ year }}
      </button>
    </div>
  </section>
</template>