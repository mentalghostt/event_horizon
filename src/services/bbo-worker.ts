import {parentPort,workerData} from 'node:worker_threads';
import {createPublicClient,type PublicTicker} from './public-client.js';
import {bounded} from './feed-lifecycle.js';
import type {ExchangeSpec,MarketLike} from '../types.js';

// Only stateless BBO observations are coalesced. Never run order execution or coalesce L2 deltas here.
const {exchange,markets}=workerData as {exchange:ExchangeSpec;markets:Record<string,MarketLike>};
const client=createPublicClient(exchange);client.setMarkets(markets);
const pending=new Map<string,PublicTicker>();const subscribed=new Set<string>();
let stopping=false,awaitingAck=false;
const flush=setInterval(()=>{
  if(!pending.size||stopping||awaitingAck)return;
  awaitingAck=true;parentPort!.postMessage({kind:'quotes',quotes:Object.fromEntries(pending)});pending.clear();
},100);
async function subscribe(symbols:string[]):Promise<void>{
  const key=symbols.join('|');if(subscribed.has(key))return;subscribed.add(key);
  try{while(!stopping){
    const raw=await client.watchBidsAsks!(symbols);
    const ticks=typeof raw.symbol==='string'?{[raw.symbol]:raw as PublicTicker}:raw as Record<string,PublicTicker>;
    const receivedAt=Date.now();
    for(const symbol of symbols){const tick=ticks[symbol];if(!tick)continue;pending.set(symbol,{symbol,bid:tick.bid,ask:tick.ask,timestamp:tick.timestamp,receivedAt,info:{u:tick.info?.u,seqId:tick.info?.seqId,sequence:tick.info?.sequence}});}
  }}catch(error){if(!stopping){stopping=true;parentPort!.postMessage({kind:'error',error:String(error instanceof Error?`${error.name}: ${error.message}`:error)});}}
}
async function stop():Promise<void>{stopping=true;clearInterval(flush);await bounded(client.close(),4000,'worker transport close').catch(()=>undefined);parentPort!.close();}
parentPort!.on('message',(message:{kind:string;symbols?:string[]})=>{
  if(message.kind==='subscribe'&&message.symbols&&message.symbols.length<=20&&!stopping)void subscribe(message.symbols);
  if(message.kind==='ack')awaitingAck=false;
  if(message.kind==='stop')void stop();
});
