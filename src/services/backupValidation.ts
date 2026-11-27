import type { AccountSettings, Category, Transaction, Vault } from '../types/finance'
import type { PingoBackup } from './backup'
import { amountToCents as parseCents } from '../utils/money'

const REQUIRED_ARRAYS = [
  'transactions', 'categories', 'debitCards', 'vaults', 'vaultMovements',
  'automaticReserveRules', 'monthlyReserveRules', 'digitalWalletItems', 'recurringRules',
] as const

const ARRAY_LIMITS: Record<(typeof REQUIRED_ARRAYS)[number], number> = {
  transactions: 50_000,
  categories: 1_000,
  debitCards: 500,
  vaults: 1_000,
  vaultMovements: 200_000,
  automaticReserveRules: 5_000,
  monthlyReserveRules: 5_000,
  digitalWalletItems: 5_000,
  recurringRules: 5_000,
}

const INVALID_MONEY = 'O backup contém um valor monetário inválido.'
const DUPLICATE_IDS = 'O backup contém identificadores duplicados.'

function amountToCents(value: unknown): bigint {
  if (typeof value !== 'string' || value !== value.trim()) throw new Error(INVALID_MONEY)
  try { return parseCents(value) } catch { throw new Error(INVALID_MONEY) }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isValidDateKey(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

/** Exige objetos e ids únicos. Com `requireId = false`, só confere ids que existirem. */
function assertUniqueIds(items: unknown[], label: string, requireId: boolean) {
  const seen = new Set<string>()
  for (const item of items) {
    if (!isRecord(item)) throw new Error(`O backup contém itens inválidos em ${label}.`)
    if (typeof item.id !== 'string' || item.id === '') {
      if (requireId) throw new Error(`O backup contém itens sem identificador em ${label}.`)
      continue
    }
    if (seen.has(item.id)) throw new Error(DUPLICATE_IDS)
    seen.add(item.id)
  }
}

export function validateBackupData(data: unknown): asserts data is PingoBackup['data'] {
  if (!isRecord(data)) throw new Error('O arquivo não contém dados do Pingo.')
  const candidate = data
  for (const key of REQUIRED_ARRAYS) {
    if (!Array.isArray(candidate[key])) throw new Error(`O backup não contém ${key}.`)
    if ((candidate[key] as unknown[]).length > ARRAY_LIMITS[key]) {
      throw new Error('O backup ultrapassa os limites seguros do Pingo.')
    }
  }
  if (!isRecord(candidate.accountSettings) || !isRecord(candidate.preferences) || !isRecord(candidate.dashboardLayout)) {
    throw new Error('O backup não contém configurações completas.')
  }

  assertUniqueIds(candidate.transactions as unknown[], 'transactions', true)
  assertUniqueIds(candidate.categories as unknown[], 'categories', true)
  assertUniqueIds(candidate.debitCards as unknown[], 'debitCards', true)
  assertUniqueIds(candidate.vaults as unknown[], 'vaults', true)
  assertUniqueIds(candidate.recurringRules as unknown[], 'recurringRules', true)
  assertUniqueIds(candidate.vaultMovements as unknown[], 'vaultMovements', false)
  assertUniqueIds(candidate.automaticReserveRules as unknown[], 'automaticReserveRules', false)
  assertUniqueIds(candidate.monthlyReserveRules as unknown[], 'monthlyReserveRules', false)
  assertUniqueIds(candidate.digitalWalletItems as unknown[], 'digitalWalletItems', false)

  const transactions = candidate.transactions as Transaction[]
  const categories = new Map((candidate.categories as Category[]).map((item) => [item.id, item.kind]))
  const cards = new Set((candidate.debitCards as { id: string }[]).map((item) => item.id))
  const vaults = new Set((candidate.vaults as Vault[]).map((item) => item.id))
  const transactionMap = new Map(transactions.map((item) => [item.id, item]))
  const amounts = new Map<string, bigint>()
  const externalIds = new Set<string>()
  let available = amountToCents((candidate.accountSettings as unknown as AccountSettings).openingBalanceAdjustment)

  for (const transaction of transactions) {
    const amount = amountToCents(transaction.amount)
    amounts.set(transaction.id, amount)
    const classification = transaction.classification ?? transaction.kind
    const invalidClassification = (classification === 'income' || classification === 'refund')
      ? transaction.kind !== 'income'
      : classification === 'expense' ? transaction.kind !== 'expense'
        : classification !== 'transfer'
    const externalId = typeof transaction.externalId === 'string' ? transaction.externalId.trim().toLowerCase() : ''
    const externalKey = externalId ? `${transaction.sourceBank ?? 'inter'}|id|${externalId}` : null
    const invalidCategory = transaction.categoryId != null
      && categories.get(transaction.categoryId) !== transaction.kind
    if (amount <= 0n
      || (transaction.kind !== 'income' && transaction.kind !== 'expense')
      || !isValidDateKey(transaction.date)
      || typeof transaction.description !== 'string'
      || (transaction.occurredAt != null && typeof transaction.occurredAt !== 'string')
      || invalidCategory
      || (transaction.debitCardId != null && !cards.has(transaction.debitCardId))
      || (transaction.kind === 'income' && transaction.debitCardId != null)
      || invalidClassification
      || (transaction.relatedTransactionId && classification !== 'refund')
      || (transaction.sourceBank != null && !['inter', 'nubank'].includes(transaction.sourceBank))
      || (externalKey !== null && externalIds.has(externalKey))) {
      throw new Error('O backup contém uma transação ou categoria inválida.')
    }
    if (externalKey) externalIds.add(externalKey)
    available += transaction.kind === 'income' ? amount : -amount
  }

  const refundedByOriginal = new Map<string, bigint>()
  for (const transaction of transactions) {
    if (!transaction.relatedTransactionId) continue
    const original = transactionMap.get(transaction.relatedTransactionId)
    if (!original || (original.classification ?? original.kind) !== 'expense') {
      throw new Error('O backup contém um vínculo de reembolso inválido.')
    }
    const refunded = (refundedByOriginal.get(original.id) ?? 0n) + amounts.get(transaction.id)!
    if (refunded > amounts.get(original.id)!) {
      throw new Error('Um reembolso do backup ultrapassa o valor da compra original.')
    }
    refundedByOriginal.set(original.id, refunded)
  }

  for (const vault of candidate.vaults as Vault[]) {
    const balance = amountToCents(vault.balance)
    if (balance < 0n) throw new Error('O backup contém um Porquinho inválido.')
    available -= balance
  }
  if (available < 0n) throw new Error('Este backup deixaria o saldo disponível negativo.')

  for (const group of [candidate.vaultMovements, candidate.automaticReserveRules, candidate.monthlyReserveRules] as Record<string, unknown>[][]) {
    for (const item of group) {
      if (typeof item.vaultId !== 'string' || !vaults.has(item.vaultId)) {
        throw new Error('O backup contém vínculos de Porquinho inválidos.')
      }
      if (item.amount !== undefined) amountToCents(item.amount)
    }
  }

  for (const rule of candidate.recurringRules as unknown as Record<string, unknown>[]) {
    const day = rule.dayOfMonth
    if (amountToCents(rule.amount) <= 0n
      || (rule.kind !== 'income' && rule.kind !== 'expense')
      || typeof day !== 'number' || !Number.isInteger(day) || day < 1 || day > 31
      || !isValidDateKey(rule.nextDueDate)) {
      throw new Error('O backup contém uma conta recorrente inválida.')
    }
  }
}
