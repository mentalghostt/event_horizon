export function waitFor(ms:number,signal:AbortSignal):Promise<void>{
  return new Promise(resolve=>{
    if(signal.aborted){resolve();return;}
    const done=()=>{clearTimeout(timer);signal.removeEventListener('abort',done);resolve();};
    const timer=setTimeout(done,ms);signal.addEventListener('abort',done,{once:true});
  });
}
/** Cancels the waiter, not the transport. Its owner must close/quarantine that transport. */
export class FeedDeadlineError extends Error {
  constructor(readonly label:string,readonly timeoutMs:number){super(`${label}: timeout ${timeoutMs}ms`);this.name='FeedDeadlineError';}
}
export async function bounded<T>(operation:Promise<T>,ms:number,label:string,signal?:AbortSignal):Promise<T>{
  let timer:NodeJS.Timeout|undefined;let onAbort:(()=>void)|undefined;
  try{return await Promise.race([operation,new Promise<never>((_,reject)=>{
    onAbort=()=>reject(new Error('Public feed stopped'));
    if(signal?.aborted){onAbort();return;}
    signal?.addEventListener('abort',onAbort,{once:true});
    timer=setTimeout(()=>reject(new FeedDeadlineError(label,ms)),ms);
  })]);}finally{if(timer)clearTimeout(timer);if(onAbort)signal?.removeEventListener('abort',onAbort);}
}
/** Serialize subscription starts, not the updates of already-running subscriptions. */
export class SubscriptionGate {
  #next=0;
  deferUntil(time:number):void{this.#next=Math.max(this.#next,time);}
  async enter(intervalMs:number,signal:AbortSignal):Promise<void>{
    const at=Math.max(Date.now(),this.#next);this.#next=at+intervalMs;
    await waitFor(at-Date.now(),signal);
  }
}
