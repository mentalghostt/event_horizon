import type {ExchangeSpec,MarketLike,NormalizedOrderBook} from '../types.js';
import {normalizeExecutableBook} from '../domain/order-book.js';
import {bounded} from './feed-lifecycle.js';
import {feedProfile} from './feed-profile.js';
import {createPublicClient,type PublicClient,type PublicClientFactory} from './public-client.js';

/** Independently qualified WS depth, never reuse BBO/depth=1 for an executable VWAP. */
export function websocketExecutableDepth(exchange:ExchangeSpec):number|undefined {
  if(exchange.id==='bybit')return 50;
  if(exchange.id==='kucoin')return 100;
  if(exchange.id==='okx'||exchange.id==='bitget')return 5;
  if(['htx','gate','mexc','binance'].includes(exchange.id))return 20;
  return undefined;
}
interface Session {client:PublicClient;lastUsed:number;busy:boolean;retired:boolean}
/** Small, on-demand L2 cache: not a second 1600-book scanner. */
export class PublicL2Fallback {
  readonly #sessions=new Map<string,Session>();
  readonly #inflight=new Map<string,Promise<NormalizedOrderBook>>();
  readonly #timer:NodeJS.Timeout;
  constructor(readonly factory:PublicClientFactory=createPublicClient){this.#timer=setInterval(()=>{void this.#prune();},30_000);this.#timer.unref();}
  async #retire(key:string,session:Session):Promise<void>{
    if(session.retired)return;session.retired=true;
    // An unclosed session stays quarantined and counts against the cap.
    try{await bounded(session.client.close(),5000,'L2 fallback close');if(this.#sessions.get(key)===session)this.#sessions.delete(key);}catch{/* quarantine */}
  }
  async #prune():Promise<void>{await Promise.all([...this.#sessions].filter(([,s])=>!s.busy&&Date.now()-s.lastUsed>60_000).map(([key,s])=>this.#retire(key,s)));}
  async read(exchange:ExchangeSpec,symbol:string,markets:Readonly<Record<string,MarketLike>>,signal:AbortSignal):Promise<NormalizedOrderBook>{
    if(!feedProfile(exchange).qualified)throw new Error('NotSupported: WS L2 fallback requires a qualified profile');
    const key=`${exchange.key}:${symbol}`,previous=this.#inflight.get(key);if(previous)return previous;
    const work=this.#read(key,exchange,symbol,markets,signal);this.#inflight.set(key,work);
    try{return await work;}finally{if(this.#inflight.get(key)===work)this.#inflight.delete(key);}
  }
  async #read(key:string,exchange:ExchangeSpec,symbol:string,markets:Readonly<Record<string,MarketLike>>,signal:AbortSignal):Promise<NormalizedOrderBook>{
    if(signal.aborted)throw new Error('L2 fallback canceled');
    let session=this.#sessions.get(key);
    if(!session){
      if(this.#sessions.size>=16)throw new Error('L2 fallback capacity reached');
      const client=this.factory(exchange);client.setMarkets(markets);
      // CCXT MEXC otherwise waits for 25 deltas before requesting a synchronized snapshot.
      // Start after the first delta; CCXT still verifies nonce continuity and joins the snapshot.
      if(exchange.id==='mexc')client.options.watchOrderBook={...(client.options.watchOrderBook as Record<string,unknown>??{}),snapshotDelay:1};
      session={client,lastUsed:Date.now(),busy:false,retired:false};this.#sessions.set(key,session);
    }
    if(session.retired)throw new Error('L2 fallback quarantined');
    session.busy=true;session.lastUsed=Date.now();
    try{
      const requestedAt=Date.now();
      const book=await bounded(session.client.watchOrderBook(symbol,websocketExecutableDepth(exchange)),5000,'WS L2 fallback',signal);
      if(signal.aborted)throw new Error('L2 fallback canceled');
      return normalizeExecutableBook({exchange,symbol,market:markets[symbol],book,requestedAt,receivedAt:Date.now()});
    }catch(error){await this.#retire(key,session);throw error;}
    finally{session.busy=false;session.lastUsed=Date.now();}
  }
  async close():Promise<void>{clearInterval(this.#timer);await Promise.all([...this.#sessions].map(([key,s])=>this.#retire(key,s)));}
}
