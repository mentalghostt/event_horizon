import {Decimal} from 'decimal.js';
export const OKX_VOLUME_BAR_MS=5*60_000;
/** OKX swap tickers expose base units, not USDT turnover. Sum actual volCcyQuote,
 * never base volume * last price. The 287 completed 5m bars wholly inside the rolling
 * 24h window are a conservative lower bound (23h55m); incomplete edge bars are excluded.
 * Contract: https://www.okx.com/docs-v5/en/#order-book-trading-market-data-get-candlesticks
 */
export function okxQuoteVolumeLowerBound(response:unknown,now=Date.now()):string{
  const raw=response as {code?:unknown;data?:unknown};
  if(!raw||String(raw.code)!=='0'||!Array.isArray(raw.data))throw new Error('OKX: некорректный ответ quote-volume candles.');
  const end=Math.floor(now/OKX_VOLUME_BAR_MS)*OKX_VOLUME_BAR_MS,start=end-287*OKX_VOLUME_BAR_MS;
  const bars=new Map<number,Decimal>();
  for(const row of raw.data){
    if(!Array.isArray(row))throw new Error('OKX: некорректная свеча оборота.');
    const at=Number(row[0]);
    if(!Number.isSafeInteger(at)||at%OKX_VOLUME_BAR_MS!==0)throw new Error('OKX: некорректное время свечи оборота.');
    if(at<start||at>=end)continue;
    if(bars.has(at)||row[8]!=='1'||typeof row[7]!=='string'||!/^\d+(?:\.\d+)?$/.test(row[7]))throw new Error('OKX: неполная, повторная или некорректная свеча оборота.');
    bars.set(at,new Decimal(row[7]));
  }
  if(bars.size!==287)throw new Error('OKX: отсутствует непрерывная история оборота за последние 24 часа.');
  let sum=new Decimal(0);
  for(let at=start;at<end;at+=OKX_VOLUME_BAR_MS){
    const volume=bars.get(at);if(!volume)throw new Error('OKX: пропуск в истории оборота.');
    sum=sum.plus(volume);
  }
  return sum.toString();
}
