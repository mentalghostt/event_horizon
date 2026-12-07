import type { MarketLike, MarketType } from '../types.js';

export function selectUsdtMarket(
  markets: Readonly<Record<string, MarketLike>>,
  coinSymbol: string,
  marketType: MarketType,
): MarketLike | undefined {
  const base = coinSymbol.toUpperCase();
  const candidates = Object.values(markets).filter((market) => {
    if (market.active === false || market.base?.toUpperCase() !== base) return false;
    if (market.quote?.toUpperCase() !== 'USDT') return false;

    if (marketType === 'spot') return market.spot === true;
    return market.swap === true && market.linear !== false && market.settle?.toUpperCase() === 'USDT';
  });

  const preferredSymbol = marketType === 'spot' ? `${base}/USDT` : `${base}/USDT:USDT`;
  return candidates.find((market) => market.symbol === preferredSymbol) ?? candidates[0];
}
