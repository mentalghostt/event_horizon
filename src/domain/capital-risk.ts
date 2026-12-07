import {Decimal} from 'decimal.js';

export interface CapitalRiskSettings {
  readonly maxPositionLegUsdt: string;
  readonly maxWalletUtilizationPercent: string;
  readonly maxPlannedLossPercent: string;
  readonly minAddIntervalMinutes: number;
}

// Prospective conservative Paper starting point, NOT a fitted optimum or loss guarantee.
export const DEFAULT_CAPITAL_RISK_SETTINGS: CapitalRiskSettings = Object.freeze({
  maxPositionLegUsdt: '50', maxWalletUtilizationPercent: '70',
  maxPlannedLossPercent: '1', minAddIntervalMinutes: 10,
});

export interface PositionRiskPlan {
  readonly maxLegUsdt: string;
  /** Admission limit for immediate liquidation, never an open-position stop. */
  readonly maxImmediateLossUsdt: string | null;
  readonly minAddIntervalMs: number;
}

export function parseCapitalRiskSettings(value: unknown): CapitalRiskSettings {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Нужен объект настроек капитала.');
  const row = value as Record<string, unknown>;
  const decimal = (key: string, min: number, max: number): string => {
    const text = String(row[key]);
    if (!/^\d+(?:\.\d{1,4})?$/.test(text)) throw new Error(`${key}: требуется число, до 4 знаков после точки.`);
    const amount = new Decimal(text);
    if (amount.lt(min) || amount.gt(max)) throw new Error(`${key}: допустимо от ${min} до ${max}.`);
    return amount.toString();
  };
  const integer = (key: string, max: number): number => {
    const text = String(row[key]);
    if (!/^\d+$/.test(text)) throw new Error(`${key}: требуется целое число минут.`);
    const amount = Number(text);
    if (!Number.isSafeInteger(amount) || amount < 0 || amount > max) throw new Error(`${key}: допустимо от 0 до ${max}.`);
    return amount;
  };
  return {
    maxPositionLegUsdt: decimal('maxPositionLegUsdt', 1, 100_000),
    maxWalletUtilizationPercent: decimal('maxWalletUtilizationPercent', 1, 100),
    maxPlannedLossPercent: decimal('maxPlannedLossPercent', 0, 100),
    minAddIntervalMinutes: integer('minAddIntervalMinutes', 1440),
  };
}

export function createPositionRiskPlan(settings: CapitalRiskSettings, budget: string): PositionRiskPlan {
  const maxLeg = Decimal.min(settings.maxPositionLegUsdt, budget);
  return {
    maxLegUsdt: maxLeg.toString(),
    maxImmediateLossUsdt: new Decimal(settings.maxPlannedLossPercent).gt(0)
      ? maxLeg.mul(settings.maxPlannedLossPercent).div(100).toString() : null,
    minAddIntervalMs: settings.minAddIntervalMinutes * 60_000,
  };
}

export function remainingPositionBudget(plan: PositionRiskPlan, spotCommitted: string, futuresCommitted: string): string {
  return Decimal.max(0, new Decimal(plan.maxLegUsdt).minus(Decimal.max(spotCommitted, futuresCommitted))).toString();
}

export function walletEntryCapacity(options: {
  freeUsdt: string; equityUsdt: string; usedUsdt: string; utilizationPercent: string;
  otherPlanReserveUsdt: string; feePercent: string;
}): string {
  const capitalCeiling = new Decimal(options.equityUsdt).mul(options.utilizationPercent).div(100);
  const free = Decimal.min(options.freeUsdt, capitalCeiling.minus(options.usedUsdt))
    .minus(options.otherPlanReserveUsdt);
  return Decimal.max(0, free).div(new Decimal(1).plus(new Decimal(options.feePercent).div(100)))
    .toSignificantDigits(16, Decimal.ROUND_DOWN).toString();
}

