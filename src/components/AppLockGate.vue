<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { Delete, Fingerprint, LockKeyhole, ShieldCheck } from 'lucide-vue-next'
import { validateAppLockPin } from '../services/appLock'

const props = defineProps<{
  biometricAvailable: boolean
  biometricLabel: string
  busy?: boolean
  error?: string
  retryAfterSeconds?: number
}>()
const emit = defineEmits<{ submit: [pin: string]; biometric: [] }>()

const pin = ref('')
const canSubmit = computed(() => validateAppLockPin(pin.value) && !props.busy && !props.retryAfterSeconds)
const keypadDisabled = computed(() => Boolean(props.busy) || Boolean(props.retryAfterSeconds))

/** Envia automaticamente quando o PIN atinge 4 dígitos válidos. */
function tryAutoSubmit() {
  if (canSubmit.value) submit()
}

function press(digit: string) {
  if (keypadDisabled.value) return
  if (pin.value.length >= 6) return
  pin.value += digit
  tryAutoSubmit()
}

function backspace() {
  if (keypadDisabled.value) return
  pin.value = pin.value.slice(0, -1)
}

function submit() {
  if (!canSubmit.value) return
  emit('submit', pin.value)
}

watch(() => props.error, (error) => {
  if (!error) return
  pin.value = ''
})
watch(() => props.retryAfterSeconds, (seconds) => {
  if (seconds) pin.value = ''
})
onMounted(() => {
  // Foco para leitores de tela / teclado físico continuarem funcionando.
  document.getElementById('app-lock-root')?.focus()
})
</script>

<template>
  <main
    id="app-lock-root"
    tabindex="-1"
    class="fixed inset-0 z-[200] grid min-h-dvh place-items-center overflow-y-auto bg-hero px-5 py-[calc(2rem+env(safe-area-inset-top))] text-white outline-none"
    aria-labelledby="app-lock-title"
  >
    <section class="w-full max-w-sm text-center">
      <!-- Ícone do app -->
      <img
        src="/pingo-icon.svg"
        alt=""
        class="mx-auto size-20 rounded-[1.7rem] shadow-2xl"
      />

      <!-- Círculo com cadeado -->
      <span class="mx-auto mt-7 grid size-12 place-items-center rounded-[14px] bg-white/10 text-violet-300">
        <LockKeyhole :size="23" />
      </span>

      <h1 id="app-lock-title" class="mt-4 text-[28px] font-semibold tracking-tight">Pingo bloqueado</h1>
      <p class="mx-auto mt-2 max-w-xs text-[14px] leading-relaxed text-white/60">
        Autentique-se para ver seus saldos, lançamentos e porquinhos.
      </p>

      <!-- Indicadores de dígitos -->
      <div
        class="mt-8 flex items-center justify-center gap-3"
        role="status"
        :aria-label="`${pin.length} de 4 dígitos inseridos`"
      >
        <span
          v-for="i in 4"
          :key="i"
          class="grid size-3.5 place-items-center rounded-full border transition"
          :class="pin.length >= i ? 'border-white bg-white' : 'border-white/30 bg-transparent'"
        />
      </div>

      <!-- Mensagens -->
      <div class="mt-4 min-h-10">
        <p
          v-if="retryAfterSeconds"
          class="rounded-[12px] bg-warning/20 p-3 text-[13px] font-semibold text-warning"
          role="alert"
        >
          Muitas tentativas. Tente novamente em {{ retryAfterSeconds }} s.
        </p>
        <p
          v-else-if="error"
          class="rounded-[12px] bg-danger/20 p-3 text-[13px] font-semibold text-danger"
          role="alert"
        >
          {{ error }}
        </p>
      </div>

      <!-- Teclado numérico 3×4 -->
      <div class="mt-6 grid grid-cols-3 gap-3" role="group" aria-label="Teclado numérico">
        <button
          v-for="digit in ['1','2','3','4','5','6','7','8','9']"
          :key="digit"
          type="button"
          class="grid h-16 place-items-center rounded-full bg-white/10 text-[22px] font-semibold text-white transition active:bg-white/20 disabled:opacity-40"
          :disabled="keypadDisabled"
          @click="press(digit)"
        >
          {{ digit }}
        </button>
        <!-- Célula vazia -->
        <span aria-hidden="true"></span>
        <button
          type="button"
          class="grid h-16 place-items-center rounded-full bg-white/10 text-[22px] font-semibold text-white transition active:bg-white/20 disabled:opacity-40"
          :disabled="keypadDisabled"
          @click="press('0')"
        >
          0
        </button>
        <button
          type="button"
          class="grid h-16 place-items-center rounded-full bg-transparent text-white transition active:bg-white/10 disabled:opacity-40"
          :disabled="keypadDisabled || !pin.length"
          aria-label="Apagar último dígito"
          @click="backspace"
        >
          <Delete :size="24" />
        </button>
      </div>

      <!-- Desbloquear (caso o usuário digite 5 ou 6 dígitos) -->
      <button
        v-if="pin.length >= 4"
        type="button"
        :disabled="!canSubmit"
        class="mt-4 min-h-12 w-full rounded-[14px] bg-brand px-5 text-[15px] font-semibold text-white transition hover:bg-brand-pressed disabled:cursor-not-allowed disabled:opacity-40"
        @click="submit"
      >
        {{ busy ? 'Verificando…' : 'Desbloquear com PIN' }}
      </button>

      <!-- Biometria -->
      <button
        v-if="biometricAvailable"
        type="button"
        :disabled="busy"
        class="mt-3 inline-flex min-h-12 items-center justify-center gap-2 rounded-[14px] px-5 text-[15px] font-semibold text-violet-300 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
        @click="emit('biometric')"
      >
        <Fingerprint :size="20" /> Usar {{ biometricLabel }}
      </button>

      <p class="mt-7 flex items-center justify-center gap-1.5 text-[12px] text-white/40">
        <ShieldCheck :size="14" /> Proteção local deste dispositivo
      </p>
    </section>
  </main>
</template>