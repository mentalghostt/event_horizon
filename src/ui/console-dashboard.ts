import { Decimal } from 'decimal.js';

import { calculateSpreadPercent, formatPrice, formatSpread } from '../domain/price.js';
import type { CoinUniverse, ExchangeSpec, MarketQuote, TopCoin } from '../types.js';
import { MarketState } from '../services/market-state.js';

const CELL_WIDTH = 24;
const SPREAD_WIDTH = 24;

interface SpreadDirection {
  readonly label: string;
  readonly spotExchangeKey: string;
  readonly futuresExchangeKey: string;
}

function fit(value: string, width: number): string {
  if (value.length > width) return `${value.slice(0, Math.max(0, width - 1))}…`;
  return value.padEnd(width, ' ');
}

function ageLabel(updatedAt: number | undefined, now: number): string {
  if (!updatedAt) return '—';
  const seconds = Math.max(0, Math.floor((now - updatedAt) / 1000));
  return `${seconds}s`;
}

function quoteCell(quote: MarketQuote, staleAfterMs: number, now: number): string {
  if (quote.status === 'unavailable') return 'N/A';
  if (quote.status === 'unsupported') return 'UNSUPPORTED';
  if (quote.status === 'connecting') return 'connecting…';
  if (quote.status === 'error') return 'ERROR';

  const stale = !quote.updatedAt || now - quote.updatedAt > staleAfterMs;
  const prefix = stale ? '~' : '';
  return `${prefix}${formatPrice(quote.bid)} / ${formatPrice(quote.ask)}`;
}

function spreadFor(
  coin: TopCoin,
  direction: SpreadDirection,
  state: MarketState,
  staleAfterMs: number,
  now: number,
): string | undefined {
  const spotQuote = state.get(coin.symbol, direction.spotExchangeKey);
  const futuresQuote = state.get(coin.symbol, direction.futuresExchangeKey);
  const bothFresh = spotQuote.status === 'live'
    && futuresQuote.status === 'live'
    && spotQuote.updatedAt !== undefined
    && futuresQuote.updatedAt !== undefined
    && now - spotQuote.updatedAt <= staleAfterMs
    && now - futuresQuote.updatedAt <= staleAfterMs;

  if (!bothFresh || !spotQuote.ask || !futuresQuote.bid) return undefined;
  return calculateSpreadPercent(futuresQuote.bid, spotQuote.ask);
}

function spreadDirections(exchanges: readonly ExchangeSpec[]): SpreadDirection[] {
  const spots = exchanges.filter((exchange) => exchange.marketType === 'spot');
  const futures = exchanges.filter((exchange) => exchange.marketType === 'swap');

  return spots.flatMap((spot) => futures.map((future) => ({
      label: `${spot.id.toUpperCase()} S → ${future.id.toUpperCase()} F`,
      spotExchangeKey: spot.key,
      futuresExchangeKey: future.key,
    })));
}

function bestSpreadFor(
  coin: TopCoin,
  directions: readonly SpreadDirection[],
  state: MarketState,
  staleAfterMs: number,
  now: number,
): { readonly direction: string; readonly spread: string } | undefined {
  let best: { readonly direction: string; readonly spread: string } | undefined;

  for (const direction of directions) {
    const spread = spreadFor(coin, direction, state, staleAfterMs, now);
    if (spread === undefined) continue;
    if (!best || new Decimal(spread).gt(best.spread)) {
      best = { direction: direction.label, spread };
    }
  }

  return best;
}

export class ConsoleDashboard {
  readonly #universe: CoinUniverse;
  readonly #state: MarketState;
  readonly #exchanges: readonly ExchangeSpec[];
  readonly #staleAfterMs: number;
  readonly #plainOutput: boolean;
  readonly #startedAt: number;
  #enteredAlternateScreen = false;

  constructor(
    universe: CoinUniverse,
    state: MarketState,
    exchanges: readonly ExchangeSpec[],
    staleAfterMs: number,
    plainOutput: boolean,
    startedAt = Date.now(),
  ) {
    this.#universe = universe;
    this.#state = state;
    this.#exchanges = exchanges;
    this.#staleAfterMs = staleAfterMs;
    this.#plainOutput = plainOutput;
    this.#startedAt = startedAt;
  }

  enter(): void {
    if (!this.#plainOutput && process.stdout.isTTY) {
      process.stdout.write('\x1b[?1049h\x1b[?25l');
      this.#enteredAlternateScreen = true;
    }
  }

  leave(): void {
    if (this.#enteredAlternateScreen) {
      process.stdout.write('\x1b[?25h\x1b[?1049l');
      this.#enteredAlternateScreen = false;
    }
  }

  render(): void {
    const output = this.toString();
    if (!this.#plainOutput && process.stdout.isTTY) {
      process.stdout.write(`\x1b[H\x1b[2J${output}`);
    } else {
      process.stdout.write(`${output}\n`);
    }
  }

  toString(now = Date.now()): string {
    const summary = this.#state.summary(this.#staleAfterMs, now);
    const uptime = Math.floor((now - this.#startedAt) / 1000);
    const lines: string[] = [
      'EVENT HORIZON · PUBLIC MARKET DATA · ОРДЕРА ОТКЛЮЧЕНЫ',
      `Время: ${new Date(now).toLocaleString('ru-RU')} | uptime: ${uptime}s | top: ${this.#universe.source}`,
      `Потоки: live ${summary.live} · stale ${summary.stale} · connecting ${summary.connecting} · errors ${summary.error} · N/A ${summary.unavailable}`,
    ];

    if (this.#universe.warning) {
      lines.push(`Внимание: ${this.#universe.warning}`);
    }

    const rankHeader = fit('#', 4);
    const coinHeader = fit('Монета', 10);
    const exchangeHeaders = this.#exchanges.map((exchange) => fit(`${exchange.label} bid/ask`, CELL_WIDTH));
    const directions = spreadDirections(this.#exchanges);
    lines.push('');
    lines.push([
      rankHeader,
      coinHeader,
      ...exchangeHeaders,
      fit('Best delta', 12),
      fit('Direction', SPREAD_WIDTH),
      fit('Age', 6),
    ].join(' '));
    lines.push('-'.repeat(Math.min(
      240,
      4 + 10 + this.#exchanges.length * (CELL_WIDTH + 1) + SPREAD_WIDTH + 20,
    )));

    for (const coin of this.#universe.coins) {
      const quotes = this.#exchanges.map((exchange) => this.#state.get(coin.symbol, exchange.key));
      const cells = quotes.map((quote) => fit(quoteCell(quote, this.#staleAfterMs, now), CELL_WIDTH));
      const best = bestSpreadFor(coin, directions, this.#state, this.#staleAfterMs, now);
      const newestUpdate = quotes.reduce<number | undefined>((newest, quote) => {
        if (!quote.updatedAt) return newest;
        return newest === undefined ? quote.updatedAt : Math.max(newest, quote.updatedAt);
      }, undefined);

      lines.push([
        fit(String(coin.rank), 4),
        fit(coin.symbol, 10),
        ...cells,
        fit(formatSpread(best?.spread), 12),
        fit(best?.direction ?? '—', SPREAD_WIDTH),
        fit(ageLabel(newestUpdate, now), 6),
      ].join(' '));
    }

    const errors = this.#state.errors(3);
    if (errors.length > 0) {
      lines.push('', 'Последние ошибки:');
      for (const error of errors) {
        lines.push(`- ${error.exchangeKey} ${error.coinSymbol}: ${error.message ?? 'unknown error'}`);
      }
    }

    lines.push('', 'Ctrl+C — остановить безопасно');
    return lines.join('\n');
  }
}
