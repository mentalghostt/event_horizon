import { Decimal } from 'decimal.js';

import type { NormalizedOrderBook, OrderBookLevel } from '../types.js';
import { signalReasonCode, type SignalReasonCode } from './signal-reason.js';

export interface ArbitrageCandidate {
  readonly coinSymbol: string;
  readonly spotExchangeKey: string;
  readonly futuresExchangeKey: string;
  readonly spotMarketSymbol: string;
  readonly futuresMarketSymbol: string;
  readonly spotAsk: string;
  readonly futuresBid: string;
  readonly rawSpreadPercent: string;
  readonly detectedAt: number;
}

export interface ExecutionAssessment {
  readonly configFingerprint?: string;
  readonly validUntil?: number;
  readonly quantity: string;
  readonly spotEntryVwap: string;
  readonly futuresEntryVwap: string;
  readonly spotEntryNotionalUsdt: string;
  readonly futuresEntryNotionalUsdt: string;
  readonly maxSpotLegNotionalUsdt: string;
  readonly maxFuturesLegNotionalUsdt: string;
  readonly spotLimitPrice: string;
  readonly executableSpreadPercent: string;
  readonly estimatedRoundTripFeesPercent: string;
  readonly fundingCostPercent: string;
  readonly safetyBufferPercent: string;
  readonly netEdgePercent: string;
  readonly expectedNetProfitUsdt: string;
  readonly spotSlippagePercent: string;
  readonly futuresSlippagePercent: string;
  readonly eligible: boolean;
  readonly rejectionReason?: string;
  readonly rejectionReasonCode?: SignalReasonCode;
  readonly plannedMaxLegNotionalUsdt?: string;
  readonly plannedFractions?: readonly string[];
  readonly immediateExit?: ImmediateExitAssessment;
  /** Persist only with actual entry intents for later execution/PnL audits. */
  readonly entryBooks?: { readonly spot: NormalizedOrderBook; readonly futures: NormalizedOrderBook };
}

export interface ImmediateExitAssessment {
  readonly quantity: string;
  readonly spotVwap: string;
  readonly futuresVwap: string;
  readonly spotSlippagePercent: string;
  readonly futuresSlippagePercent: string;
  /** Full position net liquidation PnL, including existing exposure for an add. */
  readonly netPnlUsdt: string;
  /** Also reserves the Spot IOC limit-price difference and the safety buffer. */
  readonly riskNetPnlUsdt: string;
  readonly lossLimitUsdt: string | null;
}

export interface ExecutableEntryQuote {
  readonly quantity: string;
  readonly spotEntryVwap: string;
  readonly futuresEntryVwap: string;
  readonly spotEntryNotionalUsdt: string;
  readonly futuresEntryNotionalUsdt: string;
  readonly executableSpreadPercent: string;
  readonly spotSlippagePercent: string;
  readonly futuresSlippagePercent: string;
}

interface FillResult {
  readonly filledBase: Decimal;
  readonly quoteValue: Decimal;
  readonly vwap: Decimal;
  readonly complete: boolean;
}

interface QuantityAssessment {
  readonly quantity: Decimal;
  readonly spotFill: FillResult;
  readonly futuresFill: FillResult;
  readonly executableSpread: Decimal;
  readonly spotSlippage: Decimal;
  readonly futuresSlippage: Decimal;
}

function fillBase(levels: readonly OrderBookLevel[], requestedBase: Decimal): FillResult {
  let remaining = requestedBase;
  let filledBase = new Decimal(0);
  let quoteValue = new Decimal(0);

  for (const level of levels) {
    if (remaining.lte(0)) break;
    const price = new Decimal(level.price);
    const available = new Decimal(level.amount);
    if (price.lte(0) || available.lte(0)) continue;
    const used = Decimal.min(remaining, available);
    filledBase = filledBase.plus(used);
    quoteValue = quoteValue.plus(used.mul(price));
    remaining = remaining.minus(used);
  }

  return {
    filledBase,
    quoteValue,
    vwap: filledBase.gt(0) ? quoteValue.div(filledBase) : new Decimal(0),
    complete: remaining.lte(0),
  };
}

export function executableVwap(levels: readonly OrderBookLevel[], baseAmount: string): string {
  const fill = fillBase(levels, new Decimal(baseAmount));
  if (!fill.complete || fill.filledBase.lte(0)) throw new Error('Глубины недостаточно для подтверждённого unwind; reconciliation обязательна.');
  return fill.vwap.toString();
}

function fillQuote(levels: readonly OrderBookLevel[], requestedQuote: Decimal): FillResult {
  let remainingQuote = requestedQuote;
  let filledBase = new Decimal(0);
  let quoteValue = new Decimal(0);

  for (const level of levels) {
    if (remainingQuote.lte(0)) break;
    const price = new Decimal(level.price);
    const availableBase = new Decimal(level.amount);
    if (price.lte(0) || availableBase.lte(0)) continue;
    const usedBase = Decimal.min(availableBase, quoteLimitedBase(remainingQuote, price));
    const usedQuote = usedBase.mul(price);
    filledBase = filledBase.plus(usedBase);
    quoteValue = quoteValue.plus(usedQuote);
    remainingQuote = remainingQuote.minus(usedQuote);
  }

  return {
    // Summing individually rounded level capacities can recover rounding dust.
    // Round the aggregate down too, before a later fillBase recomputes its cost.
    filledBase: filledBase.toSignificantDigits(18,Decimal.ROUND_DOWN),
    quoteValue,
    vwap: filledBase.gt(0) ? quoteValue.div(filledBase) : new Decimal(0),
    complete: remainingQuote.lte('0.00000001'),
  };
}

// Leave numerical headroom before multiplication. This is conservative quantity
// rounding, never an epsilon permission to spend above a wallet/order limit.
const CapacityDecimal = Decimal.clone({ precision: 50, rounding: Decimal.ROUND_DOWN });
function quoteLimitedBase(quote: Decimal, price: Decimal): Decimal {
  return new Decimal(new CapacityDecimal(quote.toString()).div(price.toString())
    .toSignificantDigits(18, Decimal.ROUND_DOWN).toString());
}

export function estimateEntryProfit(options: {
  readonly spotNotional: Decimal;
  readonly futuresNotional: Decimal;
  readonly spotFeePercent: string;
  readonly futuresFeePercent: string;
  readonly fundingCostPercent: string;
  readonly safetyBufferPercent: string;
  readonly exitThresholdPercent: string;
}): { readonly netProfit: Decimal; readonly netEdge: Decimal } {
  const s = options.spotNotional;
  const f = options.futuresNotional;
  const base = Decimal.min(s, f);
  // Scenario estimate, not a future-price guarantee: Spot exits at entry VWAP,
  // Futures at that Spot mark plus the configured residual exit basis.
  const futuresExit = s.mul(new Decimal(1).plus(new Decimal(options.exitThresholdPercent).div(100)));
  const fees = s.mul(2).mul(options.spotFeePercent).div(100)
    .plus(f.plus(futuresExit).mul(options.futuresFeePercent).div(100));
  const netProfit = f.minus(futuresExit).minus(fees)
    .minus(f.mul(options.fundingCostPercent).div(100))
    .minus(base.mul(options.safetyBufferPercent).div(100));
  return { netProfit, netEdge: base.gt(0) ? netProfit.div(base).mul(100) : new Decimal(0) };
}

function totalBase(levels: readonly OrderBookLevel[]): Decimal {
  return levels.reduce((total, level) => {
    const price = new Decimal(level.price);
    const amount = new Decimal(level.amount);
    return price.gt(0) && amount.gt(0) ? total.plus(amount) : total;
  }, new Decimal(0));
}

function assessQuantity(options: {
  readonly quantity: Decimal;
  readonly spotLevels: readonly OrderBookLevel[];
  readonly futuresLevels: readonly OrderBookLevel[];
  readonly bestSpotAsk: Decimal;
  readonly bestFuturesBid: Decimal;
}): QuantityAssessment | undefined {
  if (options.quantity.lte(0)) return undefined;
  const spotFill = fillBase(options.spotLevels, options.quantity);
  const futuresFill = fillBase(options.futuresLevels, options.quantity);
  if (!spotFill.complete || !futuresFill.complete || spotFill.vwap.lte(0)) return undefined;
  return {
    quantity: options.quantity,
    spotFill,
    futuresFill,
    executableSpread: futuresFill.vwap.minus(spotFill.vwap).div(spotFill.vwap).mul(100),
    spotSlippage: spotFill.vwap.minus(options.bestSpotAsk).div(options.bestSpotAsk).mul(100),
    futuresSlippage: options.bestFuturesBid.minus(futuresFill.vwap).div(options.bestFuturesBid).mul(100),
  };
}

export function quoteExecutableEntryForLegNotional(options: {
  readonly spotBook: NormalizedOrderBook;
  readonly futuresBook: NormalizedOrderBook;
  readonly legNotionalUsdt: string;
}): ExecutableEntryQuote | undefined {
  const bestSpotAsk = options.spotBook.asks[0];
  const bestFuturesBid = options.futuresBook.bids[0];
  const requestedQuote = new Decimal(options.legNotionalUsdt);
  if (!bestSpotAsk || !bestFuturesBid || requestedQuote.lte(0)) return undefined;

  const spotCapacity = fillQuote(options.spotBook.asks, requestedQuote);
  const futuresCapacity = fillQuote(options.futuresBook.bids, requestedQuote);
  const quantity = Decimal.min(spotCapacity.filledBase, futuresCapacity.filledBase);
  const quoted = assessQuantity({
    quantity,
    spotLevels: options.spotBook.asks,
    futuresLevels: options.futuresBook.bids,
    bestSpotAsk: new Decimal(bestSpotAsk.price),
    bestFuturesBid: new Decimal(bestFuturesBid.price),
  });
  if (!quoted) return undefined;
  return {
    quantity: quoted.quantity.toString(),
    spotEntryVwap: quoted.spotFill.vwap.toString(),
    futuresEntryVwap: quoted.futuresFill.vwap.toString(),
    spotEntryNotionalUsdt: quoted.spotFill.quoteValue.toString(),
    futuresEntryNotionalUsdt: quoted.futuresFill.quoteValue.toString(),
    executableSpreadPercent: quoted.executableSpread.toString(),
    spotSlippagePercent: quoted.spotSlippage.toString(),
    futuresSlippagePercent: quoted.futuresSlippage.toString(),
  };
}

export function assessEntry(options: {
  readonly spotBook: NormalizedOrderBook;
  readonly futuresBook: NormalizedOrderBook;
  readonly maxSpotLegNotionalUsdt: string;
  readonly maxFuturesLegNotionalUsdt: string;
  readonly minLegNotionalUsdt: string;
  readonly entryThresholdPercent: string;
  readonly maxEntrySpreadPercent: string;
  readonly spotFeePercent: string;
  readonly futuresFeePercent: string;
  readonly safetyBufferPercent: string;
  readonly maxSlippagePercent: string;
  readonly fundingCostPercent?: string;
  readonly spotQuoteVolumeUsdt?: string;
  readonly futuresQuoteVolumeUsdt?: string;
  readonly min24hQuoteVolumeUsdt?: string;
  readonly minExpectedProfitUsdt?: string;
  readonly exitThresholdPercent?: string;
  readonly maxImmediateLossUsdt?: string | null;
  /** Existing mark must come from these same books, after all fees/funding. */
  readonly existingExposure?: { readonly quantity: string; readonly netPnlUsdt: string };
}): ExecutionAssessment {
  const bestSpotAsk = options.spotBook.asks[0];
  const bestFuturesBid = options.futuresBook.bids[0];
  if (!bestSpotAsk || !bestFuturesBid) {
    return rejected('Нет достаточной глубины стакана.');
  }
  const bestSpotAskPrice = new Decimal(bestSpotAsk.price);
  const bestFuturesBidPrice = new Decimal(bestFuturesBid.price);
  const maximumSpotNotional = new Decimal(options.maxSpotLegNotionalUsdt);
  const maximumFuturesNotional = new Decimal(options.maxFuturesLegNotionalUsdt);
  const minimumNotional = new Decimal(options.minLegNotionalUsdt);
  const maxSlippage = new Decimal(options.maxSlippagePercent);
  const spotLimitPrice = bestSpotAskPrice.mul(new Decimal(1).plus(maxSlippage.div(100)));
  // Spot IOC не должен потратить больше максимума даже при исполнении целиком по limit price.
  const spotLevelsWithinLimit = options.spotBook.asks.filter((level) => new Decimal(level.price).lte(spotLimitPrice));
  const spotCapacity = Decimal.min(totalBase(spotLevelsWithinLimit), quoteLimitedBase(maximumSpotNotional, spotLimitPrice));
  // Для Futures ограничиваем плановый notional по фактическим bid уровням.
  const futuresCapacity = fillQuote(options.futuresBook.bids, maximumFuturesNotional).filledBase;
  const entryCapacity = Decimal.min(spotCapacity, futuresCapacity);
  if (entryCapacity.lte(0)) return rejected('Нет общей исполнимой глубины двух ног.');
  const existingQuantity = new Decimal(options.existingExposure?.quantity ?? '0');
  const reverseCapacity = Decimal.max(0, Decimal.min(totalBase(options.spotBook.bids), totalBase(options.futuresBook.asks)).minus(existingQuantity));
  const maximumCommonQuantity = Decimal.min(entryCapacity, reverseCapacity);
  if (maximumCommonQuantity.lte(0)) return rejected('[unwind] Недостаточная глубина обратного выхода обеих ног.');

  const roundTripFees = new Decimal(options.spotFeePercent)
    .mul(2)
    .plus(new Decimal(options.futuresFeePercent).mul(2));
  const fundingCost = new Decimal(options.fundingCostPercent ?? '0');
  const safetyBuffer = new Decimal(options.safetyBufferPercent);
  const threshold = new Decimal(options.entryThresholdPercent);
  const maximumSpread = new Decimal(options.maxEntrySpreadPercent);
  const minimumVolume = new Decimal(options.min24hQuoteVolumeUsdt ?? '0');
  const minimumExpectedProfit = new Decimal(options.minExpectedProfitUsdt ?? '0');
  const spotVolume = new Decimal(options.spotQuoteVolumeUsdt ?? '0');
  const futuresVolume = new Decimal(options.futuresQuoteVolumeUsdt ?? '0');
  const estimate = (spotNotional: Decimal, futuresNotional: Decimal) => estimateEntryProfit({
    spotNotional, futuresNotional,
    spotFeePercent: options.spotFeePercent,
    futuresFeePercent: options.futuresFeePercent,
    fundingCostPercent: fundingCost.toString(),
    safetyBufferPercent: safetyBuffer.toString(),
    exitThresholdPercent: options.exitThresholdPercent ?? '0',
  });

  const quantityOptions = {
    spotLevels: spotLevelsWithinLimit,
    futuresLevels: options.futuresBook.bids,
    bestSpotAsk: bestSpotAskPrice,
    bestFuturesBid: bestFuturesBidPrice,
  };
  const existingSpotExit = fillBase(options.spotBook.bids, existingQuantity);
  const existingFuturesExit = fillBase(options.futuresBook.asks, existingQuantity);
  const unwind = (assessment: QuantityAssessment): { quote?: ImmediateExitAssessment; reason?: string } => {
    const bestBid = options.spotBook.bids[0];
    const bestAsk = options.futuresBook.asks[0];
    const quantity = existingQuantity.plus(assessment.quantity);
    const spotExit = fillBase(options.spotBook.bids, quantity);
    const futuresExit = fillBase(options.futuresBook.asks, quantity);
    if (!bestBid || !bestAsk || !spotExit.complete || !futuresExit.complete
      || !existingSpotExit.complete || !existingFuturesExit.complete) {
      return { reason: '[unwind] Недостаточная глубина обратного выхода обеих ног.' };
    }
    const spotSlippage = new Decimal(bestBid.price).minus(spotExit.vwap).div(bestBid.price).mul(100);
    const futuresSlippage = futuresExit.vwap.minus(bestAsk.price).div(bestAsk.price).mul(100);
    // Reprice the WHOLE enlarged position, not a second independent fill of the
    // same best levels. Incremental proceeds include market impact on the old lot.
    const spotProceeds = spotExit.quoteValue.minus(existingSpotExit.quoteValue);
    const futuresCost = futuresExit.quoteValue.minus(existingFuturesExit.quoteValue);
    const fees = assessment.spotFill.quoteValue.plus(spotProceeds).mul(options.spotFeePercent).div(100)
      .plus(assessment.futuresFill.quoteValue.plus(futuresCost).mul(options.futuresFeePercent).div(100));
    const net = new Decimal(options.existingExposure?.netPnlUsdt ?? '0')
      .plus(spotProceeds).minus(assessment.spotFill.quoteValue)
      .plus(assessment.futuresFill.quoteValue).minus(futuresCost).minus(fees);
    const limitReserve = Decimal.max(0, assessment.quantity.mul(spotLimitPrice).minus(assessment.spotFill.quoteValue))
      .mul(new Decimal(1).plus(new Decimal(options.spotFeePercent).div(100)));
    const safetyReserve = Decimal.max(assessment.spotFill.quoteValue, assessment.futuresFill.quoteValue)
      .mul(safetyBuffer).div(100);
    const riskNet = net.minus(limitReserve).minus(safetyReserve);
    const quote: ImmediateExitAssessment = {
      quantity: quantity.toString(), spotVwap: spotExit.vwap.toString(), futuresVwap: futuresExit.vwap.toString(),
      spotSlippagePercent: spotSlippage.toString(), futuresSlippagePercent: futuresSlippage.toString(),
      netPnlUsdt: net.toString(), riskNetPnlUsdt: riskNet.toString(), lossLimitUsdt: options.maxImmediateLossUsdt ?? null,
    };
    if (spotSlippage.gt(maxSlippage) || futuresSlippage.gt(maxSlippage)) {
      return { quote, reason: `[unwind] Проскальзывание обратного выхода Spot ${spotSlippage.toFixed(3)}% / Futures ${futuresSlippage.toFixed(3)}% выше лимита ${maxSlippage.toString()}%.` };
    }
    if (options.maxImmediateLossUsdt != null && riskNet.lte(new Decimal(options.maxImmediateLossUsdt).neg())) {
      return { quote, reason: `[unwind] Обратный выход уже нарушает бюджет убытка ${options.maxImmediateLossUsdt} USDT: net ${net.toFixed(4)} USDT, с резервом исполнения ${riskNet.toFixed(4)} USDT.` };
    }
    return { quote };
  };
  const passesSizeDependentChecks = (assessment: QuantityAssessment): boolean => {
    const netEdge = estimate(assessment.spotFill.quoteValue, assessment.futuresFill.quoteValue).netEdge;
    return assessment.spotSlippage.lte(maxSlippage)
      && assessment.futuresSlippage.lte(maxSlippage)
      && assessment.spotFill.quoteValue.lte(maximumSpotNotional)
      && assessment.futuresFill.quoteValue.lte(maximumFuturesNotional)
      && assessment.executableSpread.gte(threshold)
      && netEdge.gt(0)
      && !unwind(assessment).reason;
  };

  let selected = assessQuantity({ quantity: maximumCommonQuantity, ...quantityOptions });
  if (!selected) return rejected('Нет общей исполнимой глубины двух ног.');
  const maximumUnwindRejection = unwind(selected).reason
    ?? (reverseCapacity.lt(entryCapacity) ? '[unwind] Размер ограничен глубиной обратного выхода.' : undefined);

  if (!passesSizeDependentChecks(selected)) {
    const bestLevelSpread = bestFuturesBidPrice.minus(bestSpotAskPrice).div(bestSpotAskPrice).mul(100);
    const bestLevelNetEdge = estimate(bestSpotAskPrice, bestFuturesBidPrice).netEdge;
    if (bestLevelSpread.lt(threshold)) return rejected('Исполнимая дельта ниже порога.');
    if (bestLevelNetEdge.lte(0)) return rejected('Ожидаемый результат после расходов неположительный.');

    let lower = new Decimal(0);
    let upper = maximumCommonQuantity;
    let bestAssessment: QuantityAssessment | undefined;
    // Spread и slippage монотонно ухудшаются с ростом количества в отсортированном L2.
    // Двоичный поиск находит наибольший общий объём, который всё ещё проходит проверки.
    for (let iteration = 0; iteration < 80; iteration += 1) {
      const middle = lower.plus(upper).div(2);
      if (middle.eq(lower) || middle.eq(upper)) break;
      const assessment = assessQuantity({ quantity: middle, ...quantityOptions });
      if (assessment && passesSizeDependentChecks(assessment)) {
        lower = middle;
        bestAssessment = assessment;
      } else {
        upper = middle;
      }
    }
    if (!bestAssessment) return rejected(maximumUnwindRejection ?? 'Не удалось подобрать общий исполнимый размер двух ног.');
    selected = bestAssessment;
  }

  const executableSpread = selected.executableSpread;
  const spotSlippage = selected.spotSlippage;
  const futuresSlippage = selected.futuresSlippage;
  const expected = estimate(selected.spotFill.quoteValue, selected.futuresFill.quoteValue);
  const netEdge = expected.netEdge;
  const selectedMinimumNotional = Decimal.min(selected.spotFill.quoteValue, selected.futuresFill.quoteValue);
  const expectedNetProfit = expected.netProfit;

  let rejectionReason: string | undefined;
  if (selectedMinimumNotional.lt(minimumNotional)) {
    rejectionReason = `${maximumUnwindRejection ? `${maximumUnwindRejection} ` : ''}Исполнимый размер ${selectedMinimumNotional.toDecimalPlaces(2).toString()} USDT ниже минимального входа ${minimumNotional.toString()} USDT.`;
  }
  else if (selected.spotFill.quoteValue.gt(maximumSpotNotional)) rejectionReason = 'Расчётный размер Spot-ноги превышает заданный максимум.';
  else if (selected.futuresFill.quoteValue.gt(maximumFuturesNotional)) rejectionReason = 'Расчётный размер Futures-ноги превышает заданный максимум.';
  else if (executableSpread.lt(threshold)) rejectionReason = 'Исполнимая дельта ниже порога.';
  else if (executableSpread.gt(maximumSpread)) rejectionReason = 'Дельта выше sanity-limit: возможны разные активы или фрагментированный рынок.';
  else if (minimumVolume.gt(0) && (spotVolume.lt(minimumVolume) || futuresVolume.lt(minimumVolume))) {
    rejectionReason = '24-часовой объём одной из ног ниже лимита.';
  }
  else if (Decimal.max(spotSlippage, futuresSlippage).gt(maxSlippage)) rejectionReason = 'Проскальзывание выше лимита.';
  else if (netEdge.lte(0)) rejectionReason = 'Ожидаемый результат после расходов неположительный.';
  else if (expectedNetProfit.lt(minimumExpectedProfit)) {
    rejectionReason = `Ожидаемая чистая прибыль ${expectedNetProfit.toDecimalPlaces(4).toString()} USDT ниже цели ${minimumExpectedProfit.toString()} USDT.`;
  }
  const immediateExit = unwind(selected);
  rejectionReason ??= immediateExit.reason;

  return {
    quantity: selected.quantity.toString(),
    validUntil: Math.min(options.spotBook.timestamp, options.futuresBook.timestamp) + 5_000,
    spotEntryVwap: selected.spotFill.vwap.toString(),
    futuresEntryVwap: selected.futuresFill.vwap.toString(),
    spotEntryNotionalUsdt: selected.spotFill.quoteValue.toString(),
    futuresEntryNotionalUsdt: selected.futuresFill.quoteValue.toString(),
    maxSpotLegNotionalUsdt: maximumSpotNotional.toString(),
    maxFuturesLegNotionalUsdt: maximumFuturesNotional.toString(),
    spotLimitPrice: spotLimitPrice.toString(),
    executableSpreadPercent: executableSpread.toString(),
    estimatedRoundTripFeesPercent: roundTripFees.toString(),
    fundingCostPercent: fundingCost.toString(),
    safetyBufferPercent: safetyBuffer.toString(),
    netEdgePercent: netEdge.toString(),
    expectedNetProfitUsdt: expectedNetProfit.toString(),
    spotSlippagePercent: spotSlippage.toString(),
    futuresSlippagePercent: futuresSlippage.toString(),
    eligible: rejectionReason === undefined,
    ...(immediateExit.quote ? { immediateExit: immediateExit.quote } : {}),
    ...(rejectionReason ? { rejectionReason } : {}),
    ...(rejectionReason ? { rejectionReasonCode: signalReasonCode(rejectionReason) ?? 'unknown' } : {}),
  };
}

export function calculateExitSpreadPercent(options: {
  readonly spotBook: NormalizedOrderBook;
  readonly futuresBook: NormalizedOrderBook;
  readonly quantity: string;
}): { readonly spreadPercent: string; readonly spotVwap: string; readonly futuresVwap: string } | undefined {
  const quantity = new Decimal(options.quantity);
  const spotSell = fillBase(options.spotBook.bids, quantity);
  const futuresCover = fillBase(options.futuresBook.asks, quantity);
  if (!spotSell.complete || !futuresCover.complete || spotSell.vwap.lte(0)) return undefined;

  return {
    spreadPercent: futuresCover.vwap.minus(spotSell.vwap).div(spotSell.vwap).mul(100).toString(),
    spotVwap: spotSell.vwap.toString(),
    futuresVwap: futuresCover.vwap.toString(),
  };
}

export function calculateHedgedPnl(options: {
  readonly quantity: string;
  readonly spotEntry: string;
  readonly spotExit: string;
  readonly futuresEntry: string;
  readonly futuresExit: string;
  readonly feesUsdt: string;
  readonly fundingUsdt?: string;
}): string {
  const quantity = new Decimal(options.quantity);
  const spotPnl = new Decimal(options.spotExit).minus(options.spotEntry).mul(quantity);
  const futuresPnl = new Decimal(options.futuresEntry).minus(options.futuresExit).mul(quantity);
  return spotPnl
    .plus(futuresPnl)
    .minus(options.feesUsdt)
    .minus(options.fundingUsdt ?? '0')
    .toString();
}

function rejected(reason: string): ExecutionAssessment {
  return {
    quantity: '0',
    spotEntryVwap: '0',
    futuresEntryVwap: '0',
    spotEntryNotionalUsdt: '0',
    futuresEntryNotionalUsdt: '0',
    maxSpotLegNotionalUsdt: '0',
    maxFuturesLegNotionalUsdt: '0',
    spotLimitPrice: '0',
    executableSpreadPercent: '0',
    estimatedRoundTripFeesPercent: '0',
    fundingCostPercent: '0',
    safetyBufferPercent: '0',
    netEdgePercent: '0',
    expectedNetProfitUsdt: '0',
    spotSlippagePercent: '0',
    futuresSlippagePercent: '0',
    eligible: false,
    rejectionReason: reason,
    rejectionReasonCode: signalReasonCode(reason) ?? 'unknown',
  };
}
