import { Decimal } from 'decimal.js';

import { calculateSpreadPercent, formatPrice, formatSpread } from '../domain/price.js';
import type { CoinUniverse, ExchangeSpec, FeedStatus } from '../types.js';
import { MarketState } from '../services/market-state.js';
import {quoteIsFresh} from '../domain/market-quote.js';

export interface DashboardQuote {
  readonly exchangeKey: string;
  readonly status: FeedStatus;
  readonly marketSymbol?: string;
  readonly bid: string;
  readonly ask: string;
  readonly ageMs: number | undefined;
  readonly stale: boolean;
  readonly message?: string;
}

export type SpreadTone = 'entry' | 'positive' | 'negative' | 'neutral' | 'none';

export interface DashboardDirection {
  readonly key: string;
  readonly label: string;
  readonly spotExchangeKey: string;
  readonly futuresExchangeKey: string;
}

export interface DashboardSpread {
  readonly value: string;
  readonly tone: SpreadTone;
}

export interface DashboardRow {
  readonly rank: number;
  readonly symbol: string;
  readonly name: string;
  readonly quotes: Readonly<Record<string, DashboardQuote>>;
  readonly spreads: Readonly<Record<string, DashboardSpread>>;
}

export interface DashboardSnapshot {
  readonly serverTime: number;
  readonly source: CoinUniverse['source'];
  readonly warning?: string;
  readonly staleAfterMs: number;
  readonly exchanges: readonly ExchangeSpec[];
  readonly directions: readonly DashboardDirection[];
  readonly summary: ReturnType<MarketState['summary']>;
  readonly rows: readonly DashboardRow[];
}

function spreadTone(spread: string | undefined, entryThresholdPercent: string): SpreadTone {
  if (spread === undefined) return 'none';
  const value = new Decimal(spread);
  if (value.gte(entryThresholdPercent)) return 'entry';
  if (value.gt(0)) return 'positive';
  if (value.lt(0)) return 'negative';
  return 'neutral';
}

export function buildDashboardDirections(
  exchanges: readonly ExchangeSpec[],
): DashboardDirection[] {
  const spots = exchanges.filter((exchange) => exchange.marketType === 'spot');
  const futures = exchanges.filter((exchange) => exchange.marketType === 'swap');

  return spots.flatMap((spot) => futures.map((future) => ({
      key: `${spot.key}->${future.key}`,
      label: `${spot.id.toUpperCase()} Spot → ${future.id.toUpperCase()} Futures`,
      spotExchangeKey: spot.key,
      futuresExchangeKey: future.key,
    })));
}

export function buildDashboardSnapshot(
  universe: CoinUniverse,
  state: MarketState,
  exchanges: readonly ExchangeSpec[],
  staleAfterMs: number,
  now = Date.now(),
  entryThresholdPercent = '0.55',
  directionExchanges: readonly ExchangeSpec[] = exchanges,
): DashboardSnapshot {
  const directions = buildDashboardDirections(directionExchanges);

  const rows = universe.coins.map((coin): DashboardRow => {
    const quotes: Record<string, DashboardQuote> = {};
    for (const exchange of exchanges) {
      const quote = state.get(coin.symbol, exchange.key);
      const ageMs = quote.updatedAt === undefined ? undefined : Math.max(0, now - quote.updatedAt);
      quotes[exchange.key] = {
        exchangeKey: exchange.key,
        status: quote.status,
        ...(quote.marketSymbol ? { marketSymbol: quote.marketSymbol } : {}),
        bid: formatPrice(quote.bid),
        ask: formatPrice(quote.ask),
        ageMs,
        stale: quote.status === 'live' && !quoteIsFresh(quote,now,staleAfterMs),
        ...(quote.message ? { message: quote.message } : {}),
      };
    }

    const spreads: Record<string, DashboardSpread> = {};
    for (const direction of directions) {
      const spotQuote = state.get(coin.symbol, direction.spotExchangeKey);
      const futuresQuote = state.get(coin.symbol, direction.futuresExchangeKey);
      const spotFresh = spotQuote.status === 'live'
        && spotQuote.updatedAt !== undefined
        && now >= spotQuote.updatedAt && now - spotQuote.updatedAt <= staleAfterMs;
      const futuresFresh = futuresQuote.status === 'live'
        && futuresQuote.updatedAt !== undefined
        && now >= futuresQuote.updatedAt && now - futuresQuote.updatedAt <= staleAfterMs;
      const rawSpread = spotFresh && futuresFresh && spotQuote.ask && futuresQuote.bid
        ? calculateSpreadPercent(futuresQuote.bid, spotQuote.ask)
        : undefined;

      spreads[direction.key] = {
        value: formatSpread(rawSpread),
        tone: spreadTone(rawSpread, entryThresholdPercent),
      };
    }

    return {
      rank: coin.rank,
      symbol: coin.symbol,
      name: coin.name,
      quotes,
      spreads,
    };
  });

  return {
    serverTime: now,
    source: universe.source,
    ...(universe.warning ? { warning: universe.warning } : {}),
    staleAfterMs,
    exchanges,
    directions,
    summary: state.summary(
      staleAfterMs,
      now,
      new Set(exchanges.map((exchange) => exchange.key)),
    ),
    rows,
  };
}
