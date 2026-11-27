import pdfWorkerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'
import type {
  BankMovementType,
  BankPaymentMethod,
  BankStatementFormat,
  ParsedBankStatement,
  ParsedBankStatementTransaction,
  SupportedStatementBank,
  Transaction,
} from '../types/finance'
import { statementTransactionSignature } from './statementSignatures'

export { statementTransactionSignature } from './statementSignatures'

const MAX_STATEMENT_BYTES = 12 * 1024 * 1024
const MAX_IMPORT_ROWS = 2_000
const MIN_PDF_TEXT_LINES = 5
const PDF_Y_TOLERANCE = 3

export const SUPPORTED_STATEMENT_BANKS: Array<{
  id: SupportedStatementBank
  label: string
  hint: string
  beta: boolean
}> = [
  { id: 'inter', label: 'Banco Inter', hint: 'CSV, OFX/QFX ou PDF textual do Inter', beta: false },
  { id: 'nubank', label: 'Nubank', hint: 'CSV do extrato da conta Nubank', beta: true },
]

function normalizedHeader(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ').trim()
}

function stripBom(value: string) {
  return value.replace(/^\uFEFF/, '')
}

// ── Decodificação ──────────────────────────────────────────────────
function decodeStatement(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  if (bytes[0] === 0xff && bytes[1] === 0xfe) {
    return stripBom(new TextDecoder('utf-16le').decode(buffer))
  }
  if (bytes[0] === 0xfe && bytes[1] === 0xff) {
    return stripBom(new TextDecoder('utf-16be').decode(buffer))
  }

  const sample = bytes.slice(0, Math.min(bytes.length, 1024))
  const evenZeros = sample.filter((value, index) => index % 2 === 0 && value === 0).length
  const oddZeros = sample.filter((value, index) => index % 2 === 1 && value === 0).length
  const halfSample = sample.length / 2

  if (oddZeros > halfSample * 0.4) {
    try { return stripBom(new TextDecoder('utf-16le', { fatal: true }).decode(buffer)) }
    catch { /* tenta próximo */ }
  }
  if (evenZeros > halfSample * 0.4) {
    try { return stripBom(new TextDecoder('utf-16be', { fatal: true }).decode(buffer)) }
    catch { /* tenta próximo */ }
  }

  try { return stripBom(new TextDecoder('utf-8', { fatal: true }).decode(buffer)) }
  catch { /* cai para windows-1252 */ }

  const zeroRatio = sample.filter((value) => value === 0).length / sample.length
  if (zeroRatio > 0.3) {
    try { return stripBom(new TextDecoder('utf-16le').decode(buffer)) }
    catch { /* ignora */ }
  }

  return stripBom(new TextDecoder('windows-1252').decode(buffer))
}

function centsToStorage(value: bigint) {
  const negative = value < 0n
  const absolute = negative ? -value : value
  return `${negative ? '-' : ''}${absolute / 100n}.${(absolute % 100n).toString().padStart(2, '0')}`
}

// ── Parsing de valores ────────────────────────────────────────────
export function parseBankAmount(value: string): bigint | null {
  let normalized = value.replace(/\u00a0/g, ' ').replace(/(?:R\$|BRL)/gi, '').trim()
  if (!normalized) return null
  let negative = false
  if (normalized.startsWith('(') && normalized.endsWith(')')) {
    negative = true
    normalized = normalized.slice(1, -1)
  }
  if (normalized.endsWith('-')) {
    negative = true
    normalized = normalized.slice(0, -1)
  }
  if (normalized.startsWith('-')) {
    negative = true
    normalized = normalized.slice(1)
  } else if (normalized.startsWith('+')) normalized = normalized.slice(1)
  normalized = normalized.replace(/\s/g, '')

  const comma = normalized.lastIndexOf(',')
  const dot = normalized.lastIndexOf('.')
  const lastSeparator = Math.max(comma, dot)
  const digitsAfterSeparator = lastSeparator >= 0
    ? normalized.slice(lastSeparator + 1).replace(/[^0-9]/g, '').length
    : 0
  const decimalIndex = lastSeparator >= 0 && digitsAfterSeparator >= 1 && digitsAfterSeparator <= 2
    ? lastSeparator
    : -1
  const wholeRaw = decimalIndex >= 0 ? normalized.slice(0, decimalIndex) : normalized
  const fractionRaw = decimalIndex >= 0 ? normalized.slice(decimalIndex + 1) : ''
  const whole = wholeRaw.replace(/[^0-9]/g, '')
  const fraction = fractionRaw.replace(/[^0-9]/g, '')
  if (!whole || fraction.length > 2 || !/^\d+$/.test(whole)) return null
  const cents = BigInt(whole) * 100n + BigInt((fraction + '00').slice(0, 2))
  return negative ? -cents : cents
}

function parseOfxAmount(value: string): bigint | null {
  const normalized = value.replace(/\u00a0/g, '').replace(/(?:R\$|BRL)/gi, '').trim()
  const match = /^([+-]?)(\d+)(?:\.(\d+))?$/.exec(normalized)
  if (!match) return parseBankAmount(value)
  const fraction = match[3] ?? ''
  let cents = BigInt(match[2]) * 100n + BigInt((fraction + '00').slice(0, 2))
  if (fraction.length > 2 && Number(fraction[2]) >= 5) cents += 1n
  return match[1] === '-' ? -cents : cents
}

// ── Parsing de datas ──────────────────────────────────────────────
function parseBankMoment(value: string, separateTime = ''): { date: string; occurredAt: string | null } | null {
  const clean = value.trim().replace(/\[[^\]]*\]/g, '')
  let year: number
  let month: number
  let day: number
  let match = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4}|\d{2})(?:[ T]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/.exec(clean)
  let hour = match?.[4] ? Number(match[4]) : 0
  let minute = match?.[5] ? Number(match[5]) : 0
  let second = match?.[6] ? Number(match[6]) : 0
  let hasTime = Boolean(match?.[4])
  if (match) {
    day = Number(match[1]); month = Number(match[2]); year = Number(match[3])
    if (year < 100) year += 2000
  } else {
    match = /^(\d{4})-(\d{2})-(\d{2})(?:[ T]+(\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(clean)
    if (match) {
      year = Number(match[1]); month = Number(match[2]); day = Number(match[3])
      hour = match[4] ? Number(match[4]) : 0
      minute = match[5] ? Number(match[5]) : 0
      second = match[6] ? Number(match[6]) : 0
      hasTime = Boolean(match[4])
    } else {
      match = /^(\d{4})(\d{2})(\d{2})(?:(\d{2})(\d{2})(\d{2}))?/.exec(clean)
      if (!match) return null
      year = Number(match[1]); month = Number(match[2]); day = Number(match[3])
      hour = match[4] ? Number(match[4]) : 0
      minute = match[5] ? Number(match[5]) : 0
      second = match[6] ? Number(match[6]) : 0
      // OFX costuma vir 00:00:00 como "sem hora"; só tratamos como hora real se não for meia-noite
      hasTime = Boolean(match[4]) && !(hour === 0 && minute === 0 && second === 0)
    }
  }
  const timeMatch = /^(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(separateTime.trim())
  if (timeMatch) {
    hour = Number(timeMatch[1]); minute = Number(timeMatch[2]); second = Number(timeMatch[3] ?? 0)
    hasTime = true
  }
  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) return null
  if (!Number.isFinite(hour) || !Number.isFinite(minute) || !Number.isFinite(second)) return null
  if (hour > 23 || minute > 59 || second > 59) return null
  const date = new Date(Date.UTC(year, month - 1, day))
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null
  const dateKey = `${year.toString().padStart(4, '0')}-${month.toString().padStart(2, '0')}-${day.toString().padStart(2, '0')}`
  return {
    date: dateKey,
    occurredAt: hasTime
      ? `${dateKey}T${hour.toString().padStart(2, '0')}:${minute.toString().padStart(2, '0')}:${second.toString().padStart(2, '0')}`
      : null,
  }
}

// ── Detecção de tipo / método ─────────────────────────────────────
export function detectBankPaymentMethod(value: string): BankPaymentMethod {
  const normalized = normalizedHeader(value)
  if (/\bpix\b/.test(normalized)) return 'pix'
  if (/\b(?:compra|cartao|card)\b.*\b(?:debito|debit)\b|\b(?:debito|debit)\b.*\b(?:compra|cartao|card)\b/.test(normalized)) return 'debit'
  if (/\b(?:compra|cartao|card)\b.*\b(?:credito|credit)\b|\b(?:credito|credit)\b.*\b(?:compra|cartao|card)\b/.test(normalized)) return 'credit'
  if (/\bcartao\b/.test(normalized)) return 'card'
  if (/\b(?:pagamento|quitacao)\b.*\bfatura\b|\bfatura\b.*\b(?:cartao|credito)\b/.test(normalized)) return 'credit'
  return 'unknown'
}

export function detectBankMovementType(value: string, signedAmount = 0n): BankMovementType {
  const normalized = normalizedHeader(value)
  const outgoing = signedAmount < 0n
  const hasSign = signedAmount !== 0n

  // Salário só se for entrada (evita "Pix para Salário" virar salary)
  if (signedAmount >= 0n && /\b(?:salario|ordenado|pagamento de salario|portabilidade de salario)\b/.test(normalized)) return 'salary'
  if (/\b(?:resgate|retirada)\b.*\b(?:cdb|porq|porquinho|poupanca|investimento|caixinha|dinheiro guardado)\b|\b(?:cdb|porq|porquinho|caixinha|dinheiro guardado)\b.*\b(?:resgate|retirada)\b/.test(normalized)) return 'vault_withdrawal'
  if (/\b(?:aplicacao|investimento|guardar)\b.*\b(?:cdb|porq|porquinho|poupanca|objetivo|caixinha|dinheiro guardado)\b|\b(?:cdb|porq|porquinho|caixinha|dinheiro guardado)\b.*\b(?:aplicacao|guardar)\b/.test(normalized)) return 'vault_deposit'
  if (/\b(?:estorno|chargeback|devolucao|reembolso)\b/.test(normalized)) return 'refund'
  if (/\b(?:pagamento|quitacao)\b.*\bfatura\b|\bfatura\b.*\b(?:cartao|credito)\b/.test(normalized)) return 'credit_purchase'
  if (/\b(?:compra|pagamento)\b.*\b(?:debito|debit)\b|\b(?:debito|debit)\b.*\b(?:compra|pagamento)\b/.test(normalized)) return 'debit_purchase'
  if (/\b(?:compra|pagamento)\b.*\b(?:credito|credit)\b|\b(?:credito|credit)\b.*\b(?:compra|pagamento)\b/.test(normalized)) return 'credit_purchase'
  if (/\b(?:compra|pagamento)\b.*\bcartao\b|\bcartao\b.*\b(?:compra|pagamento)\b/.test(normalized)) return 'card_purchase'

  if (/\bpix\b/.test(normalized)) {
    // Sinal do valor é mais confiável que texto
    if (hasSign) return outgoing ? 'pix_sent' : 'pix_received'
    if (/\b(?:recebido|recebida)\b/.test(normalized)) return 'pix_received'
    return 'pix_sent'
  }
  if (/\b(?:ted|doc|transferencia|transf)\b/.test(normalized)) {
    if (hasSign) return outgoing ? 'transfer_sent' : 'transfer_received'
    return /\b(?:recebida|recebido)\b/.test(normalized) ? 'transfer_received' : 'transfer_sent'
  }
  if (/\b(?:tarifa|taxa|encargo|juros|iof)\b/.test(normalized)) return 'fee'
  return 'other'
}

export function cleanBankDescription(...parts: Array<string | undefined | null>) {
  const unique: string[] = []
  for (const part of parts) {
    const value = part?.replace(/\s+/g, ' ').trim()
    if (value && !unique.some((item) => normalizedHeader(item) === normalizedHeader(value))) unique.push(value)
  }
  let description = unique.join(' · ')
    .replace(/(?:^|\s*·\s*)(?:PAYMENT|DEBIT|CREDIT|OTHER|XFER|DEP|DIRECTDEBIT|DIRECTDEP|CHECK|ATM|CASH|PIX)(?=\s*·|$)/gi, ' · ')
    .replace(/(?:^|\s*·\s*)(?:pix\s+(?:enviado|enviada|recebido|recebida))(?:\s+(?:para|de))?\s*[:\-–]?\s*/gi, ' · ')
    .replace(/(?:^|\s*·\s*)(?:compra\s+(?:(?:no|com)\s+)?(?:cart[aã]o\s+)?(?:de\s+)?(?:d[eé]bito|cr[eé]dito)|pagamento\s+(?:de\s+)?cart[aã]o)(?=\s*·|$)/gi, ' · ')
    .replace(/\bcp\s*:\s*\d+\s*[-–]\s*/gi, '')
    .replace(/\b(?:end\s*to\s*end|e2e|nsu|aut(?:oriza[cç][aã]o)?|id|c[oó]d(?:igo)?|doc(?:umento)?)\s*[:#-]?\s*[a-z0-9-]{5,}\b/gi, ' ')
    .replace(/\b(?=[a-z0-9-]{12,}\b)(?=[a-z0-9-]*\d)[a-z0-9-]+\b/gi, ' ')
    .replace(/\s*[·|]\s*/g, ' · ')
    .replace(/\s+/g, ' ')
    .trim()
  const operationalPrefix = /^(?:(?:pix(?:\s+(?:enviado|recebido))?(?:\s+(?:para|de))?)|(?:transfer[eê]ncia(?:\s+(?:enviada|recebida))?(?:\s+(?:para|de))?)|(?:compra\s+(?:(?:no|com)\s+)?(?:cart[aã]o\s+)?(?:de\s+)?(?:d[eé]bito|cr[eé]dito|debit|credit))|(?:(?:d[eé]bito|cr[eé]dito|debit|credit)(?:\s+em)?)|(?:pagamento\s+(?:de\s+)?cart[aã]o)|(?:sal[aá]rio\s+recebido(?:\s*[-–]\s*portabilidade)?)|(?:resgate|aplica[cç][aã]o|estorno|devolu[cç][aã]o|reembolso)|cart[aã]o)\s*(?:[-:·|]+\s*)?/i
  while (operationalPrefix.test(description)) description = description.replace(operationalPrefix, '').trim()
  description = description
    .replace(/^(?:lan[cç]amento|hist[oó]rico)\s*(?:[-:·|]+\s*)?/i, '')
    .replace(/^["'“”]+|["'“”]+$/g, '')
    .replace(/^(?:estorno|devolu[cç][aã]o|reembolso)\s+(?=no\s+estabelecimento)/i, '')
    .replace(/^cp\s*:\s*\d+\s*[-–]\s*/i, '')
    .replace(/^(?:\d{3,}\s+){2,3}(?=[a-zà-ÿ])/i, '')
    .replace(/^no\s+estabelecimento\s+n[aã]o\s+informado/i, 'Estabelecimento não informado')
    .replace(/^no\s+estabelecimento\s+/i, '')
    .replace(/^cdb\s+porq(?:uinho)?\s+obj(?:etivo)?\s+/i, 'Porquinho · ')
    .replace(/\bBANCO\s+INTER\s+S\s*A\b/i, 'Banco Inter')
    .replace(/\s+/g, ' ')
    .trim()
  const deduplicated = description.split(/\s*·\s*/).map((part) => part
    .replace(/^["'“”]+|["'“”]+$/g, '').trim()).filter(Boolean)
    .filter((part, index, all) => all.findIndex((candidate) => normalizedHeader(candidate) === normalizedHeader(part)) === index)
    .join(' · ')
  return (deduplicated || 'Movimentação importada').slice(0, 160)
}

// ── Construção de transação ───────────────────────────────────────
function transactionFromValues(
  dateValue: string,
  amountValue: string,
  description: string,
  balanceValue?: string | null,
  externalId?: string | null,
  timeValue = '',
  amountParser: (value: string) => bigint | null = parseBankAmount,
  requiresReview = false,
  sourceBank: SupportedStatementBank = 'inter',
): ParsedBankStatementTransaction | null {
  const moment = parseBankMoment(dateValue, timeValue)
  const signedAmount = amountParser(amountValue)
  if (!moment || signedAmount === null || signedAmount === 0n) return null
  const balance = balanceValue ? parseBankAmount(balanceValue) : null
  const movementType = detectBankMovementType(description, signedAmount)
  const paymentMethod = detectBankPaymentMethod(description)
  const isInternalTransfer = movementType === 'vault_deposit' || movementType === 'vault_withdrawal'
  const isTransfer = isInternalTransfer
    || movementType === 'transfer_sent'
    || movementType === 'transfer_received'
    || /\b(?:ted|doc|transferencia|transfer)\b/.test(normalizedHeader(description))
  return {
    kind: signedAmount < 0n ? 'expense' : 'income',
    classification: movementType === 'refund'
      ? 'refund'
      : isTransfer ? 'transfer' : signedAmount < 0n ? 'expense' : 'income',
    amount: centsToStorage(signedAmount < 0n ? -signedAmount : signedAmount),
    date: moment.date,
    occurredAt: moment.occurredAt,
    description: cleanBankDescription(description),
    balance: balance === null ? null : centsToStorage(balance),
    externalId: externalId?.trim() || null,
    sourceBank,
    paymentMethod,
    movementType,
    isInternalTransfer,
    suggestedCardLink: movementType === 'debit_purchase' || movementType === 'credit_purchase' || movementType === 'card_purchase',
    requiresReview,
  }
}

// ── CSV / Delimitado ──────────────────────────────────────────────
function parseDelimited(content: string, delimiter: string) {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  for (let index = 0; index < content.length; index += 1) {
    const character = content[index]
    if (character === '"') {
      if (quoted && content[index + 1] === '"') { field += '"'; index += 1 }
      else quoted = !quoted
    } else if (character === delimiter && !quoted) {
      row.push(field); field = ''
    } else if ((character === '\n' || character === '\r') && !quoted) {
      if (character === '\r' && content[index + 1] === '\n') index += 1
      row.push(field); field = ''
      if (row.some((item) => item.trim())) rows.push(row)
      row = []
    } else field += character
  }
  row.push(field)
  if (row.some((item) => item.trim())) rows.push(row)
  return rows
}

function headerIndex(headers: string[], aliases: string[]) {
  for (const alias of aliases) {
    const exact = headers.findIndex((header) => header === alias)
    if (exact >= 0) return exact
  }
  for (const alias of aliases) {
    const partial = headers.findIndex((header) => header.includes(alias))
    if (partial >= 0) return partial
  }
  return -1
}

function delimitedColumnIndexes(headers: string[]) {
  return {
    date: headerIndex(headers, [
      'data lancamento', 'data do lancamento', 'data movimento', 'data do movimento',
      'data transacao', 'data da transacao', 'data inclusao', 'data entrada', 'data operacao', 'data', 'date',
    ]),
    time: headerIndex(headers, ['hora lancamento', 'horario', 'hora', 'time']),
    amount: headerIndex(headers, [
      'valor lancamento', 'valor do lancamento', 'valor transacao', 'valor da transacao',
      'valor movimentacao', 'valor da movimentacao', 'valor operacao', 'valor', 'amount',
    ]),
    debit: headerIndex(headers, ['valor debito', 'debitos', 'debito', 'saidas', 'saida', 'withdrawal']),
    credit: headerIndex(headers, ['valor credito', 'creditos', 'credito', 'entradas', 'entrada', 'deposit']),
    balance: headerIndex(headers, [
      'saldo apos lancamento', 'saldo apos movimento', 'saldo disponivel', 'saldo atual',
      'saldo resultante', 'saldo da conta', 'saldo', 'balance',
    ]),
    history: headerIndex(headers, ['historico', 'lancamento', 'tipo transacao', 'tipo de transacao', 'transaction type', 'tipo']),
    title: headerIndex(headers, ['titulo', 'nome da transacao']),
    description: headerIndex(headers, [
      'descricao transacao', 'descricao da transacao', 'descricao complementar',
      'descricao', 'detalhes', 'memo', 'favorecido', 'estabelecimento', 'nome',
    ]),
    operation: headerIndex(headers, [
      'tipo operacao', 'tipo de operacao', 'natureza operacao', 'natureza',
      'credito debito', 'debito credito', 'operacao',
    ]),
    externalId: headerIndex(headers, [
      'identificador', 'id transacao', 'id da transacao', 'codigo transacao',
      'txid', 'end to end', 'fitid',
    ]),
  }
}

// Correção 1: escolha de delimitador validando o cabeçalho
function findStatementTable(content: string) {
  let best: { rows: string[][]; headerRowIndex: number; width: number } | null = null
  for (const delimiter of [';', '\t', ',']) {
    const rows = parseDelimited(content, delimiter)
    const headerRowIndex = rows.slice(0, 30).findIndex((row) => {
      const indexes = delimitedColumnIndexes(row.map(normalizedHeader))
      return indexes.date >= 0 && (indexes.amount >= 0 || indexes.debit >= 0 || indexes.credit >= 0)
    })
    if (headerRowIndex < 0) continue
    const width = rows[headerRowIndex].length
    if (!best || width > best.width) best = { rows, headerRowIndex, width }
  }
  return best
}

// Correção 2: saldo final respeitando a ordem do arquivo
function closingBalanceFrom(transactions: ParsedBankStatementTransaction[]) {
  const withBalance = transactions.filter((transaction) => transaction.balance !== null)
  if (!withBalance.length) return { closingBalance: null, closingBalanceDate: null, ambiguousOrder: false }

  const descending = transactions[0].date > transactions[transactions.length - 1].date
  const undeterminable = transactions[0].date === transactions[transactions.length - 1].date
  const stamp = (transaction: ParsedBankStatementTransaction) => transaction.occurredAt ?? `${transaction.date}T00:00:00`

  let best = withBalance[0]
  for (const transaction of withBalance) {
    if (transaction.date > best.date) best = transaction
    else if (transaction.date === best.date) {
      if (transaction.occurredAt && best.occurredAt) {
        if (stamp(transaction) >= stamp(best)) best = transaction
      } else if (!descending) {
        best = transaction
      }
    }
  }

  const sameDay = withBalance.filter((transaction) => transaction.date === best.date)
  return {
    closingBalance: best.balance,
    closingBalanceDate: best.date,
    ambiguousOrder: undeterminable && sameDay.length > 1 && sameDay.some((transaction) => !transaction.occurredAt),
  }
}

function amountHasExplicitSign(value: string) {
  const normalized = value.replace(/(?:R\$|BRL)/gi, '').replace(/\s/g, '')
  return normalized.startsWith('+') || normalized.startsWith('-')
    || normalized.endsWith('-') || (normalized.startsWith('(') && normalized.endsWith(')'))
}

function delimitedDirection(row: string[], indexes: ReturnType<typeof delimitedColumnIndexes>) {
  const operation = normalizedHeader(indexes.operation >= 0 ? row[indexes.operation] ?? '' : '')
  if (/^(?:d|debito|debit|saida|outgoing)$/.test(operation)) return -1
  if (/^(?:c|credito|credit|entrada|incoming)$/.test(operation)) return 1

  const context = normalizedHeader([
    indexes.history >= 0 ? row[indexes.history] : '',
    indexes.title >= 0 ? row[indexes.title] : '',
  ].filter(Boolean).join(' '))
  if (/\b(?:salario|pix recebido|transferencia recebida|credito recebido|resgate|estorno|reembolso|devolucao)\b/.test(context)) return 1
  if (/\b(?:pix enviado|transferencia enviada|debito efetuado|compra|pagamento|aplicacao|tarifa|taxa|saque)\b/.test(context)) return -1
  return 0
}

function delimitedAmount(row: string[], indexes: ReturnType<typeof delimitedColumnIndexes>) {
  const amount = indexes.amount >= 0 ? row[indexes.amount]?.trim() : ''
  if (amount) {
    const parsed = parseBankAmount(amount)
    if (amountHasExplicitSign(amount) && parsed !== null) {
      return { value: amount, requiresReview: false }
    }
    if (parsed === null) {
      return { value: amount, requiresReview: true }
    }
    const direction = delimitedDirection(row, indexes)
    return {
      value: direction < 0 ? `-${amount}` : amount,
      requiresReview: direction === 0,
    }
  }
  const debit = indexes.debit >= 0 ? row[indexes.debit]?.trim() : ''
  if (debit && parseBankAmount(debit) !== null) {
    return { value: debit.startsWith('-') ? debit : `-${debit}`, requiresReview: false }
  }
  const credit = indexes.credit >= 0 ? row[indexes.credit]?.trim() : ''
  return { value: credit ?? '', requiresReview: false }
}

export function parseDelimitedStatement(content: string, fileName = 'extrato.csv'): ParsedBankStatement {
  const cleanContent = stripBom(content)
  const table = findStatementTable(cleanContent)
  if (!table) throw new Error('Não encontrei as colunas de data e valor. Use um CSV/TSV com cabeçalho.')
  const { rows, headerRowIndex } = table
  if (rows.length < 2) throw new Error('O arquivo não possui cabeçalho e lançamentos reconhecíveis.')

  const indexes = delimitedColumnIndexes(rows[headerRowIndex].map(normalizedHeader))
  const dataRows = rows.slice(headerRowIndex + 1)
  const parsedRows = dataRows.map((row) => {
    const amount = delimitedAmount(row, indexes)
    return transactionFromValues(
      row[indexes.date] ?? '', amount.value,
      [row[indexes.history], row[indexes.title], row[indexes.description]].filter(Boolean).join(' · '),
      indexes.balance >= 0 ? row[indexes.balance] : null,
      indexes.externalId >= 0 ? row[indexes.externalId] : null,
      indexes.time >= 0 ? row[indexes.time] : '',
      parseBankAmount,
      amount.requiresReview,
    )
  })
  const transactions = parsedRows.filter((item): item is ParsedBankStatementTransaction => item !== null)
    .slice(0, MAX_IMPORT_ROWS)
  if (!transactions.length) throw new Error('Nenhum lançamento válido foi encontrado no arquivo.')
  const closing = closingBalanceFrom(transactions)
  const warnings: string[] = []
  const skippedRows = Math.max(0, dataRows.length - transactions.length)
  if (skippedRows > 0) warnings.push(`${skippedRows} linha(s) não foram reconhecidas como lançamento e ficaram fora da importação.`)
  if (dataRows.length > MAX_IMPORT_ROWS) warnings.push(`Somente os primeiros ${MAX_IMPORT_ROWS} lançamentos foram carregados.`)
  if (closing.ambiguousOrder) warnings.push('O saldo final vem de lançamentos no mesmo dia sem horário; confira a conciliação.')
  return {
    format: 'csv', fileName, transactions,
    closingBalance: closing.closingBalance,
    closingBalanceDate: closing.closingBalanceDate,
    skippedRows,
    warnings,
  }
}

// ── OFX ───────────────────────────────────────────────────────────
function ofxValue(block: string, tag: string) {
  return new RegExp(`<${tag}>\\s*([^<\\r\\n]+)`, 'i').exec(block)?.[1]?.trim() ?? ''
}

export function parseOfxStatement(content: string, fileName = 'extrato.ofx'): ParsedBankStatement {
  const transactions: ParsedBankStatementTransaction[] = []
  const blocks = content.match(/<STMTTRN>[\s\S]*?(?=<STMTTRN>|<\/BANKTRANLIST>|$)/gi) ?? []
  for (const block of blocks.slice(0, MAX_IMPORT_ROWS)) {
    // Correção 4: TRNTYPE não contamina a descrição; usa só como fallback
    const description = [ofxValue(block, 'NAME'), ofxValue(block, 'MEMO')].filter(Boolean).join(' · ')
      || ofxValue(block, 'TRNTYPE')
    const transaction = transactionFromValues(
      ofxValue(block, 'DTPOSTED'), ofxValue(block, 'TRNAMT'), description,
      null, ofxValue(block, 'FITID'), '', parseOfxAmount,
    )
    if (transaction) transactions.push(transaction)
  }
  if (!transactions.length) throw new Error('Nenhum lançamento válido foi encontrado no OFX.')

  // Correção 4: saldo vem do LEDGERBAL, não do AVAILBAL
  const ledger = /<LEDGERBAL>[\s\S]*?(?=<AVAILBAL>|<\/LEDGERBAL>|<\/STMTRS>|$)/i.exec(content)?.[0] ?? content
  const ledgerBalance = parseOfxAmount(ofxValue(ledger, 'BALAMT'))
  const ledgerDate = parseBankMoment(ofxValue(ledger, 'DTASOF') || ofxValue(content, 'DTEND'))?.date ?? null

  const skippedRows = Math.max(0, blocks.length - transactions.length)
  const warnings: string[] = []
  if (skippedRows > 0) warnings.push(`${skippedRows} lançamento(s) OFX inválido(s) foram ignorados.`)
  if (blocks.length > MAX_IMPORT_ROWS) warnings.push(`Somente os primeiros ${MAX_IMPORT_ROWS} lançamentos foram carregados.`)
  return {
    format: 'ofx', fileName, transactions,
    closingBalance: ledgerBalance === null ? null : centsToStorage(ledgerBalance),
    closingBalanceDate: ledgerDate,
    skippedRows,
    warnings,
  }
}

// ── PDF textual ───────────────────────────────────────────────────
// Correção 5: regex robusta — aceita R$ -50,00 e ignora pedaços de CNPJ
const MONEY_SOURCE = String.raw`(?<![\d.,/])[-+]?\s*(?:R\$\s*)?[-+]?\s*(?:\d{1,3}(?:\.\d{3})+|\d+)[,.]\d{2}(?!\d)`
const moneyRegex = () => new RegExp(MONEY_SOURCE, 'g')

const PORTUGUESE_MONTHS: Record<string, number> = {
  janeiro: 1, jan: 1,
  fevereiro: 2, fev: 2,
  marco: 3, mar: 3,
  abril: 4, abr: 4,
  maio: 5, mai: 5,
  junho: 6, jun: 6,
  julho: 7, jul: 7,
  agosto: 8, ago: 8,
  setembro: 9, set: 9,
  outubro: 10, out: 10,
  novembro: 11, nov: 11,
  dezembro: 12, dez: 12,
}

function textDateHeader(line: string) {
  const normalized = normalizedHeader(line)
  const writtenDate = /\b(\d{1,2})\s+de\s+(janeiro|jan|fevereiro|fev|marco|mar|abril|abr|maio|mai|junho|jun|julho|jul|agosto|ago|setembro|set|outubro|out|novembro|nov|dezembro|dez)\s+de\s+(\d{4})\b/.exec(normalized)
  const numericDate = /\b(\d{2}[/-]\d{2}[/-]\d{4}|\d{4}-\d{2}-\d{2})\b/.exec(line)
  const isDailyHeader = Boolean(writtenDate) || (/\bsaldo\s+do\s+dia\b/.test(normalized) && Boolean(numericDate))
  if (!isDailyHeader) return null

  const dateValue = writtenDate
    ? `${writtenDate[1].padStart(2, '0')}/${String(PORTUGUESE_MONTHS[writtenDate[2]]).padStart(2, '0')}/${writtenDate[3]}`
    : numericDate?.[1] ?? ''
  const moment = parseBankMoment(dateValue)
  if (!moment) return null
  const balanceMatch = /\bsaldo\s+do\s+dia\b/.test(normalized)
    ? [...line.matchAll(moneyRegex())].at(-1)?.[0] ?? null
    : null
  const balance = balanceMatch ? parseBankAmount(balanceMatch) : null
  return {
    date: moment.date,
    balance: balance === null ? null : centsToStorage(balance),
  }
}

// Correção 6: filtro de linhas de lixo
const IGNORED_TEXT_LINE = /^(?:saldo|total|periodo|extrato|conta\s*(?:corrente|\d|:)|agencia|cpf|cnpj|solicitado|pagina|fale|sac|ouvidoria|data\b|valor\b|descricao|historico)/
const OUTFLOW_TYPES = ['vault_deposit', 'debit_purchase', 'credit_purchase', 'card_purchase', 'pix_sent', 'transfer_sent', 'fee']
const INFLOW_TYPES = ['salary', 'vault_withdrawal', 'refund', 'pix_received', 'transfer_received']

function transactionFromText(dateValue: string, rest: string, usesSigns: boolean) {
  const timeMatch = /^\s+(\d{1,2}:\d{2}(?::\d{2})?)\b/.exec(rest)
  const moneyMatches = [...rest.matchAll(moneyRegex())]
  if (!moneyMatches.length) return null
  const amountMatch = moneyMatches.length >= 2 ? moneyMatches[moneyMatches.length - 2] : moneyMatches[0]
  const balanceMatch = moneyMatches.length >= 2 ? moneyMatches[moneyMatches.length - 1] : null
  const description = rest.slice(timeMatch?.[0].length ?? 0, amountMatch.index).replace(/[|\t]+/g, ' ')
  const parsedAmount = parseBankAmount(amountMatch[0])
  if (parsedAmount === null) return null
  const movementType = detectBankMovementType(description, parsedAmount)
  let amountValue = amountMatch[0]
  let requiresReview = false
  if (!amountHasExplicitSign(amountValue)) {
    if (OUTFLOW_TYPES.includes(movementType)) amountValue = `-${amountValue}`
    else if (INFLOW_TYPES.includes(movementType) || usesSigns) { /* entrada */ }
    else requiresReview = true
  }
  return transactionFromValues(
    dateValue, amountValue, description, balanceMatch?.[0] ?? null, null, timeMatch?.[1] ?? '',
    parseBankAmount, requiresReview,
  )
}

export function parseStatementTextLines(lines: string[], fileName = 'extrato.pdf'): ParsedBankStatement {
  const physical = lines.flatMap((line) => line.split(/\r?\n/)).map((line) => line.replace(/\s+/g, ' ').trim()).filter(Boolean)
  // Se o PDF usa sinal explícito em algum valor, valor sem sinal = entrada
  const usesSigns = physical.some((line) => !textDateHeader(line)
    && [...line.matchAll(moneyRegex())].some((match) => /[-+]/.test(match[0])))

  const transactions: ParsedBankStatementTransaction[] = []
  let currentDate = ''
  let pending: string[] = []
  let headerBalance: string | null = null
  let headerBalanceDate = ''
  let truncated = false

  for (const line of physical) {
    const header = textDateHeader(line)
    if (header) {
      currentDate = header.date
      pending = []
      if (header.balance !== null && header.date >= headerBalanceDate) {
        headerBalanceDate = header.date
        headerBalance = header.balance
      }
      continue
    }

    // Correção 6: data só conta se estiver no início da linha
    const dateMatch = /^(\d{2}[/-]\d{2}[/-]\d{4}|\d{4}-\d{2}-\d{2})\b/.exec(line)
    let transaction: ParsedBankStatementTransaction | null
    if (dateMatch) {
      transaction = transactionFromText(dateMatch[0], line.slice(dateMatch[0].length), usesSigns)
      if (transaction) currentDate = transaction.date
      pending = []
    } else {
      if (!currentDate || IGNORED_TEXT_LINE.test(normalizedHeader(line))) continue
      if (!moneyRegex().test(line)) {
        pending.push(line)
        if (pending.length > 3) pending.shift()
        continue
      }
      const rest = pending.length ? `${pending.join(' ')} ${line}` : line
      transaction = transactionFromText(currentDate, rest, usesSigns)
      pending = []
    }
    if (transaction) transactions.push(transaction)
    if (transactions.length >= MAX_IMPORT_ROWS) { truncated = true; break }
  }

  if (!transactions.length) {
    throw new Error('Não encontrei lançamentos no PDF. Use um extrato com texto selecionável; PDFs escaneados precisam de OCR.')
  }
  const latestTransactionDate = transactions.reduce((latest, transaction) => (transaction.date > latest ? transaction.date : latest), '')
  const transactionClosing = closingBalanceFrom(transactions)
  const hasRecentDailyBalance = headerBalance !== null && headerBalanceDate >= latestTransactionDate
  const warnings: string[] = []
  if (transactionClosing.ambiguousOrder) warnings.push('O saldo final vem de lançamentos no mesmo dia sem horário; confira a conciliação.')
  if (truncated) warnings.push(`Somente os primeiros ${MAX_IMPORT_ROWS} lançamentos foram carregados.`)
  return {
    format: 'pdf', fileName, transactions,
    closingBalance: hasRecentDailyBalance ? headerBalance : transactionClosing.closingBalance,
    closingBalanceDate: hasRecentDailyBalance ? headerBalanceDate : transactionClosing.closingBalanceDate,
    skippedRows: 0,
    warnings,
  }
}

// ── Extração de PDF ───────────────────────────────────────────────
async function extractPdfLines(buffer: ArrayBuffer): Promise<string[]> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl
  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(buffer) })
  const document = await loadingTask.promise
  const lines: string[] = []
  for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
    const page = await document.getPage(pageNumber)
    const content = await page.getTextContent()
    const positioned = content.items
      .filter((item): item is typeof item & { str: string; transform: number[] } =>
        'str' in item && 'transform' in item && Boolean(item.str.trim()))
      .map((item) => ({ text: item.str.trim(), x: item.transform[4], y: item.transform[5] }))
      .sort((a, b) => Math.abs(b.y - a.y) > PDF_Y_TOLERANCE ? b.y - a.y : a.x - b.x)
    let current: { y: number; parts: string[] } | null = null
    for (const item of positioned) {
      // Correção 7: tolerância maior no eixo Y
      if (!current || Math.abs(current.y - item.y) > PDF_Y_TOLERANCE) {
        if (current) lines.push(current.parts.join(' '))
        current = { y: item.y, parts: [item.text] }
      } else current.parts.push(item.text)
    }
    if (current) lines.push(current.parts.join(' '))
  }
  await loadingTask.destroy()
  return lines
}

// ── Entrada principal ─────────────────────────────────────────────
export async function parseBankStatementFile(file: File, bank: SupportedStatementBank = 'inter'): Promise<ParsedBankStatement> {
  if (file.size > MAX_STATEMENT_BYTES) throw new Error('O extrato deve ter no máximo 12 MB.')
  const extension = file.name.split('.').pop()?.toLowerCase()
  const buffer = await file.arrayBuffer()
  const signature = new TextDecoder('ascii').decode(buffer.slice(0, 8))
  let statement: ParsedBankStatement

  if (extension === 'pdf' || file.type === 'application/pdf' || signature.startsWith('%PDF-')) {
    const lines = await extractPdfLines(buffer)
    if (lines.length < MIN_PDF_TEXT_LINES) {
      throw new Error('O PDF parece ser escaneado (imagem). Use um extrato com texto selecionável ou aplique OCR antes de importar.')
    }
    statement = parseStatementTextLines(lines, file.name)
  } else {
    const content = decodeStatement(buffer)
    statement = extension === 'ofx' || extension === 'qfx' || /<OFX[>\s]/i.test(content)
      ? parseOfxStatement(content, file.name)
      : parseDelimitedStatement(content, file.name)
  }

  if (bank === 'nubank') {
    statement.warnings.unshift('Importação do Nubank em beta: confira a prévia antes de confirmar.')
  }
  statement.transactions = statement.transactions.map((transaction) => ({ ...transaction, sourceBank: bank }))
  return statement
}

// ── Duplicatas ────────────────────────────────────────────────────
export function duplicateStatementRows(
  rows: ParsedBankStatementTransaction[],
  existing: Transaction[],
) {
  const existingCounts = new Map<string, number>()
  const existingExternalIds = new Set<string>()
  existing.forEach((transaction) => {
    if (transaction.sourceBank && transaction.externalId) {
      existingExternalIds.add(`${transaction.sourceBank}|${transaction.externalId.trim().toLocaleLowerCase('en-US')}`)
    }
    const signature = statementTransactionSignature(transaction)
    existingCounts.set(signature, (existingCounts.get(signature) ?? 0) + 1)
  })
  const seen = new Map<string, number>()
  const seenExternalIds = new Set<string>()
  return rows.map((row) => {
    if (row.sourceBank && row.externalId) {
      const externalKey = `${row.sourceBank}|${row.externalId.trim().toLocaleLowerCase('en-US')}`
      const duplicate = existingExternalIds.has(externalKey) || seenExternalIds.has(externalKey)
      seenExternalIds.add(externalKey)
      if (duplicate) return true
    }
    const signature = statementTransactionSignature(row)
    const occurrence = (seen.get(signature) ?? 0) + 1
    seen.set(signature, occurrence)
    return occurrence <= (existingCounts.get(signature) ?? 0)
  })
}

export function statementFormatLabel(format: BankStatementFormat) {
  return ({ csv: 'CSV/planilha', ofx: 'OFX', pdf: 'PDF textual' })[format]
}
