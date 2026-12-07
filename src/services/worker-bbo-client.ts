import {Worker,type WorkerOptions} from 'node:worker_threads';
import type {ExchangeSpec} from '../types.js';
import type {PublicClient,PublicTicker} from './public-client.js';
import {bounded} from './feed-lifecycle.js';

/** Production uses compiled JS; the existing tsx dev command needs its own worker loader. */
export function createBboWorker(options:WorkerOptions):Worker {
  if(!import.meta.url.endsWith('.ts'))return new Worker(new URL('./bbo-worker.js',import.meta.url),options);
  const entry=new URL('./bbo-worker.ts',import.meta.url).href;
  const bootstrap=`import {tsImport} from ${JSON.stringify(import.meta.resolve('tsx/esm/api'))}; await tsImport(${JSON.stringify(entry)}, ${JSON.stringify(import.meta.url)});`;
  return new Worker(new URL(`data:text/javascript,${encodeURIComponent(bootstrap)}`),options);
}

/** Dedicated CPU isolation for high-volume Binance BBO. Bounded latest-value mailbox, not a tick queue. */
export function withBboWorker(client:PublicClient,exchange:ExchangeSpec,workerFactory:(options:WorkerOptions)=>Worker=createBboWorker):PublicClient {
  const latest=new Map<string,PublicTicker>();
  const batches=new Map<string,string[]>();
  const allowed=new Set<string>();
  const waiters=new Map<string,{resolve:(ticks:Record<string,PublicTicker>)=>void;reject:(error:Error)=>void}>();
  let worker:Worker|undefined,closed=false,failure:Error|undefined;
  const fail=(error:Error)=>{failure=error;for(const w of waiters.values())w.reject(error);waiters.clear();};
  const flush=()=>{for(const [key,waiter]of waiters){
    const ticks:Record<string,PublicTicker>={};for(const symbol of batches.get(key)??[]){const tick=latest.get(symbol);if(tick){ticks[symbol]=tick;latest.delete(symbol);}}
    if(Object.keys(ticks).length){waiters.delete(key);waiter.resolve(ticks);}
  }};
  client.watchBidsAsks=(symbols:string[])=>{
    if(closed||failure)return Promise.reject(failure??new Error('BBO worker closed'));
    if(!worker){
      worker=workerFactory({workerData:{exchange,markets:client.markets},resourceLimits:{maxOldGenerationSizeMb:256}});
      worker.on('message',(message:{kind:string;quotes?:Record<string,PublicTicker>;error?:string})=>{
        if(closed)return;
        if(message.kind==='error'){fail(new Error(message.error??'BBO worker failed'));return;}
        for(const [symbol,tick]of Object.entries(message.quotes??{})){if(allowed.has(symbol))latest.set(symbol,tick);}
        flush();
        if(message.kind==='quotes')worker?.postMessage({kind:'ack'});
      });
      worker.on('error',fail);worker.on('exit',code=>{if(!closed)fail(new Error(`BBO worker exited ${code}`));});
    }
    const key=symbols.join('|');
    if(!batches.has(key)){batches.set(key,[...symbols]);for(const symbol of symbols)allowed.add(symbol);worker.postMessage({kind:'subscribe',symbols});}
    return new Promise((resolve,reject)=>{if(waiters.has(key)){reject(new Error('Duplicate BBO batch consumer'));return;}waiters.set(key,{resolve,reject});flush();});
  };
  const close=client.close.bind(client);
  client.close=async()=>{
    if(closed)return;closed=true;fail(new Error('BBO worker stopped'));latest.clear();
    if(worker&&worker.threadId!==-1){const exited=new Promise<void>(resolve=>worker!.once('exit',()=>resolve()));worker.postMessage({kind:'stop'});
      try{await bounded(exited,4500,'BBO worker shutdown');}catch{await worker.terminate();}}
    await close();
  };
  return client;
}
