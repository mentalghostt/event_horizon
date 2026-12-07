import type { ExchangeSpec } from '../types.js';

export interface AdapterOrderContext {
  readonly clientOrderId: string;
  readonly reduceOnly: boolean;
  readonly timeInForce?: 'IOC';
  readonly side: 'buy' | 'sell';
}

export interface FuturesPreparationPolicy {
  readonly requireOneWayMode: boolean;
  readonly configureMarginMode: boolean;
  readonly configureLeverage: boolean;
  readonly marginModeParams?: Readonly<Record<string, unknown>>;
  readonly leverageParams?: Readonly<Record<string, unknown>>;
}

export interface LiveExchangeAdapter {
  readonly exchangeId: string;
  readonly futuresPreparation: FuturesPreparationPolicy;
  orderParams(exchange: ExchangeSpec, context: AdapterOrderContext): Record<string, unknown>;
}

const SUPPORTED_LIVE_ADAPTER_IDS = new Set(['bybit', 'okx', 'bitget', 'kucoin', 'mexc', 'gate', 'htx']);

function nativeClientId(exchangeId: string, clientOrderId: string): Record<string, unknown> {
  switch (exchangeId) {
    case 'bybit': return { orderLinkId: clientOrderId };
    case 'okx': return { clOrdId: clientOrderId };
    case 'bitget': return { clientOid: clientOrderId };
    case 'kucoin': return { clientOid: clientOrderId };
    case 'mexc': return { externalOid: clientOrderId };
    case 'gate': return { text: `t-${clientOrderId}` };
    case 'htx': return { clientOrderId };
    default: return {};
  }
}

function futuresOrderParams(exchangeId: string, context: AdapterOrderContext): Record<string, unknown> {
  switch (exchangeId) {
    case 'bybit':
      return { positionIdx: 0 };
    case 'okx':
      return { tdMode: 'isolated', posSide: 'net' };
    case 'bitget':
      return { marginMode: 'isolated', marginCoin: 'USDT' };
    case 'kucoin':
      return { marginMode: 'ISOLATED', leverage: 1 };
    case 'mexc':
      return { openType: 1, positionMode: 1, leverage: 1 };
    case 'gate':
      return { reduce_only: context.reduceOnly };
    case 'htx':
      return { leverRate: 1 };
    default:
      return {};
  }
}

function preparationPolicy(exchangeId: string): FuturesPreparationPolicy {
  switch (exchangeId) {
    case 'bybit':
      return { requireOneWayMode: true, configureMarginMode: true, configureLeverage: true };
    case 'okx':
      return {
        requireOneWayMode: true,
        configureMarginMode: false,
        configureLeverage: true,
        leverageParams: { marginMode: 'isolated', mgnMode: 'isolated' },
      };
    case 'bitget':
      return { requireOneWayMode: true, configureMarginMode: true, configureLeverage: true };
    case 'kucoin':
      return { requireOneWayMode: true, configureMarginMode: false, configureLeverage: false };
    case 'mexc':
      return { requireOneWayMode: true, configureMarginMode: false, configureLeverage: false };
    case 'gate':
    case 'htx':
      return { requireOneWayMode: false, configureMarginMode: false, configureLeverage: true };
    default:
      throw new Error(`Live-адаптер ${exchangeId} отсутствует.`);
  }
}

export function liveExchangeAdapter(exchangeId: string): LiveExchangeAdapter {
  const normalized = exchangeId.trim().toLowerCase();
  if (!SUPPORTED_LIVE_ADAPTER_IDS.has(normalized)) {
    throw new Error(`${normalized}: Paper market-data поддерживается, но private Live-адаптер не валидирован.`);
  }
  return {
    exchangeId: normalized,
    futuresPreparation: preparationPolicy(normalized),
    orderParams(exchange, context) {
      const futures = exchange.marketType === 'swap';
      return {
        clientOrderId: context.clientOrderId,
        ...nativeClientId(normalized, context.clientOrderId),
        ...(context.timeInForce ? { timeInForce: context.timeInForce } : {}),
        ...(context.reduceOnly ? { reduceOnly: true } : {}),
        ...(futures ? futuresOrderParams(normalized, context) : {}),
      };
    },
  };
}

