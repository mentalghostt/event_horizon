import type {ExchangeSpec,TopCoin} from '../types.js';
import {selectUsdtMarket} from '../domain/market-selector.js';
import {bestPrice} from '../domain/price.js';
import {mayReplaceQuote,normalizeBbo,quoteIsFresh} from '../domain/market-quote.js';
import {batches,feedProfile,feedErrorKind,recoveryDelay} from './feed-profile.js';
import {bounded,SubscriptionGate,waitFor} from './feed-lifecycle.js';
import {createPublicClient,loadPublicMarkets,type PublicClient,type PublicClientFactory,type PublicTicker} from './public-client.js';
import {ReadRequestPool} from './read-request-pool.js';
import {MarketState} from './market-state.js';
import {setImmediate as yieldTurn} from 'node:timers/promises';
import {withBboWorker} from './worker-bbo-client.js';
import {withPublicOperation} from './public-http-transport.js';

interface Subscription {coin:string;symbol:string}
interface Group {id:number;subscriptions:Subscription[];state:string;lastDataAt:number;restarts:number;error?:string;retryAt?:number;confirmed:Set<string>;lastSourceAt?:number;lastAcceptedAt?:number;accepted?:number;skipped?:number;lagSince?:number}
interface Role {exchange:ExchangeSpec;abort:AbortController;client?:PublicClient;subscriptions:Subscription[];groups:Group[];state:string;error?:string;retryAt?:number;attempts:number;task?:Promise<void>;extraTasks:Set<Promise<void>>}
export interface FeedControllerOptions {factory?:PublicClientFactory;initializationMs?:number;watchdogMs?:number;retryMs?:number;closeMs?:number;resnapshotMs?:number;renewalMs?:number;subscribeIntervalMs?:number;catalogRefreshMs?:number}
const message=(e:unknown)=>String(e instanceof Error?e.message:e).replace(/\s+/g,' ').slice(0,200);

/** Owns only PUBLIC clients. One failure/recovery domain per bounded WS group. */
export class PublicFeedController {
  readonly #roles=new Map<string,Role>();
  readonly #gates=new Map<string,SubscriptionGate>();
  readonly #pools=new Map<string,ReadRequestPool>();
  readonly #quarantinedKeys=new Set<string>();
  readonly #initPool=new ReadRequestPool(4,256);
  readonly #factory:PublicClientFactory;
  readonly #stop=new AbortController();
  #root:AbortSignal|undefined;
  constructor(readonly coins:readonly TopCoin[],readonly state:MarketState,readonly options:FeedControllerOptions={}){this.#factory=options.factory??createPublicClient;}
  client(key:string):PublicClient|undefined{return this.#roles.get(key)?.client;}
  pool(exchangeId:string):ReadRequestPool{let pool=this.#pools.get(exchangeId);if(!pool){pool=new ReadRequestPool(2,24,100,1);this.#pools.set(exchangeId,pool);}return pool;}
  backoff(exchangeId:string,error:unknown):void{
    if(!['rate-limit','provider-block'].includes(feedErrorKind(error)))return;
    const until=Date.now()+recoveryDelay(error,1);this.pool(exchangeId).deferUntil(until);
    let gate=this.#gates.get(exchangeId);if(!gate){gate=new SubscriptionGate();this.#gates.set(exchangeId,gate);}gate.deferUntil(until);
  }
  get activeSubscriptions():number{return [...this.#roles.values()].reduce((n,r)=>n+r.subscriptions.length,0);}
  async initialize(exchanges:readonly ExchangeSpec[]):Promise<void>{
    this.state.addExchanges(exchanges);
    await Promise.all(exchanges.map(async exchange=>{
      if(this.#roles.has(exchange.key))return;
      const role:Role={exchange,abort:new AbortController(),subscriptions:[],groups:[],state:'catalog',attempts:0,extraTasks:new Set()};this.#roles.set(exchange.key,role);
      await this.#initPool.run(()=>this.#initializeRole(role),{maxQueueAgeMs:300_000});
      if(this.#root)this.#launch(role);
    }));
  }
  start(signal:AbortSignal):void{if(this.#root)return;this.#root=AbortSignal.any([signal,this.#stop.signal]);for(const role of this.#roles.values())this.#launch(role);}
  #signal(role:Role):AbortSignal{return AbortSignal.any([this.#root??this.#stop.signal,role.abort.signal]);}
  #launch(role:Role):void{if(role.task)return;role.task=this.#runRole(role).catch(error=>{role.state='quarantined';role.error=message(error);});}
  async #closeClient(client:PublicClient):Promise<boolean>{try{await bounded(client.close(),this.options.closeMs??5000,'public client close');return true;}catch{return false;}}
  async #initializeRole(role:Role):Promise<void>{
    const signal=this.#signal(role);if(signal.aborted)return;
    if(this.#quarantinedKeys.has(role.exchange.key)){role.state='quarantined';role.error='An older public client did not close; restart required before replacement';return;}
    role.state='catalog';role.attempts++;
    let client:PublicClient|undefined;
    try{
      client=this.#factory(role.exchange,role.attempts-1);
      const catalogSignal=AbortSignal.any([signal,AbortSignal.timeout(this.options.initializationMs??30_000)]);
      const markets=await bounded(withPublicOperation(catalogSignal,()=>loadPublicMarkets(client!,role.exchange)),this.options.initializationMs??30_000,'loadMarkets',signal);
      if(signal.aborted)return;
      if(!Object.keys(markets).length)throw new Error('Empty public market catalog');
      const profile=feedProfile(role.exchange),capability=profile.method==='bidsAsks'?'watchBidsAsks':profile.method==='ticker'?'watchTicker':'watchOrderBook';
      if(client.has[capability]!==true)throw new Error(`NotSupported: ${capability}`);
      role.client=client;role.subscriptions=[];
      for(const coin of this.coins){
        const market=selectUsdtMarket(markets,coin.symbol,role.exchange.marketType);
        if(!market?.symbol){this.state.setStatus(coin.symbol,role.exchange.key,'unavailable','Нет подходящего USDT-рынка');continue;}
        role.subscriptions.push({coin:coin.symbol,symbol:market.symbol});
        this.state.update(coin.symbol,role.exchange.key,{marketSymbol:market.symbol,status:'connecting',sequence:undefined});
      }
      role.groups=batches(role.subscriptions,profile.groupSize).map((subscriptions,id)=>({id,subscriptions,state:'connecting',lastDataAt:0,restarts:0,confirmed:new Set()}));
      role.state='streaming';delete role.error;delete role.retryAt;
    }catch(error){
      this.backoff(role.exchange.id,error);
      role.state=feedErrorKind(error)==='unsupported'?'unsupported':'backoff';role.error=message(error);
      role.retryAt=Date.now()+(this.options.retryMs??recoveryDelay(error,role.attempts));
      for(const coin of this.coins)if(!signal.aborted)this.state.setStatus(coin.symbol,role.exchange.key,role.state==='unsupported'?'unsupported':'error',`catalog: ${role.error}`);
    }finally{
      if(client&&role.client!==client&&!(await this.#closeClient(client))){this.#quarantinedKeys.add(role.exchange.key);role.state='quarantined';role.error='Catalog client did not close; no replacement until restart';}
    }
  }
  async #runRole(role:Role):Promise<void>{
    const signal=this.#signal(role);
    while(!signal.aborted&&!role.client){
      if(role.state==='quarantined')return;
      await waitFor(Math.max(0,(role.retryAt??Date.now())-Date.now()),signal);
      if(!signal.aborted)await this.#initPool.run(()=>this.#initializeRole(role),{signal,maxQueueAgeMs:300_000});
    }
    if(signal.aborted)return;
    try{await Promise.all([...role.groups.map(group=>this.#runGroup(role,group,signal)),this.#resnapshot(role,signal),this.#refreshCatalog(role,signal)]);}
    finally{await Promise.allSettled([...role.extraTasks]);}
  }
  async #refreshCatalog(role:Role,signal:AbortSignal):Promise<void>{
    while(!signal.aborted){
      await waitFor(this.options.catalogRefreshMs??6*60*60_000,signal);if(signal.aborted)return;
      let fresh:PublicClient|undefined;
      try{
        fresh=this.#factory(role.exchange);
        const markets=await bounded(this.pool(role.exchange.id).run(()=>loadPublicMarkets(fresh!,role.exchange),{signal,priority:20,maxQueueAgeMs:3000,maxRunMs:27_000,label:`${role.exchange.key} catalog`}),30_000,'catalog refresh',signal);
        if(signal.aborted)return;
        if(!Object.keys(markets).length)throw new Error('Empty refreshed catalog');
        // Retain metadata of delisted positions for risk monitoring, but not for new signals.
        const retained=Object.fromEntries(Object.entries(role.client!.markets).map(([key,value])=>[key,{...value,active:false}]));
        role.client!.setMarkets({...retained,...markets});
        const additions:Subscription[]=[];
        for(const coin of this.coins){
          const market=selectUsdtMarket(markets,coin.symbol,role.exchange.marketType);
          if(!market?.symbol){this.state.setStatus(coin.symbol,role.exchange.key,'unavailable','Рынок удалён или неактивен в актуальном каталоге');continue;}
          if(!role.subscriptions.some(s=>s.symbol===market.symbol)){const sub={coin:coin.symbol,symbol:market.symbol};role.subscriptions.push(sub);additions.push(sub);this.state.update(coin.symbol,role.exchange.key,{marketSymbol:market.symbol,status:'connecting'});}
        }
        // New listings get their own bounded groups; a catalog refresh never interrupts old positions.
        for(const subscriptions of batches(additions,feedProfile(role.exchange).groupSize)){
          const group:Group={id:role.groups.length,subscriptions,state:'connecting',lastDataAt:0,restarts:0,confirmed:new Set()};role.groups.push(group);
          // Caught and governed by the role signal; role removal fences all late updates.
          const task=this.#runGroup(role,group,signal).catch(error=>{group.state='quarantined';group.error=message(error);}).finally(()=>role.extraTasks.delete(task));role.extraTasks.add(task);
        }
      }catch(error){this.backoff(role.exchange.id,error);role.error=`catalog refresh: ${message(error)}`;}
      finally{if(fresh&&!(await this.#closeClient(fresh))){
        this.#quarantinedKeys.add(role.exchange.key);
        role.error='Catalog refresh client close timeout; further refresh suspended until restart';
        return;
      }}
    }
  }
  async #runGroup(role:Role,group:Group,parent:AbortSignal):Promise<void>{
    const profile=feedProfile(role.exchange);
    let gate=this.#gates.get(role.exchange.id);if(!gate){gate=new SubscriptionGate();this.#gates.set(role.exchange.id,gate);}
    let failures=0;
    while(!parent.aborted){
      const abort=new AbortController(),signal=AbortSignal.any([parent,abort.signal]);
      let client:PublicClient|undefined;let error:unknown;let loops:Promise<void>[]=[];
      const started=Date.now();group.state='connecting';group.confirmed.clear();group.lastDataAt=0;
      const activeSubscriptions=group.subscriptions.filter(s=>role.client?.markets[s.symbol]?.active!==false);
      if(!activeSubscriptions.length){group.state='unlisted';await waitFor(60_000,parent);continue;}
      try{
        client=this.#factory(role.exchange,group.restarts);client.setMarkets(role.client!.markets);
        if(role.exchange.id==='binance'&&!this.options.factory)client=withBboWorker(client,role.exchange);
        for(const sub of group.subscriptions)this.state.update(sub.coin,role.exchange.key,{sequence:undefined});
        loops=batches(activeSubscriptions,profile.batchSize).map(async batch=>{
          await gate!.enter(this.options.subscribeIntervalMs??profile.subscribeIntervalMs,signal);
          let iterations=0;
          const firstDataTimer=setTimeout(()=>{
            if(signal.aborted)return;
            for(const sub of batch)if(!group.confirmed.has(sub.symbol)&&role.client?.markets[sub.symbol]?.active!==false&&!quoteIsFresh(this.state.get(sub.coin,role.exchange.key),Date.now(),5000))this.state.setStatus(sub.coin,role.exchange.key,'error','WS: пока нет первого bid/ask; публичные REST-проверки продолжаются');
          },this.options.watchdogMs??60_000);
          try{
          while(!signal.aborted){
            let ticks:Record<string,PublicTicker>;
            const deadline=86_400_000;
            if(profile.method==='bidsAsks'){
              const result=await bounded(client!.watchBidsAsks!(batch.map(s=>s.symbol)),deadline,'watchBidsAsks first-data',signal);
              ticks=typeof result.symbol==='string'?{[result.symbol]:result as PublicTicker}:result as Record<string,PublicTicker>;
            }else if(profile.method==='ticker'){
              ticks={[batch[0]!.symbol]:await bounded(client!.watchTicker(batch[0]!.symbol),deadline,'watchTicker first-data',signal)};
            }else{
              const book=await bounded(client!.watchOrderBook(batch[0]!.symbol,profile.wsDepth),deadline,'watchOrderBook first-data',signal);
              ticks={[batch[0]!.symbol]:{bid:bestPrice(book.bids),ask:bestPrice(book.asks),timestamp:book.timestamp,info:{sequence:book.nonce}}};
            }
            if(signal.aborted)return;
            let valid=0;
            for(const sub of batch){
              const ticker=ticks[sub.symbol];if(!ticker)continue;
              if(role.client?.markets[sub.symbol]?.active===false){this.state.setStatus(sub.coin,role.exchange.key,'unavailable','Рынок неактивен');continue;}
              try{
                const next=normalizeBbo(ticker,ticker.receivedAt??Date.now(),'ws-bbo');
                valid++;
                group.lastSourceAt=next.updatedAt!;
                if(Date.now()-next.updatedAt!>15_000)group.lagSince??=Date.now();else delete group.lagSince;
                group.lastDataAt=Date.now();group.confirmed.add(sub.symbol);group.state='streaming';delete group.retryAt;
                if(mayReplaceQuote(this.state.get(sub.coin,role.exchange.key),next)){this.state.update(sub.coin,role.exchange.key,{...next,marketSymbol:sub.symbol});group.lastAcceptedAt=Date.now();group.accepted=(group.accepted??0)+1;}else group.skipped=(group.skipped??0)+1;
              }catch(invalid){this.state.setStatus(sub.coin,role.exchange.key,'error',message(invalid));}
            }
            // No timer on every valid update: fast multi-symbol feeds otherwise build a stale
            // backlog (especially Windows timers). Bound malformed adapters and yield in bursts.
            if(!valid)await waitFor(20,signal);else if(++iterations%256===0)await yieldTurn();
          }
          }finally{clearTimeout(firstDataTimer);}
        });
        const watch=async()=>{
          const silence=this.options.watchdogMs??90_000;
          // Include serialized startup of every group's subscriptions, not just this socket.
          const venueSubscriptions=[...this.#roles.values()].filter(r=>r.exchange.id===role.exchange.id).reduce((n,r)=>n+r.subscriptions.length,0);
          const startup=silence+venueSubscriptions*(this.options.subscribeIntervalMs??profile.subscribeIntervalMs);
          while(!signal.aborted){
            await waitFor(Math.min(silence/3,5000),signal);if(signal.aborted)return;
            if(Date.now()-started>(this.options.renewalMs??23*60*60_000))throw new Error('Scheduled WS session renewal');
            if(group.lagSince&&Date.now()-group.lagSince>30_000)throw new Error('Source backlog: BBO arriving more than 15 seconds late');
            if(group.lastDataAt?Date.now()-group.lastDataAt>silence:Date.now()-started>startup)throw new Error('No valid BBO from subscription group');
          }
        };
        await Promise.race([Promise.all(loops),watch()]);
      }catch(cause){error=cause;}finally{
        abort.abort();await Promise.allSettled(loops);
        if(client&&!(await this.#closeClient(client))){this.#quarantinedKeys.add(role.exchange.key);group.state='quarantined';group.error='WS close timeout; replacement blocked to prevent orphan sockets';return;}
      }
      if(parent.aborted){group.state='stopped';return;}
      failures=group.lastDataAt&&Date.now()-started>60_000?0:failures+1;group.restarts++;
      group.error=message(error??'WS subscription ended');group.state='backoff';
      this.backoff(role.exchange.id,error);
      const delay=this.options.retryMs??recoveryDelay(error,failures);group.retryAt=Date.now()+delay;
      for(const sub of group.subscriptions)this.state.setStatus(sub.coin,role.exchange.key,role.client?.markets[sub.symbol]?.active===false?'unavailable':'error',role.client?.markets[sub.symbol]?.active===false?'Рынок неактивен':group.error);
      await waitFor(delay,parent);
    }
  }
  async #resnapshot(role:Role,signal:AbortSignal):Promise<void>{
    while(!signal.aborted){
      await waitFor(this.options.resnapshotMs??30_000,signal);if(signal.aborted)return;
      const stale=role.subscriptions.filter(s=>role.client?.markets[s.symbol]?.active!==false&&!quoteIsFresh(this.state.get(s.coin,role.exchange.key),Date.now(),5000));
      if(!stale.length||role.client?.has.fetchTickers!==true)continue;
      try{
        // One budgeted batch, never N REST requests for N quiet symbols. Does not reset WS watchdog.
        const result=await bounded(this.pool(role.exchange.id).run(async()=>{
          const requestedAt=Date.now();const tickers=await role.client!.fetchTickers(stale.map(s=>s.symbol));return {tickers,requestedAt,receivedAt:Date.now()};
        },{signal,priority:20,maxQueueAgeMs:1000,maxRunMs:13_000,label:`${role.exchange.key} BBO resnapshot`}),15_000,'REST BBO resnapshot',signal);
        if(signal.aborted)return;
        for(const sub of stale){try{
          const ticker=result.tickers[sub.symbol];if(!ticker)continue;
          const next=normalizeBbo(ticker,result.receivedAt,'rest-bbo',result.requestedAt);
          if(mayReplaceQuote(this.state.get(sub.coin,role.exchange.key),next))this.state.update(sub.coin,role.exchange.key,next);
        }catch{/* Missing/old REST BBO is not a substitute for a valid market quote. */}}
      }catch(error){this.backoff(role.exchange.id,error);}
    }
  }
  health(staleAfterMs=5000,now=Date.now()){
    const roles=[...this.#roles.values()].map(role=>{
      const summary=this.state.summary(staleAfterMs,now,new Set([role.exchange.key]));
      return {exchangeKey:role.exchange.key,channel:feedProfile(role.exchange).channel,qualified:feedProfile(role.exchange).qualified,state:role.state,error:role.error,retryAt:role.retryAt,catalogAttempts:role.attempts,desired:this.coins.length,subscribed:role.subscriptions.filter(s=>role.client?.markets[s.symbol]?.active!==false).length,canaries:['BTC','ETH'].filter(symbol=>this.coins.some(c=>c.symbol===symbol)).map(symbol=>({symbol,fresh:quoteIsFresh(this.state.get(symbol,role.exchange.key),now,staleAfterMs),source:this.state.get(symbol,role.exchange.key).sourceKind,sourceTimeKind:this.state.get(symbol,role.exchange.key).sourceTimeKind,ageMs:now-(this.state.get(symbol,role.exchange.key).updatedAt??0),receiptAgeMs:now-(this.state.get(symbol,role.exchange.key).receivedAt??0),sequence:this.state.get(symbol,role.exchange.key).sequence})),summary,groups:role.groups.map(g=>({id:g.id,state:g.state,symbols:g.subscriptions.length,confirmed:g.confirmed.size,lastDataAt:g.lastDataAt,restarts:g.restarts,lastSourceAt:g.lastSourceAt,lastAcceptedAt:g.lastAcceptedAt,accepted:g.accepted,skipped:g.skipped,error:g.error,retryAt:g.retryAt})),publicQueue:this.pool(role.exchange.id).pending};
    });
    return {at:now,scope:'all-configured-roles',ready:roles.length>0&&roles.every(r=>r.qualified&&r.state==='streaming'&&r.groups.length>0&&r.groups.every(g=>g.state==='streaming'&&g.confirmed===g.symbols)&&r.summary.live===r.subscribed),summary:this.state.summary(staleAfterMs,now),roles,publicPools:Object.fromEntries([...this.#pools].map(([key,pool])=>[key,pool.health(now)]))};
  }
  async reconfigure(exchanges:readonly ExchangeSpec[]):Promise<void>{
    const wanted=new Set(exchanges.map(e=>e.key));
    const removed=[...this.#roles.values()].filter(r=>!wanted.has(r.exchange.key));
    for(const role of removed)role.abort.abort();
    await Promise.all(removed.map(async role=>{await role.task;if(role.client&&!(await this.#closeClient(role.client)))this.#quarantinedKeys.add(role.exchange.key);this.#roles.delete(role.exchange.key);}));
    this.state.removeExchanges(new Set(removed.map(r=>r.exchange.key)));
    await this.initialize(exchanges);
  }
  async close():Promise<void>{
    this.#stop.abort();for(const role of this.#roles.values())role.abort.abort();
    await Promise.allSettled([...this.#roles.values()].map(async role=>{await role.task;if(role.client)await this.#closeClient(role.client);}));
    for(const pool of this.#pools.values())pool.close();this.#initPool.close();this.#roles.clear();
  }
}
