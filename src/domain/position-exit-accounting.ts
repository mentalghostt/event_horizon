import { Decimal } from 'decimal.js';

export interface ExitSliceAccountingInput {
  readonly currentQuantity: string;
  readonly previouslyExitedQuantity: string;
  readonly closedQuantity: string;
  readonly spotEntryPrice: string;
  readonly futuresEntryPrice: string;
  readonly spotExitPrice: string;
  readonly futuresExitPrice: string;
  readonly totalSpotEntryFeesUsdt: string;
  readonly totalFuturesEntryFeesUsdt: string;
  readonly spotExitFeeUsdt: string;
  readonly futuresExitFeeUsdt: string;
  readonly cumulativeFundingPnlUsdt: string;
  readonly previouslyAppliedFundingPnlUsdt: string;
}

export interface ExitSliceAccounting {
  readonly originalQuantity: string;
  readonly closedRatioOfOriginal: string;
  readonly spotEntryFeeAllocatedUsdt: string;
  readonly futuresEntryFeeAllocatedUsdt: string;
  readonly fundingPnlAppliedUsdt: string;
  readonly spotPnlUsdt: string;
  readonly futuresPnlUsdt: string;
  readonly netPnlUsdt: string;
}

/**
 * Allocates immutable entry costs against the original hedged quantity and
 * applies only funding that has not already been realized by an earlier slice.
 * This keeps repeated partial exits additive and prevents double charging.
 */
export function calculateExitSliceAccounting(input: ExitSliceAccountingInput): ExitSliceAccounting {
  const currentQuantity = new Decimal(input.currentQuantity);
  const previouslyExitedQuantity = new Decimal(input.previouslyExitedQuantity);
  const closedQuantity = new Decimal(input.closedQuantity);
  const originalQuantity = currentQuantity.plus(previouslyExitedQuantity);
  if (!currentQuantity.isPositive() || !originalQuantity.isPositive()) {
    throw new Error('Количество позиции для exit-slice должно быть положительным.');
  }
  if (!closedQuantity.isPositive() || closedQuantity.gt(currentQuantity)) {
    throw new Error('Закрываемое количество exit-slice выходит за границы позиции.');
  }

  const ratio = closedQuantity.div(originalQuantity);
  const spotEntryFee = new Decimal(input.totalSpotEntryFeesUsdt).mul(ratio);
  const futuresEntryFee = new Decimal(input.totalFuturesEntryFeesUsdt).mul(ratio);
  const fundingDelta = new Decimal(input.cumulativeFundingPnlUsdt)
    .minus(input.previouslyAppliedFundingPnlUsdt);
  const spotPnl = new Decimal(input.spotExitPrice)
    .minus(input.spotEntryPrice)
    .mul(closedQuantity)
    .minus(spotEntryFee)
    .minus(input.spotExitFeeUsdt);
  const futuresPnl = new Decimal(input.futuresEntryPrice)
    .minus(input.futuresExitPrice)
    .mul(closedQuantity)
    .minus(futuresEntryFee)
    .minus(input.futuresExitFeeUsdt)
    .plus(fundingDelta);

  return {
    originalQuantity: originalQuantity.toString(),
    closedRatioOfOriginal: ratio.toString(),
    spotEntryFeeAllocatedUsdt: spotEntryFee.toString(),
    futuresEntryFeeAllocatedUsdt: futuresEntryFee.toString(),
    fundingPnlAppliedUsdt: fundingDelta.toString(),
    spotPnlUsdt: spotPnl.toString(),
    futuresPnlUsdt: futuresPnl.toString(),
    netPnlUsdt: spotPnl.plus(futuresPnl).toString(),
  };
}
