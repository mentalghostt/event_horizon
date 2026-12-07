import {Decimal} from 'decimal.js';
import {decimalString} from '../domain/price.js';
import {normalizeExecutableBook,assertFreshBookPair,EXECUTABLE_BOOK_MAX_AGE_MS} from '../domain/order-book.js';
import {feedProfile,feedErrorKind,retryablePublicTransportError} from './feed-profile.js';
import {bounded,waitFor} from './feed-lifecycle.js';
import {createPublicClient,HTX_PUBLIC_HOSTS,type PublicClient} from './public-client.js';
import {PublicFeedController,type FeedControllerOptions} from './public-feed-controller.js';
import type {ExchangeSpec,MarketLike,NormalizedOrderBook,OrderBookLevel,TopCoin} from '../types.js';
import {MarketState} from './market-state.js';
import {PublicL2Fallback} from './public-l2-fallback.js';
import type {PublicClientFactory} from './public-client.js';
import {OKX_VOLUME_BAR_MS,okxQuoteVolumeLowerBound} from './quote-volume.js';

export interface SettledFundingRate {readonly timestamp:number;readonly rate:string}
export interface SettledFundingRates {readonly supported:boolean;readonly events:readonly SettledFundingRate[]}
export const PUBLIC_REST_TIMEOUT_MS=20_000;
export const HTX_SPOT_REST_HOSTS=HTX_PUBLIC_HOSTS;
export function nextHtxSpotRestHost(current:string|undefined):string{return HTX_SPOT_REST_HOSTS[(HTX_SPOT_REST_HOSTS.indexOf(current as typeof HTX_SPOT_REST_HOSTS[number])+1)%HTX_SPOT_REST_HOSTS.length]!;}
export function publicRestOverrides(exchange:ExchangeSpec):Record<string,unknown>{return exchange.id==='htx'&&exchange.marketType==='spot'?{hostname:HTX_PUBLIC_HOSTS[0],urls:{hostnames:{spot:HTX_PUBLIC_HOSTS[0]}}}:{};}
function toErrorMessage(e:unknown):string{return String(e instanceof Error?e.message:e).replace(/\s+/g,' ').slice(0,180);}
export const withDeadline=<T>(operation:Promise<T>,ms:number,label:string):Promise<T>=>bounded(operation,ms,label);
export class PublicOrderBookUnavailableError extends Error {
  override readonly name = 'PublicOrderBookUnavailableError';
  readonly exchangeKey: string;
  readonly symbol: string;

  constructor(exchangeKey: string, symbol: string, cause: unknown) {
    super(`${exchangeKey} ${symbol}: публичный REST-стакан временно недоступен: ${toErrorMessage(cause)}`, { cause });
    this.exchangeKey = exchangeKey;
    this.symbol = symbol;
  }
}


export function compatibleOrderBookLimit(exchange: ExchangeSpec, requestedLimit: number): number | undefined {
  if (exchange.id === 'bybit') return 50;
  if (exchange.id === 'htx') return 20;
  if (exchange.id === 'kucoin') return requestedLimit <= 20 ? 20 : 100;
  if (exchange.id === 'okx' || exchange.id === 'bitget') return 5;
  if (exchange.id === 'gate' || exchange.id === 'mexc') return requestedLimit;
  // Для динамически выбранных CCXT Pro адаптеров безопаснее позволить самой
  // бирже выбрать допустимую глубину, чем отправлять неподдерживаемый limit=50.
  return undefined;
}


export function marketFeedKind(exchange:ExchangeSpec){return feedProfile(exchange).method;}
export function subscriptionDelayMs(exchange:ExchangeSpec,index:number):number{return feedProfile(exchange).subscribeIntervalMs*index;}
export function normalizeOrderBookLevels(levels: unknown): OrderBookLevel[] {
  if (!Array.isArray(levels)) return [];
  const normalized: OrderBookLevel[] = [];
  for (const rawLevel of levels) {
    if (!Array.isArray(rawLevel)) continue;
    const price = decimalString(rawLevel[0]);
    const amount = decimalString(rawLevel[1]);
    if (!price || !amount || new Decimal(price).lte(0) || new Decimal(amount).lte(0)) continue;
    normalized.push({ price, amount });
  }
  return normalized;
}


/** Public transport only; private trading adapters are deliberately not shared. */
export class CcxtMarketDataService {
  #exchanges:ExchangeSpec[];
  readonly #feeds:PublicFeedController;
  readonly #factory:PublicClientFactory;
  readonly #l2:PublicL2Fallback;
  readonly #bookDiagnostics=new Map<string,{source:string;at:number;success:boolean;error?:string}>();
  readonly #fallbackClients=new Map<string,PublicClient>();
  readonly #endpointBlockedUntil=new Map<string,number>();
  readonly #booksInFlight=new Map<string,Promise<NormalizedOrderBook>>();
  readonly #bookCache=new Map<string,{book:NormalizedOrderBook;receivedAt:number}>();
  readonly #metadataInFlight=new Map<string,Promise<unknown>>();
  readonly #metadataCache=new Map<string,{value:unknown;expiresAt:number}>();
  readonly #stop=new AbortController();
  #generation=0;
  constructor(exchanges:readonly ExchangeSpec[],coins:readonly TopCoin[],state:MarketState,_orderBookLimit:number,options:FeedControllerOptions={}){
    this.#exchanges=[...exchanges];this.#feeds=new PublicFeedController(coins,state,options);this.#factory=options.factory??createPublicClient;this.#l2=new PublicL2Fallback(this.#factory);
  }
  get activeSubscriptions():number{return this.#feeds.activeSubscriptions;}
  get exchanges():readonly ExchangeSpec[]{return this.#exchanges;}
  health(staleAfterMs=5000){return {...this.#feeds.health(staleAfterMs),executableReads:Object.fromEntries(this.#bookDiagnostics)};}
  market(key:string,symbol:string):MarketLike|undefined{return this.#feeds.client(key)?.markets[symbol];}
  amountToPrecision(key:string,symbol:string,amount:string):string{
    const client=this.#feeds.client(key);if(!client)throw new Error(`Нет клиента market-data для ${key}.`);
    return client.amountToPrecision(symbol,amount);
  }
  async fetchExecutableOrderBook(exchangeKey:string,symbol:string,limit=50,priority=5):Promise<NormalizedOrderBook>{
    const key=`${exchangeKey}:${symbol}:${limit}`,cached=this.#bookCache.get(key),now=Date.now();
    if(cached&&now-cached.receivedAt<250&&now>=cached.book.timestamp&&now-cached.book.timestamp<EXECUTABLE_BOOK_MAX_AGE_MS)return cached.book;
    const existing=this.#booksInFlight.get(key);if(existing)return existing;
    const generation=this.#generation;
    const work=this.#fetchBook(exchangeKey,symbol,limit,priority).then(book=>{
      if(generation!==this.#generation)throw new Error('Устаревший ответ после смены подписок.');
      if(this.#bookCache.size>=512)this.#bookCache.delete(this.#bookCache.keys().next().value!);
      this.#bookCache.set(key,{book,receivedAt:Date.now()});return book;
    });
    this.#booksInFlight.set(key,work);
    try{return await work;}finally{if(this.#booksInFlight.get(key)===work)this.#booksInFlight.delete(key);}
  }
  async #fetchBook(key:string,symbol:string,limit:number,priority:number):Promise<NormalizedOrderBook>{
    const client=this.#feeds.client(key),exchange=this.#exchanges.find(e=>e.key===key);
    if(!client||!exchange)throw new Error(`Нет клиента market-data для ${key}.`);
    const signal=AbortSignal.any([this.#stop.signal,AbortSignal.timeout(PUBLIC_REST_TIMEOUT_MS)]);
    const read=async(target:PublicClient)=>bounded(this.#feeds.pool(exchange.id).run(async()=>{
      // Timing belongs to this attempt AFTER queueing, never to an earlier failed host.
      const requestedAt=Date.now();
      const book=await target.fetchOrderBook(symbol,compatibleOrderBookLimit(exchange,limit));
      try{return normalizeExecutableBook({exchange,symbol,market:client.markets[symbol],book,requestedAt,receivedAt:Date.now()});}
      catch(error){throw new Error(`Invalid executable book: ${toErrorMessage(error)}`,{cause:error});}
    },{signal,priority,maxQueueAgeMs:3000,label:`${key} book ${symbol}`}),PUBLIC_REST_TIMEOUT_MS,'public executable book',signal);
    try{
      const htxSpot=exchange.id==='htx'&&exchange.marketType==='spot';
      const blocked=(this.#endpointBlockedUntil.get(key)??0)>Date.now();
      let firstError:unknown;
      if(!htxSpot||!blocked){try{const book=await read(client);this.#recordBook(key,symbol,'rest-primary',true);return book;}catch(error){firstError=error;
        // Never fail over bans, 429, invalid symbol, or malformed/stale prices.
        if(!htxSpot||feedErrorKind(error)!=='transport'||/Invalid executable book|устарел|свеж|timestamp|RTT|crossed|Некоррект|Очередь/i.test(String(error)))throw error;
        this.#endpointBlockedUntil.set(key,Date.now()+60_000);
      }}
      if(signal.aborted)throw firstError??new Error('Public operation deadline');
      let fallback=this.#fallbackClients.get(key);
      if(!fallback){fallback=this.#factory(exchange,client.options.api==='api'?0:1);fallback.setMarkets(client.markets);this.#fallbackClients.set(key,fallback);}
      const book=await read(fallback);this.#recordBook(key,symbol,'rest-official-backup',true);return book;
    }catch(error){
      this.#feeds.backoff(exchange.id,error);
      if(!signal.aborted&&feedErrorKind(error)==='transport'&&!/Invalid executable book|устарел|свеж|Очередь/i.test(String(error))){
        try{const book=await this.#feeds.pool(exchange.id).run(()=>this.#l2.read(exchange,symbol,client.markets,signal),{signal,priority,maxQueueAgeMs:1000,label:`${key} WS L2 ${symbol}`});this.#recordBook(key,symbol,'ws-l2-fallback',true);return book;}
        catch(fallbackError){this.#recordBook(key,symbol,'unavailable',false,`${toErrorMessage(error)}; WS L2: ${toErrorMessage(fallbackError)}`);throw new PublicOrderBookUnavailableError(key,symbol,fallbackError);}
      }
      this.#recordBook(key,symbol,'unavailable',false,toErrorMessage(error));throw new PublicOrderBookUnavailableError(key,symbol,error);
    }
  }
  #recordBook(key:string,symbol:string,source:string,success:boolean,error?:string):void{
    if(this.#bookDiagnostics.size>=128)this.#bookDiagnostics.delete(this.#bookDiagnostics.keys().next().value!);
    this.#bookDiagnostics.set(`${key}:${symbol}`,{source,at:Date.now(),success,...(error?{error}:{})});
  }
  /** Refresh the older leg once after a slow failover. Never relax age/skew limits. */
  async fetchExecutablePair(spotKey:string,spotSymbol:string,swapKey:string,swapSymbol:string,priority=0):Promise<[NormalizedOrderBook,NormalizedOrderBook]>{
    let [spot,swap]=await Promise.all([this.fetchExecutableOrderBook(spotKey,spotSymbol,50,priority),this.fetchExecutableOrderBook(swapKey,swapSymbol,50,priority)]);
    try{assertFreshBookPair(spot,swap,Date.now());}
    catch{
      if(spot.timestamp<=swap.timestamp)spot=await this.fetchExecutableOrderBook(spotKey,spotSymbol,50,priority);
      else swap=await this.fetchExecutableOrderBook(swapKey,swapSymbol,50,priority);
      assertFreshBookPair(spot,swap,Date.now());
    }
    return [spot,swap];
  }
  async #readMetadata<T>(exchangeKey:string,key:string,ttlMs:number,read:()=>Promise<T>):Promise<T>{
    const cacheKey=`${exchangeKey}:${key}`,cached=this.#metadataCache.get(cacheKey);
    if(cached&&cached.expiresAt>Date.now())return cached.value as T;
    const existing=this.#metadataInFlight.get(cacheKey);if(existing)return existing as Promise<T>;
    const exchange=this.#exchanges.find(e=>e.key===exchangeKey);if(!exchange)throw new Error('Missing public exchange');
    const generation=this.#generation,signal=AbortSignal.any([this.#stop.signal,AbortSignal.timeout(PUBLIC_REST_TIMEOUT_MS)]);
    const attempt=()=>this.#feeds.pool(exchange.id).run(read,{signal,priority:10,maxQueueAgeMs:5000,label:`${exchangeKey} ${key}`});
    const work=bounded(attempt().catch(async error=>{
      if(signal.aborted||!retryablePublicTransportError(error))throw error;
      // One retry inside the SAME deadline/budget, after actual transport settlement.
      // There are no orders here; a subsequent book pair is still checked from scratch.
      await waitFor(250,signal);signal.throwIfAborted();return attempt();
    }),PUBLIC_REST_TIMEOUT_MS,'public metadata',signal).catch(error=>{this.#feeds.backoff(exchange.id,error);throw error;}).then(value=>{
      if(generation!==this.#generation)throw new Error('Устаревшие metadata после смены подписок.');
      if(this.#metadataCache.size>=1024)this.#metadataCache.delete(this.#metadataCache.keys().next().value!);
      this.#metadataCache.set(cacheKey,{value,expiresAt:Date.now()+ttlMs});return value;
    });
    this.#metadataInFlight.set(cacheKey,work);
    try{return await work;}finally{if(this.#metadataInFlight.get(cacheKey)===work)this.#metadataInFlight.delete(cacheKey);}
  }
  async expectedFundingCostForShortPercent(exchangeKey: string, symbol: string): Promise<string> {
    const client = this.#feeds.client(exchangeKey);
    // CCXT's base fetchFundingRate delegates to fetchFundingRates for Bybit.
    // 'emulated' means a real public request via that adapter, not simulated funding.
    if (!client || typeof client.fetchFundingRate !== 'function' || !(client.has.fetchFundingRate === true ||
      (client.has.fetchFundingRate === 'emulated' && client.has.fetchFundingRates === true))) {
      throw new Error('Funding rate недоступен; стоимость удержания неизвестна.');
    }
    const funding = await withDeadline(
      this.#readMetadata(exchangeKey,`funding:${symbol}`,30_000,()=>client.fetchFundingRate(symbol)),
      PUBLIC_REST_TIMEOUT_MS,
      `${exchangeKey} ${symbol}: funding rate превысил ${PUBLIC_REST_TIMEOUT_MS} мс`,
    );
    if (typeof funding.fundingRate !== 'string' && typeof funding.fundingRate !== 'number') throw new Error('Funding rate отсутствует в ответе.');
    const decimal = new Decimal(String(funding.fundingRate));
    if (!decimal.isFinite()) throw new Error('Некорректный funding rate.');
    // Положительный funding получает Short, отрицательный платит Short.
    return decimal.isNegative() ? decimal.abs().mul(100).toString() : '0';
  }

  async settledFundingRates(
    exchangeKey: string,
    symbol: string,
    since: number,
    until = Date.now(),
  ): Promise<SettledFundingRates> {
    const client = this.#feeds.client(exchangeKey);
    if (!client) throw new Error(`Нет клиента market-data для ${exchangeKey}.`);
    if (client.has.fetchFundingRateHistory !== true || !client.fetchFundingRateHistory) {
      return { supported: false, events: [] };
    }
    const history = await withDeadline(
        this.#readMetadata(exchangeKey,`funding-history:${symbol}:${since}`,30_000,()=>client.fetchFundingRateHistory!(symbol, since, 100)),
      PUBLIC_REST_TIMEOUT_MS,
      `${exchangeKey} ${symbol}: funding history превысил ${PUBLIC_REST_TIMEOUT_MS} мс`,
    );
    const events: SettledFundingRate[] = [];
    for (const item of history) {
      const timestamp = Number(item.timestamp);
      if (!Number.isFinite(timestamp) || timestamp < since || timestamp > until) continue;
      if (typeof item.fundingRate !== 'string' && typeof item.fundingRate !== 'number') continue;
      const rate = new Decimal(String(item.fundingRate));
      if (!rate.isFinite()) continue;
      events.push({ timestamp, rate: rate.toString() });
    }
    events.sort((left, right) => left.timestamp - right.timestamp);
      return { supported: history.length < 100, events };
  }

  async fetch24hQuoteVolumeUsdt(exchangeKey: string, symbol: string): Promise<string> {
    const client = this.#feeds.client(exchangeKey);
    const market=client?.markets[symbol];
    if(client?.id==='okx'&&market?.swap===true){
      if(market.linear!==true||market.quote!=='USDT'||market.settle!=='USDT'||!market.id||!client.publicGetMarketCandles)throw new Error('OKX: неподдерживаемая единица оборота контракта.');
      // Bucket fencing prevents cached old edge bars entering a later rolling-24h window.
      return this.#readMetadata(exchangeKey,`quote-volume:${symbol}:${Math.floor(Date.now()/OKX_VOLUME_BAR_MS)}`,60_000,async()=>
        okxQuoteVolumeLowerBound(await client.publicGetMarketCandles!({instId:market.id,bar:'5m',limit:290})));
    }
    if (!client || client.has.fetchTickers !== true) throw new Error('24h volume недоступен: отсутствует публичный ticker.');
    const tickers = await withDeadline(
        this.#readMetadata(exchangeKey,`ticker:${symbol}`,60_000,()=>client.fetchTickers([symbol])),
      PUBLIC_REST_TIMEOUT_MS,
      `${exchangeKey} ${symbol}: 24h ticker превысил ${PUBLIC_REST_TIMEOUT_MS} мс`,
    );
      const volume = decimalString(tickers[symbol]?.quoteVolume);
      if (volume === undefined || new Decimal(volume).isNegative()) throw new Error('24h quote volume отсутствует или некорректен.');
      return volume;
  }


  async initialize():Promise<void>{await this.#feeds.initialize(this.#exchanges);}
  start(signal:AbortSignal):void{this.#feeds.start(signal);}
  async reconfigure(exchanges:readonly ExchangeSpec[]):Promise<void>{
    this.#generation++;this.#metadataCache.clear();this.#bookCache.clear();
    await this.#feeds.reconfigure(exchanges);this.#exchanges=[...exchanges];
    const wanted=new Set(exchanges.map(e=>e.key));
    for(const [key,client]of this.#fallbackClients)if(!wanted.has(key)){await bounded(client.close(),5000,'fallback close').catch(()=>undefined);this.#fallbackClients.delete(key);}
  }
  async close():Promise<void>{
    this.#generation++;this.#stop.abort();this.#metadataCache.clear();this.#bookCache.clear();
    await this.#l2.close();await this.#feeds.close();await Promise.allSettled([...this.#fallbackClients.values()].map(c=>bounded(c.close(),5000,'fallback close')));this.#fallbackClients.clear();
  }
}
