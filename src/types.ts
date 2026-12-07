export type MarketType = 'spot' | 'swap';
export type TradingMode = 'shadow' | 'paper' | 'live';
export type CandidateFilterStrength = 'strict' | 'balanced' | 'flexible' | 'manual';
export type SlotState =
  | 'UNLOCKED'
  | 'LOCKED_ENTERING'
  | 'HEDGING'
  | 'IN_POSITION'
  | 'EXITING'
  | 'COOLDOWN'
  | 'RECOVERING'
  | 'HALTED';

export interface ExchangeSpec {
  readonly id: string;
  readonly marketType: MarketType;
  readonly key: string;
  readonly label: string;
}

export interface TopCoin {
  readonly id: string;
  readonly symbol: string;
  readonly name: string;
  readonly rank: number;
}

export interface CoinUniverse {
  readonly coins: readonly TopCoin[];
  readonly source: 'coingecko' | 'cache' | 'fallback';
  readonly loadedAt: number;
  readonly warning?: string;
}

export type FeedStatus =
  | 'connecting'
  | 'live'
  | 'unavailable'
  | 'unsupported'
  | 'error';

export interface MarketQuote {
  readonly coinSymbol: string;
  readonly exchangeKey: string;
  readonly marketSymbol?: string;
  readonly bid?: string;
  readonly ask?: string;
  readonly updatedAt?: number;
  readonly receivedAt?: number | undefined;
  readonly sourceAt?: number | undefined;
  readonly sourceTimeKind?: 'exchange' | 'receipt-only';
  readonly sourceKind?: 'ws-bbo' | 'rest-bbo';
  readonly sequence?: string | undefined;
  readonly status: FeedStatus;
  readonly message?: string | undefined;
}

export interface OrderBookLevel {
  readonly price: string;
  readonly amount: string;
}

export interface NormalizedOrderBook {
  readonly exchangeKey: string;
  readonly symbol: string;
  readonly bids: readonly OrderBookLevel[];
  readonly asks: readonly OrderBookLevel[];
  readonly timestamp: number;
}

export interface ExchangeCredentials {
  readonly apiKey: string;
  readonly secret: string;
  readonly password?: string;
}

export interface MarketLike {
  readonly id?: string;
  readonly symbol?: string;
  readonly base?: string;
  readonly quote?: string;
  readonly settle?: string;
  readonly active?: boolean;
  readonly spot?: boolean;
  readonly swap?: boolean;
  readonly linear?: boolean;
  readonly contract?: boolean;
  readonly contractSize?: number;
  readonly taker?: number;
  readonly precision?: Readonly<Record<string, number | undefined>>;
  readonly limits?: {
    readonly amount?: { readonly min?: number; readonly max?: number };
    readonly cost?: { readonly min?: number; readonly max?: number };
  };
}
