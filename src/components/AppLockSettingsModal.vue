<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { Fingerprint, KeyRound, LockKeyhole, ShieldCheck, Trash2 } from 'lucide-vue-next'
import AppSwitch from './AppSwitch.vue'
import AppModal from './AppModal.vue'
import {
  announceAppLockChange, changeAppLockPin, configureAppLock, disableAppLock,
  authenticateAppLockBiometric, biometricErrorMessage, getAppLockConfig, getBiometricAvailability,
  setAppLockBiometric, validateAppLockPin,
  type AppLockConfig,
} from '../services/appLock'

const emit = defineEmits<{ close: []; changed: [config: AppLockConfig] }>()
const config = ref<AppLockConfig>({ enabled: false, biometricEnabled: false })
const biometricAvailable = ref(false)
const biometricLabel = ref('Biometria')
const biometricReason = ref('Conferindo a segurança do aparelho…')
const biometricDraft = ref(false)
const pin = ref('')
const confirmation = ref('')
const currentPin = ref('')
const newPin = ref('')
const newPinConfirmation = ref('')
const changingPin = ref(false)
const busy = ref(false)
const loading = ref(true)
const error = ref('')

const canEnable = computed(() => validateAppLockPin(pin.value) && pin.value === confirmation.value && !busy.value)
const hasChanges = computed(() => changingPin.value || biometricDraft.value !== config.value.biometricEnabled)
const canSave = computed(() => hasChanges.value && validateAppLockPin(currentPin.value)
  && (!changingPin.value || (validateAppLockPin(newPin.value) && newPin.value === newPinConfirmation.value))
  && !busy.value)

function onlyDigits(value: string) { return value.replace(/\D/g, '').slice(0, 6) }
function publish(next: AppLockConfig) {
  config.value = next
  biometricDraft.value = next.biometricEnabled
  announceAppLockChange(next)
  emit('changed', next)
}
async function confirmSystemBiometric() {
  try { await authenticateAppLockBiometric() }
  catch (cause) { throw new Error(biometricErrorMessage(cause, biometricLabel.value), { cause }) }
}

async function enable() {
  error.value = ''
  if (!canEnable.value) { error.value = 'Use de 4 a 6 números e repita o mesmo PIN.'; return }
  busy.value = true
  try {
    const enableBiometric = biometricAvailable.value && biometricDraft.value
    if (enableBiometric) await confirmSystemBiometric()
    publish(await configureAppLock(pin.value, enableBiometric)); pin.value = ''; confirmation.value = ''
  }
  catch (cause) { error.value = cause instanceof Error ? cause.message : String(cause) }
  finally { busy.value = false }
}

async function save() {
  error.value = ''
  if (!canSave.value) { error.value = 'Confirme o PIN atual e confira o novo PIN.'; return }
  busy.value = true
  try {
    let credential = currentPin.value
    let next = config.value
    if (changingPin.value) {
      next = await changeAppLockPin(currentPin.value, newPin.value)
      credential = newPin.value
    }
    if (biometricDraft.value !== next.biometricEnabled) {
      if (biometricDraft.value) await confirmSystemBiometric()
      next = await setAppLockBiometric(credential, biometricDraft.value)
    }
    publish(next)
    currentPin.value = ''; newPin.value = ''; newPinConfirmation.value = ''; changingPin.value = false
  } catch (cause) { error.value = cause instanceof Error ? cause.message : String(cause) }
  finally { busy.value = false }
}

async function disable() {
  error.value = ''
  if (!validateAppLockPin(currentPin.value)) { error.value = 'Informe seu PIN atual para desativar.'; return }
  busy.value = true
  try { publish(await disableAppLock(currentPin.value)); currentPin.value = '' }
  catch (cause) { error.value = cause instanceof Error ? cause.message : String(cause) }
  finally { busy.value = false }
}

onMounted(async () => {
  try {
    const [stored, biometric] = await Promise.all([getAppLockConfig(), getBiometricAvailability()])
    config.value = stored
    biometricAvailable.value = biometric.available
    biometricLabel.value = biometric.label
    biometricReason.value = biometric.reason
    biometricDraft.value = stored.biometricEnabled
  } catch (cause) { error.value = cause instanceof Error ? cause.message : String(cause) }
  finally { loading.value = false }
})
</script>

<template>
  <AppModal
    aria-labelledby="app-lock-settings-title"
    variant="stacked"
    grabber
    footer-sticky
    root-class="z-[130]"
    panel-class="sm:max-w-md"
    :closeable="!busy"
    @close="emit('close')"
  >
    <!-- Header iOS -->
    <template #header>
      <button
        type="button"
        :disabled="busy"
        class="text-[15px] font-normal text-brand disabled:opacity-40"
        @click="emit('close')"
      >
        Cancelar
      </button>
      <h2 id="app-lock-settings-title" class="text-[17px] font-semibold text-ink">Bloqueio</h2>
      <span class="w-14" aria-hidden="true"></span>
    </template>

    <!-- Carregando -->
    <div v-if="loading" class="grid min-h-48 place-items-center text-[13px] text-subtle">
      Conferindo a proteção…
    </div>

    <!-- Estado: desativado → ativar -->
    <div v-else-if="!config.enabled" class="grid gap-5 px-4 pb-6 pt-3">
      <!-- Cabeçalho -->
      <header class="flex items-start gap-3 px-1">
        <span class="grid size-11 shrink-0 place-items-center rounded-[14px] bg-brand-soft text-brand">
          <LockKeyhole :size="20" />
        </span>
        <div class="min-w-0 flex-1">
          <p class="text-[11px] font-bold uppercase tracking-[0.12em] text-brand">Privacidade local</p>
          <h3 class="mt-1 text-[17px] font-semibold text-ink">Bloqueio do aplicativo</h3>
        </div>
      </header>

      <p class="px-1 text-[13px] leading-relaxed text-subtle">
        Crie um PIN numérico. Ele será exigido ao abrir o Pingo e depois de 30 segundos em segundo plano.
      </p>

      <!-- PIN + confirmação -->
      <section>
        <div class="overflow-hidden rounded-[20px] bg-surface">
          <label class="flex items-center gap-3 border-b border-line px-4 py-3">
            <span class="w-28 shrink-0 text-[15px] text-ink">Novo PIN</span>
            <input
              :value="pin"
              type="password"
              inputmode="numeric"
              pattern="[0-9]*"
              maxlength="6"
              autocomplete="new-password"
              placeholder="4 a 6 dígitos"
              class="min-w-0 flex-1 bg-transparent text-right text-[15px] tracking-[0.3em] text-ink placeholder:tracking-normal placeholder:text-subtle focus:outline-none"
              @input="pin = onlyDigits(($event.target as HTMLInputElement).value)"
            />
          </label>
          <label class="flex items-center gap-3 px-4 py-3 last:border-b-0">
            <span class="w-28 shrink-0 text-[15px] text-ink">Repetir PIN</span>
            <input
              :value="confirmation"
              type="password"
              inputmode="numeric"
              pattern="[0-9]*"
              maxlength="6"
              autocomplete="new-password"
              class="min-w-0 flex-1 bg-transparent text-right text-[15px] tracking-[0.3em] text-ink focus:outline-none"
              @input="confirmation = onlyDigits(($event.target as HTMLInputElement).value)"
            />
          </label>
        </div>
      </section>

      <!-- Biometria -->
      <section>
        <div class="flex items-center gap-3 rounded-[20px] bg-surface px-4 py-3">
          <Fingerprint :size="20" class="shrink-0 text-brand" />
          <div class="min-w-0 flex-1">
            <p class="text-[15px] font-semibold text-ink">Usar {{ biometricLabel }}</p>
            <p class="mt-0.5 text-[12px] leading-snug text-subtle">
              {{ biometricAvailable
                ? 'Será confirmada agora pelo Android. O PIN continuará disponível.'
                : biometricReason }}
            </p>
          </div>
          <AppSwitch
            v-if="biometricAvailable"
            v-model="biometricDraft"
            :label="`Usar ${biometricLabel}`"
          />
        </div>
      </section>

      <!-- Erro -->
      <p
        v-if="error"
        class="rounded-[12px] bg-danger-soft p-3 text-[13px] font-medium text-danger"
        role="alert"
      >
        {{ error }}
      </p>

      <p class="px-1 text-center text-[12px] text-subtle">
        O PIN não pode ser recuperado. Sem ele, será necessário limpar os dados locais do aplicativo.
      </p>
    </div>

    <!-- Estado: ativado → gerenciar -->
    <div v-else class="grid gap-5 px-4 pb-6 pt-3">
      <!-- Proteção ativa -->
      <div class="flex items-start gap-3 rounded-[16px] bg-brand-soft p-4">
        <ShieldCheck :size="18" class="mt-0.5 shrink-0 text-brand" />
        <div>
          <p class="text-[15px] font-semibold text-brand">Proteção ativa</p>
          <p class="mt-0.5 text-[12px] leading-relaxed text-subtle">
            Seu conteúdo é coberto ao sair do app e bloqueado após 30 segundos.
          </p>
        </div>
      </div>

      <!-- PIN atual -->
      <section>
        <div class="overflow-hidden rounded-[20px] bg-surface">
          <label class="flex items-center gap-3 px-4 py-3">
            <span class="w-28 shrink-0 text-[15px] text-ink">PIN atual</span>
            <input
              :value="currentPin"
              type="password"
              inputmode="numeric"
              pattern="[0-9]*"
              maxlength="6"
              autocomplete="current-password"
              class="min-w-0 flex-1 bg-transparent text-right text-[15px] tracking-[0.3em] text-ink focus:outline-none"
              @input="currentPin = onlyDigits(($event.target as HTMLInputElement).value)"
            />
          </label>
        </div>
      </section>

      <!-- Biometria -->
      <section>
        <div class="flex items-center gap-3 rounded-[20px] bg-surface px-4 py-3">
          <Fingerprint :size="20" class="shrink-0 text-brand" />
          <div class="min-w-0 flex-1">
            <p class="text-[15px] font-semibold text-ink">{{ biometricLabel }}</p>
            <p class="mt-0.5 text-[12px] leading-snug text-subtle">
              {{ biometricAvailable
                ? 'Ao ativar, o Android pedirá uma confirmação biométrica real.'
                : biometricReason }}
            </p>
          </div>
          <AppSwitch
            v-model="biometricDraft"
            :label="`Usar ${biometricLabel}`"
            :disabled="!biometricAvailable && !config.biometricEnabled"
          />
        </div>
      </section>

      <!-- Alterar PIN -->
      <section>
        <div class="overflow-hidden rounded-[20px] bg-surface">
          <button
            type="button"
            class="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-muted/60"
            @click="changingPin = !changingPin"
          >
            <KeyRound :size="18" class="shrink-0 text-brand" />
            <span class="min-w-0 flex-1 text-[15px] text-ink">
              {{ changingPin ? 'Manter PIN atual' : 'Alterar PIN' }}
            </span>
            <span class="text-subtle" aria-hidden="true">›</span>
          </button>
          <template v-if="changingPin">
            <label class="flex items-center gap-3 border-t border-line px-4 py-3">
              <span class="w-28 shrink-0 text-[15px] text-ink">Novo PIN</span>
              <input
                :value="newPin"
                type="password"
                inputmode="numeric"
                maxlength="6"
                autocomplete="new-password"
                class="min-w-0 flex-1 bg-transparent text-right text-[15px] tracking-[0.3em] text-ink focus:outline-none"
                @input="newPin = onlyDigits(($event.target as HTMLInputElement).value)"
              />
            </label>
            <label class="flex items-center gap-3 border-t border-line px-4 py-3 last:border-b-0">
              <span class="w-28 shrink-0 text-[15px] text-ink">Repetir novo PIN</span>
              <input
                :value="newPinConfirmation"
                type="password"
                inputmode="numeric"
                maxlength="6"
                autocomplete="new-password"
                class="min-w-0 flex-1 bg-transparent text-right text-[15px] tracking-[0.3em] text-ink focus:outline-none"
                @input="newPinConfirmation = onlyDigits(($event.target as HTMLInputElement).value)"
              />
            </label>
          </template>
        </div>
      </section>

      <!-- Desativar -->
      <section>
        <button
          type="button"
          :disabled="busy || !validateAppLockPin(currentPin)"
          class="flex w-full items-center justify-center gap-2 rounded-[16px] bg-surface px-4 py-3 text-[15px] font-semibold text-danger transition hover:bg-danger-soft disabled:opacity-40"
          @click="disable"
        >
          <Trash2 :size="17" /> Desativar bloqueio
        </button>
      </section>

      <!-- Erro -->
      <p
        v-if="error"
        class="rounded-[12px] bg-danger-soft p-3 text-[13px] font-medium text-danger"
        role="alert"
      >
        {{ error }}
      </p>
    </div>

    <!-- Rodapé sticky -->
    <template #footer>
      <button
        v-if="!config.enabled"
        type="button"
        :disabled="!canEnable"
        class="min-h-12 w-full rounded-[14px] bg-brand px-5 text-[15px] font-semibold text-white transition hover:bg-brand-pressed disabled:cursor-not-allowed disabled:opacity-40"
        @click="enable"
      >
        {{ busy ? 'Ativando…' : 'Ativar bloqueio' }}
      </button>
      <button
        v-else
        type="button"
        :disabled="!canSave"
        class="min-h-12 w-full rounded-[14px] bg-brand px-5 text-[15px] font-semibold text-white transition hover:bg-brand-pressed disabled:cursor-not-allowed disabled:opacity-40"
        @click="save"
      >
        {{ busy ? 'Salvando…' : 'Salvar proteção' }}
      </button>
    </template>
  </AppModal>
</template>
