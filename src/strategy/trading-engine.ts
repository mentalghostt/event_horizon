import { createHash, randomUUID } from 'node:crypto';

import { Decimal } from 'decimal.js';
import {FeedDeadlineError} from '../services/feed-lifecycle.js';

import {
  exchangeSpecsForIds,
  PAPER_LEG_NOTIONAL_MAX_USDT,
  PAPER_LEG_NOTIONAL_MIN_USDT,
  PAPER_STARTING_BALANCE_MAX_USDT,
  PAPER_STARTING_BALANCE_MIN_USDT,
  parseEnabledExchangeIds,
  parseCandidateEntryThresholdPercent,
  parseEntryNotionalUsdt,
  parseExitThresholdPercent,
  parseMaximumEntrySpreadPercent,
  parseMinimumExpectedProfitUsdt,
  parsePaperLegNotionalUsdt,
  parsePaperStartingBalanceUsdt,
  SUPPORTED_EXCHANGE_IDS,
  type AppConfig,
} from '../config.js';
import {
  assessEntry,
  executableVwap,
  calculateExitSpreadPercent,
  quoteExecutableEntryForLegNotional,
  type ArbitrageCandidate,
  type ExecutableEntryQuote,
  type ExecutionAssessment,
} from '../domain/arbitrage.js';
import {
  DEFAULT_RESCUE_PNL_TOLERANCE_USDT,
  parseRescuePnlToleranceUsdt,
  selectAutomaticPositionCloseReason,
  type AutomaticPositionCloseReason,
} from '../domain/position-exit.js';
import { calculateExitSliceAccounting } from '../domain/position-exit-accounting.js';
import { calculateSpreadPercent } from '../domain/price.js';
import { assertFreshBookPair, readFreshBookPair } from '../domain/order-book.js';
import {DEFAULT_CAPITAL_RISK_SETTINGS, createPositionRiskPlan, parseCapitalRiskSettings,
  remainingPositionBudget, walletEntryCapacity, type CapitalRiskSettings, type PositionRiskPlan} from '../domain/capital-risk.js';
import {
  DEFAULT_AUTO_BLACKLIST_SETTINGS,
  DEFAULT_ENTRY_STRATEGY_SETTINGS,
  parseAutoBlacklistSettings,
  parseAutoSaveSettings,
  parseEntryStrategySettings,
  viableStagedFractions,
  type AutoBlacklistSettings,
  type AutoSaveSettings,
  type EntryStrategySettings,
} from '../domain/strategy-settings.js';
import {
  advancePositionScale,
  calculatePositionScaleStatistics,
  DEFAULT_POSITION_SCALE_LEG_NOTIONAL_USDT,
  POSITION_SCALE_COOLDOWN_MS,
  POSITION_SCALE_LOOKBACK_MS,
  POSITION_SCALE_MAX_ADDITIONS,
  POSITION_SCALE_MAX_REVERSAL_DROP_PERCENT,
  POSITION_SCALE_MIN_EPISODES,
  POSITION_SCALE_MIN_VALID_SAMPLES,
  POSITION_SCALE_SAMPLE_INTERVAL_MS,
  POSITION_SCALE_SAMPLE_RETENTION_MS,
  POSITION_SCALE_STATS_REFRESH_MS,
  type PositionScaleState,
  type PositionScaleStatistics,
} from '../domain/position-scale.js';
import { SlotFsm } from '../domain/slot-fsm.js';
import { OrderGateway, type OrderFill, type OrderRequest } from '../execution/order-gateway.js';
import { StructuredLogger } from '../observability/logger.js';
import {redactText} from '../observability/redact.js';
import {collectMarketCoverage,PassiveEpisodeTracker} from '../domain/market-observatory.js';
import {
  TradingRepository,
  type AutoBlacklistEntry,
  type AutoBlacklistRouteEntry,
  type StoredPosition,
  type TradeHistoryItem,
  type TradeStatistics,
  type EquityHistoryPoint,
  type RouteProfitabilityRow,
  type VenueRoleProfitabilityRow,
} from '../persistence/trading-repository.js';
import {
  CcxtMarketDataService,
  PublicOrderBookUnavailableError,
  withDeadline,
} from '../services/ccxt-market-data.js';
import { MarketState } from '../services/market-state.js';
import type { CandidateFilterStrength, ExchangeSpec, MarketLike, TradingMode } from '../types.js';
import {
  AUTO_BLACKLIST_APPROVAL_PROTECTION_MS,
  AUTO_BLACKLIST_DEFAULT_DURATION_MINUTES,
  AUTO_BLACKLIST_MAX_DURATION_MINUTES,
  AUTO_BLACKLIST_MIN_ASSESSMENTS,
  AUTO_BLACKLIST_MIN_DOMINANT_STRUCTURAL_REJECTIONS,
  AUTO_BLACKLIST_MIN_DURATION_MINUTES,
  AUTO_BLACKLIST_WINDOW_MS,
  evaluateAutoBlacklist,
  structuralRejectionLabel,
} from './auto-blacklist.js';
import { orderCandidatesForAssessment } from './candidate-queue.js';
import {
  CANDIDATE_FILTER_STRENGTHS,
  candidateFilterProfile,
  parseManualAssessmentSettings,
  type ManualAssessmentSettings,
  type CandidateFilterProfile,
} from './candidate-filter.js';
import {
  buildPaperExchangeBalances,
  type ExchangeBalanceSnapshot,
  type ExchangeLegBalanceSnapshot,
} from './exchange-balances.js';
import {
  advanceTrailingEntry,
  MAX_TRAILING_ENTRY_WATCHES,
  TRAILING_ENTRY_MAX_OBSERVATION_MS,
  TRAILING_ENTRY_REVERSAL_CONFIRMATIONS,
  TRAILING_ENTRY_REVERSAL_DROP_PERCENT,
  TRAILING_ENTRY_STALE_TIMEOUT_MS,
  type TrailingEntryObservation,
} from './trailing-entry.js';

const MODE_RANK: Readonly<Record<TradingMode, number>> = { shadow: 0, paper: 1, live: 2 };
const MIN_CONCURRENT_POSITIONS = 1;
const MAX_CONCURRENT_POSITIONS = 10;
const FUNDING_REFRESH_MS = 60_000;
const COIN_SYMBOL_PATTERN = /^[A-Z0-9][A-Z0-9._-]{0,19}$/;
const SIGNAL_PENDING_TTL_MS = 30_000;
const ASSESSMENT_CONCURRENCY = 2;
// Claim only work that can start now. Queuing 5 checking rows behind 2 readers
// could spend their entire TTL before the third batch ever started.
const MAX_ASSESSMENTS_PER_TICK = ASSESSMENT_CONCURRENCY;
const CANDIDATE_ASSESSMENT_TIMEOUT_MS = 25_000;
const ASSESSMENT_EXCHANGE_COOLDOWN_MS = 60_000;
const LIVE_BALANCE_REFRESH_MS = 15_000;
const PAIR_REENTRY_DEBOUNCE_MS = 60_000;
const KNOWN_FAILURE_BACKOFF_STEPS_MS = [30_000, 60_000, 120_000, 300_000] as const;

class CandidateAssessmentTimeoutError extends Error {
  override readonly name = 'CandidateAssessmentTimeoutError';
}

export interface ActivePositionMetrics {
  readonly positionId: string;
  readonly checkedAt: number;
  readonly exitSpreadPercent: string;
  readonly spotExitVwap: string;
  readonly futuresExitVwap: string;
  readonly grossPnlUsdt: string;
  readonly feesUsdt: string;
  readonly feesVerified: boolean;
  readonly fundingPnlUsdt: string;
  readonly netPnlUsdt: string;
  readonly fundingEventCount: number;
  readonly fundingSource: 'private-ledger' | 'public-rate-history-estimate' | 'unavailable';
  readonly fundingUpdatedAt: number;
  readonly scaleSampleLegNotionalUsdt: string;
  readonly scaleSampleValid: boolean;
  readonly scaleAddSpreadPercent?: string;
  readonly scaleAddSpotVwap?: string;
  readonly scaleAddFuturesVwap?: string;
  readonly scaleAddQuantity?: string;
}

export class TradingControlError extends Error {
  override readonly name = 'TradingControlError';
}

function parseMaxConcurrentPositions(value: string | number): number {
  const parsed = typeof value === 'number' ? value : Number(value.trim());
  if (!Number.isSafeInteger(parsed) || parsed < MIN_CONCURRENT_POSITIONS || parsed > MAX_CONCURRENT_POSITIONS) {
    throw new Error(
      `Максимум активных позиций должен быть целым числом ${MIN_CONCURRENT_POSITIONS}–${MAX_CONCURRENT_POSITIONS}.`,
    );
  }
  return parsed;
}

interface FundingAdjustment {
  readonly positionId: string;
  readonly checkedAt: number;
  readonly pnlUsdt: string;
  readonly eventCount: number;
  readonly source: ActivePositionMetrics['fundingSource'];
}

interface PositionPnlBreakdown {
  readonly grossPnlUsdt: string;
  readonly feesUsdt: string;
  readonly feesVerified: boolean;
  readonly fundingPnlUsdt: string;
  readonly spotNetPnlUsdt: string;
  readonly futuresNetPnlUsdt: string;
  readonly netPnlUsdt: string;
}

interface PositionExitPlan {
  readonly validUntil: number;
  readonly position: StoredPosition;
  readonly spotExitVwap: string;
  readonly futuresExitVwap: string;
  readonly closeReason: AutomaticPositionCloseReason;
  readonly fundingPnlUsdt: string;
}

interface PositionScalePlan {
  readonly position: StoredPosition;
  readonly statistics: PositionScaleStatistics;
  readonly currentSpreadPercent: string;
  readonly requiredSpreadPercent: string;
  readonly triggerType: 'staged' | 'statistical' | 'manual';
}

interface PositionScaleAssessment {
  readonly candidate: ArbitrageCandidate;
  readonly assessment: ExecutionAssessment;
}

export interface ManualPositionScalePreview {
  readonly confirmationId: string;
  readonly expiresAt: number;
  readonly positionId: string;
  readonly mode: TradingMode;
  readonly coinSymbol: string;
  readonly spotDirection: string;
  readonly futuresDirection: string;
  readonly requestedLegNotionalUsdt: string;
  readonly maximumAllowedLegNotionalUsdt: string;
  readonly executableSpreadPercent: string;
  readonly spotEntryNotionalUsdt: string;
  readonly futuresEntryNotionalUsdt: string;
  readonly expectedNetProfitUsdt: string;
  readonly newSpotEntryPrice: string;
  readonly newFuturesEntryPrice: string;
  readonly newBlendedEntrySpreadPercent: string;
  readonly confirmationPhrase?: string;
}

interface StoredManualPositionScalePreview {
  readonly preview: ManualPositionScalePreview;
  readonly positionFingerprint: string;
}

interface PositionInspectionResult {
  readonly exitPlan?: PositionExitPlan;
  readonly scalePlan?: PositionScalePlan;
}

interface ClaimedCandidate {
  readonly candidate: ArbitrageCandidate;
  readonly signalId: string;
}

interface CandidateAssessmentResult extends ClaimedCandidate {
  readonly assessment?: ExecutionAssessment;
}

interface TrailingEntryWatch extends TrailingEntryObservation {
  readonly signalId: string;
  readonly candidate: ArbitrageCandidate;
  readonly lastObservedAt: number;
}

export interface TradingEngineSnapshot {
  readonly capitalRiskSettings: CapitalRiskSettings;
  readonly positionRiskPlans: Readonly<Record<string, PositionRiskPlan>>;
  readonly mode: TradingMode;
  readonly maxMode: TradingMode;
  readonly entriesEnabled: boolean;
  readonly liveTradingAllowed: boolean;
  readonly slotState: string;
  readonly entryThresholdPercent: string;
  readonly minExpectedProfitUsdt: string;
  readonly maxEntrySpreadPercent: string;
  readonly exitThresholdPercent: string;
  readonly legNotionalUsdt: string;
  readonly minEntryNotionalUsdt: string;
  readonly paperMinEntryNotionalUsdt: string;
  readonly liveMinEntryNotionalUsdt: string;
  readonly minEntryNotionalMinUsdt: string;
  readonly minEntryNotionalMaxUsdt: string;
  readonly minEntryNotionalEditable: boolean;
  readonly sizingCeiling: 'configured-max' | 'live-balances';
  readonly liveBalanceReservePercent: string;
  readonly paperLegNotionalUsdt: string;
  readonly paperLegNotionalMinUsdt: string;
  readonly paperLegNotionalMaxUsdt: string;
  readonly paperLegNotionalEditable: boolean;
  readonly paperStartingBalanceUsdt: string;
  readonly paperStartingBalanceMinUsdt: string;
  readonly paperStartingBalanceMaxUsdt: string;
  readonly paperStartingBalanceEditable: boolean;
  readonly balanceSource: 'paper-simulation' | 'live-private-api' | 'unavailable';
  readonly exchangeBalances: readonly ExchangeBalanceSnapshot[];
  readonly candidateFilterStrength: CandidateFilterStrength;
  readonly candidateFilterStrengths: readonly CandidateFilterStrength[];
  readonly candidateFilterEditable: boolean;
  readonly candidateFilterProfile: CandidateFilterProfile;
  readonly candidateFilterProfiles: Readonly<Record<CandidateFilterStrength, CandidateFilterProfile>>;
  readonly candidateFilterLockedChecks: readonly string[];
  readonly watchedExchanges: readonly string[];
  readonly availableExchanges: readonly string[];
  readonly maxWatchedExchanges: number;
  readonly watchedExchangeLimitEnabled: boolean;
  readonly exchangeChangesAllowed: boolean;
  readonly blacklistedCoins: readonly string[];
  readonly autoBlacklistedCoins: readonly AutoBlacklistEntry[];
  readonly autoBlacklistedRoutes: readonly AutoBlacklistRouteEntry[];
  readonly autoBlacklistDurationMinutes: number;
  readonly autoBlacklistWindowMinutes: number;
  readonly autoBlacklistMinAssessments: number;
  readonly autoBlacklistMinStructuralRejections: number;
  readonly autoBlacklistSettings: AutoBlacklistSettings;
  readonly autoSaveSettings: AutoSaveSettings;
  readonly entryStrategySettings: EntryStrategySettings;
  readonly trailingEntryActiveWatches: number;
  readonly trailingEntryMaxWatches: number;
  readonly trailingEntryReversalDropPercent: string;
  readonly trailingEntryReversalConfirmations: number;
  readonly trailingEntryMinimumObservationMs: number;
  readonly trailingEntryRequiredHighEpisodes: number;
  readonly trailingEntryMaxObservationMs: number;
  readonly availableCoins: readonly string[];
  readonly activePositions: readonly StoredPosition[];
  readonly activePositionMetricsList: readonly ActivePositionMetrics[];
  readonly positionScaleStatisticsList: readonly PositionScaleStatistics[];
  readonly positionScaleSampleIntervalMs: number;
  readonly positionScaleMinValidSamples: number;
  readonly positionScaleMinEpisodes: number;
  readonly positionScaleMaxAdditions: number;
  readonly positionScalePaperOnly: boolean;
  readonly maxConcurrentPositions: number;
  readonly minConcurrentPositions: number;
  readonly maxConcurrentPositionsLimit: number;
  readonly maxConcurrentPositionsEditable: boolean;
  readonly availablePositionSlots: number;
  readonly activePosition?: StoredPosition;
  readonly activePositionMetrics?: ActivePositionMetrics;
  readonly recentSignals: ReturnType<TradingRepository['recentSignals']>;
  readonly venueSignalCounts: ReturnType<TradingRepository['venueSignalCounts']>;
  readonly realizedPnlToday: string;
  readonly dailyLossLimitPnl: string;
  readonly paperDailyLossResetUsdt: string;
  readonly tradeStatistics: TradingStatisticsSnapshot;
  readonly lastError?: string;
}

export type DashboardMarketView = 'prices' | 'deltas';

export interface DashboardMarketViewSnapshot {
  readonly availableExchanges: readonly string[];
  readonly prices: readonly string[];
  readonly deltas: readonly string[];
  readonly changesAllowed: boolean;
}

export interface ModeTradeStatistics {
  readonly today: TradeStatistics;
  readonly sevenDays: TradeStatistics;
  readonly all: TradeStatistics;
  readonly recentTrades: readonly TradeHistoryItem[];
}

export interface TradingStatisticsSnapshot {
  readonly calculatedAt: number;
  readonly source: 'sqlite-closed-positions';
  readonly paper: ModeTradeStatistics;
  readonly live: ModeTradeStatistics;
  readonly equityHistory: Readonly<Record<'paper' | 'live', readonly EquityHistoryPoint[]>>;
  readonly routeProfitability: Readonly<Record<'paper' | 'live', readonly RouteProfitabilityRow[]>>;
  readonly venueRoleProfitability: Readonly<Record<'paper' | 'live', readonly VenueRoleProfitabilityRow[]>>;
}

interface NormalizedHedgeAmount {
  readonly baseQuantity: string;
  readonly spotAmount: string;
  readonly futuresAmount: string;
  readonly contractSize: string;
}

export class TradingEngine {
  readonly #config: AppConfig;
  readonly #state: MarketState;
  readonly #marketData: CcxtMarketDataService;
  readonly #repository: TradingRepository;
  readonly #gateway: OrderGateway;
  readonly #logger: StructuredLogger;
  readonly #fsm: SlotFsm;
  #exchanges: ExchangeSpec[];
  #dashboardPriceExchangeIds: string[];
  #dashboardDeltaExchangeIds: string[];
  #paperLegNotionalUsdt: string;
  #maxConcurrentPositions: number;
  #paperStartingBalanceUsdt: string;
  #candidateFilterStrength: CandidateFilterStrength;
  #manualAssessmentSettings: ManualAssessmentSettings;
  #capitalRiskSettings: CapitalRiskSettings;
  #entryThresholdPercent: string;
  #maxEntrySpreadPercent: string;
  #minExpectedProfitUsdt: string;
  #paperMinEntryNotionalUsdt: string;
  #liveMinEntryNotionalUsdt: string;
  #mode: TradingMode;
  #entriesEnabled: boolean;
  #lastError: string | undefined;
  #timer: NodeJS.Timeout | undefined;
  #tickRunning = false;
  #stopping = false;
  #assessmentTask: Promise<void> | undefined;
  #lastRetentionAt = 0;
  readonly #passiveEpisodes = new PassiveEpisodeTracker(randomUUID());
  #recheckedResults: CandidateAssessmentResult[] | undefined;
  #lastCoverageAt = 0;
  #lastObserverReadAt = 0;
  #observerCursor = 0;
  #observerReadTask: Promise<void> | undefined;
  readonly #forceExitPositionIds = new Set<string>();
  #consecutiveAborts = 0;
  #activePositions: StoredPosition[];
  readonly #activePositionMetrics = new Map<string, ActivePositionMetrics>();
  readonly #positionScaleStatistics = new Map<string, PositionScaleStatistics>();
  readonly #lastPositionScaleSampleAt = new Map<string, number>();
  readonly #lastPositionScaleStatsAt = new Map<string, number>();
  readonly #fundingAdjustmentCache = new Map<string, FundingAdjustment>();
  readonly #fundingRefreshPositionIds = new Set<string>();
  #statisticsCache: TradingStatisticsSnapshot | undefined;
  readonly #lastHourlyBalanceBucket = new Map<TradingMode, number>();
  #liveExchangeBalances: ExchangeBalanceSnapshot[] = [];
  #liveBalanceRefreshStartedAt = 0;
  #liveBalanceRefreshRunning = false;
  #reconfiguringExchanges = false;
  #reconfiguringMarketViews = false;
  readonly #blacklistedCoinSymbols: Set<string>;
  readonly #autoBlacklistedCoins = new Map<string, AutoBlacklistEntry>();
  readonly #autoBlacklistedRoutes = new Map<string, AutoBlacklistRouteEntry>();
  #autoBlacklistDurationMinutes: number;
  #autoBlacklistSettings: AutoBlacklistSettings;
  #autoSaveSettings: AutoSaveSettings;
  #entryStrategySettings: EntryStrategySettings;
  readonly #lastAssessmentAtByCoin = new Map<string, number>();
  readonly #assessmentExchangeUnavailableUntil = new Map<string, number>();
  readonly #entryFailureBackoffs = new Map<string, { readonly count: number; readonly until: number }>();
  readonly #pairReentryDebounceUntil = new Map<string, number>();
  readonly #trailingEntryWatches = new Map<string, TrailingEntryWatch>();
  readonly #manualScalePreviews = new Map<string, StoredManualPositionScalePreview>();

  constructor(options: {
    readonly config: AppConfig;
    readonly state: MarketState;
    readonly marketData: CcxtMarketDataService;
    readonly repository: TradingRepository;
    readonly gateway: OrderGateway;
    readonly logger: StructuredLogger;
    readonly tradingExchanges?: readonly ExchangeSpec[];
    readonly dashboardExchangeSelections?: {
      readonly prices: readonly string[];
      readonly deltas: readonly string[];
    };
  }) {
    this.#config = options.config;
    this.#state = options.state;
    this.#marketData = options.marketData;
    this.#repository = options.repository;
    this.#gateway = options.gateway;
    this.#logger = options.logger;
    this.#capitalRiskSettings = parseCapitalRiskSettings(this.#repository.initializeCapitalRiskSettings(DEFAULT_CAPITAL_RISK_SETTINGS));
    this.#manualAssessmentSettings = parseManualAssessmentSettings(
      this.#repository.initializeManualAssessmentSettings({
        safetyBufferPercent: this.#config.safetyBufferPercent,
        maxSlippagePercent: this.#config.maxSlippagePercent,
        min24hQuoteVolumeUsdt: this.#config.min24hQuoteVolumeUsdt,
      }),
    );
    this.#exchanges = [...(options.tradingExchanges ?? this.#marketData.exchanges)];
    const defaultExchangeIds = this.#exchanges
      .filter((exchange) => exchange.marketType === 'spot')
      .map((exchange) => exchange.id);
    const dashboardSelections = options.dashboardExchangeSelections
      ?? this.#repository.initializeDashboardWatchedExchanges(defaultExchangeIds);
    this.#dashboardPriceExchangeIds = [...dashboardSelections.prices];
    this.#dashboardDeltaExchangeIds = [...dashboardSelections.deltas];
    const defaultAutoSaveSettings: AutoSaveSettings = {
      enabled: true,
      afterMinutes: Math.max(1, Math.round(this.#config.maxPositionMs / 60_000)),
      defaultToleranceUsdt: DEFAULT_RESCUE_PNL_TOLERANCE_USDT,
    };
    try {
      this.#autoSaveSettings = parseAutoSaveSettings(
        this.#repository.initializeAutoSaveSettings(defaultAutoSaveSettings),
      );
    } catch {
      this.#autoSaveSettings = defaultAutoSaveSettings;
      this.#repository.setAutoSaveSettings(this.#autoSaveSettings);
    }
    try {
      this.#entryStrategySettings = parseEntryStrategySettings(
        this.#repository.initializeEntryStrategySettings(DEFAULT_ENTRY_STRATEGY_SETTINGS),
      );
    } catch {
      this.#entryStrategySettings = DEFAULT_ENTRY_STRATEGY_SETTINGS;
      this.#repository.setEntryStrategySettings(this.#entryStrategySettings);
    }
    const legacyBlacklistDuration = this.#repository.initializeAutoBlacklistDurationMinutes(
      AUTO_BLACKLIST_DEFAULT_DURATION_MINUTES,
    );
    try {
      const savedBlacklist = this.#repository.initializeAutoBlacklistSettings({
        ...DEFAULT_AUTO_BLACKLIST_SETTINGS, durationMinutes: legacyBlacklistDuration,
      });
      this.#autoBlacklistSettings = parseAutoBlacklistSettings({
        ...savedBlacklist, minimumRoutesForCoinBlock: Math.max(2, savedBlacklist.minimumRoutesForCoinBlock),
      });
      if (savedBlacklist.minimumRoutesForCoinBlock < 2) this.#repository.setAutoBlacklistSettings(this.#autoBlacklistSettings);
    } catch {
      this.#autoBlacklistSettings = {
        ...DEFAULT_AUTO_BLACKLIST_SETTINGS,
        durationMinutes: AUTO_BLACKLIST_DEFAULT_DURATION_MINUTES,
      };
      this.#repository.setAutoBlacklistSettings(this.#autoBlacklistSettings);
    }
    this.#blacklistedCoinSymbols = new Set(
      this.#repository.blacklistedCoins().map((symbol) => symbol.toUpperCase()),
    );
    const savedAutoBlacklistDuration = this.#autoBlacklistSettings.durationMinutes;
    if (
      Number.isSafeInteger(savedAutoBlacklistDuration)
      && savedAutoBlacklistDuration >= AUTO_BLACKLIST_MIN_DURATION_MINUTES
      && savedAutoBlacklistDuration <= AUTO_BLACKLIST_MAX_DURATION_MINUTES
    ) {
      this.#autoBlacklistDurationMinutes = savedAutoBlacklistDuration;
    } else {
      this.#autoBlacklistDurationMinutes = AUTO_BLACKLIST_DEFAULT_DURATION_MINUTES;
      this.#repository.setAutoBlacklistDurationMinutes(this.#autoBlacklistDurationMinutes);
    }
    for (const entry of this.#repository.activeAutoBlacklist()) {
      this.#autoBlacklistedCoins.set(entry.symbol.toUpperCase(), entry);
    }
    for (const entry of this.#repository.activeAutoBlacklistRoutes()) {
      if (!entry.dryRun) this.#autoBlacklistedRoutes.set(this.#autoBlacklistRouteKey(entry), entry);
    }
    const savedPaperLegNotional = this.#repository.initializePaperLegNotional(
      this.#config.legNotionalUsdt,
    );
    try {
      this.#paperLegNotionalUsdt = parsePaperLegNotionalUsdt(savedPaperLegNotional);
    } catch {
      this.#paperLegNotionalUsdt = this.#config.legNotionalUsdt;
      this.#repository.setPaperLegNotional(this.#paperLegNotionalUsdt);
    }
    const savedPaperStartingBalance = this.#repository.initializePaperStartingBalance(
      this.#config.paperStartingBalanceUsdt,
    );
    try {
      this.#paperStartingBalanceUsdt = parsePaperStartingBalanceUsdt(savedPaperStartingBalance);
    } catch {
      this.#paperStartingBalanceUsdt = this.#config.paperStartingBalanceUsdt;
      this.#repository.setPaperStartingBalance(this.#paperStartingBalanceUsdt);
    }
    const savedMaxConcurrentPositions = this.#repository.initializeMaxConcurrentPositions(
      this.#config.maxConcurrentPositions,
    );
    try {
      this.#maxConcurrentPositions = parseMaxConcurrentPositions(savedMaxConcurrentPositions);
    } catch {
      this.#maxConcurrentPositions = this.#config.maxConcurrentPositions;
      this.#repository.setMaxConcurrentPositions(this.#maxConcurrentPositions);
    }
    this.#candidateFilterStrength = this.#repository.initializeCandidateFilterStrength(
      this.#config.candidateFilterStrength,
    );
    const candidateThresholds = this.#repository.initializeCandidateThresholdSettings(
      this.#config.entryThresholdPercent,
      this.#config.maxEntrySpreadPercent,
      this.#config.minExpectedProfitUsdt,
    );
    try {
      this.#maxEntrySpreadPercent = parseMaximumEntrySpreadPercent(
        candidateThresholds.maxEntrySpreadPercent,
      );
      this.#entryThresholdPercent = parseCandidateEntryThresholdPercent(
        candidateThresholds.entryThresholdPercent,
        this.#maxEntrySpreadPercent,
      );
      this.#minExpectedProfitUsdt = parseMinimumExpectedProfitUsdt(
        candidateThresholds.minExpectedProfitUsdt,
      );
    } catch {
      this.#entryThresholdPercent = this.#config.entryThresholdPercent;
      this.#maxEntrySpreadPercent = this.#config.maxEntrySpreadPercent;
      this.#minExpectedProfitUsdt = this.#config.minExpectedProfitUsdt;
      this.#repository.setCandidateThresholdSettings({
        entryThresholdPercent: this.#entryThresholdPercent,
        maxEntrySpreadPercent: this.#maxEntrySpreadPercent,
        minExpectedProfitUsdt: this.#minExpectedProfitUsdt,
      });
    }
    const savedPaperMinimum = this.#repository.initializeMinEntryNotional('paper', this.#config.minEntryNotionalUsdt);
    const savedLiveMinimum = this.#repository.initializeMinEntryNotional('live', this.#config.minEntryNotionalUsdt);
    try {
      this.#paperMinEntryNotionalUsdt = parseEntryNotionalUsdt(savedPaperMinimum);
      if (new Decimal(this.#paperMinEntryNotionalUsdt).gt(this.#paperLegNotionalUsdt)) {
        throw new Error('Сохранённый Paper-минимум выше максимума.');
      }
    } catch {
      this.#paperMinEntryNotionalUsdt = Decimal.min(
        this.#config.minEntryNotionalUsdt,
        this.#paperLegNotionalUsdt,
      ).toString();
      this.#repository.setMinEntryNotional('paper', this.#paperMinEntryNotionalUsdt);
    }
    try {
      this.#liveMinEntryNotionalUsdt = parseEntryNotionalUsdt(savedLiveMinimum);
    } catch {
      this.#liveMinEntryNotionalUsdt = this.#config.minEntryNotionalUsdt;
      this.#repository.setMinEntryNotional('live', this.#liveMinEntryNotionalUsdt);
    }
    const runtime = this.#repository.initializeRuntime(
      this.#config.startTradingMode,
      this.#config.autoStartEntries,
    );
    // Конфигурация запуска имеет приоритет над сохранённым UI-состоянием:
    // после перезапуска процесс не должен неожиданно вернуться в более опасный режим.
    this.#mode = this.#config.startTradingMode;
    this.#entriesEnabled = this.#config.autoStartEntries;
    this.#repository.setMode(this.#mode);
    this.#repository.setEntriesEnabled(this.#entriesEnabled);
    this.#fsm = new SlotFsm(runtime.slotState);
    this.#lastError = runtime.lastError;
    if (this.#autoSaveSettings.enabled) {
      this.#repository.backfillOpenPositionAutoSaveAt(this.#autoSaveSettings.afterMinutes);
    }
    this.#activePositions = this.#repository.activePositions();
    const activeModes = [...new Set(this.#activePositions.map((position) => position.mode))];
    if (
      activeModes.length === 1
      && activeModes[0] === 'paper'
      && MODE_RANK.paper <= MODE_RANK[this.#config.maxTradingMode]
    ) {
      // Открытая Paper-позиция должна продолжить сопровождение в том же режиме,
      // даже если безопасный START_TRADING_MODE после рестарта равен shadow.
      // Новые входы при этом всегда остаются выключенными.
      this.#mode = 'paper';
      this.#entriesEnabled = false;
      this.#repository.setMode('paper');
      this.#repository.setEntriesEnabled(false);
      this.#logger.warn('paper-mode-restored-for-open-positions', {
        positions: this.#activePositions.length,
      });
    }
  }

  async initialize(): Promise<void> {
    this.#repository.pruneSignals(Date.now() - 30 * 86_400_000);
    this.#repository.prunePositionMarketSamples(Date.now() - POSITION_SCALE_SAMPLE_RETENTION_MS);
    this.#repository.expireTrailingSignals(
      'Наблюдение отменено при перезапуске; требуется новый полный assessment.',
    );
    await this.#gateway.initialize();
    if (this.#repository.unresolvedExecutionCount('live') > 0) {
      this.#entriesEnabled = false;
      this.#repository.setEntriesEnabled(false);
      this.#lastError = 'Обнаружены неподтверждённые Live-ордера: требуется reconciliation до возобновления входов.';
      this.#moveToRecovering(this.#activePositions[0]?.id ?? '', this.#lastError);
      return;
    }
    this.#requestLiveBalanceRefresh(Date.now());
    if (this.#activePositions.some((position) => position.mode === 'live')) {
      this.#entriesEnabled = false;
      this.#repository.setEntriesEnabled(false);
      if (this.#fsm.state !== 'RECOVERING') {
        this.#moveToRecovering(this.#activePositions[0]?.id ?? '', 'Проверка биржевых позиций после перезапуска.');
      }
      for (const position of this.#activePositions) {
        const reconciliation = await this.#gateway.reconcilePosition(position);
        if (!reconciliation.matched) {
          this.#lastError = `Reconciliation ${position.coinSymbol} не пройдена: ${reconciliation.message}`;
          this.#repository.setSlotError(this.#lastError);
          this.#transition('HALTED', position.id);
          return;
        }
        this.#repository.markPositionOpen(position.id);
      }
      this.#activePositions = this.#repository.activePositions();
      this.#transition('UNLOCKED');
    } else if (this.#activePositions.length === 0 && this.#fsm.state !== 'UNLOCKED') {
      this.#entriesEnabled = false;
      this.#repository.setEntriesEnabled(false);
      this.#recoverEmptySlot();
    } else if (
      this.#activePositions.length > 0
      && this.#activePositions.every((position) => position.state === 'open')
      && this.#fsm.state === 'IN_POSITION'
    ) {
      // Совместимость с прежней однослотовой версией: позиция остаётся открытой,
      // освобождается только глобальный execution-lock.
      this.#transition('UNLOCKED');
    } else if (
      this.#activePositions.length > 0
      && !['UNLOCKED', 'COOLDOWN'].includes(this.#fsm.state)
    ) {
      this.#entriesEnabled = false;
      this.#repository.setEntriesEnabled(false);
      this.#lastError = 'После перезапуска обнаружена незавершённая операция; автоматические входы заблокированы.';
      this.#moveToRecovering(this.#activePositions[0]?.id ?? '', this.#lastError);
    }
  }

  start(signal: AbortSignal): void {
    if (this.#timer) return;
    this.#stopping = false;
    this.#timer = setInterval(() => this.#runTickSafely(), this.#config.scanIntervalMs);
    signal.addEventListener('abort', () => this.stop(), { once: true });
    this.#runTickSafely();
  }

  stop(): void {
    this.#stopping = true;
    this.#entriesEnabled = false;
    this.#cancelTrailingWatches('Наблюдение отменено: процесс останавливается.');
    this.#repository.setEntriesEnabled(false);
    if (this.#timer) clearInterval(this.#timer);
    this.#timer = undefined;
  }

  get stopping(): boolean { return this.#stopping; }

  async drain(timeoutMs = 60_000): Promise<void> {
    this.stop();
    const deadline = Date.now() + timeoutMs;
    while (this.#tickRunning || this.#assessmentTask || this.#observerReadTask || this.#fundingRefreshPositionIds.size > 0 || this.#liveBalanceRefreshRunning) {
      if (Date.now() >= deadline) throw new Error('Shutdown drain истёк: БД нельзя закрывать до завершения задач. Persisted intents требуют проверки при рестарте.');
      await new Promise<void>(resolve => setTimeout(resolve,50));
    }
  }

  #runTickSafely(): void {
    void this.#tick().catch((error: unknown) => {
      const message = error instanceof Error ? error.message : String(error);
      this.#entriesEnabled = false;
      this.#repository.setEntriesEnabled(false);
      this.#lastError = message;
      this.#logger.error('trading-tick-failed', {
        message,
        slotState: this.#fsm.state,
        activePositions: this.#activePositions.length,
      });
    });
  }

  snapshot(now = Date.now()): TradingEngineSnapshot {
    const autoBlacklistedCoins = this.#activeAutoBlacklistEntries(now);
    const exchangeBalances = this.#exchangeBalances(now);
    const candidateProfile = this.#candidateProfile();
    return {
      mode: this.#mode,
      capitalRiskSettings: this.#capitalRiskSettings,
      positionRiskPlans: Object.fromEntries(this.#activePositions.map((p) => [p.id, this.#riskPlan(p)])),
      maxMode: this.#config.maxTradingMode,
      entriesEnabled: this.#entriesEnabled,
      liveTradingAllowed: this.#config.liveTradingAllowed,
      slotState: this.#fsm.state,
      entryThresholdPercent: this.#entryThresholdPercent,
      minExpectedProfitUsdt: this.#minExpectedProfitUsdt,
      maxEntrySpreadPercent: this.#maxEntrySpreadPercent,
      exitThresholdPercent: this.#config.exitThresholdPercent,
      legNotionalUsdt: this.#legNotionalForMode(),
      minEntryNotionalUsdt: this.#minEntryNotionalForMode(),
      paperMinEntryNotionalUsdt: this.#paperMinEntryNotionalUsdt,
      liveMinEntryNotionalUsdt: this.#liveMinEntryNotionalUsdt,
      minEntryNotionalMinUsdt: PAPER_LEG_NOTIONAL_MIN_USDT,
      minEntryNotionalMaxUsdt: this.#mode === 'paper'
        ? this.#paperLegNotionalUsdt
        : PAPER_LEG_NOTIONAL_MAX_USDT,
      minEntryNotionalEditable: (this.#mode === 'paper' || this.#mode === 'live')
        && !this.#entriesEnabled
        && this.#fsm.state === 'UNLOCKED'
        && this.#activePositions.length === 0,
      sizingCeiling: this.#mode === 'live' ? 'live-balances' : 'configured-max',
      liveBalanceReservePercent: this.#config.liveBalanceReservePercent,
      paperLegNotionalUsdt: this.#paperLegNotionalUsdt,
      paperLegNotionalMinUsdt: this.#paperMinEntryNotionalUsdt,
      paperLegNotionalMaxUsdt: PAPER_LEG_NOTIONAL_MAX_USDT,
      paperLegNotionalEditable: this.#mode === 'paper'
        && !this.#entriesEnabled
        && this.#fsm.state === 'UNLOCKED'
        && this.#activePositions.length === 0,
      paperStartingBalanceUsdt: this.#paperStartingBalanceUsdt,
      paperStartingBalanceMinUsdt: PAPER_STARTING_BALANCE_MIN_USDT,
      paperStartingBalanceMaxUsdt: PAPER_STARTING_BALANCE_MAX_USDT,
      paperStartingBalanceEditable: this.#mode === 'paper'
        && !this.#entriesEnabled
        && this.#fsm.state === 'UNLOCKED'
        && this.#activePositions.length === 0,
      balanceSource: this.#mode === 'paper'
        ? 'paper-simulation'
        : this.#mode === 'live' ? 'live-private-api' : 'unavailable',
      exchangeBalances,
      candidateFilterStrength: this.#candidateFilterStrength,
      candidateFilterStrengths: CANDIDATE_FILTER_STRENGTHS,
      candidateFilterEditable: !this.#entriesEnabled,
      candidateFilterProfile: candidateProfile,
      candidateFilterProfiles: {
        strict: this.#candidateProfile('strict'),
        balanced: this.#candidateProfile('balanced'),
        flexible: this.#candidateProfile('flexible'),
        manual: this.#candidateProfile('manual'),
      },
      candidateFilterLockedChecks: [
        'Свежесть BBO и полный REST L2 обеих ног',
        'Минимальный размер и свободные балансы каждой ноги',
        'Комиссии, funding и положительный net edge',
        'Минимальная ожидаемая чистая прибыль позиции',
        'Sanity-limit дельты и совпадение инструментов',
        'Нормализация количества и равенство хеджа',
      ],
      watchedExchanges: this.#exchanges
        .filter((exchange) => exchange.marketType === 'spot')
        .map((exchange) => exchange.id),
      availableExchanges: this.#availableExchangeIdsForMode(),
      maxWatchedExchanges: this.#maxWatchedExchangesForMode(),
      watchedExchangeLimitEnabled: this.#mode === 'live',
      exchangeChangesAllowed: !this.#entriesEnabled
        && this.#fsm.state === 'UNLOCKED'
        && this.#activePositions.length === 0
        && !this.#reconfiguringExchanges
        && !this.#reconfiguringMarketViews,
      blacklistedCoins: [...this.#blacklistedCoinSymbols],
      autoBlacklistedCoins,
      autoBlacklistedRoutes: this.#activeAutoBlacklistRoutes(now),
      autoBlacklistDurationMinutes: this.#autoBlacklistDurationMinutes,
      autoBlacklistWindowMinutes: AUTO_BLACKLIST_WINDOW_MS / 60_000,
      autoBlacklistMinAssessments: AUTO_BLACKLIST_MIN_ASSESSMENTS,
      autoBlacklistMinStructuralRejections: AUTO_BLACKLIST_MIN_DOMINANT_STRUCTURAL_REJECTIONS,
      autoBlacklistSettings: this.#autoBlacklistSettings,
      autoSaveSettings: this.#autoSaveSettings,
      entryStrategySettings: this.#entryStrategySettings,
      trailingEntryActiveWatches: this.#trailingEntryWatches.size,
      trailingEntryMaxWatches: MAX_TRAILING_ENTRY_WATCHES,
      trailingEntryReversalDropPercent: this.#entryStrategySettings.reversalDropPercent,
      trailingEntryReversalConfirmations: this.#entryStrategySettings.reversalConfirmations,
      trailingEntryMinimumObservationMs: this.#entryStrategySettings.minimumObservationMs,
      trailingEntryRequiredHighEpisodes: this.#entryStrategySettings.requiredHighEpisodes,
      trailingEntryMaxObservationMs: this.#entryStrategySettings.maximumWatchMs,
      availableCoins: this.#state.coins.map((coin) => coin.symbol.toUpperCase()),
      activePositions: this.#activePositions,
      activePositionMetricsList: this.#activePositions
        .map((position) => this.#activePositionMetrics.get(position.id))
        .filter((metrics): metrics is ActivePositionMetrics => metrics !== undefined),
      positionScaleStatisticsList: this.#activePositions
        .map((position) => this.#positionScaleStatistics.get(position.id))
        .filter((statistics): statistics is PositionScaleStatistics => statistics !== undefined),
      positionScaleSampleIntervalMs: POSITION_SCALE_SAMPLE_INTERVAL_MS,
      positionScaleMinValidSamples: POSITION_SCALE_MIN_VALID_SAMPLES,
      positionScaleMinEpisodes: POSITION_SCALE_MIN_EPISODES,
      positionScaleMaxAdditions: POSITION_SCALE_MAX_ADDITIONS,
      positionScalePaperOnly: true,
      maxConcurrentPositions: this.#maxConcurrentPositions,
      minConcurrentPositions: MIN_CONCURRENT_POSITIONS,
      maxConcurrentPositionsLimit: MAX_CONCURRENT_POSITIONS,
      maxConcurrentPositionsEditable: this.#fsm.state === 'UNLOCKED',
      availablePositionSlots: Math.max(0, this.#maxConcurrentPositions - this.#activePositions.length),
      ...(this.#activePositions[0] ? { activePosition: this.#activePositions[0] } : {}),
      ...(this.#activePositions[0] && this.#activePositionMetrics.get(this.#activePositions[0].id)
        ? { activePositionMetrics: this.#activePositionMetrics.get(this.#activePositions[0].id) as ActivePositionMetrics }
        : {}),
      recentSignals: this.#repository.recentSignals(200)
        .filter((signal) => !this.#blacklistedCoinSymbols.has(signal.coinSymbol.toUpperCase()))
        .slice(0, 20),
      venueSignalCounts: this.#repository.venueSignalCounts(now - 86_400_000),
      realizedPnlToday: this.#repository.realizedPnlToday(now, this.#mode),
      dailyLossLimitPnl: this.#repository.dailyLossLimitPnl(now, this.#mode),
      paperDailyLossResetUsdt: this.#mode === 'paper' ? this.#repository.paperDailyLossResetUsdt(now) : '0',
      tradeStatistics: this.#tradeStatistics(now),
      ...(this.#lastError ? { lastError: redactText(this.#lastError) } : {}),
    };
  }

  setMode(mode: TradingMode): void {
    if (this.#fsm.state !== 'UNLOCKED') throw new TradingControlError('Режим нельзя менять при занятом торговом слоте.');
    if (this.#activePositions.length > 0) throw new TradingControlError('Режим нельзя менять при открытых позициях.');
    if (MODE_RANK[mode] > MODE_RANK[this.#config.maxTradingMode]) {
      throw new TradingControlError(`Режим ${mode} выше разрешённого MAX_TRADING_MODE=${this.#config.maxTradingMode}.`);
    }
    if (mode === 'live' && this.#config.startTradingMode !== 'live') {
      throw new TradingControlError('Переход в live через браузер запрещён: требуется перезапуск с явным live-подтверждением.');
    }
    this.#mode = mode;
    if (mode !== 'live') this.#liveExchangeBalances = [];
    else this.#requestLiveBalanceRefresh(Date.now());
    this.#entriesEnabled = false;
    this.#cancelTrailingWatches('Наблюдение отменено при смене торгового режима.');
    this.#repository.setMode(mode);
    this.#repository.setEntriesEnabled(false);
    this.#logger.info('trading-mode-changed', { mode });
  }

  setEntriesEnabled(enabled: boolean, source: 'internal' | 'web' = 'internal'): void {
    if (enabled && this.#repository.unresolvedExecutionCount('live') > 0) throw new TradingControlError('Сначала нужна reconciliation неподтверждённых Live-ордеров.');
    if (enabled && source === 'web' && this.#mode === 'live') {
      throw new TradingControlError('Включение live-входов через браузер запрещено; используйте явную конфигурацию и перезапуск.');
    }
    if (enabled && !['UNLOCKED', 'IN_POSITION', 'COOLDOWN'].includes(this.#fsm.state)) {
      throw new TradingControlError(`Новые входы нельзя включить в состоянии ${this.#fsm.state}.`);
    }
    this.#entriesEnabled = enabled;
    if (!enabled) this.#cancelTrailingWatches('Наблюдение отменено: новые входы остановлены.');
    this.#repository.setEntriesEnabled(enabled);
    this.#logger.warn(enabled ? 'new-entries-enabled' : 'new-entries-disabled', { mode: this.#mode });
  }

  setCoinBlacklisted(rawSymbol: string, blacklisted: boolean): void {
    const symbol = rawSymbol.trim().toUpperCase();
    if (!COIN_SYMBOL_PATTERN.test(symbol)) {
      throw new TradingControlError('Некорректный тикер монеты.');
    }
    if (blacklisted && !this.#state.coins.some((coin) => coin.symbol.toUpperCase() === symbol)) {
      throw new TradingControlError(`Монета ${symbol} отсутствует в текущем топе.`);
    }

    if (blacklisted) {
      this.#repository.addBlacklistedCoin(symbol);
      this.#blacklistedCoinSymbols.add(symbol);
      this.#cancelTrailingWatches('Наблюдение отменено: монета добавлена в blacklist.', symbol);
    } else {
      this.#repository.removeBlacklistedCoin(symbol);
      this.#blacklistedCoinSymbols.delete(symbol);
    }
    this.#logger.info(blacklisted ? 'coin-blacklisted' : 'coin-removed-from-blacklist', { symbol });
  }

  setAutoBlacklistDurationMinutes(value: number): void {
    if (
      !Number.isSafeInteger(value)
      || value < AUTO_BLACKLIST_MIN_DURATION_MINUTES
      || value > AUTO_BLACKLIST_MAX_DURATION_MINUTES
    ) {
      throw new TradingControlError(
        `Длительность автобана должна быть от ${AUTO_BLACKLIST_MIN_DURATION_MINUTES} до ${AUTO_BLACKLIST_MAX_DURATION_MINUTES} минут.`,
      );
    }
    this.#autoBlacklistDurationMinutes = value;
    this.#autoBlacklistSettings = { ...this.#autoBlacklistSettings, durationMinutes: value };
    this.#repository.setAutoBlacklistDurationMinutes(value);
    this.#repository.setAutoBlacklistSettings(this.#autoBlacklistSettings);
    this.#logger.info('auto-blacklist-duration-changed', { durationMinutes: value });
  }

  setAutoBlacklistSettings(value: unknown): void {
    let parsed: AutoBlacklistSettings;
    try {
      parsed = parseAutoBlacklistSettings(value);
    } catch (error) {
      throw new TradingControlError(error instanceof Error ? error.message : String(error));
    }
    this.#autoBlacklistSettings = parsed;
    this.#autoBlacklistDurationMinutes = parsed.durationMinutes;
    this.#repository.setAutoBlacklistSettings(parsed);
    this.#repository.setAutoBlacklistDurationMinutes(parsed.durationMinutes);
    this.#logger.info('auto-blacklist-settings-changed', {
      ...parsed,
      structuralClasses: [...parsed.structuralClasses],
    });
  }

  setAutoSaveSettings(value: unknown, applyToOpenPositions = false): void {
    let parsed: AutoSaveSettings;
    try {
      parsed = parseAutoSaveSettings(value);
    } catch (error) {
      throw new TradingControlError(error instanceof Error ? error.message : String(error));
    }
    this.#autoSaveSettings = parsed;
    this.#repository.setAutoSaveSettings(parsed);
    if (applyToOpenPositions) {
      this.#repository.applyAutoSaveToOpenPositions(parsed.enabled, parsed.afterMinutes);
      this.#activePositions = this.#repository.activePositions();
    }
    this.#logger.info('auto-save-settings-changed', { ...parsed, applyToOpenPositions });
  }

  setEntryStrategySettings(value: unknown): void {
    if (this.#entriesEnabled) {
      throw new TradingControlError('Перед изменением механизма входа остановите новые входы.');
    }
    let parsed: EntryStrategySettings;
    try {
      parsed = parseEntryStrategySettings(value);
    } catch (error) {
      throw new TradingControlError(error instanceof Error ? error.message : String(error));
    }
    this.#entryStrategySettings = parsed;
    this.#repository.setEntryStrategySettings(parsed);
    this.#cancelTrailingWatches('Наблюдение отменено: изменены настройки механизма входа.');
    this.#logger.info('entry-strategy-settings-changed', { ...parsed });
  }

  releaseAutoBlockedCoin(rawSymbol: string): void {
    const symbol = rawSymbol.trim().toUpperCase();
    if (!COIN_SYMBOL_PATTERN.test(symbol)) {
      throw new TradingControlError('Некорректный тикер монеты.');
    }
    this.#repository.releaseAutoBlockedCoin(symbol);
    this.#autoBlacklistedCoins.delete(symbol);
    this.#logger.info('coin-removed-from-auto-blacklist', { symbol });
  }

  setPaperLegNotionalUsdt(value: string): void {
    if (this.#mode !== 'paper') {
      throw new TradingControlError('Лимит одной ноги редактируется только в режиме Paper.');
    }
    if (this.#entriesEnabled) throw new TradingControlError('Перед изменением лимита остановите новые входы.');
    if (this.#fsm.state !== 'UNLOCKED' || this.#activePositions.length > 0) {
      throw new TradingControlError('Лимит нельзя менять при занятом торговом слоте.');
    }
    const normalized = parsePaperLegNotionalUsdt(value);
    if (new Decimal(normalized).lt(this.#paperMinEntryNotionalUsdt)) {
      throw new TradingControlError(`Максимум одной Paper-ноги не может быть ниже минимального входа ${this.#paperMinEntryNotionalUsdt} USDT.`);
    }
    this.#paperLegNotionalUsdt = normalized;
    this.#repository.setPaperLegNotional(normalized);
    this.#logger.info('paper-leg-notional-changed', { legNotionalUsdt: normalized });
  }

  setPaperStartingBalanceUsdt(value: string): void {
    if (this.#mode !== 'paper') {
      throw new TradingControlError('Стартовый баланс редактируется только в режиме Paper.');
    }
    if (this.#entriesEnabled) throw new TradingControlError('Перед изменением баланса остановите новые входы.');
    if (this.#fsm.state !== 'UNLOCKED' || this.#activePositions.length > 0) {
      throw new TradingControlError('Стартовый баланс нельзя менять при занятом торговом слоте.');
    }
    const normalized = parsePaperStartingBalanceUsdt(value);
    this.#paperStartingBalanceUsdt = normalized;
    this.#repository.setPaperStartingBalance(normalized);
    this.#recordBalanceSnapshots(Date.now(), 'event');
    this.#logger.info('paper-starting-balance-changed', { startingBalanceUsdt: normalized });
  }

  setMaxConcurrentPositions(value: string | number): void {
    if (this.#fsm.state !== 'UNLOCKED') {
      throw new TradingControlError('Лимит позиций нельзя менять во время исполнения торговой операции.');
    }
    let normalized: number;
    try {
      normalized = parseMaxConcurrentPositions(value);
    } catch (error) {
      throw new TradingControlError(error instanceof Error ? error.message : String(error));
    }
    if (normalized < this.#activePositions.length) {
      throw new TradingControlError(
        `Лимит не может быть ниже числа открытых позиций: ${this.#activePositions.length}.`,
      );
    }
    this.#maxConcurrentPositions = normalized;
    this.#repository.setMaxConcurrentPositions(normalized);
    this.#logger.info('max-concurrent-positions-changed', { maxConcurrentPositions: normalized });
  }

  setCapitalRiskSettings(value: unknown): void {
    if (this.#entriesEnabled || this.#fsm.state !== 'UNLOCKED') throw new TradingControlError('Остановите новые входы перед изменением ограничений капитала.');
    let parsed: CapitalRiskSettings;
    try { parsed = parseCapitalRiskSettings(value); } catch (error) {
      throw new TradingControlError(error instanceof Error ? error.message : String(error));
    }
    this.#repository.setCapitalRiskSettings(parsed);
    this.#capitalRiskSettings = parsed;
    this.#cancelTrailingWatches('Наблюдение отменено: изменены ограничения капитала.');
  }

  setCandidateFilterStrength(value: string): void {
    if (!(CANDIDATE_FILTER_STRENGTHS as readonly string[]).includes(value)) {
      throw new TradingControlError('Неизвестный уровень фильтра кандидатов.');
    }
    if (this.#entriesEnabled) {
      throw new TradingControlError('Перед изменением фильтра остановите новые входы.');
    }
    this.#repository.setCandidateFilterStrength(value as CandidateFilterStrength);
    this.#candidateFilterStrength = value as CandidateFilterStrength;
    this.#cancelTrailingWatches('Фильтр изменён; требуется новая проверка.');
    this.#logger.info('candidate-filter-strength-changed', {
      strength: this.#candidateFilterStrength,
      profile: this.#candidateProfile(),
    });
  }

  setCandidateFilterSettings(options: {
    readonly strength: string;
    readonly entryThresholdPercent: string;
    readonly maxEntrySpreadPercent: string;
    readonly minExpectedProfitUsdt: string;
    readonly manual?: unknown;
  }): void {
    if (!(CANDIDATE_FILTER_STRENGTHS as readonly string[]).includes(options.strength)) {
      throw new TradingControlError('Неизвестный уровень фильтра кандидатов.');
    }
    if (this.#entriesEnabled) {
      throw new TradingControlError('Перед изменением фильтра остановите новые входы.');
    }
    let entryThresholdPercent: string;
    let maxEntrySpreadPercent: string;
    let minExpectedProfitUsdt: string;
    try {
      maxEntrySpreadPercent = parseMaximumEntrySpreadPercent(options.maxEntrySpreadPercent);
      entryThresholdPercent = parseCandidateEntryThresholdPercent(
        options.entryThresholdPercent,
        maxEntrySpreadPercent,
      );
      minExpectedProfitUsdt = parseMinimumExpectedProfitUsdt(options.minExpectedProfitUsdt);
    } catch (error) {
      throw new TradingControlError(error instanceof Error ? error.message : String(error));
    }
    let manual = this.#manualAssessmentSettings;
    try {
      if (options.strength === 'manual') manual = parseManualAssessmentSettings(options.manual);
    } catch (error) {
      throw new TradingControlError(error instanceof Error ? error.message : String(error));
    }
    this.#repository.setSignalFilterSettings(options.strength as CandidateFilterStrength, {
      entryThresholdPercent,
      maxEntrySpreadPercent,
      minExpectedProfitUsdt,
    }, manual);
    this.#candidateFilterStrength = options.strength as CandidateFilterStrength;
    this.#entryThresholdPercent = entryThresholdPercent;
    this.#maxEntrySpreadPercent = maxEntrySpreadPercent;
    this.#minExpectedProfitUsdt = minExpectedProfitUsdt;
    this.#manualAssessmentSettings = manual;
    this.#cancelTrailingWatches('Наблюдение отменено: изменены пороги фильтра кандидатов.');
    this.#logger.info('candidate-filter-settings-changed', {
      strength: this.#candidateFilterStrength,
      entryThresholdPercent,
      maxEntrySpreadPercent,
      minExpectedProfitUsdt,
    });
  }

  setPositionExitThresholdPercent(positionId: string, value: string): void {
    const index = this.#activePositions.findIndex((position) => position.id === positionId);
    if (index < 0) throw new TradingControlError('Активная позиция не найдена.');
    if (this.#fsm.state === 'EXITING') {
      throw new TradingControlError('Цель нельзя менять во время исполнения выхода.');
    }
    let normalized: string;
    try {
      normalized = parseExitThresholdPercent(value);
    } catch (error) {
      throw new TradingControlError(error instanceof Error ? error.message : String(error));
    }
    this.#repository.setPositionExitThresholdPercent(positionId, normalized);
    const position = this.#activePositions[index] as StoredPosition;
    this.#activePositions[index] = { ...position, exitThresholdPercent: normalized };
    this.#logger.info('position-exit-threshold-changed', { positionId, value: normalized });
  }

  setPositionRescueSettings(positionId: string, enabled: boolean, toleranceUsdt: string): void {
    const index = this.#activePositions.findIndex((position) => position.id === positionId);
    if (index < 0) throw new TradingControlError('Активная позиция не найдена.');
    if (this.#fsm.state === 'EXITING') {
      throw new TradingControlError('Режим сейва нельзя менять во время исполнения выхода.');
    }
    let normalizedTolerance: string;
    try {
      normalizedTolerance = parseRescuePnlToleranceUsdt(toleranceUsdt);
    } catch (error) {
      throw new TradingControlError(error instanceof Error ? error.message : String(error));
    }
    const position = this.#activePositions[index] as StoredPosition;
    if (position.state !== 'open') throw new TradingControlError('Режим сейва доступен только для открытой позиции.');
    if (enabled && ['armed', 'tracking'].includes(position.scaleState ?? 'idle')) {
      throw new TradingControlError('Сначала отмените ожидание долива: сейв и увеличение позиции несовместимы.');
    }
    this.#repository.setPositionRescueSettings(positionId, enabled, normalizedTolerance);
    const {
      saveActivatedAt: _saveActivatedAt,
      saveReason: _saveReason,
      ...positionWithoutSaveMetadata
    } = position;
    this.#activePositions[index] = {
      ...positionWithoutSaveMetadata,
      rescueExitEnabled: enabled,
      rescuePnlToleranceUsdt: normalizedTolerance,
      ...(enabled ? {
        saveActivatedAt: position.saveActivatedAt ?? Date.now(),
        saveReason: position.saveReason ?? 'manual',
      } : {}),
    };
    this.#logger.info('position-rescue-settings-changed', {
      positionId,
      enabled,
      toleranceUsdt: normalizedTolerance,
    });
  }

  setPositionScaleSettings(positionId: string, enabled: boolean, maxLegNotionalUsdt: string): void {
    const index = this.#activePositions.findIndex((position) => position.id === positionId);
    if (index < 0) throw new TradingControlError('Активная позиция не найдена.');
    if (this.#mode !== 'paper') {
      throw new TradingControlError('На первом этапе статистический долив доступен только в режиме Paper.');
    }
    if (this.#fsm.state === 'EXITING') {
      throw new TradingControlError('Долив нельзя менять во время исполнения выхода.');
    }
    const position = this.#activePositions[index] as StoredPosition;
    if (position.state !== 'open') throw new TradingControlError('Долив доступен только для открытой позиции.');
    let normalizedNotional: string;
    try {
      normalizedNotional = parseEntryNotionalUsdt(maxLegNotionalUsdt);
    } catch (error) {
      throw new TradingControlError(error instanceof Error ? error.message : String(error));
    }
    if (new Decimal(normalizedNotional).lt(this.#minEntryNotionalForMode())) {
      throw new TradingControlError(`Долив одной ноги не может быть ниже ${this.#minEntryNotionalForMode()} USDT.`);
    }
    if (new Decimal(normalizedNotional).gt(this.#paperLegNotionalUsdt)) {
      throw new TradingControlError(`Долив одной ноги не может быть выше Paper-максимума ${this.#paperLegNotionalUsdt} USDT.`);
    }
    if (enabled) {
      if (!this.#entriesEnabled) {
        throw new TradingControlError('Для ожидания и исполнения долива включите новые входы.');
      }
      if (position.rescueExitEnabled) {
        throw new TradingControlError('Сначала выключите режим «Засейвить»: сейв и увеличение позиции несовместимы.');
      }
      if ((position.scaleCount ?? 0) >= POSITION_SCALE_MAX_ADDITIONS) {
        throw new TradingControlError(`Для позиции уже выполнен максимум доливов: ${POSITION_SCALE_MAX_ADDITIONS}.`);
      }
      if ((position.scaleCooldownUntil ?? 0) > Date.now()) {
        throw new TradingControlError('После предыдущего долива ещё действует защитный cooldown.');
      }
    }
    const state: PositionScaleState = enabled ? 'armed' : 'idle';
    const armedAt = enabled ? Date.now() : undefined;
    this.#repository.setPositionScaleSettings(positionId, {
      state,
      maxLegNotionalUsdt: normalizedNotional,
      ...(armedAt ? { armedAt } : {}),
    });
    const {
      scaleArmedAt: _scaleArmedAt,
      scalePeakSpreadPercent: _scalePeakSpreadPercent,
      scaleCooldownUntil: _scaleCooldownUntil,
      scaleLastError: _scaleLastError,
      scaleHighEpisodes: _scaleHighEpisodes,
      scaleRearmReady: _scaleRearmReady,
      scaleWaitReason: _scaleWaitReason,
      ...rest
    } = position;
    this.#activePositions[index] = {
      ...rest,
      scaleState: state,
      scaleMaxLegNotionalUsdt: normalizedNotional,
      ...(armedAt ? { scaleArmedAt: armedAt } : {}),
      scaleReversalConfirmations: 0,
    };
    if (position.scaleMaxLegNotionalUsdt !== normalizedNotional) {
      this.#positionScaleStatistics.delete(positionId);
      this.#lastPositionScaleStatsAt.delete(positionId);
    }
    this.#logger.info('position-scale-settings-changed', {
      positionId,
      enabled,
      maxLegNotionalUsdt: normalizedNotional,
    });
  }

  async previewManualPositionScale(positionId: string, requestedLegNotionalUsdt: string): Promise<ManualPositionScalePreview> {
    const position = this.#activePositions.find((item) => item.id === positionId);
    if (!position || position.state !== 'open') throw new TradingControlError('Открытая позиция не найдена.');
    if (this.#mode !== 'paper' && this.#mode !== 'live') {
      throw new TradingControlError('Принудительный долив доступен только в Paper или Live.');
    }
    if (this.#fsm.state !== 'UNLOCKED') throw new TradingControlError('Execution-lock занят другой операцией.');
    if (position.rescueExitEnabled) {
      throw new TradingControlError('Позиция находится в save. Сначала явно отмените save, затем повторите preview.');
    }
    if (this.#forceExitPositionIds.has(position.id)) {
      throw new TradingControlError('Для позиции уже запрошен безопасный выход.');
    }
    if (new Decimal(this.#repository.dailyLossLimitPnl(Date.now(), this.#mode)).lte(new Decimal(this.#config.maxDailyLossUsdt).neg())) {
      throw new TradingControlError('Долив заблокирован дневным risk-stop.');
    }
    let requested: string;
    try {
      requested = parseEntryNotionalUsdt(requestedLegNotionalUsdt);
    } catch (error) {
      throw new TradingControlError(error instanceof Error ? error.message : String(error));
    }
    const maximumAllowed = this.#manualScaleMaximumLegNotional(position);
    if (new Decimal(requested).lt(this.#minEntryNotionalForMode())) {
      throw new TradingControlError(`Долив ниже минимального входа ${this.#minEntryNotionalForMode()} USDT.`);
    }
    if (new Decimal(requested).gt(maximumAllowed)) {
      throw new TradingControlError(`Долив выше оставшегося cap ${maximumAllowed} USDT.`);
    }
    const plan = this.#manualScalePlan(position, requested);
    const { candidate, assessment } = await this.#assessPositionScale(plan);
    if (!assessment.eligible) {
      const reason = assessment.rejectionReason ?? 'Повторный assessment отклонил долив.';
      this.#logger.info('manual-position-scale-preview-rejected', { positionId, requested, reason });
      throw new TradingControlError(reason);
    }
    const normalized = this.#normalizeHedgeAmount(candidate, assessment.quantity);
    this.#assertNormalizedEntryNotional(normalized, assessment);
    const addedQuantity = new Decimal(normalized.baseQuantity);
    const currentQuantity = new Decimal(position.quantity);
    const newQuantity = currentQuantity.plus(addedQuantity);
    const newSpotEntryPrice = currentQuantity.mul(position.spotEntryPrice)
      .plus(addedQuantity.mul(assessment.spotEntryVwap)).div(newQuantity);
    const newFuturesEntryPrice = currentQuantity.mul(position.futuresEntryPrice)
      .plus(addedQuantity.mul(assessment.futuresEntryVwap)).div(newQuantity);
    const newSpread = newFuturesEntryPrice.minus(newSpotEntryPrice).div(newSpotEntryPrice).mul(100);
    const expectedNetProfit = Decimal.min(
      assessment.spotEntryNotionalUsdt,
      assessment.futuresEntryNotionalUsdt,
    ).mul(assessment.netEdgePercent).div(100);
    const confirmationId = randomUUID();
    const expiresAt = Date.now() + 15_000;
    const confirmationPhrase = this.#mode === 'live'
      ? `BUY ${position.coinSymbol} SPOT / SHORT ${position.coinSymbol} FUTURES / ${requested} USDT`
      : undefined;
    const preview: ManualPositionScalePreview = {
      confirmationId,
      expiresAt,
      positionId,
      mode: this.#mode,
      coinSymbol: position.coinSymbol,
      spotDirection: `${position.spotExchangeKey}: BUY`,
      futuresDirection: `${position.futuresExchangeKey}: SHORT`,
      requestedLegNotionalUsdt: requested,
      maximumAllowedLegNotionalUsdt: maximumAllowed,
      executableSpreadPercent: assessment.executableSpreadPercent,
      spotEntryNotionalUsdt: assessment.spotEntryNotionalUsdt,
      futuresEntryNotionalUsdt: assessment.futuresEntryNotionalUsdt,
      expectedNetProfitUsdt: expectedNetProfit.toString(),
      newSpotEntryPrice: newSpotEntryPrice.toString(),
      newFuturesEntryPrice: newFuturesEntryPrice.toString(),
      newBlendedEntrySpreadPercent: newSpread.toString(),
      ...(confirmationPhrase ? { confirmationPhrase } : {}),
    };
    this.#manualScalePreviews.set(confirmationId, {
      preview,
      positionFingerprint: this.#positionFingerprint(position),
    });
    for (const [id, item] of this.#manualScalePreviews) {
      if (item.preview.expiresAt < Date.now()) this.#manualScalePreviews.delete(id);
    }
    return preview;
  }

  async confirmManualPositionScale(confirmationId: string, confirmationPhrase?: string): Promise<void> {
    const stored = this.#manualScalePreviews.get(confirmationId);
    this.#manualScalePreviews.delete(confirmationId);
    if (!stored || stored.preview.expiresAt < Date.now()) {
      throw new TradingControlError('Preview долива истёк. Получите свежий расчёт и подтвердите его заново.');
    }
    if (stored.preview.mode !== this.#mode) throw new TradingControlError('Режим изменился после preview.');
    if (this.#mode === 'live' && confirmationPhrase !== stored.preview.confirmationPhrase) {
      throw new TradingControlError('Live-подтверждение не совпадает с направлениями и суммой preview.');
    }
    const position = this.#activePositions.find((item) => item.id === stored.preview.positionId);
    if (!position || position.state !== 'open') throw new TradingControlError('Позиция изменилась после preview.');
    if (this.#positionFingerprint(position) !== stored.positionFingerprint) {
      throw new TradingControlError('Количество, средняя цена или save-состояние позиции изменились после preview.');
    }
    if (position.rescueExitEnabled) throw new TradingControlError('Долив заблокирован режимом save.');
    if (this.#fsm.state !== 'UNLOCKED') throw new TradingControlError('Execution-lock занят другой операцией.');
    const plan = this.#manualScalePlan(position, stored.preview.requestedLegNotionalUsdt);
    await this.#scalePosition(plan, { manual: true });
  }

  setMinEntryNotionalUsdt(value: string): void {
    if (this.#mode !== 'paper' && this.#mode !== 'live') {
      throw new TradingControlError('Минимальный вход редактируется только в режиме Paper или Live.');
    }
    if (this.#entriesEnabled) throw new TradingControlError('Перед изменением минимального входа остановите новые входы.');
    if (this.#fsm.state !== 'UNLOCKED' || this.#activePositions.length > 0) {
      throw new TradingControlError('Минимальный вход нельзя менять при занятом торговом слоте.');
    }
    const normalized = parseEntryNotionalUsdt(value);
    if (this.#mode === 'paper' && new Decimal(normalized).gt(this.#paperLegNotionalUsdt)) {
      throw new TradingControlError(`Минимальный Paper-вход не может быть выше максимума ${this.#paperLegNotionalUsdt} USDT.`);
    }
    if (this.#mode === 'paper') this.#paperMinEntryNotionalUsdt = normalized;
    else this.#liveMinEntryNotionalUsdt = normalized;
    this.#repository.setMinEntryNotional(this.#mode, normalized);
    this.#logger.info('min-entry-notional-changed', { mode: this.#mode, minEntryNotionalUsdt: normalized });
  }

  requestSafeExit(positionId?: string): void {
    if (this.#activePositions.length === 0) throw new TradingControlError('Открытые позиции отсутствуют.');
    if (positionId) {
      if (!this.#activePositions.some((position) => position.id === positionId)) {
        throw new TradingControlError('Указанная активная позиция не найдена.');
      }
      this.#forceExitPositionIds.add(positionId);
      this.#cancelPositionScale(positionId);
    } else {
      for (const position of this.#activePositions) {
        this.#forceExitPositionIds.add(position.id);
        this.#cancelPositionScale(position.id);
      }
    }
    this.#entriesEnabled = false;
    this.#cancelTrailingWatches('Наблюдение отменено: запрошено безопасное закрытие позиции.');
    this.#repository.setEntriesEnabled(false);
  }

  #cancelPositionScale(positionId: string): void {
    const index = this.#activePositions.findIndex((position) => position.id === positionId);
    if (index < 0) return;
    const position = this.#activePositions[index] as StoredPosition;
    if ((position.scaleState ?? 'idle') === 'idle') return;
    const maxLegNotionalUsdt = position.scaleMaxLegNotionalUsdt
      ?? DEFAULT_POSITION_SCALE_LEG_NOTIONAL_USDT;
    this.#repository.setPositionScaleSettings(positionId, {
      state: 'idle',
      maxLegNotionalUsdt,
    });
    const {
      scaleArmedAt: _scaleArmedAt,
      scalePeakSpreadPercent: _scalePeakSpreadPercent,
      scaleCooldownUntil: _scaleCooldownUntil,
      scaleLastError: _scaleLastError,
      scaleHighEpisodes: _scaleHighEpisodes,
      scaleRearmReady: _scaleRearmReady,
      scaleWaitReason: _scaleWaitReason,
      ...rest
    } = position;
    this.#activePositions[index] = {
      ...rest,
      scaleState: 'idle',
      scaleMaxLegNotionalUsdt: maxLegNotionalUsdt,
      scaleReversalConfirmations: 0,
    };
  }

  get watchedExchangeSpecs(): readonly ExchangeSpec[] {
    return this.#exchanges;
  }

  get dashboardExchangeSpecs(): readonly ExchangeSpec[] {
    return exchangeSpecsForIds([
      ...new Set([...this.#dashboardPriceExchangeIds, ...this.#dashboardDeltaExchangeIds]),
    ]);
  }

  get dashboardDeltaExchangeSpecs(): readonly ExchangeSpec[] {
    return exchangeSpecsForIds(this.#dashboardDeltaExchangeIds);
  }

  dashboardMarketViewSnapshot(): DashboardMarketViewSnapshot {
    return {
      availableExchanges: SUPPORTED_EXCHANGE_IDS,
      prices: [...this.#dashboardPriceExchangeIds],
      deltas: [...this.#dashboardDeltaExchangeIds],
      changesAllowed: !this.#reconfiguringExchanges && !this.#reconfiguringMarketViews,
    };
  }

  async setDashboardWatchedExchanges(view: DashboardMarketView, ids: readonly string[]): Promise<void> {
    if (this.#reconfiguringExchanges || this.#reconfiguringMarketViews) {
      throw new TradingControlError('Другое изменение списка бирж ещё применяется.');
    }
    if (ids.length === 0) throw new TradingControlError('Для таблицы нужно оставить хотя бы одну биржу.');
    const validatedIds = parseEnabledExchangeIds(
      ids.join(','),
      SUPPORTED_EXCHANGE_IDS.length,
      SUPPORTED_EXCHANGE_IDS,
    );
    const currentIds = view === 'prices'
      ? this.#dashboardPriceExchangeIds
      : this.#dashboardDeltaExchangeIds;
    if (validatedIds.join(',') === currentIds.join(',')) return;

    const previousPriceIds = [...this.#dashboardPriceExchangeIds];
    const previousDeltaIds = [...this.#dashboardDeltaExchangeIds];
    const previousMarketExchanges = [...this.#marketData.exchanges];
    this.#reconfiguringMarketViews = true;
    if (view === 'prices') this.#dashboardPriceExchangeIds = validatedIds;
    else this.#dashboardDeltaExchangeIds = validatedIds;
    try {
      await this.#marketData.reconfigure(this.#marketExchangeSpecs());
      this.#repository.setDashboardWatchedExchanges(view, validatedIds);
      this.#logger.info('dashboard-watched-exchanges-changed', { view, exchanges: validatedIds });
    } catch (error) {
      this.#dashboardPriceExchangeIds = previousPriceIds;
      this.#dashboardDeltaExchangeIds = previousDeltaIds;
      await this.#marketData.reconfigure(previousMarketExchanges).catch(() => undefined);
      throw error;
    } finally {
      this.#reconfiguringMarketViews = false;
    }
  }

  async setWatchedExchanges(ids: readonly string[]): Promise<void> {
    if (this.#reconfiguringMarketViews) {
      throw new TradingControlError('Сначала дождитесь изменения бирж таблицы.');
    }
    if (this.#fsm.state !== 'UNLOCKED' || this.#activePositions.length > 0) {
      throw new TradingControlError('Список бирж нельзя менять при занятом торговом слоте.');
    }
    if (this.#entriesEnabled) {
      throw new TradingControlError('Перед изменением бирж остановите новые входы.');
    }
    if (ids.length === 0) throw new TradingControlError('Нужно оставить хотя бы одну наблюдаемую биржу.');

    const validatedIds = parseEnabledExchangeIds(
      ids.join(','),
      this.#maxWatchedExchangesForMode(),
      this.#availableExchangeIdsForMode(),
    );
    const currentIds = this.#exchanges
      .filter((exchange) => exchange.marketType === 'spot')
      .map((exchange) => exchange.id);
    if (validatedIds.join(',') === currentIds.join(',')) return;

    this.#reconfiguringExchanges = true;
    const previousExchanges = [...this.#exchanges];
    const previousMarketExchanges = [...this.#marketData.exchanges];
    try {
      const idleDeadline = Date.now() + 20_000;
      while ((this.#tickRunning || this.#assessmentTask || this.#observerReadTask) && Date.now() < idleDeadline) {
        await new Promise((resolve) => setTimeout(resolve, 25));
      }
      if (this.#tickRunning || this.#assessmentTask || this.#observerReadTask) throw new Error('Текущие проверки ещё не завершены; повторите изменение.');

      const nextExchanges = exchangeSpecsForIds(validatedIds);
      await this.#gateway.reconfigure(nextExchanges);
      await this.#marketData.reconfigure(this.#marketExchangeSpecs(nextExchanges));
      this.#exchanges = nextExchanges;
      this.#repository.setWatchedExchanges(validatedIds);
      this.#logger.info('watched-exchanges-changed', { exchanges: validatedIds });
    } catch (error) {
      await this.#marketData.reconfigure(previousMarketExchanges).catch(() => undefined);
      await this.#gateway.reconfigure(previousExchanges).catch(() => undefined);
      this.#exchanges = previousExchanges;
      throw error;
    } finally {
      this.#reconfiguringExchanges = false;
    }
  }

  async #tick(): Promise<void> {
    if (this.#stopping || this.#tickRunning || this.#reconfiguringExchanges) return;
    this.#tickRunning = true;
    try {
      const now = Date.now();
      this.#observeMarket(now);
      this.#requestLiveBalanceRefresh(now);
      this.#repository.expirePendingSignals(now - SIGNAL_PENDING_TTL_MS, now);
      if (this.#fsm.state === 'COOLDOWN') this.#releaseCooldown();
      const monitoring = await this.#monitorPositions();
      this.#recordBalanceSnapshots(now, 'hourly');
      if (monitoring.exitPlans.length > 0) {
        if (!['UNLOCKED', 'COOLDOWN'].includes(this.#fsm.state)) return;
        let selected = monitoring.exitPlans.sort((left, right) => {
          const leftForced = left.closeReason === 'manual-safe-exit' ? 1 : 0;
          const rightForced = right.closeReason === 'manual-safe-exit' ? 1 : 0;
          if (leftForced !== rightForced) return rightForced - leftForced;
          return new Decimal(left.position.openedAt).cmp(right.position.openedAt);
        })[0];
        if (selected) {
          if (Date.now() >= selected.validUntil) selected = (await this.#inspectPosition(selected.position))?.exitPlan;
          if (!selected || Date.now() >= selected.validUntil) return;
          await this.#closePosition(
            selected.position,
            selected.spotExitVwap,
            selected.futuresExitVwap,
            selected.closeReason,
            selected.fundingPnlUsdt,
          );
        }
        return;
      }
      if (monitoring.hadErrors) return;

      if (now - this.#lastRetentionAt >= 60_000) {
        this.#lastRetentionAt = now;
        const started = performance.now();
        this.#repository.pruneSignals(now - 30 * 86_400_000);
        this.#repository.prunePositionMarketSamples(now - POSITION_SCALE_SAMPLE_RETENTION_MS);
        if (performance.now() - started > 100) this.#logger.warn('retention-budget-exceeded',{durationMs:performance.now()-started});
      }

      if (new Decimal(this.#repository.dailyLossLimitPnl(Date.now(), this.#mode)).lte(new Decimal(this.#config.maxDailyLossUsdt).neg())) {
        this.#entriesEnabled = false;
        this.#repository.setEntriesEnabled(false);
        this.#lastError = `Достигнут дневной лимит убытка ${this.#config.maxDailyLossUsdt} USDT.`;
        return;
      }
      if (
        monitoring.scalePlans.length > 0
        && this.#entriesEnabled
        && this.#mode === 'paper'
        && this.#fsm.state === 'UNLOCKED'
      ) {
        const selected = monitoring.scalePlans.sort((left, right) => {
          const leftTrigger = left.statistics.triggerSpreadPercent ?? left.currentSpreadPercent;
          const rightTrigger = right.statistics.triggerSpreadPercent ?? right.currentSpreadPercent;
          const leftExcess = new Decimal(left.currentSpreadPercent).minus(leftTrigger);
          const rightExcess = new Decimal(right.currentSpreadPercent).minus(rightTrigger);
          return rightExcess.cmp(leftExcess);
        })[0];
        if (selected) await this.#scalePosition(selected);
        return;
      }
      // `candidate` означает реальную очередь на assessment. Во время COOLDOWN,
      // занятого/остановленного слота или выключенных входов проверка невозможна,
      // поэтому не создаём строки, которые затем без приговора станут expired.
      if (!this.#entriesEnabled || this.#fsm.state !== 'UNLOCKED') return;
      if (this.#activePositions.length >= this.#maxConcurrentPositions) return;

      if (this.#assessmentTask) return;
      if (this.#recheckedResults) {
        const results = this.#recheckedResults;
        this.#recheckedResults = undefined;
        if (await this.#applyTrailingResults(results)) return;
      }

      if (await this.#processTrailingEntryWatches(now)) return;
      if (!this.#entriesEnabled || this.#fsm.state !== 'UNLOCKED') return;
      if (this.#trailingEntryWatches.size >= MAX_TRAILING_ENTRY_WATCHES) return;

      const candidates = this.#scanCandidates();
      if (candidates.length === 0) return;

      const unavailableExchangeKeys = new Set<string>();
      const claimed = this.#claimCandidates(candidates, now);
      this.#launchAssessmentTask(async () => {
        for (let offset = 0; offset < claimed.length; offset += ASSESSMENT_CONCURRENCY) {
        const batch = claimed.slice(offset, offset + ASSESSMENT_CONCURRENCY);
        const results = await Promise.all(
          batch.map((item) => this.#assessClaimedCandidate(item, unavailableExchangeKeys)),
        );
        for (const result of results) {
          if (!result.assessment?.eligible) continue;
          if (!this.#entriesEnabled || this.#fsm.state !== 'UNLOCKED') {
            this.#repository.expireSignal(
              result.signalId,
              'Approve отменён: новые входы остановлены или торговый слот уже занят.',
            );
            continue;
          }
          if (this.#mode === 'shadow') {
            this.#logger.info('shadow-signal', {
              coin: result.candidate.coinSymbol,
              direction: `${result.candidate.spotExchangeKey}->${result.candidate.futuresExchangeKey}`,
              netEdgePercent: result.assessment.netEdgePercent,
            });
            continue;
          }
          this.#startTrailingEntryWatch(result);
        }
        }
      });
    } catch (error) {
      this.#lastError = error instanceof Error ? error.message : String(error);
      this.#logger.error('trading-tick-failed', { message: this.#lastError });
    } finally {
      this.#tickRunning = false;
    }
  }

  #launchAssessmentTask(work: () => Promise<void>): void {
    if (this.#assessmentTask) throw new Error('Внутренняя ошибка: одновременно запущены две очереди assessment.');
    this.#assessmentTask = work().catch((error: unknown) => {
      this.#lastError = error instanceof Error ? error.message : String(error);
      this.#logger.warn('assessment-batch-failed',{message:this.#lastError});
    }).finally(() => { this.#assessmentTask = undefined; });
  }

  #observeMarket(now:number):void {
    if(now-this.#lastCoverageAt<5000)return;
    const gap=this.#lastCoverageAt ? now-this.#lastCoverageAt : 0;
    this.#lastCoverageAt=now;
    const observed=collectMarketCoverage(this.#state,this.#exchanges,now,gap);
    this.#repository.recordMarketCoverage(observed.rows);
    this.#repository.recordPassiveEpisodes(this.#passiveEpisodes.observe(observed.pairs,now));
    if(this.#observerReadTask||now-this.#lastObserverReadAt<30_000||observed.pairs.length===0)return;
    this.#lastObserverReadAt=now;
    const pair=observed.pairs[this.#observerCursor++%observed.pairs.length]!;
    // At most two additional public reads / 30s, round-robin, no delta/blacklist selection.
    this.#observerReadTask=(async()=>{
      try {
        const [spotBook,futuresBook]=await Promise.all([
          this.#marketData.fetchExecutableOrderBook(pair.spotKey,pair.spotSymbol,50,20),
          this.#marketData.fetchExecutableOrderBook(pair.futuresKey,pair.futuresSymbol,50,20),
        ]);
        assertFreshBookPair(spotBook,futuresBook);
        const quotes=['25','50','100'].map(notional=>({notional,quote:quoteExecutableEntryForLegNotional({spotBook,futuresBook,legNotionalUsdt:notional})??null}));
        this.#repository.recordMarketL2Observation(Date.now(),pair.coin,`${pair.spotKey}->${pair.futuresKey}`,{
          valid:true,sampling:'round-robin-fresh-bbo',eligiblePairCount:observed.pairs.length,quotes,
          spotAt:spotBook.timestamp,futuresAt:futuresBook.timestamp,notATradeApproval:true,
        });
      }catch(error){
        this.#repository.recordMarketL2Observation(Date.now(),pair.coin,`${pair.spotKey}->${pair.futuresKey}`,{
          valid:false,error:redactText(error instanceof Error?error.message:String(error)),sampling:'round-robin-fresh-bbo'});
      }
    })().catch(error=>this.#logger.warn('observer-write-failed',{message:String(error)})).finally(()=>{this.#observerReadTask=undefined;});
  }

  #scanCandidates(now = Date.now()): ArbitrageCandidate[] {
    const spots = this.#exchanges.filter((exchange) => exchange.marketType === 'spot');
    const futures = this.#exchanges.filter((exchange) => exchange.marketType === 'swap');
    const threshold = new Decimal(this.#entryThresholdPercent);
    const candidates: ArbitrageCandidate[] = [];

    for (const coin of this.#state.coins) {
      if (this.#coinIsBlacklisted(coin.symbol, now)) continue;
      if (this.#positionForCoin(coin.symbol)) continue;
      for (const spot of spots) {
        const spotQuote = this.#state.get(coin.symbol, spot.key);
        if (!this.#fresh(spotQuote.updatedAt, spotQuote.status, now) || !spotQuote.ask || !spotQuote.marketSymbol) continue;
        for (const future of futures) {
          const futureQuote = this.#state.get(coin.symbol, future.key);
          if (!this.#fresh(futureQuote.updatedAt, futureQuote.status, now) || !futureQuote.bid || !futureQuote.marketSymbol) continue;
          const rawSpreadPercent = calculateSpreadPercent(futureQuote.bid, spotQuote.ask);
          if (new Decimal(rawSpreadPercent).lt(threshold)) continue;
          if (this.#mode === 'live' && !this.#config.liveSymbolAllowlist.includes(coin.symbol)) continue;
          const candidate: ArbitrageCandidate = {
            coinSymbol: coin.symbol,
            spotExchangeKey: spot.key,
            futuresExchangeKey: future.key,
            spotMarketSymbol: spotQuote.marketSymbol,
            futuresMarketSymbol: futureQuote.marketSymbol,
            spotAsk: spotQuote.ask,
            futuresBid: futureQuote.bid,
            rawSpreadPercent,
            detectedAt: now,
          };
          if (this.#candidateBackoffActive(candidate, now)) continue;
          candidates.push(candidate);
        }
      }
    }
    return candidates;
  }

  #claimCandidates(candidates: readonly ArbitrageCandidate[], now: number): ClaimedCandidate[] {
    const ordered = orderCandidatesForAssessment(candidates, this.#lastAssessmentAtByCoin, now);
    const claimed: ClaimedCandidate[] = [];
    const claimedCoins = new Set<string>();
    const availableWatchSlots = MAX_TRAILING_ENTRY_WATCHES - this.#trailingEntryWatches.size;
    const assessmentLimit = Math.min(MAX_ASSESSMENTS_PER_TICK, availableWatchSlots);

    for (const candidate of ordered) {
      if (claimed.length >= assessmentLimit) break;
      const coin = candidate.coinSymbol.toUpperCase();
      if (claimedCoins.has(coin)) continue;
      if (this.#trailingWatchForCoin(coin)) continue;
      if (
        this.#assessmentExchangeIsCoolingDown(candidate.spotExchangeKey, now)
        || this.#assessmentExchangeIsCoolingDown(candidate.futuresExchangeKey, now)
      ) continue;
      const signalId = this.#signalId(candidate);
      this.#recordRawCandidate(candidate);
      if (!this.#repository.markSignalChecking(signalId, candidate.rawSpreadPercent, now)) continue;
      claimedCoins.add(coin);
      this.#lastAssessmentAtByCoin.set(coin, now);
      claimed.push({ candidate, signalId });
    }
    return claimed;
  }

  async #assessClaimedCandidate(
    claimed: ClaimedCandidate,
    unavailableExchangeKeys: Set<string>,
    phase: 'initial' | 'trailing-recheck' = 'initial',
  ): Promise<CandidateAssessmentResult> {
    const { candidate, signalId } = claimed;
    const assessmentStartedAt = Date.now();
    const unavailableExchangeKey = [candidate.spotExchangeKey, candidate.futuresExchangeKey]
      .find((exchangeKey) => unavailableExchangeKeys.has(exchangeKey));
    if (unavailableExchangeKey) {
      this.#repository.completeSignal(signalId, {
        status: 'rejected',
        rawSpreadPercent: candidate.rawSpreadPercent,
        reason: `Проверка пропущена: публичный стакан ${unavailableExchangeKey} временно недоступен.`,
      });
      return claimed;
    }

    let assessment: ExecutionAssessment;
    try {
      assessment = await withDeadline(
        this.#assess(candidate),
        CANDIDATE_ASSESSMENT_TIMEOUT_MS,
        `Проверка кандидата превысила ${CANDIDATE_ASSESSMENT_TIMEOUT_MS} мс.`,
      ).catch((error: unknown) => {
        if (
          error instanceof FeedDeadlineError
          && error.label === `Проверка кандидата превысила ${CANDIDATE_ASSESSMENT_TIMEOUT_MS} мс.`
        ) {
          throw new CandidateAssessmentTimeoutError(error.message);
        }
        throw error;
      });
    } catch (error) {
      if (error instanceof PublicOrderBookUnavailableError) {
        unavailableExchangeKeys.add(error.exchangeKey);
        this.#coolDownAssessmentExchange(error.exchangeKey);
        this.#recordUnavailableAssessment(signalId, candidate, error);
        this.#logger.warn('candidate-order-book-unavailable', {
          coin: candidate.coinSymbol,
          direction: `${candidate.spotExchangeKey}->${candidate.futuresExchangeKey}`,
          unavailableExchangeKey: error.exchangeKey,
          message: error.message,
        });
        return claimed;
      }
      if (error instanceof CandidateAssessmentTimeoutError) {
        unavailableExchangeKeys.add(candidate.spotExchangeKey);
        unavailableExchangeKeys.add(candidate.futuresExchangeKey);
        this.#coolDownAssessmentExchange(candidate.spotExchangeKey);
        this.#coolDownAssessmentExchange(candidate.futuresExchangeKey);
        this.#repository.completeSignal(signalId, {
          status: 'rejected',
          rawSpreadPercent: candidate.rawSpreadPercent,
          reason: `Проверка кандидата превысила ${CANDIDATE_ASSESSMENT_TIMEOUT_MS / 1_000} секунд.`,
        });
        this.#logger.warn('candidate-assessment-timeout', {
          coin: candidate.coinSymbol,
          direction: `${candidate.spotExchangeKey}->${candidate.futuresExchangeKey}`,
          durationMs: Date.now() - assessmentStartedAt,
        });
        return claimed;
      }
      const message = error instanceof Error ? error.message : String(error);
      this.#repository.completeSignal(signalId, {
        status: 'rejected',
        rawSpreadPercent: candidate.rawSpreadPercent,
        reason: `Ошибка проверки кандидата: ${message}`,
      });
      this.#lastError = message;
      this.#repository.setSlotError(message);
      this.#logger.error('candidate-assessment-failed', {
        coin: candidate.coinSymbol,
        direction: `${candidate.spotExchangeKey}->${candidate.futuresExchangeKey}`,
        message,
      });
      return claimed;
    }

    // Blacklist мог измениться, пока шли публичные REST-проверки.
    // In-flight кандидат после ручной блокировки не должен открыть позицию.
    if (this.#coinIsBlacklisted(candidate.coinSymbol)) {
      this.#repository.completeSignal(signalId, {
        status: 'rejected',
        rawSpreadPercent: candidate.rawSpreadPercent,
        reason: 'Монета добавлена в blacklist во время проверки.',
      });
      return claimed;
    }
    if (this.#lastError && this.#fsm.state === 'UNLOCKED') {
      this.#lastError = undefined;
      this.#repository.clearSlotError();
    }
    // A timeout/cancellation may win while REST work is in flight. Never pass a
    // stale async result to the execution path when its database transition lost.
    if (!this.#recordAssessedSignal(signalId, candidate, assessment)) return claimed;
    if (!assessment.eligible && phase === 'initial') this.#maybeAutoBlacklist(candidate);
    this.#logger.info('candidate-assessment-completed', {
      coin: candidate.coinSymbol,
      direction: `${candidate.spotExchangeKey}->${candidate.futuresExchangeKey}`,
      durationMs: Date.now() - assessmentStartedAt,
      status: assessment.eligible ? 'eligible' : 'rejected',
      phase,
    });
    return { ...claimed, assessment };
  }

  #startTrailingEntryWatch(result: CandidateAssessmentResult): void {
    if (!result.assessment?.eligible) return;
    const coin = result.candidate.coinSymbol.toUpperCase();
    if (this.#positionForCoin(coin)) {
      this.#repository.expireSignal(
        result.signalId,
        'Approve отменён: для монеты уже существует активная позиция.',
      );
      return;
    }
    if (this.#trailingWatchForCoin(coin)) {
      this.#repository.expireSignal(
        result.signalId,
        'Approve не поставлен на наблюдение: для монеты уже отслеживается другой маршрут.',
      );
      return;
    }
    if (this.#trailingEntryWatches.size >= MAX_TRAILING_ENTRY_WATCHES) {
      this.#repository.expireSignal(
        result.signalId,
        `Approve не поставлен на наблюдение: достигнут лимит ${MAX_TRAILING_ENTRY_WATCHES} монет.`,
      );
      return;
    }

    const startedAt = Date.now();
    const initialSpread = result.candidate.rawSpreadPercent;
    const watch: TrailingEntryWatch = {
      signalId: result.signalId,
      candidate: result.candidate,
      startedAt,
      peakSpreadPercent: initialSpread,
      currentSpreadPercent: initialSpread,
      reversalConfirmations: 0,
      highEpisodeCount: 1,
      rearmReady: false,
      lastObservedAt: startedAt,
    };
    if (!this.#repository.markSignalWatching(result.signalId, {
      startedAt,
      peakSpreadPercent: initialSpread,
      currentSpreadPercent: initialSpread,
      dropPercent: '0',
      confirmations: 0,
      highEpisodes: 1,
    })) return;

    this.#trailingEntryWatches.set(this.#trailingWatchKey(result.candidate), watch);
    this.#logger.info('trailing-entry-started', {
      coin: result.candidate.coinSymbol,
      direction: `${result.candidate.spotExchangeKey}->${result.candidate.futuresExchangeKey}`,
      initialSpreadPercent: initialSpread,
    });
  }

  async #processTrailingEntryWatches(now: number): Promise<boolean> {
    if (this.#trailingEntryWatches.size === 0) return false;
    const triggered: ClaimedCandidate[] = [];

    for (const [key, watch] of [...this.#trailingEntryWatches]) {
      if (this.#positionForCoin(watch.candidate.coinSymbol)) {
        this.#repository.expireSignal(
          watch.signalId,
          'Наблюдение отменено: для монеты уже открыта активная позиция.',
          now,
        );
        this.#trailingEntryWatches.delete(key);
        continue;
      }
      if (this.#coinIsBlacklisted(watch.candidate.coinSymbol, now)) {
        this.#repository.expireSignal(watch.signalId, 'Наблюдение отменено: монета находится в blacklist.', now);
        this.#trailingEntryWatches.delete(key);
        continue;
      }

      const candidate = this.#currentTrailingCandidate(watch.candidate, now);
      if (!candidate) {
        if (now - watch.lastObservedAt >= TRAILING_ENTRY_STALE_TIMEOUT_MS) {
          this.#repository.expireSignal(
            watch.signalId,
            `Наблюдение отменено: BBO не обновлялся ${TRAILING_ENTRY_STALE_TIMEOUT_MS / 1_000} секунд.`,
            now,
          );
          this.#trailingEntryWatches.delete(key);
        }
        continue;
      }

      const advanced = advanceTrailingEntry(watch, candidate.rawSpreadPercent, now, {
        minimumObservationMs: this.#entryStrategySettings.minimumObservationMs,
        maximumObservationMs: this.#entryStrategySettings.maximumWatchMs,
        requiredHighEpisodes: this.#entryStrategySettings.requiredHighEpisodes,
        rearmDropPercent: this.#entryStrategySettings.rearmDropPercent,
        reversalDropPercent: this.#entryStrategySettings.reversalDropPercent,
        reversalConfirmations: this.#entryStrategySettings.reversalConfirmations,
      });
      const nextWatch: TrailingEntryWatch = {
        ...watch,
        candidate,
        peakSpreadPercent: advanced.peakSpreadPercent,
        currentSpreadPercent: advanced.currentSpreadPercent,
        reversalConfirmations: advanced.reversalConfirmations,
        ...(advanced.highEpisodeCount === undefined ? {} : { highEpisodeCount: advanced.highEpisodeCount }),
        ...(advanced.rearmReady === undefined ? {} : { rearmReady: advanced.rearmReady }),
        lastObservedAt: now,
      };
      this.#trailingEntryWatches.set(key, nextWatch);
      this.#repository.updateSignalWatching(watch.signalId, {
        observedAt: now,
        peakSpreadPercent: advanced.peakSpreadPercent,
        currentSpreadPercent: advanced.currentSpreadPercent,
        dropPercent: advanced.dropFromPeakPercent,
        confirmations: advanced.reversalConfirmations,
        highEpisodes: advanced.highEpisodeCount ?? 1,
      });
      this.#repository.recordEntryWatchSample({
        signalId: watch.signalId,
        sampledAt: now,
        rawSpreadPercent: candidate.rawSpreadPercent,
        peakSpreadPercent: advanced.peakSpreadPercent,
        dropPercent: advanced.dropFromPeakPercent,
        highEpisodes: advanced.highEpisodeCount ?? 1,
        reversalConfirmations: advanced.reversalConfirmations,
      });

      if (advanced.action === 'expire') {
        this.#repository.expireSignal(
          watch.signalId,
          `Наблюдение истекло через ${this.#entryStrategySettings.maximumWatchMs / 1_000} секунд; требуется новый approve.`,
          now,
        );
        this.#trailingEntryWatches.delete(key);
        this.#logger.info('trailing-entry-expired', { coin: candidate.coinSymbol });
        continue;
      }
      if (advanced.action !== 'recheck' || triggered.length >= MAX_ASSESSMENTS_PER_TICK) continue;
      if (
        this.#assessmentExchangeIsCoolingDown(candidate.spotExchangeKey, now)
        || this.#assessmentExchangeIsCoolingDown(candidate.futuresExchangeKey, now)
      ) continue;
      if (!this.#repository.markSignalRechecking(watch.signalId, candidate.rawSpreadPercent, now)) {
        this.#trailingEntryWatches.delete(key);
        continue;
      }
      this.#trailingEntryWatches.delete(key);
      triggered.push({ candidate, signalId: watch.signalId });
      this.#logger.info('trailing-entry-recheck-triggered', {
        coin: candidate.coinSymbol,
        direction: `${candidate.spotExchangeKey}->${candidate.futuresExchangeKey}`,
        peakSpreadPercent: advanced.peakSpreadPercent,
        currentSpreadPercent: advanced.currentSpreadPercent,
        dropPercent: advanced.dropFromPeakPercent,
      });
    }

    if (triggered.length === 0) return false;
    const unavailableExchangeKeys = new Set<string>();
    const results: CandidateAssessmentResult[] = [];
    this.#launchAssessmentTask(async () => {
      for (let offset = 0; offset < triggered.length; offset += ASSESSMENT_CONCURRENCY) {
      const batch = triggered.slice(offset, offset + ASSESSMENT_CONCURRENCY);
      results.push(...await Promise.all(
        batch.map((item) => this.#assessClaimedCandidate(
          item,
          unavailableExchangeKeys,
          'trailing-recheck',
        )),
      ));
      }
      if (!this.#entriesEnabled || this.#stopping) {
        for(const result of results) if(result.assessment?.eligible) this.#repository.expireSignal(result.signalId,'Approve отменён: новые входы остановлены.');
      } else this.#recheckedResults = results;
    });
    return true;
  }

  async #applyTrailingResults(results: CandidateAssessmentResult[]): Promise<boolean> {
    const eligible = results
      .filter((result): result is CandidateAssessmentResult & { assessment: ExecutionAssessment } => (
        result.assessment?.eligible === true && this.#repository.signalIsEligible(result.signalId)
      ))
      .sort((left, right) => new Decimal(right.assessment.netEdgePercent)
        .cmp(left.assessment.netEdgePercent));
    if (eligible.length === 0) return false;

    if (!this.#entriesEnabled || this.#fsm.state !== 'UNLOCKED') {
      for (const result of eligible) {
        this.#repository.expireSignal(
          result.signalId,
          'Повторный approve отменён: новые входы остановлены или слот уже занят.',
        );
      }
      return false;
    }

    const selected = eligible[0];
    if (!selected) return false;
    const notSelected = eligible.slice(1);
    for (const result of notSelected) {
      this.#startTrailingEntryWatch(result);
    }

    try {
      await this.#open(selected.candidate, selected.assessment, selected.signalId);
      this.#repository.markSignalOpened(selected.signalId);
      this.#cancelTrailingWatches(
        'Наблюдение отменено: для монеты открыта активная позиция.',
        selected.candidate.coinSymbol,
      );
      if (this.#activePositions.length >= this.#maxConcurrentPositions) {
        this.#cancelTrailingWatches('Наблюдение отменено: достигнут лимит активных позиций.');
      }
      return true;
    } catch (error) {
      this.#repository.expireSignal(selected.signalId, 'Открытие после trailing-подтверждения завершилось ошибкой.');
      this.#cancelTrailingWatches(
        'Наблюдение отменено после ошибки открытия позиции.',
        selected.candidate.coinSymbol,
      );
      throw error;
    }
  }

  #currentTrailingCandidate(candidate: ArbitrageCandidate, now: number): ArbitrageCandidate | undefined {
    const spotQuote = this.#state.get(candidate.coinSymbol, candidate.spotExchangeKey);
    const futuresQuote = this.#state.get(candidate.coinSymbol, candidate.futuresExchangeKey);
    if (
      !this.#fresh(spotQuote.updatedAt, spotQuote.status, now)
      || !this.#fresh(futuresQuote.updatedAt, futuresQuote.status, now)
      || !spotQuote.ask
      || !spotQuote.marketSymbol
      || !futuresQuote.bid
      || !futuresQuote.marketSymbol
    ) return undefined;

    return {
      ...candidate,
      spotMarketSymbol: spotQuote.marketSymbol,
      futuresMarketSymbol: futuresQuote.marketSymbol,
      spotAsk: spotQuote.ask,
      futuresBid: futuresQuote.bid,
      rawSpreadPercent: calculateSpreadPercent(futuresQuote.bid, spotQuote.ask),
      detectedAt: now,
    };
  }

  #trailingWatchKey(candidate: ArbitrageCandidate): string {
    return `${candidate.coinSymbol.toUpperCase()}:${candidate.spotExchangeKey}:${candidate.futuresExchangeKey}`;
  }

  #trailingWatchForCoin(rawSymbol: string): TrailingEntryWatch | undefined {
    const symbol = rawSymbol.toUpperCase();
    return [...this.#trailingEntryWatches.values()]
      .find((watch) => watch.candidate.coinSymbol.toUpperCase() === symbol);
  }

  #cancelTrailingWatches(reason: string, rawSymbol?: string): void {
    const symbol = rawSymbol?.toUpperCase();
    this.#repository.expireUnexecutedSignals(reason, symbol);
    this.#recheckedResults = this.#recheckedResults?.filter(result => {
      if (symbol && result.candidate.coinSymbol.toUpperCase() !== symbol) return true;
      this.#repository.expireSignal(result.signalId, reason);
      return false;
    });
    if (!this.#recheckedResults?.length) this.#recheckedResults = undefined;
    for (const [key, watch] of [...this.#trailingEntryWatches]) {
      if (symbol && watch.candidate.coinSymbol.toUpperCase() !== symbol) continue;
      this.#repository.expireSignal(watch.signalId, reason);
      this.#trailingEntryWatches.delete(key);
    }
  }

  #assessmentExchangeIsCoolingDown(exchangeKey: string, now: number): boolean {
    const unavailableUntil = this.#assessmentExchangeUnavailableUntil.get(exchangeKey) ?? 0;
    if (unavailableUntil <= now) {
      this.#assessmentExchangeUnavailableUntil.delete(exchangeKey);
      return false;
    }
    return true;
  }

  #coolDownAssessmentExchange(exchangeKey: string): void {
    this.#assessmentExchangeUnavailableUntil.set(
      exchangeKey,
      Date.now() + ASSESSMENT_EXCHANGE_COOLDOWN_MS,
    );
  }

  #activeAutoBlacklistEntries(now = Date.now()): AutoBlacklistEntry[] {
    const active: AutoBlacklistEntry[] = [];
    for (const [symbol, entry] of this.#autoBlacklistedCoins) {
      if (entry.blockedUntil <= now) {
        this.#autoBlacklistedCoins.delete(symbol);
        continue;
      }
      active.push(entry);
    }
    return active.sort((left, right) => left.blockedUntil - right.blockedUntil);
  }

  #autoBlacklistRouteKey(entry: Pick<AutoBlacklistRouteEntry, 'symbol' | 'spotExchangeKey' | 'futuresExchangeKey'>): string {
    return `${entry.symbol.toUpperCase()}:${entry.spotExchangeKey}:${entry.futuresExchangeKey}`;
  }

  #activeAutoBlacklistRoutes(now = Date.now()): AutoBlacklistRouteEntry[] {
    const active: AutoBlacklistRouteEntry[] = [];
    for (const [key, entry] of this.#autoBlacklistedRoutes) {
      if (entry.blockedUntil <= now) {
        this.#autoBlacklistedRoutes.delete(key);
        continue;
      }
      active.push(entry);
    }
    return active.sort((left, right) => left.blockedUntil - right.blockedUntil);
  }

  #coinIsBlacklisted(rawSymbol: string, now = Date.now()): boolean {
    const symbol = rawSymbol.toUpperCase();
    if (this.#blacklistedCoinSymbols.has(symbol)) return true;
    const autoBlock = this.#autoBlacklistedCoins.get(symbol);
    if (!autoBlock) return false;
    if (autoBlock.blockedUntil > now) return true;
    this.#autoBlacklistedCoins.delete(symbol);
    return false;
  }

  #maybeAutoBlacklist(candidate: ArbitrageCandidate, now = Date.now()): void {
    if (!this.#autoBlacklistSettings.enabled) return;
    const symbol = candidate.coinSymbol.toUpperCase();
    if (this.#coinIsBlacklisted(symbol, now)) return;
    const previousBlockUntil = this.#repository.lastAutoBlockUntil(symbol) ?? 0;
    const windowMs = this.#autoBlacklistSettings.windowMinutes * 60_000;
    const windowStartedAt = Math.max(now - windowMs, previousBlockUntil);
    const assessments = this.#repository.autoBlacklistAssessments(
      symbol,
      windowStartedAt,
      candidate.spotExchangeKey,
      candidate.futuresExchangeKey,
    );
    const candidateCount = this.#repository.autoBlacklistCandidateCount(
      symbol,
      windowStartedAt,
      candidate.spotExchangeKey,
      candidate.futuresExchangeKey,
    );
    const protectedByRecentApproval = this.#repository.coinHasRecentApproval(
      symbol,
      now - this.#autoBlacklistSettings.protectionMinutes * 60_000,
    );
    const decision = evaluateAutoBlacklist(
      assessments,
      protectedByRecentApproval,
      this.#autoBlacklistSettings,
      candidateCount,
    );
    if (!decision.shouldBlock || !decision.dominantStructuralClass) return;

    const blockedUntil = now + this.#autoBlacklistDurationMinutes * 60_000;
    const reason = `${decision.rejectedCount}/${decision.assessedCount} reject за ${this.#autoBlacklistSettings.windowMinutes} мин; `
      + `${decision.dominantStructuralCount}× ${structuralRejectionLabel(decision.dominantStructuralClass)}; `
      + `rate ${new Decimal(decision.candidateRatePerMinute).toDecimalPlaces(2).toString()}/мин`;
    const routeEntry: AutoBlacklistRouteEntry = {
      symbol,
      spotExchangeKey: candidate.spotExchangeKey,
      futuresExchangeKey: candidate.futuresExchangeKey,
      blockedAt: now,
      blockedUntil,
      reason,
      assessedCount: decision.assessedCount,
      rejectedCount: decision.rejectedCount,
      structuralRejectedCount: decision.structuralRejectedCount,
      dryRun: this.#autoBlacklistSettings.dryRun,
    };
    this.#repository.autoBlockRoute(routeEntry);
    this.#repository.recordAutoBlacklistDecision({
      symbol,
      spotExchangeKey: candidate.spotExchangeKey,
      futuresExchangeKey: candidate.futuresExchangeKey,
      occurredAt: now,
      action: this.#autoBlacklistSettings.dryRun ? 'would-block-route' : 'blocked-route',
      reason,
      metricsJson: JSON.stringify(decision),
    });
    if (this.#autoBlacklistSettings.dryRun) {
      this.#logger.info('coin-auto-blacklist-dry-run', {
        symbol,
        route: `${candidate.spotExchangeKey}->${candidate.futuresExchangeKey}`,
        reason,
      });
      return;
    }
    this.#autoBlacklistedRoutes.set(this.#autoBlacklistRouteKey(routeEntry), routeEntry);
    {
      const affectedRoutes = this.#activeAutoBlacklistRoutes(now)
        .filter((entry) => entry.symbol === symbol && !entry.dryRun);
      if (affectedRoutes.length < Math.max(2, this.#autoBlacklistSettings.minimumRoutesForCoinBlock)) {
        this.#logger.warn('route-auto-blacklisted', {
          symbol,
          route: `${candidate.spotExchangeKey}->${candidate.futuresExchangeKey}`,
          blockedUntil,
          reason,
        });
        return;
      }
    }
    const entry: AutoBlacklistEntry = {
      symbol,
      blockedAt: now,
      blockedUntil,
      reason,
      assessedCount: decision.assessedCount,
      rejectedCount: decision.rejectedCount,
      structuralRejectedCount: decision.structuralRejectedCount,
    };
    this.#repository.autoBlockCoin(entry);
    this.#autoBlacklistedCoins.set(symbol, entry);
    this.#logger.warn('coin-auto-blacklisted', {
      symbol,
      blockedUntil,
      durationMinutes: this.#autoBlacklistDurationMinutes,
      reason,
    });
  }

  async #assess(candidate: ArbitrageCandidate): Promise<ExecutionAssessment> {
    const configFingerprint = this.#assessmentConfigFingerprint();
    const [
      fundingCostPercent,
      spotQuoteVolumeUsdt,
      futuresQuoteVolumeUsdt,
    ] = await Promise.all([
      this.#marketData.expectedFundingCostForShortPercent(
        candidate.futuresExchangeKey,
        candidate.futuresMarketSymbol,
      ),
      this.#marketData.fetch24hQuoteVolumeUsdt(
        candidate.spotExchangeKey,
        candidate.spotMarketSymbol,
      ),
      this.#marketData.fetch24hQuoteVolumeUsdt(
        candidate.futuresExchangeKey,
        candidate.futuresMarketSymbol,
      ),
    ]);
    let maxSpotLegNotionalUsdt = Decimal.min(this.#legNotionalForMode(), this.#capitalRiskSettings.maxPositionLegUsdt).toString();
    let maxFuturesLegNotionalUsdt = maxSpotLegNotionalUsdt;
    if (this.#mode === 'paper') {
      const balances = this.#paperExchangeBalances(Date.now());
      const row = balances
        .find((balance) => balance.exchangeId === candidate.spotExchangeKey.split(':')[0]);
      const futuresRow = candidate.futuresExchangeKey.split(':')[0] === row?.exchangeId
        ? row
        : balances
          .find((balance) => balance.exchangeId === candidate.futuresExchangeKey.split(':')[0]);
      maxSpotLegNotionalUsdt = Decimal.min(
        maxSpotLegNotionalUsdt,
        row ? this.#walletCapacity(row.spot) : '0',
      ).toString();
      maxFuturesLegNotionalUsdt = Decimal.min(
        maxFuturesLegNotionalUsdt,
        futuresRow ? this.#walletCapacity(futuresRow.futures) : '0',
      ).toString();
    } else if (this.#mode === 'live') {
      const balances = await this.#liveCapacities(candidate.spotExchangeKey,candidate.futuresExchangeKey);
      maxSpotLegNotionalUsdt = Decimal.min(this.#capitalRiskSettings.maxPositionLegUsdt,balances.spot).toString();
      maxFuturesLegNotionalUsdt = Decimal.min(this.#capitalRiskSettings.maxPositionLegUsdt,balances.futures).toString();
    }
    const [spotBook, futuresBook] = await readFreshBookPair(
      () => this.#marketData.fetchExecutableOrderBook(candidate.spotExchangeKey,candidate.spotMarketSymbol),
      () => this.#marketData.fetchExecutableOrderBook(candidate.futuresExchangeKey,candidate.futuresMarketSymbol),
    );
    assertFreshBookPair(spotBook, futuresBook);
    const candidateProfile = this.#candidateProfile();
    const plannedMaximum = Decimal.min(maxSpotLegNotionalUsdt, maxFuturesLegNotionalUsdt);
    const plannedFractions = viableStagedFractions({
      settings: this.#entryStrategySettings,
      maximumLegNotionalUsdt: plannedMaximum.toString(),
      minimumLegNotionalUsdt: this.#minEntryNotionalForMode(),
    });
    const firstFraction = new Decimal(plannedFractions[0] ?? '1');
    const assessment = assessEntry({
      spotBook,
      futuresBook,
      maxSpotLegNotionalUsdt: new Decimal(maxSpotLegNotionalUsdt).mul(firstFraction).toString(),
      maxFuturesLegNotionalUsdt: new Decimal(maxFuturesLegNotionalUsdt).mul(firstFraction).toString(),
      minLegNotionalUsdt: this.#minEntryNotionalForMode(),
      entryThresholdPercent: this.#entryThresholdPercent,
      minExpectedProfitUsdt: this.#minExpectedProfitUsdt,
      maxEntrySpreadPercent: this.#maxEntrySpreadPercent,
      spotFeePercent: this.#config.spotTakerFeePercent,
      futuresFeePercent: this.#config.futuresTakerFeePercent,
      safetyBufferPercent: candidateProfile.safetyBufferPercent,
      maxSlippagePercent: candidateProfile.maxSlippagePercent,
      fundingCostPercent,
      spotQuoteVolumeUsdt,
      futuresQuoteVolumeUsdt,
      min24hQuoteVolumeUsdt: candidateProfile.min24hQuoteVolumeUsdt,
      exitThresholdPercent: this.#config.exitThresholdPercent,
      maxImmediateLossUsdt: createPositionRiskPlan(this.#capitalRiskSettings, plannedMaximum.toString()).maxImmediateLossUsdt,
    });
    return {
      ...assessment,
      configFingerprint,
      ...(plannedMaximum.lt(this.#minEntryNotionalForMode()) ? {
        eligible: false, rejectionReason: '[cash] Свободного баланса ноги недостаточно для минимального входа.',rejectionReasonCode:'insufficient-balance' as const,
      } : {}),
      plannedMaxLegNotionalUsdt: plannedMaximum.toString(),
      plannedFractions,
      entryBooks: { spot: spotBook, futures: futuresBook },
    };
  }

  async #assessPositionScale(plan: PositionScalePlan): Promise<PositionScaleAssessment> {
    const configFingerprint = this.#assessmentConfigFingerprint();
    const position = this.#activePositions.find((item) => item.id === plan.position.id);
    if (!position || position.state !== 'open') throw new Error('Позиция для долива больше не открыта.');
    const legNotionalUsdt = plan.triggerType === 'manual'
      ? plan.statistics.legNotionalUsdt
      : this.#positionScaleLegNotional(position);
    if (plan.triggerType !== 'manual' && plan.statistics.legNotionalUsdt !== legNotionalUsdt) {
      throw new Error('Размер долива изменён; требуется новая статистическая проверка.');
    }
    const spotQuote = this.#state.get(position.coinSymbol, position.spotExchangeKey);
    const futuresQuote = this.#state.get(position.coinSymbol, position.futuresExchangeKey);
    const candidate: ArbitrageCandidate = {
      coinSymbol: position.coinSymbol,
      spotExchangeKey: position.spotExchangeKey,
      futuresExchangeKey: position.futuresExchangeKey,
      spotMarketSymbol: position.spotMarketSymbol,
      futuresMarketSymbol: position.futuresMarketSymbol,
      spotAsk: spotQuote.ask ?? position.spotEntryPrice,
      futuresBid: futuresQuote.bid ?? position.futuresEntryPrice,
      rawSpreadPercent: plan.currentSpreadPercent,
      detectedAt: Date.now(),
    };
    const [
      fundingCostPercent,
      spotQuoteVolumeUsdt,
      futuresQuoteVolumeUsdt,
    ] = await Promise.all([
      this.#marketData.expectedFundingCostForShortPercent(
        candidate.futuresExchangeKey,
        candidate.futuresMarketSymbol,
      ),
      this.#marketData.fetch24hQuoteVolumeUsdt(
        candidate.spotExchangeKey,
        candidate.spotMarketSymbol,
      ),
      this.#marketData.fetch24hQuoteVolumeUsdt(
        candidate.futuresExchangeKey,
        candidate.futuresMarketSymbol,
      ),
    ]);
    let maxSpotLegNotionalUsdt: string;
    let maxFuturesLegNotionalUsdt: string;
    if (this.#mode === 'live') {
      const balances = await this.#liveCapacities(candidate.spotExchangeKey,candidate.futuresExchangeKey,position.id);
      maxSpotLegNotionalUsdt = Decimal.min(legNotionalUsdt,balances.spot).toString();
      maxFuturesLegNotionalUsdt = Decimal.min(legNotionalUsdt,balances.futures).toString();
    } else {
      const balances = this.#paperExchangeBalances(Date.now());
      const spotExchangeId = candidate.spotExchangeKey.split(':')[0] as string;
      const futuresExchangeId = candidate.futuresExchangeKey.split(':')[0] as string;
      const spotBalance = balances.find((balance) => balance.exchangeId === spotExchangeId);
      const futuresBalance = balances.find((balance) => balance.exchangeId === futuresExchangeId);
      maxSpotLegNotionalUsdt = Decimal.min(legNotionalUsdt, spotBalance ? this.#walletCapacity(spotBalance.spot, position.id) : '0').toString();
      maxFuturesLegNotionalUsdt = Decimal.min(legNotionalUsdt, futuresBalance ? this.#walletCapacity(futuresBalance.futures, position.id) : '0').toString();
    }
    const [spotBook, futuresBook] = await readFreshBookPair(
      () => this.#marketData.fetchExecutableOrderBook(candidate.spotExchangeKey,candidate.spotMarketSymbol),
      () => this.#marketData.fetchExecutableOrderBook(candidate.futuresExchangeKey,candidate.futuresMarketSymbol),
    );
    assertFreshBookPair(spotBook, futuresBook);
    const exitQuote = calculateExitSpreadPercent({spotBook,futuresBook,quantity:position.quantity});
    if (!exitQuote) throw new Error('Глубины недостаточно для проверки выхода текущей позиции перед доливом.');
    const mark = this.#positionPnl(position,exitQuote.spotVwap,exitQuote.futuresVwap,this.#fundingAdjustment(position,Date.now()).pnlUsdt);
    const blendedEntrySpread = new Decimal(position.futuresEntryPrice)
      .minus(position.spotEntryPrice)
      .div(position.spotEntryPrice)
      .mul(100);
    const recheckThreshold = plan.triggerType === 'staged' || plan.triggerType === 'manual'
      ? Decimal.max(
          this.#entryThresholdPercent,
          blendedEntrySpread.plus(this.#entryStrategySettings.minimumImprovementPercent),
        ).toString()
      : Decimal.max(
          this.#entryThresholdPercent,
          new Decimal(plan.requiredSpreadPercent).minus(POSITION_SCALE_MAX_REVERSAL_DROP_PERCENT),
        ).toString();
    const profile = this.#candidateProfile();
    const assessment = assessEntry({
      spotBook,
      futuresBook,
      maxSpotLegNotionalUsdt,
      maxFuturesLegNotionalUsdt,
      minLegNotionalUsdt: this.#minEntryNotionalForMode(),
      entryThresholdPercent: recheckThreshold,
      minExpectedProfitUsdt: this.#minExpectedProfitUsdt,
      maxEntrySpreadPercent: this.#maxEntrySpreadPercent,
      spotFeePercent: this.#config.spotTakerFeePercent,
      futuresFeePercent: this.#config.futuresTakerFeePercent,
      safetyBufferPercent: profile.safetyBufferPercent,
      maxSlippagePercent: profile.maxSlippagePercent,
      fundingCostPercent,
      spotQuoteVolumeUsdt,
      futuresQuoteVolumeUsdt,
      min24hQuoteVolumeUsdt: profile.min24hQuoteVolumeUsdt,
      exitThresholdPercent: position.exitThresholdPercent ?? this.#config.exitThresholdPercent,
      maxImmediateLossUsdt: this.#riskPlan(position).maxImmediateLossUsdt,
      existingExposure: { quantity: position.quantity, netPnlUsdt: mark.netPnlUsdt },
    });
    return { candidate, assessment: {
      ...assessment,
      configFingerprint,
      ...(Decimal.min(maxSpotLegNotionalUsdt, maxFuturesLegNotionalUsdt).lt(this.#minEntryNotionalForMode()) ? {
        eligible: false, rejectionReason: '[reserve] Баланса после резервов недостаточно для минимального долива.',rejectionReasonCode:'capital-reserve' as const,
      } : {}),
    } };
  }

  async #scalePosition(plan: PositionScalePlan, options: { readonly manual?: boolean } = {}): Promise<void> {
    const manual = options.manual === true || plan.triggerType === 'manual';
    const foundPosition = this.#activePositions.find((item) => item.id === plan.position.id);
    if (!foundPosition || foundPosition.state !== 'open') {
      if (manual) throw new TradingControlError('Позиция для долива больше не открыта.');
      return;
    }
    let position: StoredPosition = foundPosition;
    if (this.#mode !== 'paper' && (!manual || this.#mode !== 'live')) {
      throw new Error('Автоматический долив разрешён только в Paper.');
    }
    if ((!manual && !this.#entriesEnabled) || this.#fsm.state !== 'UNLOCKED') {
      if (manual) throw new TradingControlError('Execution-lock занят другой операцией.');
      return;
    }
    if (!manual && !['armed', 'tracking'].includes(position.scaleState ?? 'idle')) return;
    const positionId = position.id;
    if (position.rescueExitEnabled) throw new Error('Долив заблокирован режимом сейва.');
    const maximumAdditions = this.#maxPositionScaleAdditions(position);
    if ((position.scaleCount ?? 0) >= maximumAdditions) {
      if (manual) throw new TradingControlError(`Достигнут максимум доливов: ${maximumAdditions}.`);
      this.#updatePositionScaleProgress(position, {
        state: 'idle',
        maxLegNotionalUsdt: this.#positionScaleLegNotional(position),
        lastError: `Достигнут максимум доливов: ${maximumAdditions}.`,
      });
      return;
    }
    const expectedLegNotionalUsdt = manual
      ? plan.statistics.legNotionalUsdt
      : this.#positionScaleLegNotional(position);
    if (manual && new Decimal(expectedLegNotionalUsdt).gt(this.#manualScaleMaximumLegNotional(position))) {
      throw new TradingControlError('Оставшийся cap позиции уменьшился после preview.');
    }

    let scaleAssessment: PositionScaleAssessment;
    try {
      scaleAssessment = await this.#assessPositionScale(plan);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (manual) throw new TradingControlError(`Свежий assessment долива: ${message}`);
      this.#updatePositionScaleProgress(position, {
        state: 'cooldown',
        maxLegNotionalUsdt: this.#positionScaleLegNotional(position),
        cooldownUntil: Date.now() + 30_000,
        lastError: `Повторная проверка долива: ${message}`,
        waitReason: 'Локальный backoff 30 секунд после ошибки assessment.',
      });
      this.#logger.warn('position-scale-recheck-failed', { positionId: position.id, message });
      return;
    }
    const { candidate, assessment } = scaleAssessment;
    if (!assessment.eligible) {
      const reason = assessment.rejectionReason ?? 'Повторный assessment отклонил долив.';
      if (manual) throw new TradingControlError(reason);
      this.#updatePositionScaleProgress(position, {
        state: 'cooldown',
        maxLegNotionalUsdt: this.#positionScaleLegNotional(position),
        cooldownUntil: Date.now() + 30_000,
        lastError: reason,
        waitReason: 'Локальный backoff 30 секунд после reject повторного assessment.',
      });
      this.#logger.info('position-scale-rejected', { positionId: position.id, reason });
      return;
    }

    const recheckedPosition = this.#activePositions.find((item) => item.id === positionId);
    if (
      !recheckedPosition
      || recheckedPosition.state !== 'open'
      || (!manual && !this.#entriesEnabled)
      || this.#fsm.state !== 'UNLOCKED'
      || this.#forceExitPositionIds.has(positionId)
      || (!manual && !['armed', 'tracking'].includes(recheckedPosition.scaleState ?? 'idle'))
      || recheckedPosition.rescueExitEnabled
      || (!manual && this.#positionScaleLegNotional(recheckedPosition) !== expectedLegNotionalUsdt)
    ) {
      this.#logger.info('position-scale-cancelled-before-lock', { positionId });
      if (manual) throw new TradingControlError('Состояние позиции изменилось во время повторной проверки.');
      return;
    }
    position = recheckedPosition;

    this.#assertScaleRisk(position, assessment);

    const normalized = this.#normalizeHedgeAmount(candidate, assessment.quantity);
    this.#assertNormalizedEntryNotional(normalized, assessment);
    const adjustmentId = randomUUID();
    const createdAt = Date.now();
    this.#repository.beginPositionScaleAdjustment({
      id: adjustmentId,
      positionId: position.id,
      requestedLegNotionalUsdt: expectedLegNotionalUsdt,
      createdAt,
      triggerType: manual
        ? 'manual-force'
        : plan.triggerType === 'staged' ? 'automatic-staged' : 'automatic-statistical',
    });
    this.#fsm.transition('LOCKED_ENTERING');
    this.#activePositions = this.#activePositions.map((item) => item.id === position.id
      ? { ...item, state: 'recovering' }
      : item);
    let spotFill: OrderFill | undefined;
    let futuresFill: OrderFill | undefined;
    try {
      await this.#gateway.preflightBalances(
        candidate.spotExchangeKey,
        candidate.futuresExchangeKey,
        new Decimal(normalized.spotAmount).mul(assessment.spotLimitPrice).toString(),
        new Decimal(normalized.baseQuantity).mul(assessment.futuresEntryVwap).toString(),
      );
      await this.#gateway.prepareFutures(
        this.#requiredExchange(candidate.futuresExchangeKey),
        candidate.futuresMarketSymbol,
      );
      if (!manual && !this.#entriesEnabled) throw new TradingControlError('Новые входы остановлены до отправки долива.');
      this.#assertAssessmentFresh(assessment);
      spotFill = await this.#executeOrder(position.id, {
        exchangeKey: candidate.spotExchangeKey,
        symbol: candidate.spotMarketSymbol,
        side: 'buy',
        type: 'limit',
        amount: normalized.spotAmount,
        price: assessment.spotLimitPrice,
        purpose: 'spot-scale-entry',
        timeInForce: 'IOC',
        simulatedFillPrice: assessment.spotEntryVwap,
      }, adjustmentId);
      if (new Decimal(spotFill.filledAmount).lte(0)) throw new Error('Spot IOC долива не получил fill.');

      this.#transition('HEDGING', position.id);
      const actual = this.#normalizeHedgeAmount(candidate, spotFill.receivedBaseAmount ?? spotFill.filledAmount);
      futuresFill = await this.#executeOrder(position.id, {
        exchangeKey: candidate.futuresExchangeKey,
        symbol: candidate.futuresMarketSymbol,
        side: 'sell',
        type: 'market',
        amount: actual.futuresAmount,
        purpose: 'futures-scale-entry',
        simulatedFillPrice: assessment.futuresEntryVwap,
      }, adjustmentId);
      if (new Decimal(futuresFill.filledAmount).lte(0)) throw new Error('Futures Short долива не получил fill.');
      const addedQuantity = new Decimal(futuresFill.filledAmount).mul(actual.contractSize);
      const mismatch = new Decimal(spotFill.receivedBaseAmount ?? spotFill.filledAmount).minus(addedQuantity).abs();
      if (mismatch.div(spotFill.filledAmount).gt('0.001')) {
        throw new Error('Расхождение ног долива после исполнения превышает 0,1%.');
      }
      const previousQuantity = new Decimal(position.quantity);
      const newQuantity = previousQuantity.plus(addedQuantity);
      const newSpotEntryPrice = previousQuantity.mul(position.spotEntryPrice)
        .plus(addedQuantity.mul(spotFill.averagePrice))
        .div(newQuantity);
      const newFuturesEntryPrice = previousQuantity.mul(position.futuresEntryPrice)
        .plus(addedQuantity.mul(futuresFill.averagePrice))
        .div(newQuantity);
      const completedAt = Date.now();
      const executedStageIndex = position.entryPlanStageIndex ?? 0;
      let nextEntryPlanStageIndex = executedStageIndex + 1;
      let nextEntryPlanFractions = position.entryPlanFractions;
      const executedPlanFraction = position.entryPlanFractions?.[executedStageIndex];
      if (manual && position.entryPlanFractions && executedPlanFraction && position.entryPlanMaxLegNotionalUsdt) {
        const plannedStageNotional = new Decimal(position.entryPlanMaxLegNotionalUsdt).mul(executedPlanFraction);
        const remainingStageNotional = plannedStageNotional.minus(expectedLegNotionalUsdt);
        if (remainingStageNotional.gte(this.#minEntryNotionalForMode())) {
          const mutableFractions = [...position.entryPlanFractions];
          mutableFractions[executedStageIndex] = remainingStageNotional
            .div(position.entryPlanMaxLegNotionalUsdt).toString();
          nextEntryPlanFractions = mutableFractions;
          nextEntryPlanStageIndex = executedStageIndex;
        }
      }
      const nextFraction = nextEntryPlanFractions?.[nextEntryPlanStageIndex];
      const nextScaleNotionalUsdt = nextFraction && position.entryPlanMaxLegNotionalUsdt
        ? new Decimal(position.entryPlanMaxLegNotionalUsdt).mul(nextFraction).toString()
        : expectedLegNotionalUsdt;
      const nextScaleState: PositionScaleState = nextFraction ? 'armed' : 'idle';
      this.#repository.completePositionScaleAdjustment({
        adjustmentId,
        positionId: position.id,
        addedQuantity: addedQuantity.toString(),
        spotFillPrice: spotFill.averagePrice,
        futuresFillPrice: futuresFill.averagePrice,
        newQuantity: newQuantity.toString(),
        newSpotEntryPrice: newSpotEntryPrice.toString(),
        newFuturesEntryPrice: newFuturesEntryPrice.toString(),
        completedAt,
        nextScaleState,
        nextScaleNotionalUsdt,
        ...(nextFraction ? { nextScaleArmedAt: completedAt } : {}),
        nextEntryPlanStageIndex,
        ...(nextEntryPlanFractions ? { nextEntryPlanFractions } : {}),
      });
      this.#transition('IN_POSITION', position.id);
      this.#transition('UNLOCKED');
      const {
        scalePeakSpreadPercent: _scalePeakSpreadPercent,
        scaleLastError: _scaleLastError,
        ...rest
      } = position;
      const updatedPosition: StoredPosition = {
        ...rest,
        quantity: newQuantity.toString(),
        spotEntryPrice: newSpotEntryPrice.toString(),
        futuresEntryPrice: newFuturesEntryPrice.toString(),
        state: 'open',
        scaleState: nextScaleState,
        scaleMaxLegNotionalUsdt: nextScaleNotionalUsdt,
        scaleReversalConfirmations: 0,
        scaleHighEpisodes: 0,
        scaleRearmReady: false,
        scaleCount: (position.scaleCount ?? 0) + 1,
        entryPlanStageIndex: nextEntryPlanStageIndex,
        ...(nextEntryPlanFractions ? { entryPlanFractions: nextEntryPlanFractions } : {}),
        ...(nextFraction ? { scaleArmedAt: completedAt } : {}),
      };
      this.#activePositions = this.#activePositions.map((item) => item.id === position.id
        ? updatedPosition
        : item);
      this.#activePositionMetrics.delete(position.id);
      this.#fundingAdjustmentCache.delete(position.id);
      this.#logger.warn('position-scaled', {
        positionId: position.id,
        coin: position.coinSymbol,
        addedQuantity: addedQuantity.toString(),
        newQuantity: newQuantity.toString(),
        addSpreadPercent: assessment.executableSpreadPercent,
      });
      this.#recordBalanceSnapshots(completedAt, 'event');
      this.#guardUnverifiedFees(updatedPosition);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const unknown = /неизвестен результат|reconciliation/i.test(message);
      if (unknown) {
        this.#repository.failPositionScaleAdjustment({
          adjustmentId,
          positionId: position.id,
          status: 'unknown',
          reason: message,
          reopenPosition: false,
        });
        this.#entriesEnabled = false;
        this.#repository.setEntriesEnabled(false);
        this.#moveToRecovering(position.id, `Результат долива неизвестен: ${message}`);
        throw error;
      }
      try {
        if (futuresFill && new Decimal(futuresFill.filledAmount).gt(0)) {
          await this.#emergencyFuturesUnwind(candidate, position.id, futuresFill, adjustmentId, 'futures-scale-unwind');
        }
        if (spotFill && new Decimal(spotFill.filledAmount).gt(0)) {
          await this.#emergencySpotUnwind(candidate, position.id, spotFill, adjustmentId, 'spot-scale-unwind');
        }
        const cashflow = this.#repository.executionCashflowUsdt(position.id, position.mode,
          this.#config.spotTakerFeePercent, this.#config.futuresTakerFeePercent, adjustmentId);
        this.#repository.recordScaleAbortCashflow(position.id, adjustmentId, cashflow);
        const accounted = this.#repository.activePositions().find((p) => p.id === position.id);
        if (accounted) position = {...position,
          partialRealizedPnlUsdt:accounted.partialRealizedPnlUsdt ?? '0',
          partialSpotRealizedPnlUsdt:accounted.partialSpotRealizedPnlUsdt ?? '0',
          partialFuturesRealizedPnlUsdt:accounted.partialFuturesRealizedPnlUsdt ?? '0'};
      } catch (unwindError) {
        const unwindMessage = unwindError instanceof Error ? unwindError.message : String(unwindError);
        this.#repository.failPositionScaleAdjustment({
          adjustmentId,
          positionId: position.id,
          status: 'unknown',
          reason: `Unwind долива не подтверждён: ${unwindMessage}`,
          reopenPosition: false,
        });
        this.#entriesEnabled = false;
        this.#repository.setEntriesEnabled(false);
        this.#moveToRecovering(position.id, `Unwind долива не подтверждён: ${unwindMessage}`);
        throw unwindError;
      }
      this.#repository.failPositionScaleAdjustment({
        adjustmentId,
        positionId: position.id,
        status: 'failed',
        reason: message,
        reopenPosition: true,
        cooldownUntil: Date.now() + 30_000,
      });
      this.#activePositions = this.#activePositions.map((item) => item.id === position.id
        ? {
            ...position,
            state: 'open',
            scaleState: 'cooldown',
            scaleCooldownUntil: Date.now() + 30_000,
            scaleLastError: message,
            scaleWaitReason: 'Локальный backoff после отменённого исполнения.',
          }
        : item);
      const failedScaleSlotState = String(this.#fsm.state);
      if (failedScaleSlotState === 'LOCKED_ENTERING') {
        this.#transition('UNLOCKED');
      } else if (failedScaleSlotState === 'HEDGING') {
        this.#transition('IN_POSITION', position.id);
      }
      if (String(this.#fsm.state) === 'IN_POSITION') this.#transition('UNLOCKED');
      this.#logger.warn('position-scale-aborted', { positionId: position.id, message });
      if (manual) throw new TradingControlError(`Долив отменён и обе исполненные части unwind-подтверждены: ${message}`);
    }
  }

  async #open(candidate: ArbitrageCandidate, assessment: ExecutionAssessment, signalId: string): Promise<void> {
    if (!this.#entriesEnabled || this.#stopping) throw new TradingControlError('Новые входы остановлены.');
    if (!assessment.eligible || !this.#repository.signalIsEligible(signalId)) throw new TradingControlError('Сигнал больше не имеет действующего approve.');
    if (this.#coinIsBlacklisted(candidate.coinSymbol)) throw new TradingControlError('Монета добавлена в blacklist перед открытием.');
    const normalized = this.#normalizeHedgeAmount(candidate, assessment.quantity);
    this.#assertNormalizedEntryNotional(normalized, assessment);
    const positionId = randomUUID();
    const openedAt = Date.now();
    const plannedFractions = assessment.plannedFractions ?? ['1'];
    const entryPlanMode = plannedFractions.length > 1 ? 'staged' : 'full';
    const plannedMaximum = assessment.plannedMaxLegNotionalUsdt
      ?? Decimal.min(assessment.maxSpotLegNotionalUsdt, assessment.maxFuturesLegNotionalUsdt).toString();
    if(this.#mode==='paper') {
      const balances=this.#paperExchangeBalances(Date.now());
      const spotWallet=balances.find(b=>b.spot.exchangeKey===candidate.spotExchangeKey)?.spot;
      const futuresWallet=balances.find(b=>b.futures.exchangeKey===candidate.futuresExchangeKey)?.futures;
      if(!spotWallet||!futuresWallet||new Decimal(plannedMaximum).gt(Decimal.min(this.#walletCapacity(spotWallet),this.#walletCapacity(futuresWallet)))) {
        throw new TradingControlError('[reserve] Баланс/резервы изменились после assessment; требуется новая проверка.');
      }
    }
    const nextFraction = plannedFractions[1];
    const nextStageNotional = nextFraction
      ? new Decimal(plannedMaximum).mul(nextFraction).toString()
      : undefined;
    const preliminaryPosition: StoredPosition = {
      id: positionId,
      mode: this.#mode,
      coinSymbol: candidate.coinSymbol,
      spotExchangeKey: candidate.spotExchangeKey,
      futuresExchangeKey: candidate.futuresExchangeKey,
      spotMarketSymbol: candidate.spotMarketSymbol,
      futuresMarketSymbol: candidate.futuresMarketSymbol,
      quantity: normalized.baseQuantity,
      spotEntryPrice: assessment.spotEntryVwap,
      futuresEntryPrice: assessment.futuresEntryVwap,
      openedAt,
      exitThresholdPercent: this.#config.exitThresholdPercent,
      rescueExitEnabled: false,
      rescuePnlToleranceUsdt: this.#autoSaveSettings.defaultToleranceUsdt,
      ...(this.#autoSaveSettings.enabled ? {
        autoSaveAt: openedAt + this.#autoSaveSettings.afterMinutes * 60_000,
      } : {}),
      entryPlanMode,
      entryPlanMaxLegNotionalUsdt: plannedMaximum,
      entryPlanFractions: plannedFractions,
      entryPlanStageIndex: nextStageNotional ? 1 : plannedFractions.length,
      scaleState: nextStageNotional ? 'armed' : 'idle',
      scaleMaxLegNotionalUsdt: nextStageNotional ?? Decimal.min(
        Decimal.max(DEFAULT_POSITION_SCALE_LEG_NOTIONAL_USDT, this.#minEntryNotionalForMode()),
        this.#paperLegNotionalUsdt,
      ).toString(),
      ...(nextStageNotional ? { scaleArmedAt: openedAt } : {}),
      scaleReversalConfirmations: 0,
      scaleCount: 0,
      state: 'recovering',
    };
    this.#repository.beginEntry(preliminaryPosition, this.#maxConcurrentPositions,
      createPositionRiskPlan(this.#capitalRiskSettings, plannedMaximum), {signalId,configJson:JSON.stringify({
        fingerprint:this.#assessmentConfigFingerprint(),profile:this.#candidateProfile(),capital:this.#capitalRiskSettings,
        entryStrategy:this.#entryStrategySettings,entryThreshold:this.#entryThresholdPercent,maxSpread:this.#maxEntrySpreadPercent,
        minProfit:this.#minExpectedProfitUsdt,minNotional:this.#minEntryNotionalForMode(),autoSave:this.#autoSaveSettings,
        spotFee:this.#config.spotTakerFeePercent,futuresFee:this.#config.futuresTakerFeePercent,exitTarget:this.#config.exitThresholdPercent,
        assessment,
      })});
    this.#fsm.transition('LOCKED_ENTERING');
    let spotFill: OrderFill | undefined;
    let futuresFill: OrderFill | undefined;

    try {
      await this.#gateway.preflightBalances(
        candidate.spotExchangeKey,
        candidate.futuresExchangeKey,
        new Decimal(normalized.spotAmount).mul(assessment.spotLimitPrice).toString(),
        new Decimal(normalized.baseQuantity).mul(assessment.futuresEntryVwap).toString(),
      );
      const futureSpec = this.#requiredExchange(candidate.futuresExchangeKey);
      await this.#gateway.prepareFutures(futureSpec, candidate.futuresMarketSymbol);
      if (!this.#entriesEnabled) throw new TradingControlError('Новые входы остановлены до отправки первого ордера.');
      if (!this.#repository.signalIsEligible(signalId) || this.#coinIsBlacklisted(candidate.coinSymbol)) {
        throw new TradingControlError('Approve отменён до отправки первого ордера.');
      }
      this.#assertAssessmentFresh(assessment);

      const maxSpotPrice = assessment.spotLimitPrice;
      spotFill = await this.#executeOrder(positionId, {
        exchangeKey: candidate.spotExchangeKey,
        symbol: candidate.spotMarketSymbol,
        side: 'buy',
        type: 'limit',
        amount: normalized.spotAmount,
        price: maxSpotPrice,
        purpose: 'spot-entry',
        timeInForce: 'IOC',
        simulatedFillPrice: assessment.spotEntryVwap,
      });
      if (new Decimal(spotFill.filledAmount).lte(0)) {
        throw new Error('Spot IOC не получил fill.');
      }

      this.#transition('HEDGING', positionId);
      const actual = this.#normalizeHedgeAmount(candidate, spotFill.receivedBaseAmount ?? spotFill.filledAmount);
      futuresFill = await this.#executeOrder(positionId, {
        exchangeKey: candidate.futuresExchangeKey,
        symbol: candidate.futuresMarketSymbol,
        side: 'sell',
        type: 'market',
        amount: actual.futuresAmount,
        purpose: 'futures-entry',
        simulatedFillPrice: assessment.futuresEntryVwap,
      });
      if (new Decimal(futuresFill.filledAmount).lte(0)) throw new Error('Futures Short не получил fill.');

      const futuresBase = new Decimal(futuresFill.filledAmount).mul(actual.contractSize);
      const mismatch = new Decimal(spotFill.receivedBaseAmount ?? spotFill.filledAmount).minus(futuresBase).abs();
      if (mismatch.div(spotFill.filledAmount).gt('0.001')) {
        throw new Error('Расхождение ног после исполнения превышает 0,1%.');
      }

      const position: StoredPosition = {
        ...preliminaryPosition,
        quantity: futuresBase.toString(),
        spotEntryPrice: spotFill.averagePrice,
        futuresEntryPrice: futuresFill.averagePrice,
        state: 'open',
      };
      this.#repository.updatePositionQuantityAndPrices(
        positionId,
        position.quantity,
        position.spotEntryPrice,
        position.futuresEntryPrice,
      );
      this.#repository.markPositionOpen(positionId);
      this.#transition('IN_POSITION', positionId);
      this.#transition('UNLOCKED');
      this.#activePositions.push(position);
      this.#guardUnverifiedFees(position);
      this.#activePositionMetrics.delete(positionId);
      this.#fundingAdjustmentCache.delete(positionId);
      this.#consecutiveAborts = 0;
      this.#entryFailureBackoffs.delete(this.#candidateRouteKey(candidate));
      this.#logger.warn('position-opened', {
        positionId,
        mode: this.#mode,
        coin: position.coinSymbol,
        direction: `${position.spotExchangeKey}->${position.futuresExchangeKey}`,
      });
      this.#recordBalanceSnapshots(Date.now(), 'event');
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (/неизвестен результат|reconciliation/i.test(message)) {
        this.#entriesEnabled = false;
        this.#repository.setEntriesEnabled(false);
        this.#repository.markPositionRecovering(positionId);
        this.#trackRecoveringPosition(preliminaryPosition);
        this.#moveToRecovering(positionId, message);
        throw error;
      }
      if (futuresFill && new Decimal(futuresFill.filledAmount).gt(0)) {
        await this.#emergencyFuturesUnwind(candidate, positionId, futuresFill).catch((unwindError) => {
          const unwindMessage = unwindError instanceof Error ? unwindError.message : String(unwindError);
          this.#repository.markPositionRecovering(positionId);
          this.#trackRecoveringPosition(preliminaryPosition);
          this.#moveToRecovering(positionId, `Futures unwind не подтверждён: ${unwindMessage}`);
          throw unwindError;
        });
      }
      if (spotFill && new Decimal(spotFill.filledAmount).gt(0)) {
        await this.#emergencySpotUnwind(candidate, positionId, spotFill).catch((unwindError) => {
          const unwindMessage = unwindError instanceof Error ? unwindError.message : String(unwindError);
          this.#repository.markPositionRecovering(positionId);
          this.#trackRecoveringPosition(preliminaryPosition);
          this.#moveToRecovering(positionId, `Emergency unwind не подтверждён: ${unwindMessage}`);
          throw unwindError;
        });
      }
      try {
        const cashflow = this.#repository.executionCashflowUsdt(positionId, this.#mode,
          this.#config.spotTakerFeePercent, this.#config.futuresTakerFeePercent);
        this.#repository.closePosition(positionId, cashflow.netPnlUsdt, Date.now(), 'entry-abort', cashflow);
      } catch (accountingError) {
        this.#repository.markPositionRecovering(positionId);
        this.#trackRecoveringPosition(preliminaryPosition);
        this.#moveToRecovering(positionId, 'PnL аварийного выхода не подтверждён; reconciliation обязательна.');
        throw accountingError;
      }
      this.#consecutiveAborts += 1;
      this.#completeKnownEntryFailure(candidate, positionId, message);
      throw error;
    }
  }

  async #monitorPositions(): Promise<{
    readonly exitPlans: PositionExitPlan[];
    readonly scalePlans: PositionScalePlan[];
    readonly hadErrors: boolean;
  }> {
    const openPositions = this.#activePositions.filter((position) => position.state === 'open');
    const exitPlans: PositionExitPlan[] = [];
    const scalePlans: PositionScalePlan[] = [];
    let hadErrors = false;
    for (let offset = 0; offset < openPositions.length; offset += 2) {
      const batch = openPositions.slice(offset, offset + 2);
      const results = await Promise.all(batch.map(async (position) => {
        try {
          return await this.#inspectPosition(position);
        } catch (error) {
          hadErrors = true;
          const message = error instanceof Error ? error.message : String(error);
          this.#lastError = `Мониторинг ${position.coinSymbol}: ${message}`;
          this.#logger.warn('position-monitoring-failed', {
            positionId: position.id,
            coin: position.coinSymbol,
            message,
          });
          return undefined;
        }
      }));
      for (const result of results) {
        if (result?.exitPlan) exitPlans.push(result.exitPlan);
        if (result?.scalePlan) scalePlans.push(result.scalePlan);
      }
      // A ready exit must not wait for every other exchange/position batch.
      if (exitPlans.length > 0) break;
    }
    if (!hadErrors && this.#lastError?.startsWith('Мониторинг ')) this.#lastError = undefined;
    return { exitPlans, scalePlans, hadErrors };
  }

  async #inspectPosition(position: StoredPosition): Promise<PositionInspectionResult | undefined> {
    const [spotBook, futuresBook] = await readFreshBookPair(
      () => this.#marketData.fetchExecutableOrderBook(position.spotExchangeKey, position.spotMarketSymbol,50,0),
      () => this.#marketData.fetchExecutableOrderBook(position.futuresExchangeKey, position.futuresMarketSymbol,50,0),
    );
    assertFreshBookPair(spotBook, futuresBook);
    const exit = calculateExitSpreadPercent({ spotBook, futuresBook, quantity: position.quantity });
    if (!exit) return;
    let currentPosition = this.#activePositions.find((item) => item.id === position.id);
    if (!currentPosition || currentPosition.state !== 'open') return;
    if(currentPosition.quantity!==position.quantity || currentPosition.spotEntryPrice!==position.spotEntryPrice || currentPosition.futuresEntryPrice!==position.futuresEntryPrice)return;
    const checkedAt = Date.now();
    const funding = this.#fundingAdjustment(currentPosition, checkedAt);
    const pnl = this.#positionPnl(currentPosition, exit.spotVwap, exit.futuresVwap, funding.pnlUsdt);
    const scaleLegNotionalUsdt = this.#positionScaleLegNotional(currentPosition);
    const scaleQuote = quoteExecutableEntryForLegNotional({
      spotBook,
      futuresBook,
      legNotionalUsdt: scaleLegNotionalUsdt,
    });
    const profile = this.#candidateProfile();
    const scaleSampleValid = scaleQuote !== undefined
      && Decimal.min(scaleQuote.spotEntryNotionalUsdt, scaleQuote.futuresEntryNotionalUsdt)
        .gte(this.#minEntryNotionalForMode())
      && Decimal.max(scaleQuote.spotSlippagePercent, scaleQuote.futuresSlippagePercent)
        .lte(profile.maxSlippagePercent)
      && new Decimal(scaleQuote.executableSpreadPercent).lte(this.#maxEntrySpreadPercent);
    this.#activePositionMetrics.set(currentPosition.id, {
      positionId: currentPosition.id,
      checkedAt,
      exitSpreadPercent: exit.spreadPercent,
      spotExitVwap: exit.spotVwap,
      futuresExitVwap: exit.futuresVwap,
      grossPnlUsdt: pnl.grossPnlUsdt,
      feesUsdt: pnl.feesUsdt,
      feesVerified: pnl.feesVerified,
      fundingPnlUsdt: pnl.fundingPnlUsdt,
      netPnlUsdt: pnl.netPnlUsdt,
      fundingEventCount: funding.eventCount,
      fundingSource: funding.source,
      fundingUpdatedAt: funding.checkedAt,
      scaleSampleLegNotionalUsdt: scaleLegNotionalUsdt,
      scaleSampleValid,
      ...(scaleQuote ? {
        scaleAddSpreadPercent: scaleQuote.executableSpreadPercent,
        scaleAddSpotVwap: scaleQuote.spotEntryVwap,
        scaleAddFuturesVwap: scaleQuote.futuresEntryVwap,
        scaleAddQuantity: scaleQuote.quantity,
      } : {}),
    });
    if (scaleQuote) {
      this.#recordPositionScaleSample(
        currentPosition,
        checkedAt,
        scaleLegNotionalUsdt,
        scaleQuote,
        exit.spreadPercent,
        pnl.netPnlUsdt,
        scaleSampleValid,
      );
    } else {
      // Exit trajectory must remain available after the add budget is exhausted.
      this.#recordPositionScaleSample(currentPosition,checkedAt,'0',{
        quantity:currentPosition.quantity,spotEntryVwap:currentPosition.spotEntryPrice,futuresEntryVwap:currentPosition.futuresEntryPrice,
        spotEntryNotionalUsdt:'0',futuresEntryNotionalUsdt:'0',executableSpreadPercent:'0',spotSlippagePercent:'0',futuresSlippagePercent:'0',
      },exit.spreadPercent,pnl.netPnlUsdt,false);
    }
    const scaleStatistics = this.#positionScaleStatisticsFor(
      currentPosition,
      scaleLegNotionalUsdt,
      checkedAt,
    );
    const scalePlan = scaleQuote && scaleSampleValid && scaleStatistics
      ? this.#advancePositionScaleState(
          currentPosition,
          scaleQuote.executableSpreadPercent,
          scaleStatistics,
          checkedAt,
        )
      : undefined;
    if (
      currentPosition.rescueExitEnabled !== true
      && currentPosition.autoSaveAt !== undefined
      && checkedAt >= currentPosition.autoSaveAt
    ) {
      this.#repository.activatePositionSave(currentPosition.id, checkedAt, 'max-age');
      const {
        scaleArmedAt: _scaleArmedAt,
        scalePeakSpreadPercent: _scalePeakSpreadPercent,
        scaleCooldownUntil: _scaleCooldownUntil,
        scaleLastError: _scaleLastError,
        ...positionWithoutScaleProgress
      } = currentPosition;
      currentPosition = {
        ...positionWithoutScaleProgress,
        rescueExitEnabled: true,
        saveActivatedAt: checkedAt,
        saveReason: 'max-age',
        scaleState: 'idle',
        scaleReversalConfirmations: 0,
      };
      const index = this.#activePositions.findIndex((item) => item.id === currentPosition?.id);
      if (index >= 0) this.#activePositions[index] = currentPosition;
      this.#logger.warn('position-auto-save-activated', {
        positionId: currentPosition.id,
        coin: currentPosition.coinSymbol,
        autoSaveAt: currentPosition.autoSaveAt,
      });
    }
    const forceExit = this.#forceExitPositionIds.has(currentPosition.id);
    const exitThresholdPercent = currentPosition.exitThresholdPercent ?? this.#config.exitThresholdPercent;
    const closeReason = selectAutomaticPositionCloseReason({
      forceExit,
      rescueExitEnabled: currentPosition.rescueExitEnabled === true,
      fundingKnown: funding.source !== 'unavailable' && pnl.feesVerified,
      netPnlUsdt: pnl.netPnlUsdt,
      rescuePnlToleranceUsdt: currentPosition.rescuePnlToleranceUsdt ?? DEFAULT_RESCUE_PNL_TOLERANCE_USDT,
      exitSpreadPercent: exit.spreadPercent,
      exitThresholdPercent,
    });
    if (!closeReason) return scalePlan && !currentPosition.rescueExitEnabled ? { scalePlan } : {};
    return {
      exitPlan: {
        validUntil: Math.min(spotBook.timestamp, futuresBook.timestamp) + 5_000,
        position: currentPosition,
        spotExitVwap: exit.spotVwap,
        futuresExitVwap: exit.futuresVwap,
        closeReason,
        fundingPnlUsdt: funding.pnlUsdt,
      },
    };
  }

  #positionScaleLegNotional(position: StoredPosition): string {
    const configured = position.scaleMaxLegNotionalUsdt
      ?? DEFAULT_POSITION_SCALE_LEG_NOTIONAL_USDT;
    return Decimal.min(configured, this.#paperLegNotionalUsdt, this.#remainingBudget(position)).toString();
  }

  #riskPlan(position: StoredPosition): PositionRiskPlan {
    const persisted = this.#repository.positionRiskPlan(position.id);
    if (persisted) return persisted;
    // Positions opened before capital plans retain their existing size budget.
    return {maxLegUsdt: position.entryPlanMaxLegNotionalUsdt ?? this.#paperLegNotionalUsdt,
      maxImmediateLossUsdt: null, minAddIntervalMs: 0};
  }

  #remainingBudget(position: StoredPosition): string {
    const quantity = new Decimal(position.quantity).plus(position.partialExitedQuantity ?? '0');
    return remainingPositionBudget(this.#riskPlan(position),
      quantity.mul(position.spotEntryPrice).toString(), quantity.mul(position.futuresEntryPrice).toString());
  }

  #walletCapacity(balance: ExchangeLegBalanceSnapshot, ownPositionId?: string): string {
    const rate = balance.exchangeKey.endsWith(':spot') ? this.#config.spotTakerFeePercent : this.#config.futuresTakerFeePercent;
    const venue = balance.exchangeKey.split(':')[0]!;
    const unified = this.#mode === 'live' && this.#config.liveAccountLayouts?.[venue] === 'unified';
    const matches = (key: string) => unified ? key.split(':')[0] === venue : key === balance.exchangeKey;
    const reserved = this.#activePositions.reduce((sum, p) => {
      if (p.id === ownPositionId || p.mode !== this.#mode || p.rescueExitEnabled || p.entryPlanMode !== 'staged') return sum;
      const budget = this.#riskPlan(p).maxLegUsdt;
      const quantity = new Decimal(p.quantity).plus(p.partialExitedQuantity ?? '0');
      const spotReserve = matches(p.spotExchangeKey) ? Decimal.max(0,new Decimal(budget).minus(quantity.mul(p.spotEntryPrice))) : new Decimal(0);
      const futureReserve = matches(p.futuresExchangeKey) ? Decimal.max(0,new Decimal(budget).minus(quantity.mul(p.futuresEntryPrice))) : new Decimal(0);
      return sum.plus(spotReserve.plus(futureReserve).mul(new Decimal(1).plus(new Decimal(rate).div(100))));
    }, new Decimal(0));
    const committed = this.#activePositions.filter(p=>p.mode===this.#mode).reduce((sum,p)=>sum
      .plus(matches(p.spotExchangeKey) ? new Decimal(p.quantity).mul(p.spotEntryPrice) : 0)
      .plus(matches(p.futuresExchangeKey) ? new Decimal(p.quantity).mul(p.futuresEntryPrice) : 0),new Decimal(0));
    return walletEntryCapacity({freeUsdt: balance.freeUsdt, equityUsdt: balance.equityUsdt, usedUsdt: balance.usedUsdt,
      utilizationPercent: this.#mode === 'live' ? Decimal.min(this.#capitalRiskSettings.maxWalletUtilizationPercent,
        new Decimal(100).minus(this.#config.liveBalanceReservePercent)).toString() : this.#capitalRiskSettings.maxWalletUtilizationPercent,
      otherPlanReserveUsdt: reserved.plus(Decimal.max(0,committed.minus(balance.usedUsdt))).toString(), feePercent: rate});
  }

  async #liveCapacities(spotKey: string,futuresKey: string,ownPositionId?: string): Promise<{spot:string;futures:string}> {
    for (const key of [spotKey,futuresKey]) if (!this.#config.liveAccountLayouts?.[key.split(':')[0]!]) throw new Error('Live account layout не подтверждён.');
    const [spot,futures] = await Promise.all([this.#gateway.exchangeLegBalance(spotKey,true),this.#gateway.exchangeLegBalance(futuresKey,true)]);
    const capacity = (key: string,balance: typeof spot) => this.#walletCapacity({exchangeKey:key,status:'live',
      freeUsdt:balance.freeUsdt,usedUsdt:balance.usedUsdt,equityUsdt:balance.totalUsdt,updatedAt:Date.now()},ownPositionId);
    let spotCap = new Decimal(capacity(spotKey,spot)); let futureCap = new Decimal(capacity(futuresKey,futures));
    const venue = spotKey.split(':')[0]!;
    if (venue === futuresKey.split(':')[0] && this.#config.liveAccountLayouts?.[venue] === 'unified') {
      spotCap = futureCap = Decimal.min(spotCap,futureCap).div(2);
    }
    return {spot:spotCap.toString(),futures:futureCap.toString()};
  }

  #nextAddAt(position: StoredPosition): number {
    const last = this.#repository.completedPositionScaleLots(position.id).reduce((time, lot) => Math.max(time, lot.completedAt), position.openedAt);
    return last + this.#riskPlan(position).minAddIntervalMs;
  }

  #assertScaleRisk(position: StoredPosition, assessment: ExecutionAssessment): void {
    if (Date.now() < this.#nextAddAt(position)) throw new TradingControlError('[reserve] Ещё не истёк минимальный интервал между доливами.');
    const budget = this.#remainingBudget(position);
    if (Decimal.max(assessment.spotEntryNotionalUsdt, assessment.futuresEntryNotionalUsdt).gt(budget)) {
      throw new TradingControlError('[reserve] Долив превышает оставшийся общий бюджет позиции.');
    }
    if (position.mode === 'live' && !this.#repository.actualOrderFeesUsdt(position.id).entryComplete) {
      throw new TradingControlError('Долив запрещён: комиссии позиции не подтверждены.');
    }
  }

  #maxPositionScaleAdditions(position: StoredPosition): number {
    if (position.entryPlanMode === 'staged' && position.entryPlanFractions) {
      return position.entryPlanFractions.length - 1;
    }
    return POSITION_SCALE_MAX_ADDITIONS;
  }

  #manualScaleMaximumLegNotional(position: StoredPosition): string {
    if (
      position.entryPlanMode === 'staged'
      && position.entryPlanMaxLegNotionalUsdt
      && position.entryPlanFractions
    ) {
      const nextFraction = position.entryPlanFractions[position.entryPlanStageIndex ?? 0];
      if (nextFraction) {
        const nextTranche = new Decimal(position.entryPlanMaxLegNotionalUsdt).mul(nextFraction);
        if (nextTranche.gt(0)) return Decimal.min(nextTranche, this.#remainingBudget(position)).toString();
      }
    }
    const configured = position.scaleMaxLegNotionalUsdt ?? DEFAULT_POSITION_SCALE_LEG_NOTIONAL_USDT;
    return Decimal.min(configured, this.#mode === 'paper' ? this.#paperLegNotionalUsdt : configured, this.#remainingBudget(position)).toString();
  }

  #manualScalePlan(position: StoredPosition, legNotionalUsdt: string): PositionScalePlan {
    const spotQuote = this.#state.get(position.coinSymbol, position.spotExchangeKey);
    const futuresQuote = this.#state.get(position.coinSymbol, position.futuresExchangeKey);
    if (!spotQuote.ask || !futuresQuote.bid) {
      throw new TradingControlError('Нет свежего BBO обеих ног для preview долива.');
    }
    const currentSpreadPercent = calculateSpreadPercent(futuresQuote.bid, spotQuote.ask);
    return {
      position,
      statistics: {
        positionId: position.id,
        calculatedAt: Date.now(),
        legNotionalUsdt,
        lookbackMs: 0,
        sampleCount: 0,
        medianSpreadPercent: null,
        p90SpreadPercent: null,
        p95SpreadPercent: null,
        triggerSpreadPercent: currentSpreadPercent,
        episodeCount: 0,
        ready: true,
      },
      currentSpreadPercent,
      requiredSpreadPercent: currentSpreadPercent,
      triggerType: 'manual',
    };
  }

  #positionFingerprint(position: StoredPosition): string {
    return createHash('sha256').update(JSON.stringify({
      id: position.id,
      mode: position.mode,
      state: position.state,
      quantity: position.quantity,
      spotEntryPrice: position.spotEntryPrice,
      futuresEntryPrice: position.futuresEntryPrice,
      rescueExitEnabled: position.rescueExitEnabled,
      scaleCount: position.scaleCount,
      entryPlanStageIndex: position.entryPlanStageIndex,
      entryPlanFractions: position.entryPlanFractions,
    })).digest('hex');
  }

  #recordPositionScaleSample(
    position: StoredPosition,
    checkedAt: number,
    legNotionalUsdt: string,
    quote: ExecutableEntryQuote,
    exitSpreadPercent: string,
    netPnlUsdt: string,
    valid: boolean,
  ): void {
    const sampledAt = Math.floor(checkedAt / POSITION_SCALE_SAMPLE_INTERVAL_MS)
      * POSITION_SCALE_SAMPLE_INTERVAL_MS;
    if ((this.#lastPositionScaleSampleAt.get(position.id) ?? 0) >= sampledAt) return;
    this.#repository.recordPositionMarketSample({
      positionId: position.id,
      sampledAt,
      legNotionalUsdt,
      quantity: quote.quantity,
      spotEntryVwap: quote.spotEntryVwap,
      futuresEntryVwap: quote.futuresEntryVwap,
      addSpreadPercent: quote.executableSpreadPercent,
      exitSpreadPercent,
      netPnlUsdt,
      spotSlippagePercent: quote.spotSlippagePercent,
      futuresSlippagePercent: quote.futuresSlippagePercent,
      valid,
    });
    this.#lastPositionScaleSampleAt.set(position.id, sampledAt);
  }

  #positionScaleStatisticsFor(
    position: StoredPosition,
    legNotionalUsdt: string,
    now: number,
  ): PositionScaleStatistics | undefined {
    const cached = this.#positionScaleStatistics.get(position.id);
    const lastCalculatedAt = this.#lastPositionScaleStatsAt.get(position.id) ?? 0;
    if (
      cached
      && cached.legNotionalUsdt === legNotionalUsdt
      && now - lastCalculatedAt < POSITION_SCALE_STATS_REFRESH_MS
    ) return cached;
    const samples = this.#repository.positionScaleSamples(
      position.id,
      legNotionalUsdt,
      now - POSITION_SCALE_LOOKBACK_MS,
    );
    const statistics = calculatePositionScaleStatistics({
      positionId: position.id,
      calculatedAt: now,
      legNotionalUsdt,
      samples,
      minimumTriggerSpreadPercent: this.#entryThresholdPercent,
    });
    this.#positionScaleStatistics.set(position.id, statistics);
    this.#lastPositionScaleStatsAt.set(position.id, now);
    return statistics;
  }

  #advancePositionScaleState(
    position: StoredPosition,
    currentSpreadPercent: string,
    statistics: PositionScaleStatistics,
    now: number,
  ): PositionScalePlan | undefined {
    let current = this.#activePositions.find((item) => item.id === position.id);
    if (!current || current.state !== 'open') return undefined;
    if (current.rescueExitEnabled) return undefined;
    if (Date.now() < this.#nextAddAt(current)) {
      this.#updatePositionScaleProgress(current, {state:'armed', maxLegNotionalUsdt:this.#positionScaleLegNotional(current),
        armedAt:this.#nextAddAt(current), waitReason:`Интервал долива: следующий не раньше ${new Date(this.#nextAddAt(current)).toLocaleTimeString('ru-RU')}.`});
      return undefined;
    }
    if ((current.scaleState ?? 'idle') === 'cooldown') {
      if ((current.scaleCooldownUntil ?? 0) > now) {
        this.#updatePositionScaleProgress(current, {
          state: 'cooldown',
          maxLegNotionalUsdt: this.#positionScaleLegNotional(current),
          ...(current.scaleCooldownUntil === undefined ? {} : { cooldownUntil: current.scaleCooldownUntil }),
          waitReason: `Локальный backoff до ${new Date(current.scaleCooldownUntil as number).toLocaleTimeString('ru-RU')}.`,
        });
        return undefined;
      }
      this.#updatePositionScaleProgress(current, {
        state: current.entryPlanMode === 'staged' ? 'armed' : 'idle',
        maxLegNotionalUsdt: this.#positionScaleLegNotional(current),
        ...(current.entryPlanMode === 'staged' ? { armedAt: now } : {}),
      });
      return undefined;
    }
    if (!['armed', 'tracking'].includes(current.scaleState ?? 'idle')) return undefined;
    const staged = current.entryPlanMode === 'staged'
      && (current.entryPlanStageIndex ?? 0) < (current.entryPlanFractions?.length ?? 0);
    const blendedEntrySpread = new Decimal(current.futuresEntryPrice)
      .minus(current.spotEntryPrice)
      .div(current.spotEntryPrice)
      .mul(100);
    const requiredSpreadPercent = staged
      ? Decimal.max(
          this.#entryThresholdPercent,
          blendedEntrySpread
            .plus(this.#entryStrategySettings.minimumImprovementPercent)
            .plus(this.#entryStrategySettings.reversalDropPercent),
        ).toString()
      : statistics.triggerSpreadPercent ?? this.#entryThresholdPercent;
    if (!staged && !statistics.ready) {
      this.#updatePositionScaleProgress(current, {
        state: current.scaleState ?? 'armed',
        maxLegNotionalUsdt: this.#positionScaleLegNotional(current),
        ...(current.scaleArmedAt ? { armedAt: current.scaleArmedAt } : {}),
        waitReason: statistics.sampleCount < POSITION_SCALE_MIN_VALID_SAMPLES
          ? `Нужно samples ${statistics.sampleCount}/${POSITION_SCALE_MIN_VALID_SAMPLES}.`
          : `Нужно отдельных пиков ${statistics.episodeCount}/${POSITION_SCALE_MIN_EPISODES}.`,
      });
      return undefined;
    }

    if (current.scaleState === 'armed') {
      if (new Decimal(currentSpreadPercent).lt(requiredSpreadPercent)) {
        this.#updatePositionScaleProgress(current, {
          state: 'armed',
          maxLegNotionalUsdt: this.#positionScaleLegNotional(current),
          ...(current.scaleArmedAt ? { armedAt: current.scaleArmedAt } : { armedAt: now }),
          waitReason: `Ждём entry-дельту ≥ ${new Decimal(requiredSpreadPercent).toFixed(4)}%.`,
        });
        return undefined;
      }
      current = this.#updatePositionScaleProgress(current, {
        state: 'tracking',
        maxLegNotionalUsdt: this.#positionScaleLegNotional(current),
        armedAt: now,
        peakSpreadPercent: currentSpreadPercent,
        reversalConfirmations: 0,
        highEpisodes: 1,
        rearmReady: false,
        waitReason: `Пик зафиксирован; ждём откат ${this.#entryStrategySettings.reversalDropPercent}% × ${this.#entryStrategySettings.reversalConfirmations}.`,
      });
      return undefined;
    }

    const advanced = advanceTrailingEntry({
      startedAt: current.scaleArmedAt ?? now,
      peakSpreadPercent: current.scalePeakSpreadPercent ?? currentSpreadPercent,
      currentSpreadPercent,
      reversalConfirmations: current.scaleReversalConfirmations ?? 0,
      highEpisodeCount: current.scaleHighEpisodes ?? 1,
      rearmReady: current.scaleRearmReady ?? false,
    }, currentSpreadPercent, now, {
      minimumObservationMs: this.#entryStrategySettings.minimumObservationMs,
      maximumObservationMs: this.#entryStrategySettings.maximumWatchMs,
      requiredHighEpisodes: this.#entryStrategySettings.requiredHighEpisodes,
      rearmDropPercent: this.#entryStrategySettings.rearmDropPercent,
      reversalDropPercent: this.#entryStrategySettings.reversalDropPercent,
      reversalConfirmations: this.#entryStrategySettings.reversalConfirmations,
    });
    if (advanced.action === 'expire') {
      this.#updatePositionScaleProgress(current, {
        state: 'armed',
        maxLegNotionalUsdt: this.#positionScaleLegNotional(current),
        armedAt: now,
        waitReason: 'Окно пика истекло; поиск нового независимого high-episode начат заново.',
      });
      return undefined;
    }
    current = this.#updatePositionScaleProgress(current, {
      state: 'tracking',
      maxLegNotionalUsdt: this.#positionScaleLegNotional(current),
      armedAt: current.scaleArmedAt ?? now,
      peakSpreadPercent: advanced.peakSpreadPercent,
      reversalConfirmations: advanced.reversalConfirmations,
      highEpisodes: advanced.highEpisodeCount ?? 1,
      rearmReady: advanced.rearmReady ?? false,
      waitReason: advanced.action === 'recheck'
        ? 'Откат подтверждён; выполняется полный assessment.'
        : `Пики ${advanced.highEpisodeCount ?? 1}/${this.#entryStrategySettings.requiredHighEpisodes}; подтверждения ${advanced.reversalConfirmations}/${this.#entryStrategySettings.reversalConfirmations}.`,
    });
    return advanced.action === 'recheck'
      ? {
          position: current,
          statistics,
          currentSpreadPercent,
          requiredSpreadPercent,
          triggerType: staged ? 'staged' : 'statistical',
        }
      : undefined;
  }

  #updatePositionScaleProgress(position: StoredPosition, settings: {
    readonly state: PositionScaleState;
    readonly maxLegNotionalUsdt: string;
    readonly armedAt?: number;
    readonly peakSpreadPercent?: string;
    readonly reversalConfirmations?: number;
    readonly cooldownUntil?: number;
    readonly lastError?: string;
    readonly highEpisodes?: number;
    readonly rearmReady?: boolean;
    readonly waitReason?: string;
  }): StoredPosition {
    this.#repository.setPositionScaleSettings(position.id, settings);
    const {
      scaleArmedAt: _scaleArmedAt,
      scalePeakSpreadPercent: _scalePeakSpreadPercent,
      scaleCooldownUntil: _scaleCooldownUntil,
      scaleLastError: _scaleLastError,
      scaleHighEpisodes: _scaleHighEpisodes,
      scaleRearmReady: _scaleRearmReady,
      scaleWaitReason: _scaleWaitReason,
      ...rest
    } = position;
    const updated: StoredPosition = {
      ...rest,
      scaleState: settings.state,
      scaleMaxLegNotionalUsdt: settings.maxLegNotionalUsdt,
      scaleReversalConfirmations: settings.reversalConfirmations ?? 0,
      scaleHighEpisodes: settings.highEpisodes ?? 0,
      scaleRearmReady: settings.rearmReady ?? false,
      ...(settings.waitReason ? { scaleWaitReason: settings.waitReason } : {}),
      ...(settings.armedAt ? { scaleArmedAt: settings.armedAt } : {}),
      ...(settings.peakSpreadPercent ? { scalePeakSpreadPercent: settings.peakSpreadPercent } : {}),
      ...(settings.cooldownUntil ? { scaleCooldownUntil: settings.cooldownUntil } : {}),
      ...(settings.lastError ? { scaleLastError: settings.lastError } : {}),
    };
    const index = this.#activePositions.findIndex((item) => item.id === position.id);
    if (index >= 0) this.#activePositions[index] = updated;
    return updated;
  }

  async #closePosition(
    position: StoredPosition,
    spotExitVwap: string,
    futuresExitVwap: string,
    closeReason: string,
    fundingPnlUsdt: string,
  ): Promise<void> {
    const latest=this.#activePositions.find(p=>p.id===position.id);
    if(!latest||latest.state!=='open'||!['UNLOCKED','COOLDOWN'].includes(this.#fsm.state)
      ||latest.quantity!==position.quantity||latest.spotEntryPrice!==position.spotEntryPrice||latest.futuresEntryPrice!==position.futuresEntryPrice)return;
    this.#transition('EXITING', position.id);
    try {
      const normalized = this.#normalizePositionAmount(position);
      const futuresFill = await this.#executeOrder(position.id, {
        exchangeKey: position.futuresExchangeKey,
        symbol: position.futuresMarketSymbol,
        side: 'buy',
        type: 'market',
        amount: normalized.futuresAmount,
        purpose: 'futures-exit',
        reduceOnly: true,
        simulatedFillPrice: futuresExitVwap,
      });
      if (new Decimal(futuresFill.filledAmount).lte(0)) throw new Error('Futures reduceOnly не подтверждён.');

      const futuresClosedBase = new Decimal(futuresFill.filledAmount).mul(normalized.contractSize);
      const requestedBase = new Decimal(position.quantity);
      if (futuresClosedBase.gt(requestedBase.mul('1.001'))) {
        throw new Error('Futures reduceOnly сообщил fill больше локальной позиции; reconciliation обязательна.');
      }
      const matchedSpotAmount = this.#marketData.amountToPrecision(
        position.spotExchangeKey,
        position.spotMarketSymbol,
        Decimal.min(futuresClosedBase, requestedBase).toString(),
      );

      const spotFill = await this.#executeOrder(position.id, {
        exchangeKey: position.spotExchangeKey,
        symbol: position.spotMarketSymbol,
        side: 'sell',
        type: 'market',
        amount: matchedSpotAmount,
        purpose: 'spot-exit',
        simulatedFillPrice: spotExitVwap,
      });
      if (new Decimal(spotFill.filledAmount).lte(0)) throw new Error('Spot sell не подтверждён.');

      const matchedClosedBase = Decimal.min(futuresClosedBase, new Decimal(spotFill.filledAmount));
      const legMismatch = futuresClosedBase.minus(spotFill.filledAmount).abs();
      if (legMismatch.div(futuresClosedBase).gt('0.001')) {
        throw new Error(`Частичный выход рассинхронизировал ноги: futures=${futuresClosedBase.toString()}, spot=${spotFill.filledAmount}.`);
      }
      const remainingQuantity = Decimal.max(0, requestedBase.minus(matchedClosedBase));
      if (position.mode === 'live') {
        // Funding can settle between the monitoring quote and the actual exit.
        // Never hold the hedge open waiting for accounting; reconcile AFTER both legs.
        try {
          const finalFunding = await this.#gateway.privateFundingPnlUsdt(position.futuresExchangeKey, position.futuresMarketSymbol, position.openedAt);
          if (!finalFunding.verified) throw new Error('Private funding после выхода не подтверждён.');
          fundingPnlUsdt = finalFunding.pnlUsdt;
        } catch (error) {
          this.#repository.updatePositionQuantityAndPrices(position.id, remainingQuantity.toString(), position.spotEntryPrice, position.futuresEntryPrice);
          this.#activePositions = this.#activePositions.map(p => p.id === position.id ? {...p,quantity:remainingQuantity.toString()} : p);
          throw error;
        }
      }
      const totalEntryFees = this.#totalPositionEntryFees(position);
      if (position.mode === 'live' && (!totalEntryFees.verified || !spotFill.feeCostUsdtVerified || !futuresFill.feeCostUsdtVerified)) {
        // Preserve known exposure even when realized accounting cannot be certified.
        this.#repository.updatePositionQuantityAndPrices(position.id, remainingQuantity.toString(), position.spotEntryPrice, position.futuresEntryPrice);
        this.#activePositions = this.#activePositions.map((p) => p.id === position.id ? {...p,quantity:remainingQuantity.toString()} : p);
        throw new Error('Выход исполнен, но комиссии не подтверждены; reconciliation обязательна. PnL не фиксируется как окончательный.');
      }
      const spotExitFee = position.mode === 'live' && spotFill.feeCostUsdtVerified
        ? new Decimal(spotFill.feeCostUsdt ?? '0')
        : matchedClosedBase.mul(spotFill.averagePrice).mul(this.#config.spotTakerFeePercent).div(100);
      const futuresExitFee = position.mode === 'live' && futuresFill.feeCostUsdtVerified
        ? new Decimal(futuresFill.feeCostUsdt ?? '0')
        : matchedClosedBase.mul(futuresFill.averagePrice).mul(this.#config.futuresTakerFeePercent).div(100);
      const exitSlice = calculateExitSliceAccounting({
        currentQuantity: position.quantity,
        previouslyExitedQuantity: position.partialExitedQuantity ?? '0',
        closedQuantity: matchedClosedBase.toString(),
        spotEntryPrice: position.spotEntryPrice,
        futuresEntryPrice: position.futuresEntryPrice,
        spotExitPrice: spotFill.averagePrice,
        futuresExitPrice: futuresFill.averagePrice,
        totalSpotEntryFeesUsdt: totalEntryFees.spotUsdt,
        totalFuturesEntryFeesUsdt: totalEntryFees.futuresUsdt,
        spotExitFeeUsdt: spotExitFee.toString(),
        futuresExitFeeUsdt: futuresExitFee.toString(),
        cumulativeFundingPnlUsdt: fundingPnlUsdt,
        previouslyAppliedFundingPnlUsdt: position.partialFundingPnlUsdt ?? '0',
      });
      if (remainingQuantity.div(requestedBase).gt('0.001')) {
        this.#repository.applyPositionExitSlice({
          sliceId: randomUUID(),
          positionId: position.id,
          quantity: matchedClosedBase.toString(),
          remainingQuantity: remainingQuantity.toString(),
          spotFillPrice: spotFill.averagePrice,
          futuresFillPrice: futuresFill.averagePrice,
          spotPnlUsdt: exitSlice.spotPnlUsdt,
          futuresPnlUsdt: exitSlice.futuresPnlUsdt,
          netPnlUsdt: exitSlice.netPnlUsdt,
          fundingPnlUsdt: exitSlice.fundingPnlAppliedUsdt,
          completedAt: Date.now(),
        });
        this.#entriesEnabled = false;
        this.#repository.setEntriesEnabled(false);
        this.#repository.markPositionRecovering(position.id);
        this.#activePositions = this.#activePositions.map((item) => item.id === position.id
          ? {
              ...item,
              quantity: remainingQuantity.toString(),
              partialRealizedPnlUsdt: new Decimal(item.partialRealizedPnlUsdt ?? '0').plus(exitSlice.netPnlUsdt).toString(),
              partialSpotRealizedPnlUsdt: new Decimal(item.partialSpotRealizedPnlUsdt ?? '0').plus(exitSlice.spotPnlUsdt).toString(),
              partialFuturesRealizedPnlUsdt: new Decimal(item.partialFuturesRealizedPnlUsdt ?? '0').plus(exitSlice.futuresPnlUsdt).toString(),
              partialExitedQuantity: new Decimal(item.partialExitedQuantity ?? '0').plus(matchedClosedBase).toString(),
              partialFundingPnlUsdt: new Decimal(item.partialFundingPnlUsdt ?? '0').plus(exitSlice.fundingPnlAppliedUsdt).toString(),
              state: 'recovering',
            }
          : item);
        this.#moveToRecovering(
          position.id,
          `Обе ноги синхронно уменьшены на ${matchedClosedBase.toString()}, осталось ${remainingQuantity.toString()}; автоматические повторы остановлены.`,
        );
        return;
      }

      const totalPnlUsdt = new Decimal(position.partialRealizedPnlUsdt ?? '0').plus(exitSlice.netPnlUsdt).toString();
      const totalSpotPnlUsdt = new Decimal(position.partialSpotRealizedPnlUsdt ?? '0').plus(exitSlice.spotPnlUsdt).toString();
      const totalFuturesPnlUsdt = new Decimal(position.partialFuturesRealizedPnlUsdt ?? '0').plus(exitSlice.futuresPnlUsdt).toString();
      this.#repository.closePosition(position.id, totalPnlUsdt, Date.now(), closeReason, {
        spotPnlUsdt: totalSpotPnlUsdt,
        futuresPnlUsdt: totalFuturesPnlUsdt,
      });
      this.#statisticsCache = undefined;
      this.#activePositions = this.#activePositions.filter((item) => item.id !== position.id);
      this.#activePositionMetrics.delete(position.id);
      this.#fundingAdjustmentCache.delete(position.id);
      this.#fundingRefreshPositionIds.delete(position.id);
      this.#forceExitPositionIds.delete(position.id);
      this.#pairReentryDebounceUntil.set(
        this.#positionRouteKey(position),
        Date.now() + PAIR_REENTRY_DEBOUNCE_MS,
      );
      this.#transition('UNLOCKED');
      this.#logger.warn('position-closed', {
        positionId: position.id,
        pnlUsdt: totalPnlUsdt,
        feesUsdt: spotExitFee.plus(futuresExitFee).toString(),
        fundingPnlUsdt: exitSlice.fundingPnlAppliedUsdt,
      });
      this.#recordBalanceSnapshots(Date.now(), 'event');
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.#entriesEnabled = false;
      this.#repository.setEntriesEnabled(false);
      this.#repository.markPositionRecovering(position.id);
      this.#activePositions = this.#activePositions.map((item) => item.id === position.id
        ? { ...item, state: 'recovering' }
        : item);
      this.#moveToRecovering(position.id, message);
      throw error;
    }
  }

  #fundingAdjustment(position: StoredPosition, now: number): FundingAdjustment {
    const cached = this.#fundingAdjustmentCache.get(position.id);
    if (cached && now - cached.checkedAt < FUNDING_REFRESH_MS) return cached;
    if (!this.#fundingRefreshPositionIds.has(position.id)) {
      this.#fundingRefreshPositionIds.add(position.id);
      void this.#refreshFundingAdjustment(position, now).finally(() => {
        this.#fundingRefreshPositionIds.delete(position.id);
      });
    }
    return cached
      ? cached
      : {
          positionId: position.id,
          checkedAt: now,
          pnlUsdt: '0',
          eventCount: 0,
          source: 'unavailable',
        };
  }

  async #refreshFundingAdjustment(position: StoredPosition, now: number): Promise<void> {
    const cached = this.#fundingAdjustmentCache.get(position.id);
    try {
      if (position.mode === 'live') {
        const privateFunding = await this.#gateway.privateFundingPnlUsdt(
          position.futuresExchangeKey,
          position.futuresMarketSymbol,
          position.openedAt,
        );
        if (!privateFunding.verified) {
          throw new Error('Private funding ledger недоступен или содержит неподдерживаемую валюту комиссии.');
        }
        const adjustment: FundingAdjustment = {
          positionId: position.id,
          checkedAt: now,
          pnlUsdt: privateFunding.pnlUsdt,
          eventCount: privateFunding.eventCount,
          source: 'private-ledger',
        };
        if (this.#activePositions.some((item) => item.id === position.id)) {
          this.#fundingAdjustmentCache.set(position.id, adjustment);
        }
        return;
      }
      const history = await this.#marketData.settledFundingRates(
        position.futuresExchangeKey,
        position.futuresMarketSymbol,
        position.openedAt,
        now,
      );
      // Для Short положительная ставка является доходом, отрицательная — расходом.
      // После долива settlement-notional меняется только с момента фактического исполнения,
      // поэтому более ранние funding-события нельзя пересчитывать на увеличенную позицию.
      const completedScaleLots = this.#repository.completedPositionScaleLots(position.id);
      const completedExitSlices = this.#repository.completedPositionExitSlices(position.id);
      const originalQuantity = new Decimal(position.quantity).plus(position.partialExitedQuantity ?? '0');
      const totalFuturesEntryNotional = originalQuantity.mul(position.futuresEntryPrice);
      const addedEntryNotional = completedScaleLots.reduce(
        (sum, lot) => sum.plus(new Decimal(lot.addedQuantity).mul(lot.futuresFillPrice)),
        new Decimal(0),
      );
      const derivedOriginalNotional = totalFuturesEntryNotional.minus(addedEntryNotional);
      const originalNotional = derivedOriginalNotional.gt(0)
        ? derivedOriginalNotional
        : totalFuturesEntryNotional;
      const pnlUsdt = history.events.reduce((sum, event) => {
        const scaledNotional = completedScaleLots.reduce(
          (notional, lot) => lot.completedAt <= event.timestamp
            ? notional.plus(new Decimal(lot.addedQuantity).mul(lot.futuresFillPrice))
            : notional,
          originalNotional,
        );
        const eventNotional = completedExitSlices.reduce(
          (notional, slice) => slice.completedAt <= event.timestamp
            ? Decimal.max(0, notional.minus(new Decimal(slice.quantity).mul(position.futuresEntryPrice)))
            : notional,
          scaledNotional,
        );
        return sum.plus(eventNotional.mul(event.rate));
      }, new Decimal(0)).toString();
      const adjustment: FundingAdjustment = {
        positionId: position.id,
        checkedAt: now,
        pnlUsdt,
        eventCount: history.events.length,
        source: history.supported ? 'public-rate-history-estimate' : 'unavailable',
      };
      if (this.#activePositions.some((item) => item.id === position.id)) {
        this.#fundingAdjustmentCache.set(position.id, adjustment);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.#logger.warn('funding-history-unavailable', {
        positionId: position.id,
        exchangeKey: position.futuresExchangeKey,
        message,
      });
      const adjustment: FundingAdjustment = {
        positionId: position.id,
        checkedAt: now,
        pnlUsdt: cached?.pnlUsdt ?? '0',
        eventCount: cached?.eventCount ?? 0,
        source: 'unavailable',
      };
      if (this.#activePositions.some((item) => item.id === position.id)) {
        this.#fundingAdjustmentCache.set(position.id, adjustment);
      }
    }
  }

  #positionPnl(
    position: StoredPosition,
    spotExit: string,
    futuresExit: string,
    fundingPnlUsdt: string,
  ): PositionPnlBreakdown {
    const quantity = new Decimal(position.quantity);
    const entryFees = this.#totalPositionEntryFees(position);
    const spotExitFee = quantity.mul(spotExit).mul(this.#config.spotTakerFeePercent).div(100);
    const futuresExitFee = quantity.mul(futuresExit).mul(this.#config.futuresTakerFeePercent).div(100);
    const exitSlice = calculateExitSliceAccounting({
      currentQuantity: position.quantity,
      previouslyExitedQuantity: position.partialExitedQuantity ?? '0',
      closedQuantity: position.quantity,
      spotEntryPrice: position.spotEntryPrice,
      futuresEntryPrice: position.futuresEntryPrice,
      spotExitPrice: spotExit,
      futuresExitPrice: futuresExit,
      totalSpotEntryFeesUsdt: entryFees.spotUsdt,
      totalFuturesEntryFeesUsdt: entryFees.futuresUsdt,
      spotExitFeeUsdt: spotExitFee.toString(),
      futuresExitFeeUsdt: futuresExitFee.toString(),
      cumulativeFundingPnlUsdt: fundingPnlUsdt,
      previouslyAppliedFundingPnlUsdt: position.partialFundingPnlUsdt ?? '0',
    });
    const feesUsdt = new Decimal(exitSlice.spotEntryFeeAllocatedUsdt)
      .plus(exitSlice.futuresEntryFeeAllocatedUsdt)
      .plus(spotExitFee)
      .plus(futuresExitFee)
      .toString();
    const grossWithoutFunding = new Decimal(spotExit).minus(position.spotEntryPrice).mul(quantity)
      .plus(new Decimal(position.futuresEntryPrice).minus(futuresExit).mul(quantity));
    const spotNetPnlUsdt = new Decimal(position.partialSpotRealizedPnlUsdt ?? '0')
      .plus(exitSlice.spotPnlUsdt).toString();
    const futuresNetPnlUsdt = new Decimal(position.partialFuturesRealizedPnlUsdt ?? '0')
      .plus(exitSlice.futuresPnlUsdt).toString();
    const netPnlUsdt = new Decimal(position.partialRealizedPnlUsdt ?? '0')
      .plus(exitSlice.netPnlUsdt).toString();
    return {
      grossPnlUsdt: grossWithoutFunding.toString(),
      feesUsdt,
      feesVerified: entryFees.verified,
      fundingPnlUsdt,
      spotNetPnlUsdt,
      futuresNetPnlUsdt,
      netPnlUsdt,
    };
  }

  #guardUnverifiedFees(position: StoredPosition): void {
    if (position.mode !== 'live' || this.#repository.actualOrderFeesUsdt(position.id).entryComplete) return;
    // Finish hedging first; missing fees must not trigger an unhedged abort.
    this.#entriesEnabled = false;
    this.#repository.setEntriesEnabled(false);
    this.#lastError = `Комиссии позиции ${position.coinSymbol} не подтверждены. Новые входы остановлены; сопровождение продолжается.`;
  }

  #totalPositionEntryFees(position: StoredPosition): {
    readonly spotUsdt: string;
    readonly futuresUsdt: string;
    readonly verified: boolean;
  } {
    const originalQuantity = new Decimal(position.quantity).plus(position.partialExitedQuantity ?? '0');
    if (position.mode === 'live') {
      const recorded = this.#repository.actualOrderFeesUsdt(position.id);
      if (recorded.entryComplete) {
        return {
          spotUsdt: recorded.entrySpotUsdt,
          futuresUsdt: recorded.entryFuturesUsdt,
          verified: true,
        };
      }
    }
    return {
      spotUsdt: originalQuantity.mul(position.spotEntryPrice).mul(this.#config.spotTakerFeePercent).div(100).toString(),
      futuresUsdt: originalQuantity.mul(position.futuresEntryPrice).mul(this.#config.futuresTakerFeePercent).div(100).toString(),
      verified: position.mode !== 'live',
    };
  }

  async #emergencySpotUnwind(
    candidate: ArbitrageCandidate,
    positionId: string,
    spotFill: OrderFill,
    scope?: string,
    purpose: OrderRequest['purpose'] = 'emergency-spot-exit',
  ): Promise<void> {
    const book = await this.#marketData.fetchExecutableOrderBook(candidate.spotExchangeKey, candidate.spotMarketSymbol);
    const price = executableVwap(book.bids, spotFill.receivedBaseAmount ?? spotFill.filledAmount);
    const unwind = await this.#executeOrder(positionId, {
      exchangeKey: candidate.spotExchangeKey,
      symbol: candidate.spotMarketSymbol,
      side: 'sell',
      type: 'market',
      amount: spotFill.receivedBaseAmount ?? spotFill.filledAmount,
      purpose,
      simulatedFillPrice: price,
    }, scope);
    if (!new Decimal(unwind.filledAmount).eq(spotFill.receivedBaseAmount ?? spotFill.filledAmount)) throw new Error('Аварийная Spot-продажа подтверждена не полностью; reconciliation обязательна.');
  }

  async #emergencyFuturesUnwind(
    candidate: ArbitrageCandidate,
    positionId: string,
    futuresFill: OrderFill,
    scope?: string,
    purpose: OrderRequest['purpose'] = 'futures-exit',
  ): Promise<void> {
    const book = await this.#marketData.fetchExecutableOrderBook(
      candidate.futuresExchangeKey,
      candidate.futuresMarketSymbol,
    );
    const contractSize = this.#marketData.market(candidate.futuresExchangeKey, candidate.futuresMarketSymbol)?.contractSize;
    if (!contractSize) throw new Error('Неизвестный contractSize unwind; reconciliation обязательна.');
    const price = executableVwap(book.asks, new Decimal(futuresFill.filledAmount).mul(contractSize).toString());
    const unwind = await this.#executeOrder(positionId, {
      exchangeKey: candidate.futuresExchangeKey,
      symbol: candidate.futuresMarketSymbol,
      side: 'buy',
      type: 'market',
      amount: futuresFill.filledAmount,
      purpose,
      reduceOnly: true,
      simulatedFillPrice: price,
    }, scope);
    if (!new Decimal(unwind.filledAmount).eq(futuresFill.filledAmount)) throw new Error('Аварийный Futures reduceOnly подтверждён не полностью; reconciliation обязательна.');
  }

  #normalizeHedgeAmount(candidate: ArbitrageCandidate, requestedBase: string): NormalizedHedgeAmount {
    const futuresMarket = this.#marketData.market(candidate.futuresExchangeKey, candidate.futuresMarketSymbol);
    if (futuresMarket?.contractSize === undefined) throw new Error('Неизвестный contractSize Futures-инструмента.');
    const contractSize = new Decimal(futuresMarket.contractSize);
    if (contractSize.lte(0)) throw new Error('Некорректный contractSize Futures-инструмента.');
    const initialSpot = this.#marketData.amountToPrecision(
      candidate.spotExchangeKey,
      candidate.spotMarketSymbol,
      requestedBase,
    );
    const futuresContracts = this.#marketData.amountToPrecision(
      candidate.futuresExchangeKey,
      candidate.futuresMarketSymbol,
      new Decimal(initialSpot).div(contractSize).toString(),
    );
    const hedgedBase = new Decimal(futuresContracts).mul(contractSize);
    const spotAmount = this.#marketData.amountToPrecision(
      candidate.spotExchangeKey,
      candidate.spotMarketSymbol,
      hedgedBase.toString(),
    );
    const finalContracts = this.#marketData.amountToPrecision(
      candidate.futuresExchangeKey,
      candidate.futuresMarketSymbol,
      new Decimal(spotAmount).div(contractSize).toString(),
    );
    const baseQuantity = new Decimal(finalContracts).mul(contractSize);
    if (baseQuantity.lte(0)) throw new Error('После нормализации количество равно нулю.');
    this.#assertMarketMinimums(
      this.#marketData.market(candidate.spotExchangeKey, candidate.spotMarketSymbol),
      spotAmount,
      candidate.spotAsk,
      'Spot',
    );
    this.#assertMarketMinimums(futuresMarket, finalContracts, candidate.futuresBid, 'Futures');
    return {
      baseQuantity: baseQuantity.toString(),
      spotAmount,
      futuresAmount: finalContracts,
      contractSize: contractSize.toString(),
    };
  }

  #normalizePositionAmount(position: StoredPosition): NormalizedHedgeAmount {
    return this.#normalizeHedgeAmount({
      coinSymbol: position.coinSymbol,
      spotExchangeKey: position.spotExchangeKey,
      futuresExchangeKey: position.futuresExchangeKey,
      spotMarketSymbol: position.spotMarketSymbol,
      futuresMarketSymbol: position.futuresMarketSymbol,
      spotAsk: position.spotEntryPrice,
      futuresBid: position.futuresEntryPrice,
      rawSpreadPercent: '0',
      detectedAt: position.openedAt,
    }, position.quantity);
  }

  #assertMarketMinimums(market: MarketLike | undefined, amount: string, price: string, label: string): void {
    if (!market) throw new Error(`${label}: market metadata отсутствуют.`);
    const minAmount = market.limits?.amount?.min;
    if (minAmount !== undefined && new Decimal(amount).lt(minAmount)) {
      throw new Error(`${label}: количество ниже min amount.`);
    }
    const minCost = market.limits?.cost?.min;
    const baseAmount = market.contract ? new Decimal(amount).mul(market.contractSize ?? 1) : new Decimal(amount);
    if (minCost !== undefined && baseAmount.mul(price).lt(minCost)) {
      throw new Error(`${label}: notional ниже min cost.`);
    }
  }

  #assertNormalizedEntryNotional(
    normalized: NormalizedHedgeAmount,
    assessment: ExecutionAssessment,
  ): void {
    this.#assertAssessmentFresh(assessment);
    if (Decimal.max(normalized.spotAmount, normalized.baseQuantity).gt(assessment.quantity)) {
      throw new Error('После округления количество превышает проверенную глубину входа и выхода.');
    }
    const spotNotional = new Decimal(normalized.spotAmount).mul(assessment.spotEntryVwap);
    const futuresNotional = new Decimal(normalized.baseQuantity).mul(assessment.futuresEntryVwap);
    const minimum = new Decimal(this.#minEntryNotionalForMode());
    const maximumSpot = new Decimal(assessment.maxSpotLegNotionalUsdt);
    const maximumFutures = new Decimal(assessment.maxFuturesLegNotionalUsdt);
    if (Decimal.min(spotNotional, futuresNotional).lt(minimum)) {
      throw new Error(`После округления размер ноги ниже минимального входа ${minimum.toString()} USDT.`);
    }
    const worstCaseSpotCost = new Decimal(normalized.spotAmount).mul(assessment.spotLimitPrice);
    if (worstCaseSpotCost.gt(maximumSpot)) {
      throw new Error(`После округления Spot-нога превышает максимум ${maximumSpot.toString()} USDT.`);
    }
    if (futuresNotional.gt(maximumFutures)) {
      throw new Error(`После округления Futures-нога превышает максимум ${maximumFutures.toString()} USDT.`);
    }
    const expectedProfit = Decimal.min(spotNotional, futuresNotional).mul(assessment.netEdgePercent).div(100);
    if (expectedProfit.lt(this.#minExpectedProfitUsdt)) {
      throw new Error(`Ожидаемая чистая прибыль ${expectedProfit.toFixed(4)} USDT ниже цели ${this.#minExpectedProfitUsdt} USDT после округления.`);
    }
  }

  #assessmentConfigFingerprint(): string {
    return createHash('sha256').update(JSON.stringify({mode:this.#mode, profile:this.#candidateProfile(),
      entry:this.#entryThresholdPercent,maxSpread:this.#maxEntrySpreadPercent,minProfit:this.#minExpectedProfitUsdt,
      minimum:this.#minEntryNotionalForMode(),paperMaximum:this.#paperLegNotionalUsdt, capital:this.#capitalRiskSettings,
      entryStrategy:this.#entryStrategySettings})).digest('hex');
  }

  #assertAssessmentFresh(assessment: ExecutionAssessment): void {
    if (this.#stopping) throw new TradingControlError('Бот завершает работу; новые ордера входа запрещены.');
    if (assessment.configFingerprint && assessment.configFingerprint !== this.#assessmentConfigFingerprint()) {
      throw new Error('Устаревшие данные: настройки изменились во время assessment; требуется новая проверка.');
    }
    if (assessment.validUntil !== undefined && Date.now() >= assessment.validUntil) {
      throw new Error('Устаревшие данные: assessment истёк до отправки первого ордера.');
    }
  }

  async #executeOrder(
    positionId: string,
    request: Omit<Parameters<OrderGateway['execute']>[1], 'id' | 'clientOrderId'>,
    idempotencyScope?: string,
  ): Promise<OrderFill> {
    const id = randomUUID();
    const clientOrderSeed = idempotencyScope
      ? `${positionId}:${idempotencyScope}:${request.purpose}`
      : `${positionId}:${request.purpose}`;
    const clientOrderId = `eh-${createHash('sha256')
      .update(clientOrderSeed)
      .digest('hex')
      .slice(0, 20)}`;
    this.#repository.recordOrder({
      ...(idempotencyScope ? {executionScope:idempotencyScope} : {}),
      id,
      positionId,
      clientOrderId,
      exchangeKey: request.exchangeKey,
      symbol: request.symbol,
      side: request.side,
      purpose: request.purpose,
      amount: request.amount,
      ...(request.price ? { price: request.price } : {}),
      status: 'pending',
    });
    let fill: OrderFill;
    try {
      const market = this.#marketData.market(request.exchangeKey, request.symbol);
      const contractSize = request.exchangeKey.endsWith(':swap') ? market?.contractSize : 1;
      if (!contractSize || contractSize <= 0) throw new Error('Неизвестен contractSize ордера; reconciliation обязательна.');
      fill = await this.#gateway.execute(this.#mode, { ...request, contractSize:String(contractSize), id, clientOrderId });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.#repository.failOrder(id, /неизвестен результат|reconciliation/i.test(message) ? 'unknown' : 'failed');
      throw error;
    }
    this.#repository.confirmOrder({
      id,
      filledAmount: fill.filledAmount,
      averagePrice: fill.averagePrice,
      cost: fill.cost,
      feeCost: fill.feeCost,
      ...(fill.feeCurrency ? { feeCurrency: fill.feeCurrency } : {}),
      ...(fill.feeCostUsdt ? { feeCostUsdt: fill.feeCostUsdt } : {}),
      feeCostUsdtVerified: fill.feeCostUsdtVerified,
      remainingAmount: fill.remainingAmount,
      terminal: fill.terminal,
      status: fill.status,
      ...(fill.exchangeOrderId ? { rawOrderId: fill.exchangeOrderId } : {}),
    });
    return fill;
  }

  #recordRawCandidate(candidate: ArbitrageCandidate): void {
    this.#repository.recordSignal({
      id: this.#signalId(candidate),
      detectedAt: candidate.detectedAt,
      coinSymbol: candidate.coinSymbol,
      spotExchangeKey: candidate.spotExchangeKey,
      futuresExchangeKey: candidate.futuresExchangeKey,
      rawSpreadPercent: candidate.rawSpreadPercent,
      status: 'candidate',
    });
  }

  #recordAssessedSignal(
    signalId: string,
    candidate: ArbitrageCandidate,
    assessment: ExecutionAssessment,
  ): boolean {
    const hasExecutableSize = new Decimal(assessment.quantity).gt(0);
    return this.#repository.completeSignal(signalId, {
      rawSpreadPercent: candidate.rawSpreadPercent,
      executableSpreadPercent: assessment.executableSpreadPercent,
      netEdgePercent: assessment.netEdgePercent,
      ...(hasExecutableSize ? {
        quantity: assessment.quantity,
        spotEntryNotionalUsdt: assessment.spotEntryNotionalUsdt,
        futuresEntryNotionalUsdt: assessment.futuresEntryNotionalUsdt,
      } : {}),
      status: assessment.eligible ? 'eligible' : 'rejected',
      ...(assessment.rejectionReason ? { reason: assessment.rejectionReason } : {}),
      ...(assessment.rejectionReasonCode ? { reasonCode: assessment.rejectionReasonCode } : {}),
    });
  }

  #recordUnavailableAssessment(
    signalId: string,
    candidate: ArbitrageCandidate,
    error: PublicOrderBookUnavailableError,
  ): void {
    this.#repository.completeSignal(signalId, {
      rawSpreadPercent: candidate.rawSpreadPercent,
      status: 'rejected',
      reason: `Проверка пропущена: публичный стакан ${error.exchangeKey} временно недоступен.`,
    });
  }

  #signalId(candidate: ArbitrageCandidate): string {
    const bucket = Math.floor(candidate.detectedAt / 10_000);
    return `${bucket}:${candidate.coinSymbol}:${candidate.spotExchangeKey}:${candidate.futuresExchangeKey}`;
  }

  #transition(next: Parameters<SlotFsm['transition']>[0], positionId?: string): void {
    const previous = this.#fsm.state;
    this.#fsm.transition(next);
    this.#repository.transitionSlot(previous, next, positionId ? { positionId } : {});
  }

  #releaseCooldown(): void {
    const runtime = this.#repository.runtimeState();
    if ((runtime.cooldownUntil ?? 0) > Date.now()) return;
    if (this.#consecutiveAborts >= this.#config.maxConsecutiveAborts) {
      const message = `Автоматические входы остановлены после ${this.#consecutiveAborts} abort подряд.`;
      this.#entriesEnabled = false;
      this.#repository.setEntriesEnabled(false);
      const previous = this.#fsm.state;
      this.#fsm.transition('HALTED');
      this.#repository.transitionSlot(previous, 'HALTED', { error: message });
      this.#lastError = message;
      return;
    }
    this.#transition('UNLOCKED');
  }

  #candidateRouteKey(candidate: ArbitrageCandidate): string {
    return `${candidate.coinSymbol.toUpperCase()}:${candidate.spotExchangeKey}:${candidate.futuresExchangeKey}`;
  }

  #positionRouteKey(position: StoredPosition): string {
    return `${position.coinSymbol.toUpperCase()}:${position.spotExchangeKey}:${position.futuresExchangeKey}`;
  }

  #candidateBackoffActive(candidate: ArbitrageCandidate, now: number): boolean {
    const key = this.#candidateRouteKey(candidate);
    const routeBlock = this.#autoBlacklistedRoutes.get(key);
    if (routeBlock && routeBlock.blockedUntil <= now) this.#autoBlacklistedRoutes.delete(key);
    const failure = this.#entryFailureBackoffs.get(key);
    if (failure && failure.until <= now) this.#entryFailureBackoffs.delete(key);
    const debounceUntil = this.#pairReentryDebounceUntil.get(key) ?? 0;
    if (debounceUntil <= now) this.#pairReentryDebounceUntil.delete(key);
    return (routeBlock?.blockedUntil ?? 0) > now || (failure?.until ?? 0) > now || debounceUntil > now;
  }

  #completeKnownEntryFailure(candidate: ArbitrageCandidate, positionId: string, message: string): void {
    const key = this.#candidateRouteKey(candidate);
    const previous = this.#entryFailureBackoffs.get(key);
    const count = (previous?.count ?? 0) + 1;
    const step = KNOWN_FAILURE_BACKOFF_STEPS_MS[
      Math.min(count - 1, KNOWN_FAILURE_BACKOFF_STEPS_MS.length - 1)
    ] as number;
    const jitter = Math.floor(step * 0.1 * (Number.parseInt(createHash('sha256').update(`${key}:${count}`).digest('hex').slice(0, 4), 16) / 0xffff));
    this.#entryFailureBackoffs.set(key, { count, until: Date.now() + step + jitter });
    if (this.#fsm.state === 'LOCKED_ENTERING' || this.#fsm.state === 'HEDGING') {
      this.#transition('UNLOCKED');
    }
    if (this.#consecutiveAborts >= this.#config.maxConsecutiveAborts) {
      this.#entriesEnabled = false;
      this.#repository.setEntriesEnabled(false);
      const haltMessage = `Автоматические входы остановлены после ${this.#consecutiveAborts} abort подряд. Последняя причина: ${message}`;
      this.#transition('HALTED', positionId);
      this.#lastError = haltMessage;
      this.#repository.setSlotError(haltMessage);
    }
  }

  #moveToRecovering(positionId: string, error: string): void {
    const previous = this.#fsm.state;
    if (previous !== 'RECOVERING') {
      this.#fsm.transition('RECOVERING');
      this.#repository.transitionSlot(previous, 'RECOVERING', { positionId, error });
    } else {
      this.#repository.setSlotError(error);
    }
    this.#lastError = error;
  }

  #recoverEmptySlot(): void {
    const previous = this.#fsm.state;
    if (previous !== 'RECOVERING') {
      this.#fsm.transition('RECOVERING');
      this.#repository.transitionSlot(previous, 'RECOVERING');
    }
    this.#transition('UNLOCKED');
  }

  #fresh(updatedAt: number | undefined, status: string, now: number): boolean {
    return status === 'live' && updatedAt !== undefined && now >= updatedAt && now - updatedAt <= this.#config.staleAfterMs;
  }

  #exchangeBalances(now: number): ExchangeBalanceSnapshot[] {
    if (this.#mode === 'paper') return this.#paperExchangeBalances(now);
    if (this.#mode === 'live' && this.#liveExchangeBalances.length > 0) {
      return this.#liveExchangeBalances;
    }
    return this.#exchangeIds().map((exchangeId) => ({
      exchangeId,
      spot: this.#unavailableBalanceLeg(`${exchangeId}:spot`, now),
      futures: this.#unavailableBalanceLeg(`${exchangeId}:swap`, now),
    }));
  }

  #paperExchangeBalances(now: number): ExchangeBalanceSnapshot[] {
    const paperPositions = this.#activePositions.filter((position) => position.mode === 'paper');
    return buildPaperExchangeBalances({
      exchangeIds: this.#exchangeIds(),
      startingBalanceUsdt: this.#paperStartingBalanceUsdt,
      spotFeePercent: this.#config.spotTakerFeePercent,
      futuresFeePercent: this.#config.futuresTakerFeePercent,
      closedTrades: this.#repository.paperBalanceTrades(),
      activeMarks: paperPositions.map((position) => {
        const metrics = this.#activePositionMetrics.get(position.id);
        return {
          position,
          spotExitPrice: metrics?.spotExitVwap ?? position.spotEntryPrice,
          futuresExitPrice: metrics?.futuresExitVwap ?? position.futuresEntryPrice,
          fundingPnlUsdt: metrics?.fundingPnlUsdt ?? '0',
        };
      }),
      now,
    });
  }

  #recordBalanceSnapshots(now: number, kind: 'hourly' | 'event'): void {
    if (this.#mode !== 'paper' && this.#mode !== 'live') return;
    // Не занимать часовой bucket синтетическими нулями во время первого
    // асинхронного чтения private balances. Следующий tick запишет реальные
    // или явно частичные данные после завершения refresh.
    if (this.#mode === 'live' && this.#liveExchangeBalances.length === 0) return;
    const bucketAt = Math.floor(now / 3_600_000) * 3_600_000;
    if (kind === 'hourly' && this.#lastHourlyBalanceBucket.get(this.#mode) === bucketAt) return;
    const balances = this.#exchangeBalances(now);
    const scopeVersion = createHash('sha256').update(JSON.stringify({
      mode: this.#mode,
      exchangeIds: balances.map((balance) => balance.exchangeId).sort(),
      ...(this.#mode === 'live' ? {accountLayouts:this.#config.liveAccountLayouts ?? {}} : {}),
      ...(this.#mode === 'paper' ? { startingBalanceUsdt: this.#paperStartingBalanceUsdt } : {}),
    })).digest('hex').slice(0, 16);
    const records: Parameters<TradingRepository['recordBalanceSnapshots']>[0][number][] = [];
    for (const balance of balances) {
      if (this.#mode === 'paper' || this.#config.liveAccountLayouts?.[balance.exchangeId] === 'separate') {
        for (const [accountType, leg] of [['spot', balance.spot], ['futures', balance.futures]] as const) {
          records.push({
            snapshotId: kind === 'hourly'
              ? `hourly:${this.#mode}:${bucketAt}:${leg.exchangeKey}`
              : `event:${this.#mode}:${now}:${leg.exchangeKey}`,
            mode: this.#mode,
            bucketAt,
            capturedAt: now,
            exchangeId: balance.exchangeId,
            accountKey: leg.exchangeKey,
            accountType,
            currency: 'USDT',
            freeUsdt: leg.freeUsdt,
            usedUsdt: leg.usedUsdt,
            equityUsdt: leg.equityUsdt,
            realizedPnlUsdt: leg.realizedPnlUsdt ?? '0',
            unrealizedPnlUsdt: leg.unrealizedPnlUsdt ?? '0',
            sourceStatus: leg.status,
            sourceUpdatedAt: leg.updatedAt,
            scopeVersion,
            snapshotKind: kind,
          });
        }
        continue;
      }
      const bothLive = balance.spot.status === 'live' && balance.futures.status === 'live';
      const identifiedUnified = this.#config.liveAccountLayouts?.[balance.exchangeId] === 'unified';
      // Equal numeric balances are not account identity; use the attested layout.
      const selected = new Decimal(balance.spot.equityUsdt).lte(balance.futures.equityUsdt)
        ? balance.spot : balance.futures;
      records.push({
        snapshotId: kind === 'hourly'
          ? `hourly:${this.#mode}:${bucketAt}:${balance.exchangeId}:deduplicated`
          : `event:${this.#mode}:${now}:${balance.exchangeId}:deduplicated`,
        mode: this.#mode,
        bucketAt,
        capturedAt: now,
        exchangeId: balance.exchangeId,
        accountKey: `${balance.exchangeId}:${identifiedUnified ? 'unified' : 'unknown'}`,
        accountType: identifiedUnified ? 'unified' : 'unknown',
        currency: 'USDT',
        freeUsdt: selected.freeUsdt,
        usedUsdt: selected.usedUsdt,
        equityUsdt: selected.equityUsdt,
        realizedPnlUsdt: '0',
        unrealizedPnlUsdt: '0',
        sourceStatus: identifiedUnified && bothLive ? 'live' : 'partial-account-identity',
        sourceUpdatedAt: Math.min(balance.spot.updatedAt, balance.futures.updatedAt),
        scopeVersion,
        snapshotKind: kind,
      });
    }
    try {
      this.#repository.recordBalanceSnapshots(records);
      if (kind === 'hourly') this.#lastHourlyBalanceBucket.set(this.#mode, bucketAt);
      this.#statisticsCache = undefined;
    } catch (error) {
      this.#logger.warn('balance-snapshot-failed', {
        mode: this.#mode,
        kind,
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }

  #requestLiveBalanceRefresh(now: number): void {
    if (
      this.#mode !== 'live'
      || this.#liveBalanceRefreshRunning
      || now - this.#liveBalanceRefreshStartedAt < LIVE_BALANCE_REFRESH_MS
    ) return;
    this.#liveBalanceRefreshRunning = true;
    this.#liveBalanceRefreshStartedAt = now;
    void this.#refreshLiveBalances().finally(() => {
      this.#liveBalanceRefreshRunning = false;
    });
  }

  async #refreshLiveBalances(): Promise<void> {
    const previous = new Map(this.#liveExchangeBalances.map((row) => [row.exchangeId, row]));
    const next = new Map<string, ExchangeBalanceSnapshot>();
    const exchangeIds = this.#exchangeIds();
    const loadLeg = async (
      exchangeKey: string,
      previousLeg: ExchangeLegBalanceSnapshot | undefined,
    ): Promise<ExchangeLegBalanceSnapshot> => {
      try {
        const balance = await this.#gateway.exchangeLegBalance(exchangeKey);
        return {
          exchangeKey,
          status: 'live',
          freeUsdt: balance.freeUsdt,
          usedUsdt: balance.usedUsdt,
          equityUsdt: balance.totalUsdt,
          updatedAt: Date.now(),
        };
      } catch (error) {
        return {
          exchangeKey,
          status: 'error',
          freeUsdt: previousLeg?.freeUsdt ?? '0',
          usedUsdt: previousLeg?.usedUsdt ?? '0',
          equityUsdt: previousLeg?.equityUsdt ?? '0',
          updatedAt: previousLeg?.updatedAt ?? Date.now(),
          error: error instanceof Error ? error.message : String(error),
        };
      }
    };
    const loadExchange = async (exchangeId: string): Promise<void> => {
      const old = previous.get(exchangeId);
      const [spot, futures] = await Promise.all([
        loadLeg(`${exchangeId}:spot`, old?.spot),
        loadLeg(`${exchangeId}:swap`, old?.futures),
      ]);
      next.set(exchangeId, { exchangeId, spot, futures });
    };

    for (let offset = 0; offset < exchangeIds.length; offset += 2) {
      await Promise.all(exchangeIds.slice(offset, offset + 2).map(loadExchange));
    }
    if (this.#mode === 'live') {
      this.#liveExchangeBalances = exchangeIds
        .map((exchangeId) => next.get(exchangeId))
        .filter((row): row is ExchangeBalanceSnapshot => row !== undefined);
    }
  }

  #unavailableBalanceLeg(exchangeKey: string, now: number): ExchangeLegBalanceSnapshot {
    return {
      exchangeKey,
      status: 'unavailable',
      freeUsdt: '0',
      usedUsdt: '0',
      equityUsdt: '0',
      updatedAt: now,
    };
  }

  #exchangeIds(): string[] {
    return this.#exchanges
      .filter((exchange) => exchange.marketType === 'spot')
      .map((exchange) => exchange.id);
  }

  #marketExchangeSpecs(tradingExchanges: readonly ExchangeSpec[] = this.#exchanges): ExchangeSpec[] {
    const byKey = new Map<string, ExchangeSpec>();
    for (const exchange of [
      ...tradingExchanges,
      ...exchangeSpecsForIds(this.#dashboardPriceExchangeIds),
      ...exchangeSpecsForIds(this.#dashboardDeltaExchangeIds),
    ]) {
      if (!byKey.has(exchange.key)) byKey.set(exchange.key, exchange);
    }
    return [...byKey.values()];
  }

  #availableExchangeIdsForMode(): readonly string[] {
    return this.#mode === 'live'
      ? Object.keys(this.#config.credentials).sort()
      : SUPPORTED_EXCHANGE_IDS;
  }

  #maxWatchedExchangesForMode(): number {
    return this.#mode === 'live'
      ? this.#config.maxWatchedExchanges
      : this.#availableExchangeIdsForMode().length;
  }

  #positionForCoin(rawSymbol: string): StoredPosition | undefined {
    const symbol = rawSymbol.toUpperCase();
    return this.#activePositions.find((position) => position.coinSymbol.toUpperCase() === symbol);
  }

  #trackRecoveringPosition(position: StoredPosition): void {
    const recovering: StoredPosition = { ...position, state: 'recovering' };
    const index = this.#activePositions.findIndex((item) => item.id === position.id);
    if (index === -1) this.#activePositions.push(recovering);
    else this.#activePositions[index] = recovering;
  }

  #candidateProfile(strength: CandidateFilterStrength = this.#candidateFilterStrength): CandidateFilterProfile {
    return candidateFilterProfile({
      strength,
      baseSafetyBufferPercent: this.#config.safetyBufferPercent,
      baseMaxSlippagePercent: this.#config.maxSlippagePercent,
      baseMin24hQuoteVolumeUsdt: this.#config.min24hQuoteVolumeUsdt,
      manual: this.#manualAssessmentSettings,
    });
  }

  #legNotionalForMode(mode: TradingMode = this.#mode): string {
    return mode === 'paper' ? this.#paperLegNotionalUsdt : this.#config.legNotionalUsdt;
  }

  #minEntryNotionalForMode(mode: TradingMode = this.#mode): string {
    if (mode === 'paper') return this.#paperMinEntryNotionalUsdt;
    if (mode === 'live') return this.#liveMinEntryNotionalUsdt;
    return this.#config.minEntryNotionalUsdt;
  }

  #requiredExchange(key: string): ExchangeSpec {
    const exchange = this.#exchanges.find((item) => item.key === key);
    if (!exchange) throw new Error(`Биржа ${key} отсутствует в конфигурации.`);
    return exchange;
  }

  #tradeStatistics(now: number): TradingStatisticsSnapshot {
    if (this.#statisticsCache && now - this.#statisticsCache.calculatedAt < 5000) {
      return this.#statisticsCache;
    }
    const todayStart = new Date(now);
    todayStart.setHours(0, 0, 0, 0);
    const sevenDaysStart = now - 7 * 86_400_000;
    const build = (mode: 'paper' | 'live'): ModeTradeStatistics => ({
      today: this.#repository.tradeStatistics(mode, todayStart.getTime()),
      sevenDays: this.#repository.tradeStatistics(mode, sevenDaysStart),
      all: this.#repository.tradeStatistics(mode),
      recentTrades: this.#repository.recentTrades(mode, 20),
    });
    this.#statisticsCache = {
      calculatedAt: now,
      source: 'sqlite-closed-positions',
      paper: build('paper'),
      live: build('live'),
      equityHistory: {
        paper: this.#repository.equityHistory('paper', now - 30 * 86_400_000),
        live: this.#repository.equityHistory('live', now - 30 * 86_400_000),
      },
      routeProfitability: {
        paper: this.#repository.routeProfitability('paper', 10),
        live: this.#repository.routeProfitability('live', 10),
      },
      venueRoleProfitability: {
        paper: this.#repository.venueRoleProfitability('paper', 10),
        live: this.#repository.venueRoleProfitability('live', 10),
      },
    };
    return this.#statisticsCache;
  }
}
