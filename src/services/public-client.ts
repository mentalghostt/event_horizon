import {pro} from 'ccxt';
import type {ExchangeSpec,MarketLike} from '../types.js';
import {feedProfile} from './feed-profile.js';
import {installPublicHttpLifetime} from './public-http-transport.js';

export interface PublicTicker {symbol?:string;bid?:unknown;ask?:unknown;timestamp?:unknown;receivedAt?:number;quoteVolume?:unknown;info?:Record<string,unknown>}
export interface PublicBook {bids?:unknown;asks?:unknown;timestamp?:number;nonce?:unknown}
export interface PublicClient {
  id:string;
  has:Record<string,unknown>;
  markets:Readonly<Record<string,MarketLike>>;
  number:unknown;
  newUpdates?:boolean;
  options:Record<string,unknown>;
  loadMarkets(reload?:boolean):Promise<Readonly<Record<string,MarketLike>>>;
  setMarkets(markets:Readonly<Record<string,MarketLike>>|readonly MarketLike[]):unknown;
  fetchMarkets():Promise<MarketLike[]>;
  fetchSpotMarkets?():Promise<MarketLike[]>;
  fetchSwapMarkets?():Promise<MarketLike[]>;
  publicMixGetV2MixMarketContracts?(params:Record<string,unknown>):Promise<{data:unknown[]}>;
  publicSpotGetV2SpotPublicSymbols?():Promise<{data:unknown[]}>;
  publicMarginGetV2MarginCurrencies?():Promise<{data:unknown[]}>;
  publicGetMarketCandles?(params:Record<string,unknown>):Promise<unknown>;
  fetchTickers(symbols?:string[]):Promise<Record<string,PublicTicker>>;
  fetchOrderBook(symbol:string,limit?:number):Promise<PublicBook>;
  fetchFundingRate(symbol:string):Promise<{fundingRate?:unknown;timestamp?:unknown}>;
  fetchFundingRateHistory?(symbol:string,since:number,limit:number):Promise<Array<{fundingRate?:unknown;timestamp?:unknown}>>;
  amountToPrecision(symbol:string,amount:string|number):string;
  watchTicker(symbol:string):Promise<PublicTicker>;
  watchBidsAsks?(symbols:string[]):Promise<Record<string,PublicTicker>|PublicTicker>;
  watchOrderBook(symbol:string,limit?:number):Promise<PublicBook>;
  close():Promise<void>;
}

export type PublicClientFactory=(exchange:ExchangeSpec,endpoint?:number)=>PublicClient;
export const HTX_PUBLIC_HOSTS=['api-aws.huobi.pro','api.huobi.pro'] as const;

export const createPublicClient:PublicClientFactory=(exchange,endpoint=0)=>{
  const ctor=(pro as unknown as Record<string,new(options:Record<string,unknown>)=>PublicClient>)[exchange.id];
  if(!ctor)throw new Error(`NotSupported: CCXT Pro ${exchange.id}`);
  const profile=feedProfile(exchange);
  const htxSpot=exchange.id==='htx'&&exchange.marketType==='spot';
  const host=HTX_PUBLIC_HOSTS[endpoint%HTX_PUBLIC_HOSTS.length]!;
  // OKX retired public-internet WebSocket port 8443 on 2026-10-31; WSS defaults to 443.
  const client=new ctor({enableRateLimit:true,timeout:10_000,options:{...profile.options,...(htxSpot?{api:endpoint%2===0?'api-aws':'api'}:{})},...(htxSpot?{hostname:host,urls:{hostnames:{spot:host}}}:{}),...(exchange.id==='okx'?{urls:{api:{ws:'wss://ws.okx.com/ws/v5'}}}:{})});
  client.number=String;
  // This instance is exclusively public market data. Currency metadata is not a prerequisite for
  // BBO; trading clients and mandatory identity/fee/contract/withdrawal checks are not altered.
  client.has.fetchCurrencies=false;
  installPublicHttpLifetime(client);
  return client;
};

export async function loadPublicMarkets(client:PublicClient,exchange:ExchangeSpec):Promise<Readonly<Record<string,MarketLike>>> {
  let markets:readonly MarketLike[];
  if(exchange.id==='mexc'&&client.fetchSpotMarkets&&client.fetchSwapMarkets){
    markets=await (exchange.marketType==='spot'?client.fetchSpotMarkets():client.fetchSwapMarkets());
  }else if(exchange.id==='bitget'&&client.publicMixGetV2MixMarketContracts&&client.publicMarginGetV2MarginCurrencies){
    // Keep CCXT's entire market/precision/contract parser. Its Classic loader has no
    // subTypes option: suppress only OUT-OF-SCOPE products and optional margin metadata
    // on this exclusively-public instance, then restore methods even on rejection.
    const contracts=client.publicMixGetV2MixMarketContracts,margin=client.publicMarginGetV2MarginCurrencies;
    client.publicMixGetV2MixMarketContracts=params=>params.productType==='USDT-FUTURES'?contracts.call(client,params):Promise.resolve({data:[]});
    client.publicMarginGetV2MarginCurrencies=()=>Promise.resolve({data:[]});
    try{return await client.loadMarkets();}finally{client.publicMixGetV2MixMarketContracts=contracts;client.publicMarginGetV2MarginCurrencies=margin;}
  }else{
    return client.loadMarkets();
  }
  if(!markets.length)throw new Error('Empty public market catalog');
  client.setMarkets(markets);return client.markets;
}
