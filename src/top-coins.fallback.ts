import type { TopCoin } from './types.js';

const FALLBACK_SYMBOLS = [
  'BTC', 'ETH', 'USDT', 'BNB', 'XRP', 'USDC', 'SOL', 'TRX', 'DOGE', 'ADA',
  'HYPE', 'BCH', 'LINK', 'XLM', 'LEO', 'SUI', 'AVAX', 'LTC', 'TON', 'SHIB',
  'DOT', 'UNI', 'CRO', 'OKB', 'AAVE', 'NEAR', 'PEPE', 'TAO', 'ICP', 'ETC',
  'MNT', 'APT', 'XMR', 'FIL', 'ATOM', 'KAS', 'ALGO', 'VET', 'ARB', 'OP',
  'RENDER', 'POL', 'FET', 'INJ', 'SEI', 'TIA', 'IMX', 'STX', 'GRT', 'BONK',
] as const;

export function getFallbackTopCoins(limit: number): TopCoin[] {
  return FALLBACK_SYMBOLS.slice(0, limit).map((symbol, index) => ({
    id: `fallback-${symbol.toLowerCase()}`,
    symbol,
    name: symbol,
    rank: index + 1,
  }));
}
