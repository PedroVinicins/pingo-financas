<script setup lang="ts">
import { computed } from 'vue'
import {
  BadgeDollarSign, Banknote, BriefcaseBusiness, Bus, Car, CircleDollarSign, Dumbbell, Gamepad, Gamepad2, Gift,
  GraduationCap, HandCoins, HeartPulse, House, Landmark, Laptop, PawPrint, PiggyBank, Plane,
  ReceiptText, Shirt, ShoppingBag, ShoppingCart, Smartphone, Store, Tag, TrendingUp, Utensils,
  WalletCards, Wifi,
} from 'lucide-vue-next'
import type { Category, TransactionType } from '../types/finance'

const props = withDefaults(defineProps<{
  category?: Pick<Category, 'name' | 'icon' | 'color'> | null
  kind?: TransactionType
  size?: number
}>(), { category: null, kind: 'expense', size: 18 })

const iconByName = {
  house: House,
  utensils: Utensils,
  bus: Bus,
  car: Car,
  'gamepad-2': Gamepad2,
  'heart-pulse': HeartPulse,
  'graduation-cap': GraduationCap,
  'receipt-text': ReceiptText,
  'shopping-bag': ShoppingBag,
  'shopping-cart': ShoppingCart,
  shirt: Shirt,
  'paw-print': PawPrint,
  dumbbell: Dumbbell,
  plane: Plane,
  smartphone: Smartphone,
  'badge-dollar-sign': BadgeDollarSign,
  laptop: Laptop,
  'briefcase-business': BriefcaseBusiness,
  store: Store,
  gift: Gift,
  'trending-up': TrendingUp,
  'circle-dollar-sign': CircleDollarSign,
  banknote: Banknote,
  'hand-coins': HandCoins,
  landmark: Landmark,
  'wallet-cards': WalletCards,
  'piggy-bank': PiggyBank,
  gamepad: Gamepad,
  wifi: Wifi,
  tag: Tag,
} as const

const icon = computed(() => iconByName[props.category?.icon as keyof typeof iconByName]
  ?? (props.kind === 'income' ? CircleDollarSign : Tag))
const color = computed(() => props.category?.color
  || (props.kind === 'income' ? 'var(--pingo-positive)' : 'var(--pingo-brand)'))
const strokeWidth = computed(() => (props.size >= 20 ? 2.3 : 2.1))
const boxSize = computed(() => `${props.size + 18}px`)
const boxRadius = computed(() => `${Math.round(props.size * 0.42 + 4)}px`)
</script>

<template>
  <span
    class="grid shrink-0 place-items-center"
    :style="{
      width: boxSize,
      height: boxSize,
      borderRadius: boxRadius,
      color,
      backgroundColor: `color-mix(in srgb, ${color} 14%, transparent)`,
    }"
    :title="category?.name ?? 'Sem categoria'"
    :aria-label="category?.name ?? 'Sem categoria'"
    aria-hidden="true"
  >
    <component :is="icon" :size="size" :stroke-width="strokeWidth" />
  </span>
</template>