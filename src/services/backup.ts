import type {
  AccountSettings, AutomaticReserveRule, Category, DashboardLayout, DebitCard,
  DigitalWalletItem, MonthlyReserveRule, PingoPreferences, RecurringRule, Transaction, Vault, VaultMovement,
} from '../types/finance'
import { localDateKey } from './recurringDates'
import { normalizeDashboardLayout } from './dashboardLayout'
import { normalizePingoPreferences } from './pingoPreferences'
import { isRecord, validateBackupData } from './backupValidation'

export { validateBackupData } from './backupValidation'

export interface PingoBackup {
  format: 'pingo-backup'
  version: 1
  appVersion: string
  exportedAt: string
  data: {
    transactions: Transaction[]
    categories: Category[]
    debitCards: DebitCard[]
    vaults: Vault[]
    vaultMovements: VaultMovement[]
    automaticReserveRules: AutomaticReserveRule[]
    monthlyReserveRules: MonthlyReserveRule[]
    digitalWalletItems: DigitalWalletItem[]
    dashboardLayout: DashboardLayout
    recurringRules: RecurringRule[]
    accountSettings: AccountSettings
    preferences: PingoPreferences
  }
}

// Definida no build (vite.config: define: { 'import.meta.env.VITE_APP_VERSION': JSON.stringify(pkg.version) }).
const APP_VERSION: string = import.meta.env.VITE_APP_VERSION ?? 'unknown'

const HAS_UTC_OFFSET = /(?:Z|[+-]\d{2}:?\d{2})$/i

// ── Entrega de arquivos ──────────────────────────────────────────────────

function isTauriApp() {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
}

async function saveExportFile(file: File, filename: string, filterName: string, extensions: string[]) {
  if (isTauriApp()) {
    const { save } = await import('@tauri-apps/plugin-dialog')
    const destination = await save({
      defaultPath: filename,
      title: `Salvar ${filterName}`,
      filters: [{ name: filterName, extensions }],
    })
    if (!destination) throw new Error('Salvamento cancelado. Nenhum arquivo foi criado.')
    const { writeFile } = await import('@tauri-apps/plugin-fs')
    await writeFile(destination, new Uint8Array(await file.arrayBuffer()))
    return
  }

  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.style.display = 'none'
  document.body.appendChild(link) // alguns navegadores só baixam se o link estiver no DOM
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000) // 1s podia cancelar downloads grandes
}

async function deliverFile(
  file: File, filename: string, filterName: string, extensions: string[],
  share: { title: string; text?: string },
) {
  if (!isTauriApp() && navigator.share && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ title: share.title, ...(share.text ? { text: share.text } : {}), files: [file] })
      return
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        throw new Error('Compartilhamento cancelado. Nenhum arquivo foi criado.', { cause: error })
      }
      // Outras falhas do compartilhamento (permissão, tamanho) caem para o download normal.
      console.warn('Falha ao compartilhar; caindo para download.', error)
    }
  }
  await saveExportFile(file, filename, filterName, extensions)
}

/** Passa as configurações pelos normalizadores do app, já que a validação não checa seus valores. */
export function normalizeBackupData(data: PingoBackup['data']): PingoBackup['data'] {
  return {
    ...data,
    dashboardLayout: normalizeDashboardLayout(data.dashboardLayout),
    preferences: normalizePingoPreferences(data.preferences),
  }
}

export async function parseBackupFile(file: File): Promise<PingoBackup> {
  if (file.size > 100 * 1024 * 1024) throw new Error('O backup ultrapassa o limite de 100 MB.')
  let parsed: unknown
  try { parsed = JSON.parse(await file.text()) }
  catch { throw new Error('Não foi possível ler este arquivo JSON.') }
  if (!isRecord(parsed) || parsed.format !== 'pingo-backup' || parsed.version !== 1) {
    throw new Error('Selecione um backup válido do Pingo.')
  }
  validateBackupData(parsed.data)
  return { ...(parsed as unknown as PingoBackup), data: normalizeBackupData(parsed.data) }
}

// ── Exportação ───────────────────────────────────────────────────────────

export async function exportBackup(data: PingoBackup['data']) {
  const backup: PingoBackup = {
    format: 'pingo-backup',
    version: 1,
    appVersion: APP_VERSION,
    exportedAt: new Date().toISOString(),
    // Normaliza na saída também, para que export e import usem o mesmo formato canônico.
    data: normalizeBackupData(data),
  }
  const filename = `pingo-backup-${localDateKey(new Date())}.json`
  const file = new File([JSON.stringify(backup, null, 2)], filename, { type: 'application/json' })
  await deliverFile(file, filename, 'Backup do Pingo', ['json'], {
    title: 'Backup do Pingo',
    text: 'Cópia local dos meus dados no Pingo.',
  })
}

function csvCell(value: string) { return `"${value.replaceAll('"', '""')}"` }

/** Texto livre: neutraliza células que o Excel/Sheets interpretariam como fórmula. */
function csvText(value: string) {
  return csvCell(/^[=+\-@\t\r]/.test(value) ? `'${value}` : value)
}

function csvTime(occurredAt: string | null | undefined) {
  if (!occurredAt) return ''
  if (HAS_UTC_OFFSET.test(occurredAt)) {
    const date = new Date(occurredAt)
    if (Number.isNaN(date.getTime())) return ''
    return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
  }
  return occurredAt.slice(11, 16)
}

export async function exportTransactionsCsv(transactions: Transaction[], categories: Category[], cards: DebitCard[]) {
  const categoryNames = new Map(categories.map((item) => [item.id, item.name]))
  const cardNames = new Map(cards.map((item) => [item.id, item.name]))
  const rows = transactions.map((transaction) => [
    csvCell(transaction.date),
    csvCell(csvTime(transaction.occurredAt)),
    csvCell(transaction.classification === 'refund' ? 'Reembolso'
      : transaction.classification === 'transfer' ? 'Transferência'
        : transaction.kind === 'income' ? 'Entrada' : 'Saída'),
    csvText(transaction.description),
    csvText(categoryNames.get(transaction.categoryId ?? '') ?? 'Sem categoria'),
    csvText(cardNames.get(transaction.debitCardId ?? '') ?? ''),
    // `amount` é sempre positivo no storage (validador rejeita <= 0n); por isso csvCell, não csvText.
    csvCell(transaction.amount.replace('.', ',')),
  ].join(';'))
  const header = ['Data', 'Hora', 'Tipo', 'Descrição', 'Categoria', 'Carteira', 'Valor'].map(csvCell).join(';')
  const csv = `\uFEFF${[header, ...rows].join('\r\n')}`
  const filename = `pingo-transacoes-${localDateKey(new Date())}.csv`
  const file = new File([csv], filename, { type: 'text/csv;charset=utf-8' })
  await deliverFile(file, filename, 'CSV de transações', ['csv'], { title: 'Transações do Pingo' })
}
