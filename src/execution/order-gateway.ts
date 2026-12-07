import ccxt from 'ccxt';
import { Decimal } from 'decimal.js';

import type { AppConfig } from '../config.js';
import { decimalString } from '../domain/price.js';
import type { ExchangeSpec, TradingMode } from '../types.js';
import { StructuredLogger } from '../observability/logger.js';
import type { StoredPosition } from '../persistence/trading-repository.js';
import { liveExchangeAdapter } from './exchange-adapter.js';

export interface CcxtOrderLike {
  readonly id?: string;
  readonly clientOrderId?: string;
  readonly status?: string;
  readonly filled?: unknown;
  readonly average?: unknown;
  readonly price?: unknown;
  readonly cost?: unknown;
  readonly remaining?: unknown;
  readonly fee?: { readonly cost?: unknown; readonly currency?: string };
}

interface CcxtTradeLike {
  readonly order?: string;
  readonly clientOrderId?: string;
  readonly amount?: unknown;
  readonly price?: unknown;
  readonly cost?: unknown;
  readonly fee?: { readonly cost?: unknown; readonly currency?: string };
}

interface CcxtFundingLedgerEntry {
  readonly timestamp?: number;
  readonly amount?: unknown;
  readonly currency?: string;
  readonly symbol?: string;
}

export interface CcxtRestClient {
  readonly id: string;
  readonly has: Readonly<Record<string, unknown>>;
  number: unknown;
  loadMarkets(): Promise<unknown>;
  loadTimeDifference?(): Promise<number>;
  checkRequiredCredentials(): void;
  fetchBalance(): Promise<{
    readonly free?: Readonly<Record<string, unknown>>;
    readonly used?: Readonly<Record<string, unknown>>;
    readonly total?: Readonly<Record<string, unknown>>;
  }>;
  fetchPosition?(symbol: string): Promise<{
    readonly side?: string;
    readonly contracts?: unknown;
    readonly contractSize?: unknown;
  }>;
  setMarginMode?(marginMode: string, symbol?: string, params?: Record<string, unknown>): Promise<unknown>;
  setLeverage?(leverage: number, symbol?: string, params?: Record<string, unknown>): Promise<unknown>;
  setPositionMode?(hedged: boolean, symbol?: string, params?: Record<string, unknown>): Promise<unknown>;
  createOrder(
    symbol: string,
    type: string,
    side: string,
    amount: number,
    price?: number,
    params?: Record<string, unknown>,
  ): Promise<CcxtOrderLike>;
  fetchOrder?(id: string, symbol?: string): Promise<CcxtOrderLike>;
  fetchOpenOrders?(symbol?: string): Promise<CcxtOrderLike[]>;
  fetchClosedOrders?(symbol?: string): Promise<CcxtOrderLike[]>;
  fetchMyTrades?(symbol?: string, since?: number, limit?: number, params?: Record<string, unknown>): Promise<CcxtTradeLike[]>;
  fetchFundingHistory?(symbol?: string, since?: number, limit?: number, params?: Record<string, unknown>): Promise<CcxtFundingLedgerEntry[]>;
  cancelOrder?(id: string, symbol?: string): Promise<CcxtOrderLike>;
  close?(): Promise<void>;
}

type CcxtRestConstructor = new (config?: Record<string, unknown>) => CcxtRestClient;

export type OrderPurpose =
  | 'spot-entry'
  | 'futures-entry'
  | 'futures-exit'
  | 'spot-exit'
  | 'emergency-spot-exit'
  | 'spot-scale-entry'
  | 'futures-scale-entry'
  | 'spot-scale-unwind'
  | 'futures-scale-unwind';

export interface OrderRequest {
  readonly contractSize?: string;
  readonly id: string;
  readonly clientOrderId: string;
  readonly exchangeKey: string;
  readonly symbol: string;
  readonly side: 'buy' | 'sell';
  readonly type: 'market' | 'limit';
  readonly amount: string;
  readonly price?: string;
  readonly purpose: OrderPurpose;
  readonly reduceOnly?: boolean;
  readonly timeInForce?: 'IOC';
  readonly simulatedFillPrice: string;
}

export interface OrderFill {
  readonly receivedBaseAmount?: string;
  readonly id: string;
  readonly clientOrderId: string;
  readonly exchangeOrderId?: string;
  readonly status: string;
  readonly filledAmount: string;
  readonly averagePrice: string;
  readonly cost: string;
  readonly feeCost: string;
  readonly feeCurrency?: string;
  readonly feeCostUsdt?: string;
  readonly feeCostUsdtVerified: boolean;
  readonly remainingAmount: string;
  readonly terminal: boolean;
}

export interface AvailableLegBalances {
  readonly spotFreeUsdt: string;
  readonly futuresFreeUsdt: string;
}

export interface ExchangeLegBalance {
  readonly freeUsdt: string;
  readonly usedUsdt: string;
  readonly totalUsdt: string;
}

export interface OrderGatewayOptions {
  readonly constructors?: Readonly<Record<string, CcxtRestConstructor | undefined>>;
  readonly sleep?: (milliseconds: number) => Promise<void>;
  readonly terminalTimeoutMs?: number;
  readonly pollIntervalMs?: number;
}

function isUnknownOutcome(error: unknown): boolean {
  const name = error instanceof Error ? error.name : '';
  return /RequestTimeout|NetworkError|ExchangeNotAvailable|DDoSProtection/i.test(name);
}

function signedDecimalString(value: unknown): string | undefined {
  if (typeof value !== 'string' && typeof value !== 'number') return undefined;
  const parsed = new Decimal(String(value));
  return parsed.isFinite() ? parsed.toString() : undefined;
}

export class OrderGateway {
  readonly #config: AppConfig;
  readonly #logger: StructuredLogger;
  readonly #clients = new Map<string, CcxtRestClient>();
  readonly #balanceCache = new Map<string, { readonly balance: ExchangeLegBalance; readonly expiresAt: number }>();
  readonly #constructors: Readonly<Record<string, CcxtRestConstructor | undefined>>;
  readonly #sleep: (milliseconds: number) => Promise<void>;
  readonly #terminalTimeoutMs: number;
  readonly #pollIntervalMs: number;

  constructor(config: AppConfig, logger: StructuredLogger, options: OrderGatewayOptions = {}) {
    this.#config = config;
    this.#logger = logger;
    this.#constructors = options.constructors
      ?? (ccxt as unknown as Record<string, CcxtRestConstructor | undefined>);
    this.#sleep = options.sleep ?? ((milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds)));
    this.#terminalTimeoutMs = options.terminalTimeoutMs ?? 15_000;
    this.#pollIntervalMs = options.pollIntervalMs ?? 250;
  }

  async initialize(): Promise<void> {
    if (this.#config.startTradingMode !== 'live') return;
    if (!this.#config.liveTradingAllowed) throw new Error('Live trading заблокирован конфигурацией.');

    await this.reconfigure(this.#config.exchanges);
  }

  async reconfigure(exchanges: readonly ExchangeSpec[]): Promise<void> {
    if (this.#config.startTradingMode !== 'live') return;
    const desiredKeys = new Set(exchanges.map((exchange) => exchange.key));
    const additions = exchanges.filter((exchange) => !this.#clients.has(exchange.key));
    const addedKeys: string[] = [];
    try {
      for (const exchange of additions) {
        await this.#initializeExchange(exchange);
        addedKeys.push(exchange.key);
      }
    } catch (error) {
      await Promise.allSettled(addedKeys.map(async (key) => {
        await this.#clients.get(key)?.close?.();
        this.#clients.delete(key);
      }));
      throw error;
    }
    const removals = [...this.#clients.keys()].filter((key) => !desiredKeys.has(key));
    await Promise.allSettled(removals.map(async (key) => {
      await this.#clients.get(key)?.close?.();
      this.#clients.delete(key);
      this.#balanceCache.delete(key);
    }));
  }

  async close(): Promise<void> {
    await Promise.allSettled([...this.#clients.values()].map((client) => client.close?.()));
    this.#clients.clear();
    this.#balanceCache.clear();
  }

  async #initializeExchange(exchange: ExchangeSpec): Promise<void> {
    liveExchangeAdapter(exchange.id);
    if (!this.#config.liveValidatedExchangeIds?.includes(exchange.id) || !this.#config.liveAccountLayouts?.[exchange.id]) {
      throw new Error(`${exchange.id}: Live заблокирован до private probes и явного задания LIVE_VALIDATED_EXCHANGES / LIVE_ACCOUNT_LAYOUTS.`);
    }
    const credentials = this.#config.credentials[exchange.id];
    if (!credentials) throw new Error(`Нет API-ключей для ${exchange.id}.`);
    const ExchangeConstructor = this.#constructors[exchange.id];
    if (!ExchangeConstructor) throw new Error(`CCXT не поддерживает ${exchange.id}.`);
    const client = new ExchangeConstructor({
      ...credentials,
      enableRateLimit: true,
      timeout: 15_000,
      options: {
        defaultType: exchange.marketType,
        ...(exchange.id === 'htx' ? {
          fetchMarkets: {
            types: exchange.marketType === 'spot' ? { spot: true } : { linear: true },
          },
        } : {}),
      },
    });
    client.number = String;
    client.checkRequiredCredentials();
    await client.loadMarkets();
    if (client.loadTimeDifference) {
      const difference = await client.loadTimeDifference();
      if (Math.abs(difference) > 5000) throw new Error(`${exchange.key}: рассинхронизация времени ${difference} мс.`);
    }
    this.#clients.set(exchange.key, client);
  }

  async preflightBalances(
    spotExchangeKey: string,
    futuresExchangeKey: string,
    requiredSpotUsdt: string,
    requiredFuturesUsdt: string,
  ): Promise<void> {
    if (this.#config.startTradingMode !== 'live') return;
    const [spotBalance, futuresBalance] = await Promise.all([
      this.#requiredClient(spotExchangeKey).fetchBalance(),
      this.#requiredClient(futuresExchangeKey).fetchBalance(),
    ]);
    this.#assertUsdtBalance(spotExchangeKey, spotBalance, requiredSpotUsdt);
    this.#assertUsdtBalance(futuresExchangeKey, futuresBalance, requiredFuturesUsdt);
    const spotId = spotExchangeKey.split(':')[0]!;
    if (spotId === futuresExchangeKey.split(':')[0] && this.#config.liveAccountLayouts?.[spotId] === 'unified') {
      this.#assertUsdtBalance(spotExchangeKey, spotBalance, new Decimal(requiredSpotUsdt).plus(requiredFuturesUsdt).toString());
    }
  }

  async availableLegBalances(
    spotExchangeKey: string,
    futuresExchangeKey: string,
  ): Promise<AvailableLegBalances> {
    if (this.#config.startTradingMode !== 'live') {
      throw new Error('Приватные балансы доступны только при безопасно запущенном Live-режиме.');
    }
    const [spotFreeUsdt, futuresFreeUsdt] = await Promise.all([
      this.exchangeLegBalance(spotExchangeKey).then((balance) => balance.freeUsdt),
      this.exchangeLegBalance(futuresExchangeKey).then((balance) => balance.freeUsdt),
    ]);
    return {
      spotFreeUsdt,
      futuresFreeUsdt,
    };
  }

  async exchangeLegBalance(exchangeKey: string, forceFresh = false): Promise<ExchangeLegBalance> {
    if (this.#config.startTradingMode !== 'live') {
      throw new Error('Приватные балансы доступны только при безопасно запущенном Live-режиме.');
    }
    const cached = this.#balanceCache.get(exchangeKey);
    if (!forceFresh && cached && cached.expiresAt > Date.now()) return cached.balance;
    const balance = this.#usdtBalance(await this.#requiredClient(exchangeKey).fetchBalance());
    this.#balanceCache.set(exchangeKey, { balance, expiresAt: Date.now() + 10_000 });
    return balance;
  }

  async prepareFutures(exchange: ExchangeSpec, symbol: string): Promise<void> {
    if (this.#config.startTradingMode !== 'live') return;
    const client = this.#requiredClient(exchange.key);
    const policy = liveExchangeAdapter(exchange.id).futuresPreparation;
    if (policy.requireOneWayMode) {
      if (client.has.setPositionMode !== true || !client.setPositionMode) {
        throw new Error(`${exchange.key}: one-way position mode нельзя подтвердить через CCXT.`);
      }
      await client.setPositionMode(false, symbol);
    }
    if (policy.configureMarginMode) {
      if (client.has.setMarginMode !== true || !client.setMarginMode) {
        throw new Error(`${exchange.key}: isolated margin mode нельзя подтвердить через CCXT.`);
      }
      await client.setMarginMode('isolated', symbol, { ...policy.marginModeParams });
    }
    if (policy.configureLeverage) {
      if (client.has.setLeverage !== true || !client.setLeverage) {
        throw new Error(`${exchange.key}: leverage 1x нельзя подтвердить через CCXT.`);
      }
      await client.setLeverage(1, symbol, { ...policy.leverageParams });
    }
  }

  async reconcilePosition(position: StoredPosition): Promise<{ readonly matched: boolean; readonly message: string }> {
    if (position.mode !== 'live') return { matched: true, message: 'Paper position restored.' };
    const spotClient = this.#requiredClient(position.spotExchangeKey);
    const futuresClient = this.#requiredClient(position.futuresExchangeKey);
    if (futuresClient.has.fetchPosition !== true || !futuresClient.fetchPosition) {
      return { matched: false, message: `${position.futuresExchangeKey}: fetchPosition не поддерживается.` };
    }
    const base = position.spotMarketSymbol.split('/')[0]?.toUpperCase();
    if (!base) return { matched: false, message: 'Не удалось определить базовую монету позиции.' };
    const [spotBalance, futuresPosition] = await Promise.all([
      spotClient.fetchBalance(),
      futuresClient.fetchPosition(position.futuresMarketSymbol),
    ]);
    const spotQuantity = decimalString(spotBalance.total?.[base]) ?? '0';
    const contracts = decimalString(futuresPosition.contracts) ?? '0';
    const contractSize = decimalString(futuresPosition.contractSize);
    if (!contractSize || new Decimal(contractSize).lte(0)) return {matched:false,message:'Не подтверждён contractSize биржевой позиции.'};
    const futuresBase = new Decimal(contracts).mul(contractSize);
    const expected = new Decimal(position.quantity);
    const tolerance = expected.mul('0.001');
    const spotMatched = new Decimal(spotQuantity).plus(tolerance).gte(expected);
    const futuresMatched = futuresPosition.side === 'short'
      && futuresBase.minus(expected).abs().lte(tolerance);
    return {
      matched: spotMatched && futuresMatched,
      message: `spot=${spotQuantity}, futuresShort=${futuresBase.toString()}, expected=${expected.toString()}`,
    };
  }

  async privateFundingPnlUsdt(
    exchangeKey: string,
    symbol: string,
    since: number,
  ): Promise<{ readonly pnlUsdt: string; readonly eventCount: number; readonly verified: boolean }> {
    if (this.#config.startTradingMode !== 'live') {
      return { pnlUsdt: '0', eventCount: 0, verified: false };
    }
    const client = this.#requiredClient(exchangeKey);
    if (client.has.fetchFundingHistory !== true || !client.fetchFundingHistory) {
      return { pnlUsdt: '0', eventCount: 0, verified: false };
    }
    const entries = await client.fetchFundingHistory(symbol, since, 1000);
    if (entries.length >= 1000) return {pnlUsdt:'0',eventCount:entries.length,verified:false};
    const relevant = entries.filter((entry) => (entry.timestamp ?? since) >= since
      && (!entry.symbol || entry.symbol === symbol));
    const verified = relevant.every((entry) => {
      const currency = entry.currency?.toUpperCase();
      return Number.isFinite(entry.timestamp) && signedDecimalString(entry.amount) !== undefined && currency === 'USDT';
    });
    if (!verified) return { pnlUsdt: '0', eventCount: relevant.length, verified: false };
    return {
      pnlUsdt: relevant.reduce(
        (sum, entry) => sum.plus(signedDecimalString(entry.amount) ?? '0'),
        new Decimal(0),
      ).toString(),
      eventCount: relevant.length,
      verified: true,
    };
  }

  async execute(mode: TradingMode, request: OrderRequest): Promise<OrderFill> {
    if (mode !== 'live') {
      const cost = new Decimal(request.amount).mul(request.contractSize ?? '1').mul(request.simulatedFillPrice).toString();
      return {
        id: request.id,
        clientOrderId: request.clientOrderId,
        exchangeOrderId: `paper-${request.id}`,
        status: 'closed',
        filledAmount: request.amount,
        averagePrice: request.simulatedFillPrice,
        cost,
        feeCost: '0',
        feeCurrency: 'USDT',
        feeCostUsdt: '0',
        feeCostUsdtVerified: true,
        remainingAmount: '0',
        terminal: true,
      };
    }

    const client = this.#requiredClient(request.exchangeKey);
    const exchange = this.#config.exchanges.find((item) => item.key === request.exchangeKey);
    if (!exchange) throw new Error(`${request.exchangeKey}: exchange spec отсутствует в Live-конфигурации.`);
    const params = liveExchangeAdapter(exchange.id).orderParams(exchange, {
      clientOrderId: request.clientOrderId,
      reduceOnly: request.reduceOnly === true,
      side: request.side,
      ...(request.timeInForce ? { timeInForce: request.timeInForce } : {}),
    });
    let order: CcxtOrderLike;
    try {
      order = await client.createOrder(
        request.symbol,
        request.type,
        request.side,
        Number(request.amount),
        request.price === undefined ? undefined : Number(request.price),
        params,
      );
    } catch (error) {
      if (!isUnknownOutcome(error)) throw error;
      const recovered = await this.#findByClientOrderId(client, request.symbol, request.clientOrderId);
      if (!recovered) {
        throw new Error(`${request.exchangeKey}: неизвестен результат ордера ${request.clientOrderId}; ручная reconciliation обязательна.`);
      }
      order = recovered;
    }

    order = await this.#awaitTerminalOrder(client, request, order);
    const parsedFilledAmount = decimalString(order.filled);
    if (parsedFilledAmount === undefined && !/^(rejected|expired)$/i.test(order.status ?? '')) {
      throw new Error(`${request.exchangeKey}: terminal order не содержит подтверждённый filled amount; ручная reconciliation обязательна.`);
    }
    const filledAmount = parsedFilledAmount ?? '0';
    const filled = new Decimal(filledAmount);
    const baseFilled = filled.mul(request.contractSize ?? '1');
    const confirmedCost = decimalString(order.cost);
    const confirmedAverage = decimalString(order.average)
      ?? (confirmedCost && baseFilled.gt(0) ? new Decimal(confirmedCost).div(baseFilled).toString() : undefined);
    if (filled.gt(0) && (!confirmedAverage || new Decimal(confirmedAverage).lte(0))) {
      throw new Error('Подтверждённый fill не содержит фактическую среднюю цену/стоимость; reconciliation обязательна.');
    }
    const averagePrice = confirmedAverage ?? request.simulatedFillPrice; // zero fill only, never values exposure
    const cost = confirmedCost ?? baseFilled.mul(averagePrice).toString();
    const reportedFee = decimalString(order.fee?.cost);
    const feeCost = reportedFee ?? '0';
    const feeCurrency = order.fee?.currency?.toUpperCase();
    const baseCurrency = request.symbol.split('/')[0]?.split(':')[0]?.toUpperCase();
    const feeCostUsdt = reportedFee === undefined
      ? (filled.isZero() ? '0' : undefined)
      : feeCurrency === 'USDT'
      ? feeCost
      : feeCurrency && baseCurrency === feeCurrency
        ? new Decimal(feeCost).mul(averagePrice).toString()
        : feeCost === '0' ? '0' : undefined;
    const remainingAmount = decimalString(order.remaining)
      ?? Decimal.max(0, new Decimal(request.amount).minus(filledAmount)).toString();
    for (const key of this.#balanceCache.keys()) if (key.split(':')[0] === request.exchangeKey.split(':')[0]) this.#balanceCache.delete(key);
    this.#logger.info('order-confirmed', {
      exchangeKey: request.exchangeKey,
      purpose: request.purpose,
      clientOrderId: request.clientOrderId,
      status: order.status ?? 'unknown',
    });
    return {
      id: request.id,
      clientOrderId: request.clientOrderId,
      ...(order.id ? { exchangeOrderId: order.id } : {}),
      status: order.status ?? 'unknown',
      filledAmount,
      ...(exchange.marketType === 'spot' && request.side === 'buy' && feeCurrency === baseCurrency && reportedFee !== undefined
        ? {receivedBaseAmount:Decimal.max(0,filled.minus(reportedFee)).toString()} : {}),
      averagePrice,
      cost,
      feeCost,
      ...(order.fee?.currency ? { feeCurrency: order.fee.currency } : {}),
      ...(feeCostUsdt === undefined ? {} : { feeCostUsdt }),
      feeCostUsdtVerified: feeCostUsdt !== undefined,
      remainingAmount,
      terminal: this.#isTerminalStatus(order.status),
    };
  }

  #isTerminalStatus(status: string | undefined): boolean {
    return /^(closed|filled|canceled|cancelled|rejected|expired|canceled-reconciled)$/i.test(status ?? '');
  }

  async #awaitTerminalOrder(
    client: CcxtRestClient,
    request: OrderRequest,
    initial: CcxtOrderLike,
  ): Promise<CcxtOrderLike> {
    let current = initial;
    const attempts = Math.max(1, Math.ceil(this.#terminalTimeoutMs / this.#pollIntervalMs));
    for (let attempt = 0; attempt < attempts; attempt += 1) {
      if (this.#isTerminalStatus(current.status)) return current;
      let refreshed: CcxtOrderLike | undefined;
      try {
        if (current.id && client.has.fetchOrder === true && client.fetchOrder) {
          refreshed = await client.fetchOrder(current.id, request.symbol);
        } else {
          refreshed = await this.#findByClientOrderId(client, request.symbol, request.clientOrderId);
        }
      } catch (error) {
        if (!isUnknownOutcome(error)) throw error;
      }
      if (refreshed) current = refreshed;
      if (this.#isTerminalStatus(current.status)) return current;
      if (attempt < attempts - 1) await this.#sleep(this.#pollIntervalMs);
    }

    let confirmedCancellation: CcxtOrderLike | undefined;
    if (current.id && client.has.cancelOrder === true && client.cancelOrder) {
      try {
        const canceled = await client.cancelOrder(current.id, request.symbol);
        current = canceled.id || canceled.status ? canceled : current;
        if (this.#isTerminalStatus(canceled.status)) confirmedCancellation = canceled;
      } catch (error) {
        const name = error instanceof Error ? error.name : '';
        if (!isUnknownOutcome(error) && !/OrderNotFound/i.test(name)) throw error;
      }
    }
    try {
      if (current.id && client.has.fetchOrder === true && client.fetchOrder) {
        current = await client.fetchOrder(current.id, request.symbol);
      } else {
        current = await this.#findByClientOrderId(client, request.symbol, request.clientOrderId) ?? current;
      }
    } catch (error) {
      if (!isUnknownOutcome(error)) throw error;
    }
    if (this.#isTerminalStatus(current.status)) return current;
    if (confirmedCancellation) {
      const trades = await this.#orderFromTrades(client, request, confirmedCancellation.id ?? current.id);
      if (trades) return trades;
      if (decimalString(confirmedCancellation.filled) !== undefined) return confirmedCancellation;
    }
    throw new Error(`${request.exchangeKey}: неизвестен terminal state ордера ${request.clientOrderId}; автоматический retry createOrder запрещён, ручная reconciliation обязательна.`);
  }

  async #orderFromTrades(
    client: CcxtRestClient,
    request: OrderRequest,
    exchangeOrderId?: string,
  ): Promise<CcxtOrderLike | undefined> {
    if (client.has.fetchMyTrades !== true || !client.fetchMyTrades) return undefined;
    let trades: CcxtTradeLike[];
    try {
      trades = await client.fetchMyTrades(request.symbol, Date.now() - 60 * 60_000, 100);
    } catch (error) {
      if (isUnknownOutcome(error)) return undefined;
      throw error;
    }
    const matching = trades.filter((trade) => (
      (exchangeOrderId && trade.order === exchangeOrderId)
      || trade.clientOrderId === request.clientOrderId
    ));
    if (matching.length === 0) return undefined;
    if (trades.length >= 100 || matching.some(trade => decimalString(trade.amount) === undefined
      || (decimalString(trade.cost) === undefined && decimalString(trade.price) === undefined))) return undefined;
    const amount = matching.reduce((sum, trade) => sum.plus(decimalString(trade.amount) ?? '0'), new Decimal(0));
    if (amount.lte(0)) return undefined;
    const cost = matching.reduce((sum, trade) => {
      const tradeCost = decimalString(trade.cost);
      if (tradeCost !== undefined) return sum.plus(tradeCost);
      return sum.plus(new Decimal(decimalString(trade.amount) ?? '0').mul(request.contractSize ?? '1').mul(decimalString(trade.price) ?? '0'));
    }, new Decimal(0));
    const fee = matching.reduce((sum, trade) => sum.plus(decimalString(trade.fee?.cost) ?? '0'), new Decimal(0));
    const feeCurrencies = [...new Set(matching
      .map((trade) => trade.fee?.currency)
      .filter((currency): currency is string => typeof currency === 'string'))];
    return {
      ...(exchangeOrderId ? { id: exchangeOrderId } : {}),
      clientOrderId: request.clientOrderId,
      status: 'canceled-reconciled',
      filled: amount.toString(),
      average: cost.div(amount.mul(request.contractSize ?? '1')).toString(),
      cost: cost.toString(),
      remaining: Decimal.max(0, new Decimal(request.amount).minus(amount)).toString(),
      ...(matching.every(trade => decimalString(trade.fee?.cost) !== undefined) ? {fee: {
        cost: fee.toString(),
        ...(feeCurrencies.length === 1 ? { currency: feeCurrencies[0] } : {}),
      }} : {}),
    };
  }

  async #findByClientOrderId(
    client: CcxtRestClient,
    symbol: string,
    expectedClientOrderId: string,
  ): Promise<CcxtOrderLike | undefined> {
    const orders: CcxtOrderLike[] = [];
    if (client.has.fetchOpenOrders === true && client.fetchOpenOrders) {
      orders.push(...await client.fetchOpenOrders(symbol));
    }
    if (client.has.fetchClosedOrders === true && client.fetchClosedOrders) {
      orders.push(...await client.fetchClosedOrders(symbol));
    }
    const order = orders.find((item) => item.clientOrderId === expectedClientOrderId);
    if (order) return order;
    return undefined;
  }

  #requiredClient(exchangeKey: string): CcxtRestClient {
    const client = this.#clients.get(exchangeKey);
    if (!client) throw new Error(`Private CCXT-клиент ${exchangeKey} не инициализирован.`);
    return client;
  }

  #assertUsdtBalance(
    exchangeKey: string,
    balance: { readonly free?: Readonly<Record<string, unknown>> },
    requiredUsdt: string,
  ): void {
    const free = this.#freeUsdt(balance);
    if (new Decimal(free).lt(requiredUsdt)) {
      throw new Error(`${exchangeKey}: недостаточно свободного USDT для одной ноги.`);
    }
  }

  #freeUsdt(balance: { readonly free?: Readonly<Record<string, unknown>> }): string {
    return decimalString(balance.free?.USDT) ?? '0';
  }

  #usdtBalance(balance: {
    readonly free?: Readonly<Record<string, unknown>>;
    readonly used?: Readonly<Record<string, unknown>>;
    readonly total?: Readonly<Record<string, unknown>>;
  }): ExchangeLegBalance {
    const free = new Decimal(this.#freeUsdt(balance));
    const rawUsed = decimalString(balance.used?.USDT);
    const rawTotal = decimalString(balance.total?.USDT);
    const total = rawTotal === undefined
      ? free.plus(rawUsed ?? '0')
      : new Decimal(rawTotal);
    const used = rawUsed === undefined
      ? Decimal.max(0, total.minus(free))
      : new Decimal(rawUsed);
    return {
      freeUsdt: free.toString(),
      usedUsdt: used.toString(),
      totalUsdt: total.toString(),
    };
  }
}
