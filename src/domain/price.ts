import { Decimal } from 'decimal.js';

type OrderBookLevel = readonly unknown[];

export function decimalString(value: unknown): string | undefined {
  if (typeof value !== 'string' && typeof value !== 'number') {
    return undefined;
  }

  try {
    const decimal = new Decimal(String(value));
    return !decimal.isFinite() || decimal.isNegative() ? undefined : decimal.toString();
  } catch { return undefined; }
}

export function bestPrice(levels: unknown): string | undefined {
  if (!Array.isArray(levels) || levels.length === 0) {
    return undefined;
  }

  const firstLevel = levels[0] as OrderBookLevel | undefined;
  return firstLevel ? decimalString(firstLevel[0]) : undefined;
}

export function calculateSpreadPercent(bid: string, ask: string): string {
  const bidDecimal = new Decimal(bid);
  const askDecimal = new Decimal(ask);
  if (askDecimal.lte(0)) {
    throw new Error('Ask должен быть больше нуля.');
  }

  return bidDecimal.minus(askDecimal).div(askDecimal).mul(100).toString();
}

export function formatPrice(value: string | undefined): string {
  if (!value) {
    return '—';
  }

  const price = new Decimal(value);
  if (price.gte(10_000)) return price.toFixed(2);
  if (price.gte(100)) return price.toFixed(3);
  if (price.gte(1)) return price.toFixed(5);
  if (price.isZero()) return '0';
  return price.toSignificantDigits(8).toString();
}

export function formatSpread(value: string | undefined): string {
  return value === undefined ? '—' : `${new Decimal(value).toFixed(3)}%`;
}
