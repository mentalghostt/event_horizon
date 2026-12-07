import {Decimal} from 'decimal.js';
import type {MarketQuote} from '../types.js';
import type {PublicTicker} from '../services/public-client.js';

/** Never invent a last/mark-based BBO or refresh an old source timestamp with receipt time. */
export function normalizeBbo(ticker:PublicTicker,receivedAt:number,sourceKind:'ws-bbo'|'rest-bbo',requestedAt=receivedAt):Partial<MarketQuote> {
  if(ticker.bid===undefined||ticker.ask===undefined||ticker.bid===null||ticker.ask===null)throw new Error('Invalid BBO: missing bid/ask');
  const bid=new Decimal(String(ticker.bid)),ask=new Decimal(String(ticker.ask));
  if(!bid.isFinite()||!ask.isFinite()||bid.lte(0)||ask.lte(0)||bid.gte(ask))throw new Error('Invalid BBO: nonpositive/crossed bid/ask');
  const time=ticker.timestamp;
  const sourceAt=time===undefined||time===null?undefined:Number(time);
  if(sourceAt!==undefined&&(!Number.isFinite(sourceAt)||sourceAt<=0||sourceAt>receivedAt+1000))throw new Error('Invalid BBO source time');
  if(sourceKind==='rest-bbo'&&receivedAt-requestedAt>5000)throw new Error('Invalid BBO: slow REST source time');
  const info=ticker.info??{};
  const sequence=info.u??info.seqId??info.sequence;
  return {bid:bid.toString(),ask:ask.toString(),updatedAt:Math.min(receivedAt,sourceAt??requestedAt),receivedAt,sourceAt,sourceTimeKind:sourceAt===undefined?'receipt-only':'exchange',sourceKind,sequence:sequence===undefined?undefined:String(sequence),status:'live',message:undefined};
}

export function quoteIsFresh(quote:Pick<MarketQuote,'status'|'updatedAt'>,now:number,maximumAgeMs:number):boolean {
  return quote.status==='live'&&quote.updatedAt!==undefined&&now>=quote.updatedAt&&now-quote.updatedAt<=maximumAgeMs;
}

export function mayReplaceQuote(previous:MarketQuote,next:Partial<MarketQuote>):boolean {
  if(next.updatedAt===undefined)return false;
  if(previous.updatedAt!==undefined&&next.updatedAt<previous.updatedAt)return false;
  // Same sequence/source with a new local receipt timestamp is not a new observation.
  if(next.sourceKind===previous.sourceKind&&next.sequence!==undefined&&next.sequence===previous.sequence)return false;
  return true;
}
