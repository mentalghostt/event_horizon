import type { ExchangeSpec, FeedStatus, MarketQuote, TopCoin } from '../types.js';
import {quoteIsFresh} from '../domain/market-quote.js';

export interface FeedSummary {
  live: number;
  connecting: number;
  unavailable: number;
  unsupported: number;
  error: number;
  stale: number;
}

export class MarketState {
  readonly #quotes = new Map<string, MarketQuote>();
  #exchanges: ExchangeSpec[] = [];

  constructor(
    readonly coins: readonly TopCoin[],
    exchanges: readonly ExchangeSpec[],
  ) {
    this.addExchanges(exchanges);
  }

  get exchanges(): readonly ExchangeSpec[] {
    return this.#exchanges;
  }

  addExchanges(exchanges: readonly ExchangeSpec[]): void {
    const existing = new Set(this.#exchanges.map((exchange) => exchange.key));
    const additions = exchanges.filter((exchange) => !existing.has(exchange.key));
    this.#exchanges.push(...additions);
    for (const coin of this.coins) {
      for (const exchange of additions) {
        const quote: MarketQuote = {
          coinSymbol: coin.symbol,
          exchangeKey: exchange.key,
          status: 'connecting',
        };
        this.#quotes.set(this.#key(coin.symbol, exchange.key), quote);
      }
    }
  }

  removeExchanges(exchangeKeys: ReadonlySet<string>): void {
    this.#exchanges = this.#exchanges.filter((exchange) => !exchangeKeys.has(exchange.key));
    for (const coin of this.coins) {
      for (const exchangeKey of exchangeKeys) {
        this.#quotes.delete(this.#key(coin.symbol, exchangeKey));
      }
    }
  }

  get(coinSymbol: string, exchangeKey: string): MarketQuote {
    return this.#quotes.get(this.#key(coinSymbol, exchangeKey)) ?? {
      coinSymbol,
      exchangeKey,
      status: 'unavailable',
      message: 'Состояние не инициализировано',
    };
  }

  update(
    coinSymbol: string,
    exchangeKey: string,
    update: Partial<Omit<MarketQuote, 'coinSymbol' | 'exchangeKey'>>,
  ): void {
    const current = this.get(coinSymbol, exchangeKey);
    this.#quotes.set(this.#key(coinSymbol, exchangeKey), {
      ...current,
      ...update,
      coinSymbol,
      exchangeKey,
    });
  }

  setStatus(
    coinSymbol: string,
    exchangeKey: string,
    status: FeedStatus,
    message?: string,
  ): void {
    this.update(coinSymbol, exchangeKey, message ? { status, message } : { status });
  }

  summary(staleAfterMs: number, now = Date.now(), exchangeKeys?: ReadonlySet<string>): FeedSummary {
    const summary: FeedSummary = {
      live: 0,
      connecting: 0,
      unavailable: 0,
      unsupported: 0,
      error: 0,
      stale: 0,
    };

    for (const quote of this.#quotes.values()) {
      if (exchangeKeys && !exchangeKeys.has(quote.exchangeKey)) continue;
      if (quote.status === 'live' && !quoteIsFresh(quote,now,staleAfterMs)) {
        summary.stale += 1;
      } else {
        summary[quote.status] += 1;
      }
    }

    return summary;
  }

  errors(limit = 5): MarketQuote[] {
    return [...this.#quotes.values()]
      .filter((quote) => quote.status === 'error')
      .slice(0, limit);
  }

  #key(coinSymbol: string, exchangeKey: string): string {
    return `${coinSymbol.toUpperCase()}@${exchangeKey}`;
  }
}
