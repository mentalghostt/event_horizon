import type {ExchangeSpec} from '../types.js';

export type FeedMethod = 'bidsAsks' | 'ticker' | 'orderBook';
export interface FeedProfile {
  method: FeedMethod;
  channel: string;
  qualified: boolean;
  groupSize: number;
  batchSize: number;
  subscribeIntervalMs: number;
  wsDepth?: number;
  options: Record<string, unknown>;
}

/** Contracts qualified against the pinned CCXT release, separately from private trading adapters. */
export function feedProfile(exchange: ExchangeSpec): FeedProfile {
  const {id,marketType:type}=exchange;
  const profile: FeedProfile={method:'orderBook',channel:'public order book (unqualified)',qualified:false,groupSize:10,batchSize:1,subscribeIntervalMs:500,options:{defaultType:type,newUpdates:true}};
  if(['binance','bybit','gate','kucoin','okx','bitget','htx','mexc'].includes(id))profile.qualified=true;
  if(['binance','bybit','gate','kucoin'].includes(id)){
    profile.method='bidsAsks';profile.groupSize=40;profile.batchSize=id==='bybit'?10:20;profile.subscribeIntervalMs=400;
    profile.channel=id==='binance'?'bookTicker':id==='bybit'?'orderbook.1':id==='gate'?`${type==='spot'?'spot':'futures'}.book_ticker`:type==='spot'?'/market/ticker':'/contractMarket/ticker';
  }
  if(['okx','bitget','htx','mexc'].includes(id)){
    profile.method='ticker';profile.groupSize=id==='mexc'?25:40;profile.batchSize=1;profile.subscribeIntervalMs=id==='mexc'?500:300;
    profile.channel=id==='htx'?'market.{marketId}.bbo':id==='mexc'?(type==='spot'?'protobuf bookTicker 100ms':'sub.ticker'):'tickers';
  }
  if(['binance','bybit','gate','okx','kucoin','bitget'].includes(id))profile.options.fetchMarkets={types:[type==='spot'?'spot':['binance','bybit'].includes(id)?'linear':'swap']};
  if(id==='gate')profile.options.swap={fetchMarkets:{settlementCurrencies:['usdt']}};
  if(id==='binance')profile.groupSize=100;
  if(id==='htx'){
    profile.options.fetchMarkets={types:{spot:type==='spot',linear:type==='swap',inverse:false}};
    profile.options.watchTicker={name:'market.{marketId}.bbo'};
  }
  return profile;
}

export function batches<T>(items:readonly T[],size:number):T[][] {
  if(!Number.isInteger(size)||size<1)throw new Error('Invalid subscription batch size');
  const result:T[][]=[];for(let i=0;i<items.length;i+=size)result.push(items.slice(i,i+size));return result;
}

export type FeedErrorKind='transport'|'rate-limit'|'unsupported'|'invalid-data'|'provider-block';
export function feedErrorKind(error:unknown):FeedErrorKind {
  const text=String(error instanceof Error?`${error.name} ${error.message}`:error);
  const status=error&&typeof error==='object'?Number((error as {httpStatus?:unknown;statusCode?:unknown}).httpStatus??(error as {statusCode?:unknown}).statusCode):undefined;
  // Never interpret digits inside a symbol, URL, timestamp or price as an HTTP ban.
  if(status===429||/(?:^|\s)(?:HTTP\s+)?429(?=\s|$)|RateLimit|Too Many|DDoS|(?:retCode|code)["'\s:=]+(?:10006|50011)\b/i.test(text))return 'rate-limit';
  if(status===403||status===451||/(?:^|\s)(?:HTTP\s+)?(?:403|451)(?=\s|$)|Forbidden|restricted|banned/i.test(text))return 'provider-block';
  if(/NotSupported|BadSymbol|InvalidSymbol|BadRequest|unsupported|not support|invalid symbol/i.test(text))return 'unsupported';
  if(/Invalid BBO|source time|crossed|bid\/ask/i.test(text))return 'invalid-data';
  return 'transport';
}

export function recoveryDelay(error:unknown,failures:number,random=Math.random()):number {
  const kind=feedErrorKind(error);
  const after=retryAfterMs(error);
  if(after!==undefined)return Math.max(after,kind==='rate-limit'?60_000:1000);
  if(kind==='provider-block')return 15*60_000;
  if(kind==='unsupported')return 15*60_000;
  if(kind==='rate-limit')return Math.max(60_000,Math.min(300_000,failures*60_000));
  return Math.min(60_000,1000*2**Math.min(failures,6))*(0.8+Math.max(0,Math.min(1,random))*0.4);
}

/** Only retry a failed transport, never bad data, unsupported methods or an exchange ban. */
export function retryablePublicTransportError(error:unknown):boolean{
  if(feedErrorKind(error)!=='transport'||!error||typeof error!=='object')return false;
  const e=error as {name?:string;code?:string;httpStatus?:number};
  return ['RequestTimeout','NetworkError','ExchangeNotAvailable','SocketError'].includes(e.name??'')||
    ['UND_ERR_SOCKET','UND_ERR_CONNECT_TIMEOUT','UND_ERR_BODY_TIMEOUT','ECONNRESET','ECONNREFUSED','ETIMEDOUT','EAI_AGAIN'].includes(e.code??'')||
    (e.httpStatus!==undefined&&e.httpStatus>=500&&e.httpStatus<=599);
}

export function retryAfterMs(error:unknown,now=Date.now()):number|undefined {
  if(!error||typeof error!=='object')return undefined;
  const e=error as {headers?:Record<string,unknown>;responseHeaders?:Record<string,unknown>;message?:string};
  const header=(headers:Record<string,unknown>|undefined)=>headers?Object.entries(headers).find(([key])=>key.toLowerCase()==='retry-after')?.[1]:undefined;
  const value=header(e.headers)??header(e.responseHeaders)??e.message?.match(/retry-after[:=\s]+(\d+)/i)?.[1];
  if(value===undefined)return undefined;
  const number=Number(value);if(Number.isFinite(number)&&number>=0)return number*1000;
  const date=Date.parse(String(value));return Number.isFinite(date)?Math.max(0,date-now):undefined;
}
