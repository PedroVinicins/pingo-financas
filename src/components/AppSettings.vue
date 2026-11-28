<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import {
  BatteryCharging, Bell, Database, Download, Eye, FileDown, FileUp, Gauge, HardDrive, LockKeyhole,
  Move3d, RefreshCw, RotateCcw, ShieldCheck, Smartphone, Upload, X,
} from 'lucide-vue-next'
import AppSwitch from './AppSwitch.vue'
import AppLockSettingsModal from './AppLockSettingsModal.vue'
import LocalizedNumberInput from './LocalizedNumberInput.vue'
import ConfirmDialog from './ConfirmDialog.vue'
import FactoryResetDialog from './FactoryResetDialog.vue'
import ProfileCard from './ProfileCard.vue'
import SettingsGroup from './SettingsGroup.vue'
import SettingsRow from './SettingsRow.vue'
import BankStatementImport from './BankStatementImport.vue'
import AppModal from './AppModal.vue'
import { useFinanceStore } from '../stores/financeStore'
import { exportBackup, exportTransactionsCsv, parseBackupFile, type PingoBackup } from '../services/backup'
import { isTauriRuntime } from '../services/financeRepository'
import { DASHBOARD_WIDGETS } from '../services/dashboardLayout'
import { analyzeAccount } from '../services/accountAnalysis'
import { requestMotionPermission } from '../services/deviceExperience'
import { localizedDecimalToStorage, storageDecimalToLocalized } from '../services/localizedNumber'
import { currencySymbol, privateCurrencyCents, SUPPORTED_CURRENCIES } from '../services/currency'
import {
  disableAnalysisNotifications, disableMoneyReminders, enableAnalysisNotifications,
  enableMoneyReminders, loadReminderSettings, sendAnalysisNotificationTest, type ReminderFrequencyDays,
} from '../services/notifications'
import type { BankStatementImportInput, CurrencyCode, DashboardWidgetId, FeedbackDurationMs, PingoPreferences, ShakeSensitivity, ThemeMode } from '../types/finance'
import { APP_LOCK_CHANGED_EVENT, getAppLockConfig, type AppLockConfig } from '../services/appLock'

const props = withDefaults(defineProps<{ embedded?: boolean }>(), { embedded: false })
const emit = defineEmits<{ close: [] }>()
const store = useFinanceStore()
const exporting = ref(false)
const exportingCsv = ref(false)
const backupInput = ref<HTMLInputElement | null>(null)
const pendingBackup = ref<PingoBackup | null>(null)
const restoringBackup = ref(false)
const confirmingReset = ref(false)
const resetting = ref(false)
const sensorBusy = ref(false)
const reminderBusy = ref(false)
const analysisNotificationBusy = ref(false)
const editingProfile = ref(false)
const showAppLock = ref(false)
const showStatementImport = ref(false)
const importingStatement = ref(false)
const appLockConfig = ref<AppLockConfig>({ enabled: false, biometricEnabled: false })
const profileDraft = ref(store.preferences.displayName)
const budgetDraft = ref(store.preferences.monthlyBudget ? storageDecimalToLocalized(store.preferences.monthlyBudget) : '')
const budgetError = ref('')
const reminderSettings = ref(loadReminderSettings())
const reminderFrequency = ref<ReminderFrequencyDays>(reminderSettings.value.frequencyDays)

const displayName = computed(() => store.preferences.displayName || 'Você')
const currentAnalysis = computed(() => {
  const now = new Date()
  return analyzeAccount({
    transactions: store.transactions,
    categories: store.categories,
    year: now.getFullYear(),
    month: now.getMonth() + 1,
    formatMoney: (value) => privateCurrencyCents(value, store.preferences.currency, store.balanceHidden),
  })
})

function updateBoolean(key: keyof PingoPreferences, value: boolean) { store.updatePreferences({ [key]: value }) }
function setTheme(themeMode: ThemeMode) { store.updatePreferences({ themeMode }) }
function setCurrency(currency: CurrencyCode) {
  store.updatePreferences({ currency })
  store.showFeedback(`Moeda padrão alterada para ${currency}.`, 'success')
}
function saveProfile() {
  const name = profileDraft.value.trim().slice(0, 60)
  store.updatePreferences({ displayName: name })
  editingProfile.value = false
  store.showFeedback('Perfil atualizado.', 'success')
}
function saveBudget() {
  budgetError.value = ''
  if (!budgetDraft.value.trim()) { store.updatePreferences({ monthlyBudget: null }); return }
  try {
    const value = localizedDecimalToStorage(budgetDraft.value)
    if (Number(value) <= 0) throw new Error()
    store.updatePreferences({ monthlyBudget: value })
  } catch { budgetError.value = 'Informe um limite maior que zero.' }
}
async function toggleShake(enabled: boolean) {
  if (!enabled) { store.updatePreferences({ shakeToExpenseEnabled: false }); return }
  sensorBusy.value = true
  try { await requestMotionPermission(); store.updatePreferences({ shakeToExpenseEnabled: true }); store.showFeedback('Agitar para gasto foi ativado.', 'success') }
  catch (cause) { store.updatePreferences({ shakeToExpenseEnabled: false }); store.reportError(cause, 'Não foi possível ativar o sensor.') }
  finally { sensorBusy.value = false }
}
async function toggleExpenseReminder(enabled: boolean) {
  reminderBusy.value = true
  try {
    if (enabled) reminderSettings.value = await enableMoneyReminders(reminderFrequency.value)
    else reminderSettings.value = await disableMoneyReminders()
    store.updatePreferences({ expenseReminderNotifications: enabled })
  } catch (cause) { store.reportError(cause, 'Não foi possível alterar os lembretes.') }
  finally { reminderBusy.value = false }
}
async function updateReminderFrequency() {
  if (!store.preferences.expenseReminderNotifications) return
  reminderSettings.value = await enableMoneyReminders(reminderFrequency.value)
}
async function toggleAnalysisNotifications(enabled: boolean) {
  analysisNotificationBusy.value = true
  try {
    if (enabled) await enableAnalysisNotifications(currentAnalysis.value, store.preferences.currency, store.balanceHidden)
    else await disableAnalysisNotifications()
    store.updatePreferences({ weeklySummaryNotifications: enabled })
    store.showFeedback(enabled ? 'Atualizações da análise ativadas.' : 'Atualizações da análise desativadas.', 'success')
  } catch (cause) {
    store.updatePreferences({ weeklySummaryNotifications: false })
    store.reportError(cause, 'Não foi possível alterar as notificações da análise.')
  } finally { analysisNotificationBusy.value = false }
}
async function testAnalysisNotification() {
  try { await sendAnalysisNotificationTest(currentAnalysis.value, store.preferences.currency, store.balanceHidden) }
  catch (cause) { store.reportError(cause, 'Não foi possível enviar a análise por notificação.') }
}
function toggleWidget(id: DashboardWidgetId, visible: boolean) {
  const layout = { widgets: store.dashboardLayout.widgets.map((item) => ({ ...item })) }
  const widget = layout.widgets.find((item) => item.id === id)
  if (widget) widget.visible = visible
  void store.saveDashboard(layout).catch((cause) => store.reportError(cause, 'Não foi possível salvar a tela inicial.'))
}
async function resetHome() {
  try { await store.resetDashboard() }
  catch (cause) { store.reportError(cause, 'Não foi possível restaurar a tela inicial.') }
}
function backupData() {
  return {
    transactions: [...store.transactions], categories: [...store.categories], debitCards: [...store.debitCards],
    vaults: [...store.vaults], vaultMovements: [...store.vaultMovements], automaticReserveRules: [...store.automaticReserveRules],
    monthlyReserveRules: [...store.monthlyReserveRules], digitalWalletItems: [...store.digitalWalletItems],
    dashboardLayout: { widgets: store.dashboardLayout.widgets.map((item) => ({ ...item })) }, recurringRules: [...store.recurringRules],
    accountSettings: { ...store.accountSettings }, preferences: { ...store.preferences },
  }
}
async function downloadBackup() {
  exporting.value = true
  try { await exportBackup(backupData()); store.showFeedback('Seu arquivo JSON foi preparado para salvar ou compartilhar neste dispositivo.', 'success', undefined, 'Backup pronto') }
  catch (cause) { store.reportError(cause, 'Não foi possível gerar o backup.') }
  finally { exporting.value = false }
}
async function downloadCsv() {
  exportingCsv.value = true
  try { await exportTransactionsCsv(store.transactions, store.categories, store.debitCards); store.showFeedback('A planilha de transações foi preparada para salvar ou compartilhar.', 'success', undefined, 'CSV exportado') }
  catch (cause) { store.reportError(cause, 'Não foi possível exportar o CSV.') }
  finally { exportingCsv.value = false }
}
async function importStatement(input: BankStatementImportInput) {
  importingStatement.value = true
  try {
    const count = await store.importBankStatement(input)
    if (count === 0) throw new Error('Nenhum lançamento novo foi importado. Revise a seleção e tente novamente.')
    showStatementImport.value = false
    const balanceResult = input.preserveCurrentBalance
      ? ' Seu saldo atual foi mantido.'
      : input.closingBalance !== null ? ' Seu saldo atual foi atualizado.' : ''
    store.showFeedback(
      `${count} lançamento${count === 1 ? '' : 's'} importado${count === 1 ? '' : 's'}.${balanceResult}`,
      'success', undefined, 'Extrato importado',
    )
  } catch (cause) { store.reportError(cause, 'Não foi possível importar o extrato.') }
  finally { importingStatement.value = false }
}
async function chooseBackup(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  try { pendingBackup.value = await parseBackupFile(file) }
  catch (cause) { store.reportError(cause, 'Não foi possível ler o backup.') }
}
async function confirmRestoreBackup() {
  if (!pendingBackup.value) return
  restoringBackup.value = true
  try {
    await store.restoreBackup(pendingBackup.value.data)
    pendingBackup.value = null
    store.showFeedback('Seus dados foram substituídos pelo conteúdo do backup e já estão atualizados.', 'success', undefined, 'Backup restaurado')
  }
  catch (cause) {
    store.reportError(cause, 'Não foi possível restaurar o backup.')
  } finally { restoringBackup.value = false }
}
async function factoryReset() {
  resetting.value = true
  try { await store.factoryReset() }
  catch (cause) { resetting.value = false; store.reportError(cause, 'Não foi possível apagar os dados.') }
}

function appLockChanged(event: Event) {
  appLockConfig.value = (event as CustomEvent<AppLockConfig>).detail
}
onMounted(async () => {
  window.addEventListener(APP_LOCK_CHANGED_EVENT, appLockChanged)
  try { appLockConfig.value = await getAppLockConfig() } catch { /* O modal exibirá o erro detalhado. */ }
})
onBeforeUnmount(() => window.removeEventListener(APP_LOCK_CHANGED_EVENT, appLockChanged))
</script>

<template>
  <div
    :class="props.embedded
      ? 'mx-auto min-h-dvh max-w-[1440px] px-4 pb-8 pt-[calc(1.25rem+env(safe-area-inset-top))] sm:px-7 lg:px-10 lg:py-9'
      : 'fixed inset-0 z-[80] overflow-y-auto bg-canvas px-4 py-6'"
    @click.self="!props.embedded && emit('close')"
  >
    <main :class="props.embedded ? '' : 'mx-auto max-w-4xl'">
      <!-- Cabeçalho -->
      <header class="flex items-start justify-between gap-4 px-1">
        <div class="min-w-0">
          <p class="text-[13px] font-semibold text-brand">Pingo do seu jeito</p>
          <h1 class="mt-1 text-[clamp(2rem,7vw,2.75rem)] font-semibold tracking-[-0.04em] text-ink">Ajustes</h1>
          <p class="mt-1 text-[13px] text-subtle">Perfil, aparência, notificações, atalhos e segurança.</p>
        </div>
        <button
          v-if="!props.embedded"
          class="grid size-11 shrink-0 place-items-center rounded-full bg-muted text-ink"
          aria-label="Fechar ajustes"
          @click="emit('close')"
        >
          <X :size="19" />
        </button>
      </header>

      <div class="mt-7 grid items-start gap-7 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div class="grid gap-6">
          <!-- Perfil mobile (a sidebar só aparece em xl) -->
          <div class="xl:hidden">
            <ProfileCard :name="displayName" @edit="profileDraft = store.preferences.displayName; editingProfile = true" />
          </div>

          <!-- Orçamento -->
          <SettingsGroup title="Orçamento">
            <SettingsRow
              label="Limite mensal"
              :description="budgetError || 'Usado no progresso do saldo principal.'"
            >
              <template #control>
                <div class="flex min-w-0 items-center gap-2" @click.stop>
                  <span class="shrink-0 text-[15px] text-subtle">{{ currencySymbol(store.preferences.currency) }}</span>
                  <LocalizedNumberInput
                    v-model="budgetDraft"
                    class="h-10 min-w-0 w-28 max-w-full rounded-[10px] border border-line bg-canvas px-3 text-right text-[15px] font-semibold text-ink focus:border-brand focus:outline-none"
                    placeholder="0,00"
                    aria-label="Limite mensal"
                    @blur="saveBudget"
                    @keyup.enter="($event.target as HTMLInputElement).blur()"
                  />
                </div>
              </template>
            </SettingsRow>
          </SettingsGroup>

          <!-- Aparência -->
          <SettingsGroup title="Aparência">
            <SettingsRow label="Tema" description="A opção Sistema acompanha o aparelho.">
              <template #control>
                <div class="flex rounded-[10px] bg-muted p-1" @click.stop>
                  <button
                    v-for="option in ([['light','Claro'],['dark','Escuro'],['system','Sistema']] as const)"
                    :key="option[0]"
                    class="min-h-9 rounded-[8px] px-2.5 text-[12px] font-semibold transition"
                    :class="store.preferences.themeMode === option[0] ? 'bg-surface text-ink shadow-sm' : 'text-subtle'"
                    @click="setTheme(option[0])"
                  >
                    {{ option[1] }}
                  </button>
                </div>
              </template>
            </SettingsRow>
            <SettingsRow label="Privacidade do saldo" description="Oculta valores sem alterar o espaço do layout.">
              <template #control>
                <AppSwitch
                  :model-value="store.balanceHidden"
                  label="Ocultar valores financeiros"
                  @update:model-value="store.toggleBalanceVisibility"
                />
              </template>
            </SettingsRow>
          </SettingsGroup>

          <!-- Moeda -->
          <SettingsGroup title="Moeda">
            <SettingsRow label="Moeda padrão" description="Define como todos os valores são exibidos no Pingo.">
              <template #control>
                <select
                  :value="store.preferences.currency"
                  class="h-10 max-w-40 cursor-pointer rounded-[10px] border border-line bg-canvas px-2 text-[14px] font-semibold text-ink focus:border-brand focus:outline-none"
                  aria-label="Moeda padrão"
                  @click.stop
                  @change="setCurrency(($event.target as HTMLSelectElement).value as CurrencyCode)"
                >
                  <option v-for="currency in SUPPORTED_CURRENCIES" :key="currency.code" :value="currency.code">
                    {{ currency.code }} · {{ currency.symbol }}
                  </option>
                </select>
              </template>
            </SettingsRow>
          </SettingsGroup>

          <!-- Alertas / Notificações -->
          <SettingsGroup title="Alertas">
            <SettingsRow label="Contas próximas do vencimento">
              <template #control>
                <AppSwitch
                  :model-value="store.preferences.billsDueNotifications"
                  label="Avisar contas próximas do vencimento"
                  @update:model-value="updateBoolean('billsDueNotifications', $event)"
                />
              </template>
            </SettingsRow>
            <SettingsRow label="Alertas de análise" description="Avisa problemas novos e envia um resumo semanal quando estiver tudo equilibrado.">
              <template #control>
                <AppSwitch
                  :model-value="store.preferences.weeklySummaryNotifications"
                  label="Receber atualizações da análise"
                  :disabled="analysisNotificationBusy"
                  @update:model-value="toggleAnalysisNotifications"
                />
              </template>
            </SettingsRow>
            <SettingsRow label="Lembretes" :description="reminderSettings.enabled ? 'Ativo neste dispositivo.' : 'Desativado.'">
              <template #control>
                <AppSwitch
                  :model-value="store.preferences.expenseReminderNotifications"
                  label="Lembrete para registrar gastos"
                  :disabled="reminderBusy"
                  @update:model-value="toggleExpenseReminder"
                />
              </template>
            </SettingsRow>
            <SettingsRow label="Frequência do lembrete">
              <template #control>
                <select
                  v-model="reminderFrequency"
                  class="h-10 rounded-[10px] border border-line bg-canvas px-2 text-[14px] font-semibold text-ink focus:border-brand focus:outline-none"
                  @click.stop
                  @change="updateReminderFrequency"
                >
                  <option :value="1">Diário</option>
                  <option :value="3">A cada 3 dias</option>
                  <option :value="7">Semanal</option>
                </select>
              </template>
            </SettingsRow>
            <SettingsRow label="Testar análise agora" description="Usa os valores e problemas encontrados neste mês." clickable @activate="testAnalysisNotification">
              <template #icon><Bell :size="18" class="text-brand" /></template>
            </SettingsRow>
          </SettingsGroup>

          <!-- Central do Pingo -->
          <SettingsGroup title="Central do Pingo">
            <SettingsRow label="Agitar para novo gasto" description="Disponível na tela Início.">
              <template #icon><Move3d :size="18" class="text-brand" /></template>
              <template #control>
                <AppSwitch
                  :model-value="store.preferences.shakeToExpenseEnabled"
                  label="Agitar para novo gasto"
                  :disabled="sensorBusy"
                  @update:model-value="toggleShake"
                />
              </template>
            </SettingsRow>
            <SettingsRow label="Sensibilidade">
              <template #control>
                <select
                  :value="store.preferences.shakeSensitivity"
                  class="h-10 rounded-[10px] border border-line bg-canvas px-2 text-[14px] font-semibold text-ink focus:border-brand focus:outline-none"
                  @click.stop
                  @change="store.updatePreferences({ shakeSensitivity: ($event.target as HTMLSelectElement).value as ShakeSensitivity })"
                >
                  <option value="low">Baixa</option>
                  <option value="medium">Média</option>
                  <option value="high">Alta</option>
                </select>
              </template>
            </SettingsRow>
            <SettingsRow label="Saudação pelo horário">
              <template #control>
                <AppSwitch
                  :model-value="store.preferences.greetingEnabled"
                  label="Saudação pelo horário"
                  @update:model-value="updateBoolean('greetingEnabled', $event)"
                />
              </template>
            </SettingsRow>
            <SettingsRow label="Radar de gastos diários">
              <template #icon><Gauge :size="18" class="text-brand" /></template>
              <template #control>
                <AppSwitch
                  :model-value="store.preferences.dailySpendingAlertsEnabled"
                  label="Radar de gastos diários"
                  @update:model-value="updateBoolean('dailySpendingAlertsEnabled', $event)"
                />
              </template>
            </SettingsRow>
            <SettingsRow label="Modo de economia">
              <template #icon><BatteryCharging :size="18" class="text-brand" /></template>
              <template #control>
                <AppSwitch
                  :model-value="store.preferences.economyMode"
                  label="Modo de economia"
                  @update:model-value="updateBoolean('economyMode', $event)"
                />
              </template>
            </SettingsRow>
            <SettingsRow label="Duração dos avisos">
              <template #control>
                <select
                  :value="store.preferences.feedbackDurationMs"
                  class="h-10 rounded-[10px] border border-line bg-canvas px-2 text-[14px] font-semibold text-ink focus:border-brand focus:outline-none"
                  @click.stop
                  @change="store.updatePreferences({ feedbackDurationMs: Number(($event.target as HTMLSelectElement).value) as FeedbackDurationMs })"
                >
                  <option :value="3000">3 s</option>
                  <option :value="4000">4 s</option>
                  <option :value="5000">5 s</option>
                </select>
              </template>
            </SettingsRow>
          </SettingsGroup>

          <!-- Tela inicial -->
          <SettingsGroup title="Tela inicial">
            <SettingsRow
              v-for="widget in store.dashboardLayout.widgets"
              :key="widget.id"
              :label="DASHBOARD_WIDGETS[widget.id].label"
              :description="DASHBOARD_WIDGETS[widget.id].description"
            >
              <template #control>
                <AppSwitch
                  :model-value="widget.visible"
                  :label="`Mostrar ${DASHBOARD_WIDGETS[widget.id].label}`"
                  @update:model-value="toggleWidget(widget.id, $event)"
                />
              </template>
            </SettingsRow>
            <SettingsRow label="Restaurar layout original" clickable @activate="resetHome">
              <template #icon><RefreshCw :size="18" class="text-brand" /></template>
            </SettingsRow>
          </SettingsGroup>

          <!-- Segurança -->
          <SettingsGroup title="Segurança">
            <SettingsRow
              label="Bloqueio com PIN"
              :value="appLockConfig.enabled ? (appLockConfig.biometricEnabled ? 'PIN + biometria' : 'PIN ativo') : 'Desativado'"
              description="Protege seus dados ao abrir ou retornar ao Pingo."
              clickable
              @activate="showAppLock = true"
            >
              <template #icon><LockKeyhole :size="18" :class="appLockConfig.enabled ? 'text-brand' : 'text-subtle'" /></template>
            </SettingsRow>
          </SettingsGroup>

          <!-- Dados -->
          <SettingsGroup title="Dados">
            <SettingsRow label="Importar extrato" description="Banco Inter e Nubank Beta. O arquivo é processado neste dispositivo." clickable @activate="showStatementImport = true">
              <template #icon><FileUp :size="18" class="text-brand" /></template>
            </SettingsRow>
            <SettingsRow label="Exportar backup" :value="exporting ? 'Preparando…' : ''" clickable @activate="downloadBackup">
              <template #icon><Download :size="18" class="text-brand" /></template>
            </SettingsRow>
            <SettingsRow label="Exportar CSV" :value="exportingCsv ? 'Preparando…' : ''" clickable @activate="downloadCsv">
              <template #icon><FileDown :size="18" class="text-brand" /></template>
            </SettingsRow>
            <SettingsRow label="Restaurar backup" description="Substitui os dados atuais após sua confirmação." clickable @activate="backupInput?.click()">
              <template #icon><Upload :size="18" class="text-brand" /></template>
            </SettingsRow>
            <input ref="backupInput" type="file" accept="application/json,.json" class="sr-only" aria-label="Selecionar backup do Pingo" @change="chooseBackup" />
          </SettingsGroup>

          <!-- Zona de perigo -->
          <SettingsGroup title="Zona de perigo">
            <SettingsRow
              label="Apagar todos os dados"
              description="Apaga permanentemente dados, preferências e automações deste dispositivo."
              danger
              clickable
              @activate="confirmingReset = true"
            >
              <template #icon><RotateCcw :size="18" /></template>
            </SettingsRow>
          </SettingsGroup>
        </div>

        <!-- Sidebar (desktop) -->
        <aside class="hidden gap-5 xl:sticky xl:top-8 xl:grid">
          <ProfileCard :name="displayName" @edit="profileDraft = store.preferences.displayName; editingProfile = true" />

          <article class="overflow-hidden rounded-[20px] bg-surface p-5">
            <div class="flex items-center gap-3">
              <span class="grid size-11 place-items-center rounded-[14px] bg-brand-soft text-brand">
                <HardDrive :size="20" />
              </span>
              <div class="min-w-0">
                <h2 class="text-[15px] font-semibold text-ink">
                  {{ isTauriRuntime() ? 'SQLite local' : 'Dados neste navegador' }}
                </h2>
                <p class="text-[12px] text-subtle">Seus dados permanecem no aparelho.</p>
              </div>
            </div>
            <div class="mt-5 grid gap-3 text-[13px] text-ink">
              <p class="flex items-center gap-2"><ShieldCheck :size="17" class="text-brand" /> Importações processadas localmente</p>
              <p class="flex items-center gap-2"><Database :size="17" class="text-brand" /> Sem conexão bancária automática</p>
              <p class="flex items-center gap-2"><Smartphone :size="17" class="text-brand" /> Pingo 0.15.3</p>
            </div>
          </article>

          <article class="rounded-[20px] bg-hero p-5 text-white">
            <Eye :size="20" class="text-violet-300" />
            <h2 class="mt-4 text-[15px] font-semibold">Privacidade primeiro</h2>
            <p class="mt-1 text-[13px] leading-relaxed text-white/60">
              Backup e extratos contêm informações financeiras. Guarde os arquivos em um local protegido.
            </p>
          </article>
        </aside>
      </div>
    </main>
  </div>

  <!-- Sub-modal: editar perfil -->
  <AppModal
    v-if="editingProfile"
    as="form"
    aria-labelledby="edit-profile-title"
    grabber
    root-class="z-[110]"
    panel-class="sm:max-w-md"
    @close="editingProfile = false"
    @submit="saveProfile"
  >
    <div class="grid gap-5 px-4 pb-6 pt-4">
      <header class="min-w-0 px-1">
        <p class="text-[11px] font-bold uppercase tracking-[0.12em] text-brand">Perfil</p>
        <h2 id="edit-profile-title" class="mt-1 text-[22px] font-semibold text-ink">Como chamar você?</h2>
      </header>
      <label class="grid gap-2 text-[13px] font-semibold text-ink">
        Nome
        <input
          v-model="profileDraft"
          maxlength="60"
          autocomplete="name"
          class="h-12 rounded-[12px] border border-line bg-canvas px-4 text-[15px] text-ink focus:border-brand focus:outline-none"
          placeholder="Seu nome"
        />
      </label>
      <div class="flex flex-col gap-2">
        <button type="submit" class="min-h-12 w-full rounded-[14px] bg-brand px-5 text-[15px] font-semibold text-white transition hover:bg-brand-pressed">
          Salvar perfil
        </button>
        <button type="button" class="min-h-12 w-full rounded-[14px] bg-surface px-5 text-[15px] font-semibold text-brand transition hover:bg-muted/60" @click="editingProfile = false">
          Cancelar
        </button>
      </div>
    </div>
  </AppModal>

  <FactoryResetDialog v-if="confirmingReset" :busy="resetting" @cancel="confirmingReset = false" @confirm="factoryReset" />
  <AppLockSettingsModal v-if="showAppLock" @close="showAppLock = false" @changed="appLockConfig = $event" />
  <BankStatementImport v-if="showStatementImport" :categories="store.categories" :cards="store.debitCards" :transactions="store.transactions" :busy="importingStatement" @close="showStatementImport = false" @import="importStatement" />
  <ConfirmDialog v-if="pendingBackup" title="Restaurar este backup?" message="Os dados atuais deste dispositivo serão substituídos pelo conteúdo do arquivo. Faça um backup atual antes de continuar." confirm-label="Restaurar dados" :busy="restoringBackup" @cancel="pendingBackup = null" @confirm="confirmRestoreBackup" />
</template>
