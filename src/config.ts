import { Decimal } from 'decimal.js';
import { pro as ccxtPro } from 'ccxt';
import { z } from 'zod';

import { resolve } from 'node:path';

import type {
  ExchangeCredentials,
  ExchangeSpec,
  CandidateFilterStrength,
  MarketType,
  TradingMode,
} from './types.js';

const ccxtProCatalog = ccxtPro as unknown as { readonly exchanges: readonly string[] };
export const SUPPORTED_EXCHANGE_IDS: readonly string[] = Object.freeze(
  [...new Set(ccxtProCatalog.exchanges.map((id) => id.toLowerCase()))].sort(),
);
export const PAPER_LEG_NOTIONAL_MIN_USDT = '1';
export const PAPER_LEG_NOTIONAL_MAX_USDT = '100000';
export const PAPER_STARTING_BALANCE_MIN_USDT = '1';
export const PAPER_STARTING_BALANCE_MAX_USDT = '10000000';

const DEFAULT_ENABLED_EXCHANGES = 'htx,gate';
const MODE_RANK: Readonly<Record<TradingMode, number>> = {
  shadow: 0,
  paper: 1,
  live: 2,
};

const envSchema = z.object({
  ENABLED_EXCHANGES: z.string().trim().min(1).default(DEFAULT_ENABLED_EXCHANGES),
  MAX_WATCHED_EXCHANGES: z.coerce.number().int().min(1).max(20).default(2),
  MAX_CONCURRENT_POSITIONS: z.coerce.number().int().min(1).max(10).default(3),
  TOP_COINS_LIMIT: z.coerce.number().int().min(1).max(100).default(100),
  ORDER_BOOK_LIMIT: z.coerce.number().int().min(1).max(1000).default(5),
  STALE_AFTER_MS: z.coerce.number().int().min(1000).max(60_000).default(5000),
  RENDER_INTERVAL_MS: z.coerce.number().int().min(250).max(60_000).default(1000),
  SNAPSHOT_WAIT_MS: z.coerce.number().int().min(1000).max(120_000).default(15_000),
  WEB_HOST: z.string().trim().min(1).default('127.0.0.1'),
  WEB_PORT: z.coerce.number().int().min(1).max(65_535).default(3000),
  PUBLIC_ORIGIN: z.url().default('http://localhost:3000'),
  DASHBOARD_LOCAL_ONLY: z.enum(['true', 'false']).default('false'),
  DASHBOARD_AUTH_USER: z.string().trim().optional(),
  DASHBOARD_AUTH_PASSWORD: z.string().optional(),
  COINGECKO_API_KEY: z.string().trim().optional(),
  COINGECKO_BASE_URL: z.url().default('https://api.coingecko.com/api/v3'),
  PLAIN_OUTPUT: z.enum(['true', 'false']).default('false'),
  DATABASE_PATH: z.string().trim().min(1).default('data/event-horizon.db'),
  START_TRADING_MODE: z.enum(['shadow', 'paper', 'live']).default('shadow'),
  MAX_TRADING_MODE: z.enum(['shadow', 'paper', 'live']).default('paper'),
  AUTO_START_ENTRIES: z.enum(['true', 'false']).default('false'),
  LIVE_TRADING_CONFIRMATION: z.string().trim().optional(),
  ENTRY_THRESHOLD_PERCENT: z.string().trim().default('0.55'),
  MIN_EXPECTED_PROFIT_USDT: z.string().trim().default('0'),
  MAX_ENTRY_SPREAD_PERCENT: z.string().trim().default('3.00'),
  EXIT_THRESHOLD_PERCENT: z.string().trim().default('0.10'),
  LEG_NOTIONAL_USDT: z.string().trim().default('125'),
  PAPER_STARTING_BALANCE_USDT: z.string().trim().default('1000'),
  MIN_ENTRY_NOTIONAL_USDT: z.string().trim().default('25'),
  SPOT_TAKER_FEE_PERCENT: z.string().trim().default('0.10'),
  FUTURES_TAKER_FEE_PERCENT: z.string().trim().default('0.06'),
  SAFETY_BUFFER_PERCENT: z.string().trim().default('0.05'),
  MAX_SLIPPAGE_PERCENT: z.string().trim().default('0.15'),
  LIVE_BALANCE_RESERVE_PERCENT: z.string().trim().default('1.00'),
  MAX_POSITION_MS: z.coerce.number().int().min(60_000).max(86_400_000).default(7_200_000),
  COOLDOWN_MS: z.coerce.number().int().min(10_000).max(86_400_000).default(300_000),
  SCAN_INTERVAL_MS: z.coerce.number().int().min(250).max(60_000).default(1000),
  MAX_DAILY_LOSS_USDT: z.string().trim().default('10'),
  MAX_CONSECUTIVE_ABORTS: z.coerce.number().int().min(1).max(20).default(3),
  MIN_24H_QUOTE_VOLUME_USDT: z.string().trim().default('1000000'),
  CANDIDATE_FILTER_STRENGTH: z.enum(['strict', 'balanced', 'flexible', 'manual']).default('balanced'),
  LIVE_SYMBOL_ALLOWLIST: z.string().default(''),
  LIVE_VALIDATED_EXCHANGES: z.string().default(''),
  LIVE_ACCOUNT_LAYOUTS: z.string().default('{}'),
});

export interface AppConfig {
  readonly liveValidatedExchangeIds?: readonly string[];
  readonly liveAccountLayouts?: Readonly<Record<string,'separate'|'unified'>>;
  readonly enabledExchangeIds: readonly string[];
  readonly maxWatchedExchanges: number;
  readonly maxConcurrentPositions: number;
  readonly exchanges: readonly ExchangeSpec[];
  readonly topCoinsLimit: number;
  readonly orderBookLimit: number;
  readonly staleAfterMs: number;
  readonly renderIntervalMs: number;
  readonly snapshotWaitMs: number;
  readonly webHost: string;
  readonly webPort: number;
  readonly publicOrigin: string;
  readonly dashboardLocalOnly: boolean;
  readonly dashboardAuth?: {readonly username: string; readonly password: string};
  readonly coinGeckoApiKey: string | undefined;
  readonly coinGeckoBaseUrl: string;
  readonly plainOutput: boolean;
  readonly databasePath: string;
  readonly startTradingMode: TradingMode;
  readonly maxTradingMode: TradingMode;
  readonly autoStartEntries: boolean;
  readonly liveTradingAllowed: boolean;
  readonly entryThresholdPercent: string;
  readonly minExpectedProfitUsdt: string;
  readonly maxEntrySpreadPercent: string;
  readonly exitThresholdPercent: string;
  readonly legNotionalUsdt: string;
  readonly paperStartingBalanceUsdt: string;
  readonly minEntryNotionalUsdt: string;
  readonly spotTakerFeePercent: string;
  readonly futuresTakerFeePercent: string;
  readonly safetyBufferPercent: string;
  readonly maxSlippagePercent: string;
  readonly liveBalanceReservePercent: string;
  readonly maxPositionMs: number;
  readonly cooldownMs: number;
  readonly scanIntervalMs: number;
  readonly maxDailyLossUsdt: string;
  readonly maxConsecutiveAborts: number;
  readonly min24hQuoteVolumeUsdt: string;
  readonly candidateFilterStrength: CandidateFilterStrength;
  readonly liveSymbolAllowlist: readonly string[];
  readonly credentials: Readonly<Record<string, ExchangeCredentials>>;
}

function requirePositiveDecimal(name: string, value: string, allowZero = false): string {
  if (!/^\d+(?:\.\d+)?$/.test(value)) {
    throw new Error(`${name} должен быть положительным десятичным числом.`);
  }
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || (allowZero ? numeric < 0 : numeric <= 0)) {
    throw new Error(`${name} имеет недопустимое значение.`);
  }
  return value;
}

export function parsePaperLegNotionalUsdt(value: string): string {
  const normalized = value.trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) {
    throw new Error('Лимит одной Paper-ноги должен быть числом с точностью не более 2 знаков.');
  }
  const decimal = new Decimal(normalized);
  if (decimal.lt(PAPER_LEG_NOTIONAL_MIN_USDT) || decimal.gt(PAPER_LEG_NOTIONAL_MAX_USDT)) {
    throw new Error(
      `Лимит одной Paper-ноги должен быть от ${PAPER_LEG_NOTIONAL_MIN_USDT} до ${PAPER_LEG_NOTIONAL_MAX_USDT} USDT.`,
    );
  }
  return decimal.toString();
}

export function parseEntryNotionalUsdt(value: string): string {
  const normalized = value.trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) {
    throw new Error('Минимальный вход должен быть числом с точностью не более 2 знаков.');
  }
  const decimal = new Decimal(normalized);
  if (decimal.lt(PAPER_LEG_NOTIONAL_MIN_USDT) || decimal.gt(PAPER_LEG_NOTIONAL_MAX_USDT)) {
    throw new Error(
      `Минимальный вход должен быть от ${PAPER_LEG_NOTIONAL_MIN_USDT} до ${PAPER_LEG_NOTIONAL_MAX_USDT} USDT.`,
    );
  }
  return decimal.toString();
}

export function parseCandidateEntryThresholdPercent(value: string, maximum = '100'): string {
  const normalized = value.trim();
  if (!/^\d+(?:\.\d{1,4})?$/.test(normalized)) {
    throw new Error('Минимальная дельта должна быть положительным процентом с точностью не более 4 знаков.');
  }
  const decimal = new Decimal(normalized);
  if (decimal.lte(0) || decimal.gte(maximum)) {
    throw new Error(`Минимальная дельта должна быть больше 0% и ниже ${maximum}%.`);
  }
  return decimal.toString();
}

export function parseMaximumEntrySpreadPercent(value: string): string {
  const normalized = value.trim();
  if (!/^\d+(?:\.\d{1,4})?$/.test(normalized)) {
    throw new Error('Максимальная подозрительная дельта должна быть процентом с точностью не более 4 знаков.');
  }
  const decimal = new Decimal(normalized);
  if (decimal.lte(0) || decimal.gt(100)) {
    throw new Error('Максимальная подозрительная дельта должна быть больше 0% и не выше 100%.');
  }
  return decimal.toString();
}

export function parseMinimumExpectedProfitUsdt(value: string): string {
  const normalized = value.trim();
  if (!/^\d+(?:\.\d{1,4})?$/.test(normalized)) {
    throw new Error('Минимальная ожидаемая прибыль должна быть числом с точностью не более 4 знаков.');
  }
  const decimal = new Decimal(normalized);
  if (decimal.lt(0) || decimal.gt('100000')) {
    throw new Error('Минимальная ожидаемая прибыль должна быть от 0 до 100000 USDT.');
  }
  return decimal.toString();
}

export function parseExitThresholdPercent(value: string): string {
  const normalized = value.trim();
  if (!/^-?\d+(?:\.\d{1,4})?$/.test(normalized)) {
    throw new Error('Цель закрытия должна быть процентом с точностью не более 4 знаков.');
  }
  const decimal = new Decimal(normalized);
  if (decimal.lt('-10') || decimal.gt('10')) {
    throw new Error('Цель закрытия должна быть от -10% до 10%.');
  }
  return decimal.toString();
}

export function parsePaperStartingBalanceUsdt(value: string): string {
  const normalized = value.trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) {
    throw new Error('Стартовый Paper-баланс должен быть числом с точностью не более 2 знаков.');
  }
  const decimal = new Decimal(normalized);
  if (decimal.lt(PAPER_STARTING_BALANCE_MIN_USDT) || decimal.gt(PAPER_STARTING_BALANCE_MAX_USDT)) {
    throw new Error(
      `Стартовый Paper-баланс должен быть от ${PAPER_STARTING_BALANCE_MIN_USDT} до ${PAPER_STARTING_BALANCE_MAX_USDT} USDT.`,
    );
  }
  return decimal.toString();
}

export function parseEnabledExchangeIds(
  raw: string,
  maximum: number,
  allowedIds: readonly string[] = SUPPORTED_EXCHANGE_IDS,
): string[] {
  const ids = raw.split(',').map((value) => value.trim().toLowerCase()).filter(Boolean);
  const unique = [...new Set(ids)];
  if (unique.length !== ids.length) throw new Error('ENABLED_EXCHANGES содержит дубликаты.');
  if (unique.length > maximum) {
    throw new Error(`Выбрано ${unique.length} бирж, лимит MAX_WATCHED_EXCHANGES=${maximum}.`);
  }
  for (const id of unique) {
    if (!allowedIds.includes(id)) {
      throw new Error(`Биржа ${id} не поддерживается установленной версией CCXT Pro.`);
    }
  }
  return unique;
}

export function exchangeSpecsForIds(ids: readonly string[]): ExchangeSpec[] {
  return ids.flatMap((id) => parseExchangeSpecs(`${id}:spot,${id}:swap`));
}

function loadCredentials(
  env: NodeJS.ProcessEnv,
  ids: readonly string[],
): Readonly<Record<string, ExchangeCredentials>> {
  const credentials: Record<string, ExchangeCredentials> = {};
  for (const id of ids) {
    const prefix = `EXCHANGE_${id.toUpperCase()}_`;
    const apiKey = env[`${prefix}API_KEY`]?.trim();
    const secret = env[`${prefix}SECRET`]?.trim();
    const password = env[`${prefix}PASSWORD`]?.trim();
    if (!apiKey && !secret && !password) continue;
    if (!apiKey || !secret) {
      throw new Error(`Для ${id} API_KEY и SECRET должны быть заданы вместе.`);
    }
    credentials[id] = { apiKey, secret, ...(password ? { password } : {}) };
  }
  return credentials;
}

export function parseExchangeSpecs(raw: string): ExchangeSpec[] {
  const seen = new Set<string>();

  return raw.split(',').map((entry) => {
    const [rawId, rawMarketType, ...extra] = entry.trim().toLowerCase().split(':');
    if (!rawId || !rawMarketType || extra.length > 0) {
      throw new Error(`Некорректная биржа "${entry}". Ожидается формат ccxtId:spot|swap.`);
    }

    if (rawMarketType !== 'spot' && rawMarketType !== 'swap') {
      throw new Error(`Неизвестный тип рынка "${rawMarketType}" для ${rawId}.`);
    }

    const marketType: MarketType = rawMarketType;
    const key = `${rawId}:${marketType}`;
    if (seen.has(key)) {
      throw new Error(`Биржа ${key} указана дважды.`);
    }
    seen.add(key);

    return {
      id: rawId,
      marketType,
      key,
      label: `${rawId.toUpperCase()} ${marketType === 'spot' ? 'Spot' : 'Futures'}`,
    };
  });
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = envSchema.parse(env);
  const apiKey = parsed.COINGECKO_API_KEY || undefined;
  const exchangeSelectionMaximum = parsed.START_TRADING_MODE === 'live'
    ? parsed.MAX_WATCHED_EXCHANGES
    : SUPPORTED_EXCHANGE_IDS.length;
  const enabledExchangeIds = parseEnabledExchangeIds(
    parsed.ENABLED_EXCHANGES,
    exchangeSelectionMaximum,
  );
  if (MODE_RANK[parsed.START_TRADING_MODE] > MODE_RANK[parsed.MAX_TRADING_MODE]) {
    throw new Error('START_TRADING_MODE не может быть выше MAX_TRADING_MODE.');
  }
  const liveTradingAllowed = parsed.MAX_TRADING_MODE === 'live'
    && parsed.LIVE_TRADING_CONFIRMATION === 'I_UNDERSTAND_LIVE_TRADING_RISK';
  if (parsed.MAX_TRADING_MODE === 'live' && !liveTradingAllowed) {
    throw new Error('Live-режим требует LIVE_TRADING_CONFIRMATION=I_UNDERSTAND_LIVE_TRADING_RISK.');
  }
  const credentials = loadCredentials(env, SUPPORTED_EXCHANGE_IDS);
  const liveValidatedExchangeIds = parsed.LIVE_VALIDATED_EXCHANGES.split(',').map(id=>id.trim().toLowerCase()).filter(Boolean);
  const liveAccountLayouts = z.record(z.string(),z.enum(['separate','unified'])).parse(JSON.parse(parsed.LIVE_ACCOUNT_LAYOUTS));
  const maxEntrySpreadPercent = parseMaximumEntrySpreadPercent(parsed.MAX_ENTRY_SPREAD_PERCENT);
  const entryThresholdPercent = parseCandidateEntryThresholdPercent(
    parsed.ENTRY_THRESHOLD_PERCENT,
    maxEntrySpreadPercent,
  );
  const legNotionalUsdt = parsePaperLegNotionalUsdt(parsed.LEG_NOTIONAL_USDT);
  const paperStartingBalanceUsdt = parsePaperStartingBalanceUsdt(parsed.PAPER_STARTING_BALANCE_USDT);
  const minEntryNotionalUsdt = parseEntryNotionalUsdt(parsed.MIN_ENTRY_NOTIONAL_USDT);
  const liveBalanceReservePercent = requirePositiveDecimal(
    'LIVE_BALANCE_RESERVE_PERCENT',
    parsed.LIVE_BALANCE_RESERVE_PERCENT,
    true,
  );
  if (new Decimal(liveBalanceReservePercent).gte(100)) {
    throw new Error('LIVE_BALANCE_RESERVE_PERCENT должен быть меньше 100%.');
  }
  if (new Decimal(minEntryNotionalUsdt).gt(legNotionalUsdt)) {
    throw new Error('MIN_ENTRY_NOTIONAL_USDT не может быть выше LEG_NOTIONAL_USDT.');
  }
  if (parsed.START_TRADING_MODE === 'live') {
    const missing = enabledExchangeIds.filter((id) => !credentials[id]);
    if (missing.length > 0) {
      throw new Error(`Для live-режима отсутствуют ключи: ${missing.join(', ')}.`);
    }
    if (!parsed.LIVE_SYMBOL_ALLOWLIST.trim()) {
      throw new Error('Live-режим требует непустой LIVE_SYMBOL_ALLOWLIST с проверенными активами.');
    }
  }

  return {
    enabledExchangeIds,
    maxWatchedExchanges: parsed.MAX_WATCHED_EXCHANGES,
    maxConcurrentPositions: parsed.MAX_CONCURRENT_POSITIONS,
    exchanges: exchangeSpecsForIds(enabledExchangeIds),
    topCoinsLimit: parsed.TOP_COINS_LIMIT,
    orderBookLimit: parsed.ORDER_BOOK_LIMIT,
    staleAfterMs: parsed.STALE_AFTER_MS,
    renderIntervalMs: parsed.RENDER_INTERVAL_MS,
    snapshotWaitMs: parsed.SNAPSHOT_WAIT_MS,
    liveValidatedExchangeIds,
    liveAccountLayouts,
    webHost: parsed.WEB_HOST,
    webPort: parsed.WEB_PORT,
    publicOrigin: parsed.PUBLIC_ORIGIN.replace(/\/$/, ''),
    dashboardLocalOnly: parsed.DASHBOARD_LOCAL_ONLY === 'true',
    ...(parsed.DASHBOARD_AUTH_USER || parsed.DASHBOARD_AUTH_PASSWORD ? {dashboardAuth: {
      username: parsed.DASHBOARD_AUTH_USER ?? '', password: parsed.DASHBOARD_AUTH_PASSWORD ?? '',
    }} : {}),
    coinGeckoApiKey: apiKey,
    coinGeckoBaseUrl: parsed.COINGECKO_BASE_URL.replace(/\/$/, ''),
    plainOutput: parsed.PLAIN_OUTPUT === 'true' || !process.stdout.isTTY,
    databasePath: resolve(process.cwd(), parsed.DATABASE_PATH),
    startTradingMode: parsed.START_TRADING_MODE,
    maxTradingMode: parsed.MAX_TRADING_MODE,
    autoStartEntries: parsed.AUTO_START_ENTRIES === 'true',
    liveTradingAllowed,
    entryThresholdPercent,
    minExpectedProfitUsdt: parseMinimumExpectedProfitUsdt(parsed.MIN_EXPECTED_PROFIT_USDT),
    maxEntrySpreadPercent,
    exitThresholdPercent: parseExitThresholdPercent(parsed.EXIT_THRESHOLD_PERCENT),
    legNotionalUsdt,
    paperStartingBalanceUsdt,
    minEntryNotionalUsdt,
    spotTakerFeePercent: requirePositiveDecimal('SPOT_TAKER_FEE_PERCENT', parsed.SPOT_TAKER_FEE_PERCENT, true),
    futuresTakerFeePercent: requirePositiveDecimal('FUTURES_TAKER_FEE_PERCENT', parsed.FUTURES_TAKER_FEE_PERCENT, true),
    safetyBufferPercent: requirePositiveDecimal('SAFETY_BUFFER_PERCENT', parsed.SAFETY_BUFFER_PERCENT, true),
    maxSlippagePercent: requirePositiveDecimal('MAX_SLIPPAGE_PERCENT', parsed.MAX_SLIPPAGE_PERCENT, true),
    liveBalanceReservePercent,
    maxPositionMs: parsed.MAX_POSITION_MS,
    cooldownMs: parsed.COOLDOWN_MS,
    scanIntervalMs: parsed.SCAN_INTERVAL_MS,
    maxDailyLossUsdt: requirePositiveDecimal('MAX_DAILY_LOSS_USDT', parsed.MAX_DAILY_LOSS_USDT),
    maxConsecutiveAborts: parsed.MAX_CONSECUTIVE_ABORTS,
    min24hQuoteVolumeUsdt: requirePositiveDecimal('MIN_24H_QUOTE_VOLUME_USDT', parsed.MIN_24H_QUOTE_VOLUME_USDT, true),
    candidateFilterStrength: parsed.CANDIDATE_FILTER_STRENGTH,
    liveSymbolAllowlist: parsed.LIVE_SYMBOL_ALLOWLIST
      .split(',')
      .map((symbol) => symbol.trim().toUpperCase())
      .filter(Boolean),
    credentials,
  };
}
