import { Decimal } from 'decimal.js';

import type { PaperBalanceTrade, StoredPosition } from '../persistence/trading-repository.js';

export type ExchangeBalanceStatus = 'paper' | 'live' | 'error' | 'unavailable';

export interface ExchangeLegBalanceSnapshot {
  readonly exchangeKey: string;
  readonly status: ExchangeBalanceStatus;
  readonly freeUsdt: string;
  readonly usedUsdt: string;
  readonly equityUsdt: string;
  readonly realizedPnlUsdt?: string;
  readonly unrealizedPnlUsdt?: string;
  readonly updatedAt: number;
  readonly error?: string;
}

export interface ExchangeBalanceSnapshot {
  readonly exchangeId: string;
  readonly spot: ExchangeLegBalanceSnapshot;
  readonly futures: ExchangeLegBalanceSnapshot;
}

export interface PaperPositionMark {
  readonly position: StoredPosition;
  readonly spotExitPrice: string;
  readonly futuresExitPrice: string;
  readonly fundingPnlUsdt: string;
}

function fee(notional: Decimal, percent: string): Decimal {
  return notional.mul(percent).div(100);
}

function closedLegPnl(
  trade: PaperBalanceTrade,
  spotFeePercent: string,
): { readonly spot: Decimal; readonly futures: Decimal } {
  const total = new Decimal(trade.totalPnlUsdt);
  if (trade.spotPnlUsdt !== undefined && trade.futuresPnlUsdt !== undefined) {
    return {spot: new Decimal(trade.spotPnlUsdt), futures: new Decimal(trade.futuresPnlUsdt)};
  }
  if (trade.spotExitPrice === null) {
    const half = total.div(2);
    return { spot: half, futures: total.minus(half) };
  }
  const quantity = new Decimal(trade.quantity);
  const entry = new Decimal(trade.spotEntryPrice);
  const exit = new Decimal(trade.spotExitPrice);
  const spot = exit.minus(entry).mul(quantity)
    .minus(fee(entry.plus(exit).mul(quantity), spotFeePercent));
  return { spot, futures: total.minus(spot) };
}

function activeLegPnl(
  mark: PaperPositionMark,
  spotFeePercent: string,
  futuresFeePercent: string,
): { readonly spot: Decimal; readonly futures: Decimal } {
  const { position } = mark;
  const quantity = new Decimal(position.quantity);
  const spotEntry = new Decimal(position.spotEntryPrice);
  const spotExit = new Decimal(mark.spotExitPrice);
  const futuresEntry = new Decimal(position.futuresEntryPrice);
  const futuresExit = new Decimal(mark.futuresExitPrice);
  const spot = spotExit.minus(spotEntry).mul(quantity)
    .minus(fee(spotEntry.plus(spotExit).mul(quantity), spotFeePercent));
  const futures = futuresEntry.minus(futuresExit).mul(quantity)
    .minus(fee(futuresEntry.plus(futuresExit).mul(quantity), futuresFeePercent))
    .plus(mark.fundingPnlUsdt);
  return { spot, futures };
}

export function buildPaperExchangeBalances(options: {
  readonly exchangeIds: readonly string[];
  readonly startingBalanceUsdt: string;
  readonly spotFeePercent: string;
  readonly futuresFeePercent: string;
  readonly closedTrades: readonly PaperBalanceTrade[];
  readonly activeMarks?: readonly PaperPositionMark[];
  readonly now?: number;
}): ExchangeBalanceSnapshot[] {
  const now = options.now ?? Date.now();
  const realized = new Map<string, Decimal>();
  const addRealized = (key: string, pnl: Decimal): void => {
    realized.set(key, (realized.get(key) ?? new Decimal(0)).plus(pnl));
  };

  for (const trade of options.closedTrades) {
    const pnl = closedLegPnl(trade, options.spotFeePercent);
    addRealized(trade.spotExchangeKey, pnl.spot);
    addRealized(trade.futuresExchangeKey, pnl.futures);
  }

  const usedByExchange = new Map<string, Decimal>();
  const entryFeeByExchange = new Map<string, Decimal>();
  const unrealizedByExchange = new Map<string, Decimal>();
  const add = (target: Map<string, Decimal>, key: string, value: Decimal): void => {
    target.set(key, (target.get(key) ?? new Decimal(0)).plus(value));
  };
  for (const mark of options.activeMarks ?? []) {
    addRealized(mark.position.spotExchangeKey, new Decimal(mark.position.partialSpotRealizedPnlUsdt ?? '0'));
    addRealized(mark.position.futuresExchangeKey, new Decimal(mark.position.partialFuturesRealizedPnlUsdt ?? '0'));
    const quantity = new Decimal(mark.position.quantity);
    const spotUsed = quantity.mul(mark.position.spotEntryPrice);
    const futuresUsed = quantity.mul(mark.position.futuresEntryPrice);
    const pnl = activeLegPnl(mark, options.spotFeePercent, options.futuresFeePercent);
    add(usedByExchange, mark.position.spotExchangeKey, spotUsed);
    add(usedByExchange, mark.position.futuresExchangeKey, futuresUsed);
    add(entryFeeByExchange, mark.position.spotExchangeKey, fee(spotUsed, options.spotFeePercent));
    add(entryFeeByExchange, mark.position.futuresExchangeKey, fee(futuresUsed, options.futuresFeePercent));
    add(unrealizedByExchange, mark.position.spotExchangeKey, pnl.spot);
    add(unrealizedByExchange, mark.position.futuresExchangeKey, pnl.futures);
  }

  const leg = (exchangeKey: string, marketType: 'spot' | 'swap'): ExchangeLegBalanceSnapshot => {
    const starting = new Decimal(options.startingBalanceUsdt);
    const realizedPnl = realized.get(exchangeKey) ?? new Decimal(0);
    const used = usedByExchange.get(exchangeKey) ?? new Decimal(0);
    const entryFee = entryFeeByExchange.get(exchangeKey) ?? new Decimal(0);
    const unrealizedPnl = unrealizedByExchange.get(exchangeKey) ?? new Decimal(0);
    return {
      exchangeKey,
      status: 'paper',
      freeUsdt: Decimal.max(0, starting.plus(realizedPnl).minus(used).minus(entryFee)).toString(),
      usedUsdt: used.toString(),
      equityUsdt: starting.plus(realizedPnl).plus(unrealizedPnl).toString(),
      realizedPnlUsdt: realizedPnl.toString(),
      unrealizedPnlUsdt: unrealizedPnl.toString(),
      updatedAt: now,
    };
  };

  return options.exchangeIds.map((exchangeId) => ({
    exchangeId,
    spot: leg(`${exchangeId}:spot`, 'spot'),
    futures: leg(`${exchangeId}:swap`, 'swap'),
  }));
}
