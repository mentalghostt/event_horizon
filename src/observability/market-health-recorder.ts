import {appendFile,mkdir,rename,stat,unlink} from 'node:fs/promises';
import {dirname} from 'node:path';
import {monitorEventLoopDelay} from 'node:perf_hooks';
import type {CcxtMarketDataService} from '../services/ccxt-market-data.js';
import type {StructuredLogger} from './logger.js';
/** Bounded, asynchronous operational evidence; not a per-tick trading journal. */
export class MarketHealthRecorder {
  readonly #lag=monitorEventLoopDelay({resolution:20});
  readonly #timer:NodeJS.Timeout;
  #work:Promise<void>|undefined;
  constructor(readonly service:CcxtMarketDataService,readonly path:string,readonly logger:StructuredLogger){
    this.#lag.enable();this.#timer=setInterval(()=>{if(!this.#work)this.#work=this.#record().catch(e=>logger.warn('market-health-record-failed',{error:String(e)})).finally(()=>{this.#work=undefined;});},30_000);this.#timer.unref();
  }
  async #record():Promise<void>{
    const health=this.service.health();
    const memory=process.memoryUsage();
    const value={at:health.at,ready:health.ready,summary:health.summary,rss:memory.rss,mainHeapUsed:memory.heapUsed,mainHeapTotal:memory.heapTotal,mainExternal:memory.external,cpu:process.cpuUsage(),eventLoopP95Ms:this.#lag.percentile(95)/1e6,eventLoopMaxMs:this.#lag.max/1e6,roles:health.roles.map(r=>({exchangeKey:r.exchangeKey,state:r.state,subscribed:r.subscribed,summary:r.summary,canaries:r.canaries,catalogAttempts:r.catalogAttempts,groups:r.groups.length,restarts:r.groups.reduce((n,g)=>n+g.restarts,0),groupErrors:r.groups.filter(g=>g.state!=='streaming').map(g=>({id:g.id,state:g.state,error:g.error})),publicQueue:r.publicQueue})),executableReads:health.executableReads};
    this.#lag.reset();await mkdir(dirname(this.path),{recursive:true});
    const size=await stat(this.path).then(s=>s.size).catch(()=>0);
    if(size>20_000_000){
      await unlink(`${this.path}.3`).catch(()=>undefined);
      for(let i=2;i>=0;i--){const from=i?`${this.path}.${i}`:this.path;await rename(from,`${this.path}.${i+1}`).catch(e=>{if(e.code!=='ENOENT')throw e;});}
    }
    await appendFile(this.path,JSON.stringify({...value,publicPools:health.publicPools})+'\n','utf8');
  }
  async close():Promise<void>{clearInterval(this.#timer);this.#lag.disable();await this.#work;}
}
