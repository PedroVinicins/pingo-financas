const AMOUNT_PATTERN = /^(-)?(\d+)(?:\.(\d{1,2}))?$/

/**
 * Converte "12.34" (formato de armazenamento) em centavos.
 * Aceita sinal negativo e lança erro em qualquer entrada inválida,
 * em vez de devolver um valor errado em silêncio.
 */
export function amountToCents(value: string): bigint {
  const match = typeof value === 'string' ? AMOUNT_PATTERN.exec(value.trim()) : null
  if (!match) throw new Error('Valor monetário inválido.')
  const cents = BigInt(match[2]) * 100n + BigInt(((match[3] ?? '') + '00').slice(0, 2))
  return match[1] ? -cents : cents
}

/** Converte centavos em "12.34" (formato de armazenamento). */
export function centsToAmount(cents: bigint): string {
  const negative = cents < 0n
  const absolute = negative ? -cents : cents
  return `${negative ? '-' : ''}${absolute / 100n}.${String(absolute % 100n).padStart(2, '0')}`
}