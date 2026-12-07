import { Decimal } from 'decimal.js';

export const DEFAULT_RESCUE_PNL_TOLERANCE_USDT = '0.1';

export type AutomaticPositionCloseReason =
  | 'manual-safe-exit'
  | 'spread-convergence'
  | 'pnl-rescue';

export function parseRescuePnlToleranceUsdt(value: string): string {
  const normalized = value.trim();
  if (!/^-?\d+(?:\.\d{1,4})?$/.test(normalized)) {
    throw new Error('Допуск сейва должен быть суммой USDT с точностью не более 4 знаков.');
  }
  const decimal = new Decimal(normalized);
  if (decimal.lt(0) || decimal.gt('100000')) {
    throw new Error('Допуск сейва должен быть от 0 до 100000 USDT.');
  }
  return decimal.toString();
}

export function selectAutomaticPositionCloseReason(options: {
  readonly forceExit: boolean;
  readonly rescueExitEnabled: boolean;
  readonly fundingKnown: boolean;
  readonly netPnlUsdt: string;
  readonly rescuePnlToleranceUsdt: string;
  readonly exitSpreadPercent: string;
  readonly exitThresholdPercent: string;
}): AutomaticPositionCloseReason | undefined {
  if (options.forceExit) return 'manual-safe-exit';
  if (options.rescueExitEnabled) {
    if (!options.fundingKnown) return undefined;
    return new Decimal(options.netPnlUsdt).gte(new Decimal(options.rescuePnlToleranceUsdt).neg())
      ? 'pnl-rescue'
      : undefined;
  }
  return new Decimal(options.exitSpreadPercent).lte(options.exitThresholdPercent)
    ? 'spread-convergence'
    : undefined;
}
