import type {ExchangeSpec} from '../types.js';
import type {MarketState} from '../services/market-state.js';
export interface MarketCoverageRow {
  route:string; checkedAt:number; coinChecks:number; validChecks:number;
  above030:number; above055:number; above100:number; above300:number; gapMs:number;
}
export interface ObservedMarketPair {coin:string;spotKey:string;futuresKey:string;spotSymbol:string;futuresSymbol:string;delta:number}
/** Independent of entries/blacklist/slots/strategy thresholds. BBO counts are not executable opportunities. */
export function collectMarketCoverage(state:MarketState,exchanges:readonly ExchangeSpec[],now:number,gapMs:number,staleMs=5000):{rows:MarketCoverageRow[];pairs:ObservedMarketPair[]} {
  const rows:MarketCoverageRow[]=[]; const pairs:ObservedMarketPair[]=[];
  for(const spot of exchanges.filter(e=>e.marketType==='spot')) for(const future of exchanges.filter(e=>e.marketType==='swap')) {
    const row:MarketCoverageRow={route:`${spot.key}->${future.key}`,checkedAt:now,coinChecks:state.coins.length,validChecks:0,above030:0,above055:0,above100:0,above300:0,gapMs};
    for(const coin of state.coins) {
      const s=state.get(coin.symbol,spot.key),f=state.get(coin.symbol,future.key);
      const fresh=(q:typeof s)=>q.status==='live'&&q.updatedAt!==undefined&&now-q.updatedAt>=0&&now-q.updatedAt<=staleMs;
      if(!fresh(s)||!fresh(f)||Math.abs(s.updatedAt!-f.updatedAt!)>2000||!s.marketSymbol||!f.marketSymbol)continue;
      const ask=Number(s.ask),bid=Number(f.bid);
      if(!Number.isFinite(ask)||!Number.isFinite(bid)||ask<=0||bid<=0)continue;
      row.validChecks++;
      // Approximate analytical bins only; execution uses Decimal and REST VWAP.
      const delta=(bid/ask-1)*100;
      if(delta>=0.3)row.above030++;if(delta>=0.55)row.above055++;if(delta>=1)row.above100++;if(delta>=3)row.above300++;
      pairs.push({coin:coin.symbol,spotKey:spot.key,futuresKey:future.key,spotSymbol:s.marketSymbol,futuresSymbol:f.marketSymbol,delta});
    }
    rows.push(row);
  }
  return {rows,pairs};
}

export interface PassiveEpisode {id:string;coin:string;route:string;startedAt:number;lastSeenAt:number;peakDelta:number;samples:number;endedAt:number|null;endReason:string|null}
/** A fixed 0.55% BBO excursion, NOT an approved/tradable position or an independent statistical trial. */
export class PassiveEpisodeTracker {
  readonly #active=new Map<string,PassiveEpisode>();
  constructor(readonly runId:string){}
  observe(pairs:readonly ObservedMarketPair[],now:number):PassiveEpisode[] {
    const eligible=new Map(pairs.filter(p=>p.delta>=0.55).map(p=>[`${p.coin}:${p.spotKey}->${p.futuresKey}`,p]));
    const changes:PassiveEpisode[]=[];
    for(const [key,previous] of this.#active) {
      if(!eligible.has(key)||now-previous.lastSeenAt>10_000) {
        changes.push({...previous,endedAt:previous.lastSeenAt,endReason:eligible.has(key)?'observation-gap':'below-threshold-or-no-fresh-feed'});
        this.#active.delete(key);
      }
    }
    for(const [key,pair] of eligible) {
      const previous=this.#active.get(key);
      const current:PassiveEpisode=previous
        ? {...previous,lastSeenAt:now,peakDelta:Math.max(previous.peakDelta,pair.delta),samples:previous.samples+1}
        : {id:`${this.runId}:${now}:${key}`,coin:pair.coin,route:`${pair.spotKey}->${pair.futuresKey}`,startedAt:now,lastSeenAt:now,peakDelta:pair.delta,samples:1,endedAt:null,endReason:null};
      this.#active.set(key,current);changes.push(current);
    }
    return changes;
  }
}
