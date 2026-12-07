import {withPublicOperation} from './public-http-transport.js';
interface PendingRead {priority:number;label:string;queuedAt:number;start:()=>void;cancel:(error:Error)=>void}
interface ActiveRead {priority:number;label:string;startedAt:number}
export interface ReadRequestOptions {signal?:AbortSignal;priority?:number;maxQueueAgeMs?:number;maxRunMs?:number;label?:string}
/** Shared public budget. A timeout must NOT free an unsettled network slot. */
export class ReadRequestPool {
  #running=0;
  #queue:PendingRead[]=[];
  #lastStartedAt=0;
  #timer:NodeJS.Timeout|undefined;
  #closed=false;
  #blockedUntil=0;
  #activeReads=new Set<ActiveRead>();
  constructor(readonly concurrency=2,readonly maxQueued=16,readonly minimumStartIntervalMs=0,readonly maxBackground=concurrency){}
  run<T>(operation:()=>Promise<T>,options:ReadRequestOptions={}):Promise<T>{
    if(this.#closed||options.signal?.aborted)return Promise.reject(new Error('Публичный запрос отменён.'));
    if(this.#queue.length>=this.maxQueued)return Promise.reject(new Error('Очередь публичных запросов заполнена; повторить после backoff.'));
    return new Promise<T>((resolve,reject)=>{
      let queued=true;
      const cleanup=()=>{clearTimeout(expiry);options.signal?.removeEventListener('abort',abort);};
      const item:PendingRead={priority:options.priority??5,label:(options.label??'public read').slice(0,140),queuedAt:Date.now(),start:()=>{
        queued=false;cleanup();this.#running++;this.#lastStartedAt=Date.now();
        const active={priority:item.priority,label:item.label,startedAt:Date.now()};this.#activeReads.add(active);
        const deadline=new AbortController();
        const timer=options.maxRunMs===undefined?undefined:setTimeout(()=>deadline.abort(),options.maxRunMs);
        const signal=options.signal?AbortSignal.any([options.signal,deadline.signal]):deadline.signal;
        // Do not release the slot until cancellation has actually settled the transport.
        Promise.resolve().then(()=>withPublicOperation(signal,operation)).then(resolve,reject).finally(()=>{
          clearTimeout(timer);this.#activeReads.delete(active);this.#running--;this.#drain();
        });
      },cancel:(error)=>{
        if(!queued)return;queued=false;cleanup();this.#queue=this.#queue.filter(job=>job!==item);reject(error);this.#drain();
      }};
      const abort=()=>item.cancel(new Error('Публичный запрос отменён до отправки.'));
      const expiry=setTimeout(()=>item.cancel(new Error('Публичный запрос устарел в очереди до отправки.')),options.maxQueueAgeMs??5000);
      options.signal?.addEventListener('abort',abort,{once:true});
      this.#queue.push(item);this.#queue.sort((a,b)=>a.priority-b.priority);this.#drain();
    });
  }
  #drain():void{
    if(this.#timer){clearTimeout(this.#timer);this.#timer=undefined;}
    if(this.#closed||!this.#queue.length||this.#running>=this.concurrency)return;
    const delay=Math.max(0,this.#lastStartedAt+this.minimumStartIntervalMs-Date.now(),this.#blockedUntil-Date.now());
    if(delay>0){this.#timer=setTimeout(()=>{this.#timer=undefined;this.#drain();},delay);return;}
    const backgrounds=[...this.#activeReads].filter(read=>read.priority>=20).length;
    const index=this.#queue.findIndex(read=>read.priority<20||backgrounds<this.maxBackground);
    if(index<0)return;
    this.#queue.splice(index,1)[0]!.start();
    if(this.#queue.length&&this.#running<this.concurrency)this.#drain();
  }
  close():void{this.#closed=true;if(this.#timer)clearTimeout(this.#timer);for(const item of [...this.#queue])item.cancel(new Error('Очередь публичных запросов остановлена.'));}
  deferUntil(time:number):void{this.#blockedUntil=Math.max(time,this.#blockedUntil);this.#drain();}
  get pending():number{return this.#running+this.#queue.length;}
  get active():number{return this.#running;}
  get queued():number{return this.#queue.length;}
  health(now=Date.now()){
    return {active:this.active,queued:this.queued,blockedUntil:this.#blockedUntil,
      running:[...this.#activeReads].map(read=>({label:read.label,priority:read.priority,ageMs:now-read.startedAt})),
      waiting:this.#queue.map(read=>({label:read.label,priority:read.priority,ageMs:now-read.queuedAt}))};
  }
}
