import type { NewTransactionInput, ParsedBankStatementTransaction, Transaction } from '../types/finance'
import { amountToCents } from '../utils/money'
import { localDateTimeKey } from './recurringDates'

type StatementRow = Pick<
  Transaction | ParsedBankStatementTransaction | NewTransactionInput,
  'date' | 'occurredAt' | 'kind' | 'amount' | 'description' | 'sourceBank' | 'externalId'
>

const HAS_UTC_OFFSET = /(?:Z|[+-]\d{2}:?\d{2})$/i
const NAIVE_DATETIME = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/

function normalizedDescription(value: string) {
  return value
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
}

/**
 * Leva qualquer `occurredAt` para o mesmo formato do app: hora local
 * `AAAA-MM-DDTHH:mm:ss`, sem milissegundos. Assim "T10:30", "T10:30:00" e
 * "T13:30:00Z" (em UTC−3) geram a mesma assinatura. Sem hora, usa só a data.
 */
function normalizedMoment(transaction: StatementRow): string {
  const value = transaction.occurredAt?.trim()
  if (!value) return transaction.date
  if (HAS_UTC_OFFSET.test(value)) {
    const date = new Date(value)
    return Number.isNaN(date.getTime()) ? value : localDateTimeKey(date)
  }
  const match = NAIVE_DATETIME.exec(value)
  return match ? `${match[1]}T${match[2]}:${match[3]}:${match[4] ?? '00'}` : value
}

/** "10,50", "10.5" e "10.50" resultam em "1050". Valor inválido mantém o texto, sem quebrar a importação. */
function normalizedAmount(value: string): string {
  try { return amountToCents(value.trim().replace(',', '.')).toString() } catch { return value.trim() }
}

export function statementTransactionSignature(transaction: StatementRow) {
  // trim antes da checagem: um id só com espaços não pode contar como id.
  const externalId = transaction.externalId?.trim().toLowerCase()
  if (externalId) {
    // Mesma normalização do backup.ts: banco padrão 'inter', trim + minúsculas.
    return `${transaction.sourceBank ?? 'inter'}|id|${externalId}`
  }
  return [
    normalizedMoment(transaction),
    transaction.kind,
    normalizedAmount(transaction.amount),
    normalizedDescription(transaction.description),
  ].join('|')
}

/** Chave com índice de ocorrência (#1, #2...) para linhas idênticas sem `externalId`. */
export function statementTransactionOccurrenceKey(signature: string, occurrence: number) {
  return `${signature}#${occurrence}`
}

/**
 * Chaves finais de uma lista de linhas, na ordem recebida. Linhas com
 * `externalId` usam a assinatura direta; as demais recebem o contador.
 * Use a MESMA função para o extrato novo e para as transações já gravadas,
 * e compare as chaves: reimportar o mesmo extrato não cria nada, e um
 * terceiro item idêntico num extrato posterior recebe #3 e entra.
 */
export function statementOccurrenceKeys(rows: StatementRow[]): string[] {
  const counts = new Map<string, number>()
  return rows.map((row) => {
    const signature = statementTransactionSignature(row)
    if (row.externalId?.trim()) return signature
    const occurrence = (counts.get(signature) ?? 0) + 1
    counts.set(signature, occurrence)
    return statementTransactionOccurrenceKey(signature, occurrence)
  })
}