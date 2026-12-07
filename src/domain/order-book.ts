import { Decimal } from 'decimal.js';
import type { ExchangeSpec, MarketLike, NormalizedOrderBook, OrderBookLevel } from '../types.js';

export const EXECUTABLE_BOOK_MAX_AGE_MS = 5_000;
export const EXECUTABLE_BOOK_MAX_SKEW_MS = 2_000;

function levels(raw: unknown, multiplier: Decimal, descending: boolean): OrderBookLevel[] {
  if (!Array.isArray(raw) || !raw.length) throw new Error('Стакан не содержит обе стороны.');
  const merged = new Map<string, Decimal>();
  for (const item of raw) {
    if (!Array.isArray(item) || item.length < 2) throw new Error('Повреждённый уровень стакана.');
    const price = new Decimal(String(item[0]));
    const amount = new Decimal(String(item[1])).mul(multiplier);
    if (!price.isFinite() || !amount.isFinite() || price.lte(0) || amount.lt(0)) throw new Error('Некорректные цена/количество стакана.');
    if (amount.isZero()) continue;
    const key = price.toString();
    merged.set(key, (merged.get(key) ?? new Decimal(0)).plus(amount));
  }
  if (!merged.size) throw new Error('Нет исполнимой глубины стакана.');
  return [...merged].sort(([a], [b]) => new Decimal(a).cmp(b) * (descending ? -1 : 1))
    .map(([price, amount]) => Object.freeze({price,amount:amount.toString()}));
}

export function normalizeExecutableBook(options: {
  exchange: ExchangeSpec; symbol: string; market: MarketLike | undefined;
  book: { readonly bids?: unknown; readonly asks?: unknown; readonly timestamp?: number };
  requestedAt: number; receivedAt: number;
}): NormalizedOrderBook {
  let multiplier = new Decimal(1);
  if (options.exchange.marketType === 'swap') {
    const market = options.market;
    if (!market || market.linear !== true || market.settle !== 'USDT' || !market.contractSize) {
      throw new Error('Не подтверждены linear USDT contractSize/единицы фьючерсного стакана.');
    }
    multiplier = new Decimal(market.contractSize);
    if (!multiplier.isFinite() || multiplier.lte(0)) throw new Error('Недопустимый contractSize.');
  }
  const timestamp = options.book.timestamp ?? options.requestedAt;
  if (!Number.isFinite(timestamp) || timestamp <= 0 || timestamp > options.receivedAt + 1_000
    || options.receivedAt - timestamp > EXECUTABLE_BOOK_MAX_AGE_MS
    || options.receivedAt - options.requestedAt > EXECUTABLE_BOOK_MAX_AGE_MS) {
    throw new Error('Устаревший REST-стакан или недопустимое время источника.');
  }
  const bids = levels(options.book.bids, multiplier, true);
  const asks = levels(options.book.asks, multiplier, false);
  if (new Decimal(bids[0]!.price).gte(asks[0]!.price)) throw new Error('Пересечённый REST-стакан.');
  return Object.freeze({exchangeKey:options.exchange.key,symbol:options.symbol,bids:Object.freeze(bids),asks:Object.freeze(asks),timestamp});
}

export function assertFreshBookPair(spot: NormalizedOrderBook, futures: NormalizedOrderBook, now = Date.now()): void {
  for (const book of [spot, futures]) {
    if (!Number.isFinite(book.timestamp) || book.timestamp <= 0 || now - book.timestamp > EXECUTABLE_BOOK_MAX_AGE_MS || book.timestamp > now + 1_000) {
      throw new Error('Устаревшие данные: полный стакан больше не пригоден к исполнению.');
    }
  }
  if (Math.abs(spot.timestamp - futures.timestamp) > EXECUTABLE_BOOK_MAX_SKEW_MS) throw new Error('Устаревшие данные: слишком большой разрыв времени двух стаканов.');
}

/** A slow primary/fallback may age the opposite leg. Refresh it once, never widen limits. */
export async function readFreshBookPair(readSpot:()=>Promise<NormalizedOrderBook>,readFutures:()=>Promise<NormalizedOrderBook>):Promise<[NormalizedOrderBook,NormalizedOrderBook]>{
  let [spot,futures]=await Promise.all([readSpot(),readFutures()]);
  try{assertFreshBookPair(spot,futures);}catch{
    if(spot.timestamp<=futures.timestamp)spot=await readSpot();else futures=await readFutures();
    assertFreshBookPair(spot,futures);
  }
  return [spot,futures];
}
