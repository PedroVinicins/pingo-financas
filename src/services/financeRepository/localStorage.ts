import type {
  AccountSettings,
  AutomaticReserveRule,
  Category,
  DebitCard,
  RecurringRule,
  Transaction,
  Vault,
  VaultMovement,
} from "../../types/finance"
import { firstRecurringDueDate, followingRecurringDueDate } from "../recurringDates"

// Mantidos para preservar dados de quem já usou as versões 0.1/0.2 no navegador.
export const TRANSACTIONS_KEY = 'cashew-clone:transactions'
export const CATEGORIES_KEY = 'cashew-clone:categories'
export const DEBIT_CARDS_KEY = 'cashew-clone:debit-cards'
export const VAULTS_KEY = 'pingo:vaults'
export const VAULT_MOVEMENTS_KEY = 'pingo:vault-movements'
export const AUTOMATIC_RESERVE_KEY = 'pingo:automatic-reserve-rules'
export const ACCOUNT_SETTINGS_KEY = 'pingo:account-settings'
export const RECURRING_RULES_KEY = 'pingo:recurring-rules'
export const DASHBOARD_LAYOUT_KEY = 'pingo:dashboard-layout'
export const DIGITAL_WALLET_KEY = 'pingo:digital-wallet-items'
export const MONTHLY_RESERVE_KEY = 'pingo:monthly-reserve-rules'
export const SQLITE_MIGRATION_KEY = 'pingo:sqlite-state-migrated-v0.7'

export function isTauriRuntime() {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
}

export async function tauriInvoke<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import('@tauri-apps/api/core')
  return invoke<T>(command, args)
}

export function readLocal<T>(key: string, fallback: T): T {
  try {
    const value = localStorage.getItem(key)
    return value ? (JSON.parse(value) as T) : fallback
  } catch {
    const corrupted = localStorage.getItem(key)
    if (corrupted) {
      try { localStorage.setItem(`${key}:recovery:${Date.now()}`, corrupted) } catch { /* sem espaço */ }
    }
    return fallback
  }
}

export function writeLocal<T>(key: string, value: T) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    throw new Error('Não foi possível salvar os dados neste dispositivo. Verifique o espaço disponível.')
  }
}

export function localRecurringRules(): RecurringRule[] {
  return readLocal<RecurringRule[]>(RECURRING_RULES_KEY, [])
    .map((rule) => {
      let nextDueDate = rule.nextDueDate
      if (!nextDueDate) {
        nextDueDate = firstRecurringDueDate(rule.dayOfMonth, new Date(rule.createdAt))
        if (rule.lastProcessedPeriod) {
          const processedDueDate = `${rule.lastProcessedPeriod}-${String(Math.min(rule.dayOfMonth, 28)).padStart(2, '0')}`
          nextDueDate = followingRecurringDueDate(rule.dayOfMonth, processedDueDate)
        }
      }
      return { ...rule, nextDueDate, autoProcessAfterDays: rule.autoProcessAfterDays ?? 3 }
    })
    .sort((a, b) => a.dayOfMonth - b.dayOfMonth || a.description.localeCompare(b.description, 'pt-BR'))
}

export function normalizeCard(card: DebitCard): DebitCard {
  return {
    ...card,
    pattern: card.pattern ?? 'soft',
    backgroundImage: card.backgroundImage ?? 'none',
    emoji: card.emoji ?? null,
  }
}

export function normalizeCategory(category: Category): Category {
  return {
    ...category,
    kind: category.kind ?? 'expense',
  }
}

export function transactionEffectCents(transaction: Pick<Transaction, 'kind' | 'amount'>) {
  const amount = moneyToCents(transaction.amount)
  return transaction.kind === 'income' ? amount : -amount
}

export function localAvailableBalanceCents(transactions = readLocal<Transaction[]>(TRANSACTIONS_KEY, [])) {
  const settings = readLocal<AccountSettings | null>(ACCOUNT_SETTINGS_KEY, null)
  const transactionTotal = transactions.reduce(
    (total, item) => total + transactionEffectCents(item), 0n,
  )
  const vaultTotal = readLocal<Vault[]>(VAULTS_KEY, [])
    .reduce((total, vault) => total + moneyToCents(vault.balance), 0n)
  return transactionTotal
    + signedMoneyToCents(settings?.openingBalanceAdjustment ?? '0.00')
    - vaultTotal
}

export function applyLocalAutomaticReserves(incomeCents: bigint) {
  const vaults = readLocal<Vault[]>(VAULTS_KEY, [])
  const rules = readLocal<AutomaticReserveRule[]>(AUTOMATIC_RESERVE_KEY, [])
    .filter((rule) => rule.enabled)
  if (!vaults.length || !rules.length) return

  let available = localAvailableBalanceCents()
  if (available <= 0n) return

  const now = new Date().toISOString()
  const movements = readLocal<VaultMovement[]>(VAULT_MOVEMENTS_KEY, [])
  let remainingIncome = incomeCents
  for (const rule of rules) {
    const vault = vaults.find((item) => item.id === rule.vaultId)
    if (!vault) continue
    const desired = rule.mode === 'percentage'
      ? (incomeCents * moneyToCents(rule.value)) / 10_000n
      : moneyToCents(rule.value)
    const availableAmount = desired > available ? available : desired
    const amount = availableAmount > remainingIncome ? remainingIncome : availableAmount
    if (amount <= 0n) continue
    vault.balance = centsToMoney(moneyToCents(vault.balance) + amount)
    vault.updatedAt = now
    movements.unshift({
      id: crypto.randomUUID(), vaultId: vault.id, kind: 'deposit', amount: centsToMoney(amount),
      source: 'automatic', occurredAt: now,
    })
    available -= amount
    remainingIncome -= amount
    if (available <= 0n || remainingIncome <= 0n) break
  }
  writeLocal(VAULTS_KEY, vaults)
  writeLocal(VAULT_MOVEMENTS_KEY, movements.slice(0, 500))
}

export function moneyToCents(value: string): bigint {
  const normalized = value.trim().replace(',', '.')
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) throw new Error('Valor monetário inválido')
  const [whole, fraction = ''] = normalized.split('.')
  return BigInt(whole) * 100n + BigInt((fraction + '00').slice(0, 2))
}

export function signedMoneyToCents(value: string): bigint {
  const normalized = value.trim().replace(',', '.')
  const negative = normalized.startsWith('-')
  const cents = moneyToCents(negative ? normalized.slice(1) : normalized)
  return negative ? -cents : cents
}

export function centsToMoney(value: bigint): string {
  const negative = value < 0n
  const absolute = negative ? -value : value
  return `${negative ? '-' : ''}${absolute / 100n}.${(absolute % 100n).toString().padStart(2, '0')}`
}
