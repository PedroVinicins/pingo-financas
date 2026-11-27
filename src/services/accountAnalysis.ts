import type { Category, Transaction, TransactionType } from '../types/finance'
import { amountToCents } from '../utils/money'

export type AnalysisSeverity = 'critical' | 'warning' | 'info' | 'positive'
export type SpendingTimeBucketId = 'dawn' | 'morning' | 'afternoon' | 'night' | 'unknown'

export interface AnalysisAlert {
  id: string
  severity: AnalysisSeverity
  title: string
  message: string
}

export interface CategoryFlowAnalysis {
  id: string
  categoryId: string | null
  kind: TransactionType
  name: string
  color: string
  amountCents: bigint
  transactionCount: number
  percentage: number
}

export interface SpendingTimeAnalysis {
  id: SpendingTimeBucketId
  label: string
  amountCents: bigint
  transactionCount: number
  percentage: number
}

export interface AccountAnalysis {
  periodKey: string
  transactionCount: number
  incomeCount: number
  expenseCount: number
  refundCount: number
  transferCount: number
  incomeCents: bigint
  expenseCents: bigint
  refundCents: bigint
  netExpenseCents: bigint
  netCents: bigint
  savingsRate: number | null
  averageExpenseCents: bigint
  medianExpenseCents: bigint
  largestExpense: Transaction | null
  fixedExpenseCents: bigint
  categoryFlows: CategoryFlowAnalysis[]
  spendingByTime: SpendingTimeAnalysis[]
  alerts: AnalysisAlert[]
  headline: string
  notificationKey: string
}

export interface AccountAnalysisInput {
  transactions: Transaction[]
  categories: Category[]
  year: number
  month: number
  formatMoney: (value: bigint) => string
}

const TIME_BUCKETS: Array<{ id: SpendingTimeBucketId; label: string; from: number; to: number }> = [
  { id: 'dawn', label: 'Madrugada · 00h–05h', from: 0, to: 5 },
  { id: 'morning', label: 'Manhã · 06h–11h', from: 6, to: 11 },
  { id: 'afternoon', label: 'Tarde · 12h–17h', from: 12, to: 17 },
  { id: 'night', label: 'Noite · 18h–23h', from: 18, to: 23 },
  { id: 'unknown', label: 'Horário não informado', from: -1, to: -1 },
]

const UNLINKED_REFUNDS_ID = 'unlinked-refunds'
const HAS_UTC_OFFSET = /(?:Z|[+-]\d{2}:?\d{2})$/i

// Cada transação é convertida uma única vez por render, em vez de várias vezes por função.
const centsCache = new WeakMap<Transaction, bigint>()
function centsOf(transaction: Transaction) {
  let cents = centsCache.get(transaction)
  if (cents === undefined) {
    cents = amountToCents(transaction.amount)
    centsCache.set(transaction, cents)
  }
  return cents
}

function sum(items: Transaction[]) {
  return items.reduce((total, item) => total + centsOf(item), 0n)
}

function compareDesc(a: bigint, b: bigint) {
  return a > b ? -1 : a < b ? 1 : 0
}

/** Percentual com sinal e duas casas; `null` quando não há base. */
function signedPercentage(amount: bigint, total: bigint) {
  return total > 0n ? Number((amount * 10_000n) / total) / 100 : null
}

function percentage(amount: bigint, total: bigint) {
  return signedPercentage(amount, total) ?? 0
}

function transactionHour(transaction: Transaction) {
  const value = transaction.occurredAt
  if (!value) return null
  // Com fuso explícito (Z ou +03:00) a hora do texto não é a hora local do usuário.
  if (HAS_UTC_OFFSET.test(value)) {
    const date = new Date(value)
    return Number.isNaN(date.getTime()) ? null : date.getHours()
  }
  const match = value.match(/T(\d{2}):/)
  if (!match) return null
  const hour = Number(match[1])
  return Number.isInteger(hour) && hour >= 0 && hour <= 23 ? hour : null
}

function severityRank(severity: AnalysisSeverity) {
  return ({ critical: 0, warning: 1, info: 2, positive: 3 })[severity]
}

interface FlowBucket {
  categoryId: string | null
  kind: TransactionType
  amount: bigint
  count: number
}

export function analyzeAccount(input: AccountAnalysisInput): AccountAnalysis {
  const periodKey = `${input.year}-${String(input.month).padStart(2, '0')}`
  const transactions = input.transactions.filter((transaction) => transaction.date.startsWith(periodKey))
  const classificationOf = (transaction: Transaction) => transaction.classification ?? transaction.kind
  const incomes = transactions.filter((transaction) => classificationOf(transaction) === 'income')
  const expenses = transactions.filter((transaction) => classificationOf(transaction) === 'expense')
  const refunds = transactions.filter((transaction) => classificationOf(transaction) === 'refund')
  const transfers = transactions.filter((transaction) => classificationOf(transaction) === 'transfer')

  const incomeCents = sum(incomes)
  const expenseCents = sum(expenses)
  const refundCents = sum(refunds)
  const netExpenseCents = expenseCents - refundCents
  const netCents = incomeCents - netExpenseCents
  const savingsRate = signedPercentage(netCents, incomeCents)

  const expenseAmounts = expenses.map(centsOf).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
  const middle = Math.floor(expenseAmounts.length / 2)
  const medianExpenseCents = expenseAmounts.length === 0
    ? 0n
    : expenseAmounts.length % 2 === 1
      ? expenseAmounts[middle]
      : (expenseAmounts[middle - 1] + expenseAmounts[middle]) / 2n
  const largestExpense = [...expenses].sort((a, b) => compareDesc(centsOf(a), centsOf(b)))[0] ?? null
  const fixedExpenseCents = sum(expenses.filter((item) => item.recurrence === 'fixed'))

  // ── Fluxo por categoria ────────────────────────────────────────────────
  const flows = new Map<string, FlowBucket>()
  const addToFlow = (key: string, categoryId: string | null, kind: TransactionType, amount: bigint, count: number) => {
    const current = flows.get(key) ?? { categoryId, kind, amount: 0n, count: 0 }
    current.amount += amount
    current.count += count
    flows.set(key, current)
  }
  for (const transaction of [...incomes, ...expenses]) {
    addToFlow(
      transaction.categoryId ?? `uncategorized:${transaction.kind}`,
      transaction.categoryId, transaction.kind, centsOf(transaction), 1,
    )
  }
  const originalsById = new Map(input.transactions.map((item) => [item.id, item]))
  for (const refund of refunds) {
    const original = refund.relatedTransactionId ? originalsById.get(refund.relatedTransactionId) : undefined
    if (original && classificationOf(original) === 'expense') {
      // Abate da categoria da compra original, sem inflar a contagem de compras.
      addToFlow(
        original.categoryId ?? `uncategorized:${original.kind}`,
        original.categoryId, 'expense', -centsOf(refund), 0,
      )
    } else {
      // Reembolso sem compra de origem: aparece à parte, e as categorias continuam somando o gasto líquido.
      addToFlow(UNLINKED_REFUNDS_ID, null, 'expense', -centsOf(refund), 1)
    }
  }
  // A base dos percentuais é a soma das categorias positivas, então elas sempre fecham 100%.
  const positiveTotal = (kind: TransactionType) => [...flows.values()]
    .filter((item) => item.kind === kind && item.amount > 0n)
    .reduce((total, item) => total + item.amount, 0n)
  const incomeBase = positiveTotal('income')
  const expenseBase = positiveTotal('expense')
  const categoriesById = new Map(input.categories.map((item) => [item.id, item]))

  const categoryFlows: CategoryFlowAnalysis[] = [...flows.entries()].map(([id, total]) => {
    const category = total.categoryId ? categoriesById.get(total.categoryId) : undefined
    const unlinked = id === UNLINKED_REFUNDS_ID
    return {
      id,
      categoryId: total.categoryId,
      kind: total.kind,
      name: unlinked
        ? 'Reembolsos sem vínculo'
        : category?.name ?? (total.kind === 'income' ? 'Entrada sem categoria' : 'Saída sem categoria'),
      color: unlinked ? '#64748B' : category?.color ?? (total.kind === 'income' ? '#10B981' : '#F43F5E'),
      amountCents: total.amount,
      transactionCount: total.count,
      percentage: total.amount > 0n ? percentage(total.amount, total.kind === 'income' ? incomeBase : expenseBase) : 0,
    }
  }).sort((a, b) => a.kind !== b.kind
    ? (a.kind === 'income' ? -1 : 1)
    : compareDesc(a.amountCents, b.amountCents) || a.name.localeCompare(b.name, 'pt-BR'))

  // ── Gastos por horário ─────────────────────────────────────────────────
  const timeTotals = new Map<SpendingTimeBucketId, { amount: bigint; count: number }>(
    TIME_BUCKETS.map((bucket) => [bucket.id, { amount: 0n, count: 0 }]),
  )
  const unknownBucket = TIME_BUCKETS[TIME_BUCKETS.length - 1]
  for (const transaction of expenses) {
    const hour = transactionHour(transaction)
    const bucket = hour === null
      ? unknownBucket
      : TIME_BUCKETS.find((item) => item.id !== 'unknown' && hour >= item.from && hour <= item.to) ?? unknownBucket
    const total = timeTotals.get(bucket.id)!
    total.amount += centsOf(transaction)
    total.count += 1
  }
  const spendingByTime: SpendingTimeAnalysis[] = TIME_BUCKETS.map((bucket) => {
    const total = timeTotals.get(bucket.id)!
    return {
      id: bucket.id,
      label: bucket.label,
      amountCents: total.amount,
      transactionCount: total.count,
      percentage: percentage(total.amount, expenseCents),
    }
  })

  // ── Alertas ────────────────────────────────────────────────────────────
  const alerts: AnalysisAlert[] = []
  if (transactions.length === 0) {
    alerts.push({
      id: 'empty-period', severity: 'info', title: 'Período sem dados',
      message: 'Registre entradas e saídas para comparar categorias, valores e horários.',
    })
  } else if (expenses.length === 0) {
    if (refunds.length > 0) {
      alerts.push({
        id: 'refunds-without-expenses', severity: 'info', title: 'Reembolsos sem compras no período',
        message: `Entraram ${input.formatMoney(refundCents)} em reembolsos. Eles aumentam o saldo, mas não são tratados como renda.`,
      })
    } else if (incomes.length === 0) {
      // Só transferências: nada entra nos totais de renda ou gastos.
      alerts.push({
        id: 'only-transfers', severity: 'info', title: 'Movimentações classificadas como transferências',
        message: `${transfers.length} transferência(s) não entram nos totais de renda ou gastos.`,
      })
    } else {
      alerts.push({
        id: 'no-expenses', severity: 'positive', title: 'Nenhuma saída registrada',
        message: `Há ${input.formatMoney(incomeCents)} em entradas e nenhuma despesa neste período.`,
      })
    }
  } else {
    if (incomeCents === 0n) {
      alerts.push({
        id: 'expenses-without-income', severity: 'warning', title: 'Saídas sem entradas registradas',
        message: `Existem ${input.formatMoney(expenseCents)} em despesas, mas nenhuma receita no período. Confira se as entradas estão atualizadas.`,
      })
    } else if (netExpenseCents > incomeCents) {
      alerts.push({
        id: 'period-deficit', severity: 'critical', title: 'As saídas passaram das entradas',
        message: `O período está negativo em ${input.formatMoney(-netCents)}. Revise primeiro as maiores despesas e compromissos fixos.`,
      })
    } else if (savingsRate !== null && savingsRate < 10) {
      alerts.push({
        id: 'low-savings', severity: 'warning', title: 'Pouca margem entre entrada e saída',
        message: `Sobrou ${input.formatMoney(netCents)}, equivalente a ${savingsRate.toFixed(0)}% das entradas.`,
      })
    }

    if (incomeCents > 0n && fixedExpenseCents * 100n >= incomeCents * 50n) {
      alerts.push({
        id: 'high-fixed-costs', severity: 'warning', title: 'Custos fixos pressionando a renda',
        message: `${input.formatMoney(fixedExpenseCents)} das saídas são fixas e já comprometem pelo menos metade das entradas.`,
      })
    }

    const expenseCategories = categoryFlows.filter((item) => item.kind === 'expense' && item.amountCents > 0n)
    const topExpenseCategory = expenseCategories[0]
    // Com uma única categoria, 100% de concentração não diz nada: só alerta se houver comparação.
    if (topExpenseCategory && expenses.length >= 2 && expenseCategories.length >= 2 && topExpenseCategory.percentage >= 45) {
      alerts.push({
        id: `category-concentration:${topExpenseCategory.categoryId ?? 'none'}`,
        severity: 'warning', title: `Gasto concentrado em ${topExpenseCategory.name}`,
        message: `${topExpenseCategory.percentage.toFixed(0)}% das saídas (${input.formatMoney(topExpenseCategory.amountCents)}) estão nessa categoria.`,
      })
    }

    // A base é só o gasto com horário conhecido; senão despesas sem hora diluem o percentual.
    const unknownTime = spendingByTime.find((item) => item.id === 'unknown')!
    const knownExpenseCents = expenseCents - unknownTime.amountCents
    const offHours = spendingByTime.filter((item) => item.id === 'dawn' || item.id === 'night')
    const offHoursAmount = offHours.reduce((total, item) => total + item.amountCents, 0n)
    const offHoursCount = offHours.reduce((total, item) => total + item.transactionCount, 0)
    const offHoursPercentage = percentage(offHoursAmount, knownExpenseCents)
    if (offHoursCount >= 3 && offHoursPercentage >= 35) {
      alerts.push({
        id: 'off-hours-spending', severity: 'warning', title: 'Muitas saídas à noite ou de madrugada',
        message: `${input.formatMoney(offHoursAmount)} (${offHoursPercentage.toFixed(0)}%) saíram entre 18h e 05h. Veja se esse padrão era esperado.`,
      })
    }

    if (largestExpense && incomeCents > 0n) {
      const largestAmount = centsOf(largestExpense)
      if (largestAmount * 100n >= incomeCents * 25n) alerts.push({
        // O id da transação evita que duas despesas grandes da mesma categoria dividam a chave de notificação.
        id: `large-expense:${largestExpense.id}`, severity: 'warning', title: 'Uma saída teve grande impacto',
        message: `“${largestExpense.description}” foi de ${input.formatMoney(largestAmount)}, pelo menos 25% das entradas do período.`,
      })
    }

    if (unknownTime.transactionCount > 0 && unknownTime.transactionCount * 2 >= expenses.length) alerts.push({
      id: 'missing-times', severity: 'info', title: 'Análise de horário incompleta',
      message: `${unknownTime.transactionCount} de ${expenses.length} saídas não têm hora informada. Preencher o horário melhora a leitura dos hábitos.`,
    })

    if (!alerts.some((alert) => alert.severity === 'critical' || alert.severity === 'warning')) alerts.push({
      id: 'balanced-period', severity: 'positive', title: 'Fluxo do período está equilibrado',
      message: `Entraram ${input.formatMoney(incomeCents)} e os gastos líquidos foram ${input.formatMoney(netExpenseCents)}. Nenhum sinal importante foi detectado.`,
    })
  }

  alerts.sort((a, b) => severityRank(a.severity) - severityRank(b.severity))
  // Problema primeiro; sem problema, o resumo positivo vem antes de um aviso informativo (ex.: horário incompleto).
  const topAlert = alerts.find((alert) => alert.severity === 'critical' || alert.severity === 'warning')
    ?? alerts.find((alert) => alert.severity === 'positive')
    ?? alerts[0]
  const headline = topAlert?.message
    ?? `Entraram ${input.formatMoney(incomeCents)} e os gastos líquidos foram ${input.formatMoney(netExpenseCents)} neste período.`

  return {
    periodKey,
    transactionCount: transactions.length,
    incomeCount: incomes.length,
    expenseCount: expenses.length,
    refundCount: refunds.length,
    transferCount: transfers.length,
    incomeCents,
    expenseCents,
    refundCents,
    netExpenseCents,
    netCents,
    savingsRate,
    averageExpenseCents: expenses.length ? expenseCents / BigInt(expenses.length) : 0n,
    medianExpenseCents,
    largestExpense,
    fixedExpenseCents,
    categoryFlows,
    spendingByTime,
    alerts,
    headline,
    notificationKey: `${periodKey}:${topAlert?.id ?? 'summary'}`,
  }
}