import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { Decimal } from 'decimal.js';
import type {CapitalRiskSettings, PositionRiskPlan} from '../domain/capital-risk.js';
import type {MarketCoverageRow} from '../domain/market-observatory.js';

import { DEFAULT_RESCUE_PNL_TOLERANCE_USDT } from '../domain/position-exit.js';
import { signalReasonCode, type SignalReasonCode } from '../domain/signal-reason.js';
import type {
  AutoBlacklistSettings,
  AutoSaveSettings,
  EntryStrategySettings,
} from '../domain/strategy-settings.js';
import {
  DEFAULT_POSITION_SCALE_LEG_NOTIONAL_USDT,
  type PositionScaleSamplePoint,
  type PositionScaleState,
} from '../domain/position-scale.js';
import type { CandidateFilterStrength, SlotState, TradingMode } from '../types.js';

export interface StoredPosition {
  readonly id: string;
  readonly mode: TradingMode;
  readonly coinSymbol: string;
  readonly spotExchangeKey: string;
  readonly futuresExchangeKey: string;
  readonly spotMarketSymbol: string;
  readonly futuresMarketSymbol: string;
  readonly quantity: string;
  readonly spotEntryPrice: string;
  readonly futuresEntryPrice: string;
  readonly openedAt: number;
  readonly exitThresholdPercent?: string;
  readonly rescueExitEnabled?: boolean;
  readonly rescuePnlToleranceUsdt?: string;
  readonly autoSaveAt?: number;
  readonly saveActivatedAt?: number;
  readonly saveReason?: string;
  readonly entryPlanMode?: 'full' | 'staged';
  readonly entryPlanMaxLegNotionalUsdt?: string;
  readonly entryPlanFractions?: readonly string[];
  readonly entryPlanStageIndex?: number;
  readonly scaleState?: PositionScaleState;
  readonly scaleMaxLegNotionalUsdt?: string;
  readonly scaleArmedAt?: number;
  readonly scalePeakSpreadPercent?: string;
  readonly scaleReversalConfirmations?: number;
  readonly scaleHighEpisodes?: number;
  readonly scaleRearmReady?: boolean;
  readonly scaleWaitReason?: string;
  readonly scaleCount?: number;
  readonly scaleCooldownUntil?: number;
  readonly scaleLastError?: string;
  readonly partialRealizedPnlUsdt?: string;
  readonly partialSpotRealizedPnlUsdt?: string;
  readonly partialFuturesRealizedPnlUsdt?: string;
  readonly partialExitedQuantity?: string;
  readonly partialFundingPnlUsdt?: string;
  readonly state: 'open' | 'closed' | 'recovering';
  readonly closedAt?: number;
  readonly pnlUsdt?: string;
}

export interface StoredSignal {
  readonly id: string;
  readonly detectedAt: number;
  readonly updatedAt?: number;
  readonly assessmentStartedAt?: number;
  readonly assessedAt?: number;
  readonly coinSymbol: string;
  readonly spotExchangeKey: string;
  readonly futuresExchangeKey: string;
  readonly rawSpreadPercent: string;
  readonly executableSpreadPercent?: string;
  readonly netEdgePercent?: string;
  readonly quantity?: string;
  readonly spotEntryNotionalUsdt?: string;
  readonly futuresEntryNotionalUsdt?: string;
  readonly trailingStartedAt?: number;
  readonly trailingPeakSpreadPercent?: string;
  readonly trailingCurrentSpreadPercent?: string;
  readonly trailingDropPercent?: string;
  readonly trailingConfirmations?: number;
  readonly trailingHighEpisodes?: number;
  readonly status: string;
  readonly reason?: string;
  readonly reasonCode?: SignalReasonCode;
}

export interface StoredAssessmentOutcome {
  readonly detectedAt: number;
  readonly status: string;
  readonly reason?: string;
  readonly spotExchangeKey?: string;
  readonly futuresExchangeKey?: string;
}

export interface AutoBlacklistEntry {
  readonly symbol: string;
  readonly blockedAt: number;
  readonly blockedUntil: number;
  readonly reason: string;
  readonly assessedCount: number;
  readonly rejectedCount: number;
  readonly structuralRejectedCount: number;
}

export interface AutoBlacklistRouteEntry extends AutoBlacklistEntry {
  readonly spotExchangeKey: string;
  readonly futuresExchangeKey: string;
  readonly dryRun: boolean;
}

export interface RuntimeState {
  readonly mode: TradingMode;
  readonly entriesEnabled: boolean;
  readonly slotState: SlotState;
  readonly cooldownUntil?: number;
  readonly lastError?: string;
}

export interface CandidateThresholdSettings {
  readonly entryThresholdPercent: string;
  readonly maxEntrySpreadPercent: string;
  readonly minExpectedProfitUsdt: string;
}

export interface TradeStatistics {
  readonly closedTrades: number;
  readonly wins: number;
  readonly losses: number;
  readonly breakeven: number;
  readonly winRatePercent: string;
  readonly netPnlUsdt: string;
  readonly grossProfitUsdt: string;
  readonly grossLossUsdt: string;
  readonly averagePnlUsdt: string;
  readonly bestTradePnlUsdt: string | null;
  readonly worstTradePnlUsdt: string | null;
  readonly profitFactor: string | null;
  readonly maxDrawdownUsdt: string;
  readonly averageHoldingMs: number;
}

export interface TradeHistoryItem {
  readonly id: string;
  readonly mode: TradingMode;
  readonly coinSymbol: string;
  readonly spotExchangeKey: string;
  readonly futuresExchangeKey: string;
  readonly quantity: string;
  readonly spotEntryPrice: string;
  readonly futuresEntryPrice: string;
  readonly spotExitPrice: string | null;
  readonly futuresExitPrice: string | null;
  readonly entrySpreadPercent: string;
  readonly exitSpreadPercent: string | null;
  readonly openedAt: number;
  readonly closedAt: number;
  readonly holdingMs: number;
  readonly pnlUsdt: string;
  readonly result: 'win' | 'loss' | 'breakeven';
  readonly closeReason: string;
}

export interface PaperBalanceTrade {
  readonly spotPnlUsdt?: string;
  readonly futuresPnlUsdt?: string;
  readonly id: string;
  readonly spotExchangeKey: string;
  readonly futuresExchangeKey: string;
  readonly quantity: string;
  readonly spotEntryPrice: string;
  readonly futuresEntryPrice: string;
  readonly spotExitPrice: string | null;
  readonly futuresExitPrice: string | null;
  readonly totalPnlUsdt: string;
}

export interface PositionMarketSample {
  readonly positionId: string;
  readonly sampledAt: number;
  readonly legNotionalUsdt: string;
  readonly quantity: string;
  readonly spotEntryVwap: string;
  readonly futuresEntryVwap: string;
  readonly addSpreadPercent: string;
  readonly exitSpreadPercent: string;
  readonly netPnlUsdt: string;
  readonly spotSlippagePercent: string;
  readonly futuresSlippagePercent: string;
  readonly valid: boolean;
}

export interface PositionScaleAdjustment {
  readonly id: string;
  readonly positionId: string;
  readonly requestedLegNotionalUsdt: string;
  readonly createdAt: number;
  readonly triggerType?: 'automatic-statistical' | 'automatic-staged' | 'manual-force';
}

export interface CompletedPositionScaleLot {
  readonly addedQuantity: string;
  readonly futuresFillPrice: string;
  readonly completedAt: number;
}

export interface BalanceSnapshotRecord {
  readonly snapshotId: string;
  readonly mode: TradingMode;
  readonly bucketAt: number;
  readonly capturedAt: number;
  readonly exchangeId: string;
  readonly accountKey: string;
  readonly accountType: 'spot' | 'futures' | 'unified' | 'unknown';
  readonly currency: 'USDT';
  readonly freeUsdt: string;
  readonly usedUsdt: string;
  readonly equityUsdt: string;
  readonly realizedPnlUsdt: string;
  readonly unrealizedPnlUsdt: string;
  readonly sourceStatus: string;
  readonly sourceUpdatedAt: number;
  readonly scopeVersion: string;
  readonly snapshotKind: 'hourly' | 'event';
}

export interface EquityHistoryPoint {
  readonly bucketAt: number;
  readonly totalEquityUsdt: string;
  readonly strategyPnlUsdt: string;
  readonly coverage: 'complete' | 'partial';
  readonly scopeVersion: string;
  readonly accountCount: number;
}

export interface RouteProfitabilityRow {
  readonly spotExchangeKey: string;
  readonly futuresExchangeKey: string;
  readonly closedTrades: number;
  readonly profitableCloses: number;
  readonly winRatePercent: string;
  readonly netPnlUsdt: string;
  readonly medianPnlUsdt: string;
  readonly worstTradePnlUsdt: string;
  readonly profitPerThousandUsdtHour: string | null;
  readonly sampleConfidence: 'insufficient' | 'developing' | 'usable';
}

export interface VenueRoleProfitabilityRow {
  readonly exchangeKey: string;
  readonly role: 'spot' | 'futures';
  readonly closedTrades: number;
  readonly profitableCloses: number;
  readonly winRatePercent: string;
  readonly netPnlUsdt: string;
  readonly medianPnlUsdt: string;
  readonly worstTradePnlUsdt: string;
  readonly pnlSource: 'per-leg-ledger' | 'estimated-from-total';
  readonly sampleConfidence: 'insufficient' | 'developing' | 'usable';
}

export class TradingRepository {
  readonly #database: DatabaseSync;

  constructor(path: string) {
    mkdirSync(dirname(path), { recursive: true });
    this.#database = new DatabaseSync(path);
    this.#database.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
    this.#migrate();
  }

  close(): void {
    this.#database.close();
  }

  initializeRuntime(mode: TradingMode, entriesEnabled: boolean): RuntimeState {
    this.#database.prepare(`
      INSERT INTO runtime_state (id, mode, entries_enabled, updated_at)
      VALUES (1, ?, ?, ?)
      ON CONFLICT(id) DO NOTHING
    `).run(mode, entriesEnabled ? 1 : 0, Date.now());
    return this.runtimeState();
  }

  runtimeState(): RuntimeState {
    const row = this.#database.prepare(`
      SELECT r.mode, r.entries_enabled, s.state, s.cooldown_until, s.last_error
      FROM runtime_state r CROSS JOIN slot s WHERE r.id = 1 AND s.id = 1
    `).get() as Record<string, unknown> | undefined;
    if (!row) throw new Error('Runtime state не инициализирован.');
    return {
      mode: String(row.mode) as TradingMode,
      entriesEnabled: Number(row.entries_enabled) === 1,
      slotState: String(row.state) as SlotState,
      ...(row.cooldown_until === null ? {} : { cooldownUntil: Number(row.cooldown_until) }),
      ...(row.last_error === null ? {} : { lastError: String(row.last_error) }),
    };
  }

  setMode(mode: TradingMode): void {
    this.#database.prepare('UPDATE runtime_state SET mode = ?, updated_at = ? WHERE id = 1')
      .run(mode, Date.now());
  }

  setEntriesEnabled(enabled: boolean): void {
    this.#database.prepare('UPDATE runtime_state SET entries_enabled = ?, updated_at = ? WHERE id = 1')
      .run(enabled ? 1 : 0, Date.now());
  }

  initializeWatchedExchanges(configuredIds: readonly string[]): string[] {
    const configuredJson = JSON.stringify(configuredIds);
    const row = this.#database.prepare(`
      SELECT configured_ids, selected_ids FROM watch_settings WHERE id = 1
    `).get() as Record<string, unknown> | undefined;

    if (!row || String(row.configured_ids) !== configuredJson) {
      this.#database.prepare(`
        INSERT INTO watch_settings (id, configured_ids, selected_ids, updated_at)
        VALUES (1, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          configured_ids = excluded.configured_ids,
          selected_ids = excluded.selected_ids,
          updated_at = excluded.updated_at
      `).run(configuredJson, configuredJson, Date.now());
      return [...configuredIds];
    }

    try {
      const selected = JSON.parse(String(row.selected_ids)) as unknown;
      if (Array.isArray(selected) && selected.length > 0 && selected.every((id) => typeof id === 'string')) {
        return selected;
      }
    } catch {
      // Повреждённая настройка сбрасывается к проверенной конфигурации запуска.
    }
    this.setWatchedExchanges(configuredIds);
    return [...configuredIds];
  }

  setWatchedExchanges(ids: readonly string[]): void {
    this.#database.prepare(`
      UPDATE watch_settings SET selected_ids = ?, updated_at = ? WHERE id = 1
    `).run(JSON.stringify(ids), Date.now());
  }

  initializeDashboardWatchedExchanges(defaultIds: readonly string[]): {
    readonly prices: string[];
    readonly deltas: string[];
  } {
    const row = this.#database.prepare(`
      SELECT price_ids, delta_ids FROM dashboard_watch_settings WHERE id = 1
    `).get() as Record<string, unknown> | undefined;
    const parseIds = (value: unknown): string[] | undefined => {
      try {
        const parsed = JSON.parse(String(value)) as unknown;
        if (Array.isArray(parsed) && parsed.length > 0 && parsed.every((id) => typeof id === 'string')) {
          return [...new Set(parsed.map((id) => id.toLowerCase()))];
        }
      } catch {
        // Повреждённая настройка ниже сбрасывается к торговому списку запуска.
      }
      return undefined;
    };
    const prices = parseIds(row?.price_ids);
    const deltas = parseIds(row?.delta_ids);
    if (prices && deltas) return { prices, deltas };

    const fallback = [...new Set(defaultIds.map((id) => id.toLowerCase()))];
    this.#database.prepare(`
      INSERT INTO dashboard_watch_settings (id, price_ids, delta_ids, updated_at)
      VALUES (1, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        price_ids = excluded.price_ids,
        delta_ids = excluded.delta_ids,
        updated_at = excluded.updated_at
    `).run(JSON.stringify(fallback), JSON.stringify(fallback), Date.now());
    return { prices: [...fallback], deltas: [...fallback] };
  }

  setDashboardWatchedExchanges(view: 'prices' | 'deltas', ids: readonly string[]): void {
    const column = view === 'prices' ? 'price_ids' : 'delta_ids';
    this.#database.prepare(`
      UPDATE dashboard_watch_settings SET ${column} = ?, updated_at = ? WHERE id = 1
    `).run(JSON.stringify(ids), Date.now());
  }

  blacklistedCoins(): string[] {
    const rows = this.#database.prepare(`
      SELECT symbol FROM coin_blacklist ORDER BY added_at ASC, symbol ASC
    `).all() as unknown as Array<Record<string, unknown>>;
    return rows.map((row) => String(row.symbol));
  }

  addBlacklistedCoin(symbol: string): void {
    this.#database.prepare(`
      INSERT OR IGNORE INTO coin_blacklist (symbol, added_at) VALUES (?, ?)
    `).run(symbol, Date.now());
  }

  removeBlacklistedCoin(symbol: string): void {
    this.#database.prepare('DELETE FROM coin_blacklist WHERE symbol = ?').run(symbol);
  }

  initializeAutoBlacklistDurationMinutes(defaultValue: number): number {
    this.#database.prepare(`
      INSERT INTO auto_blacklist_settings (id, duration_minutes, updated_at)
      VALUES (1, ?, ?)
      ON CONFLICT(id) DO NOTHING
    `).run(defaultValue, Date.now());
    const row = this.#database.prepare(`
      SELECT duration_minutes FROM auto_blacklist_settings WHERE id = 1
    `).get() as Record<string, unknown>;
    return Number(row.duration_minutes);
  }

  setAutoBlacklistDurationMinutes(value: number): void {
    this.#database.prepare(`
      UPDATE auto_blacklist_settings SET duration_minutes = ?, updated_at = ? WHERE id = 1
    `).run(value, Date.now());
  }

  activeAutoBlacklist(now = Date.now()): AutoBlacklistEntry[] {
    const rows = this.#database.prepare(`
      SELECT * FROM coin_auto_blocks WHERE blocked_until > ? ORDER BY blocked_until ASC, symbol ASC
    `).all(now) as unknown as Array<Record<string, unknown>>;
    return rows.map((row) => ({
      symbol: String(row.symbol),
      blockedAt: Number(row.blocked_at),
      blockedUntil: Number(row.blocked_until),
      reason: String(row.reason),
      assessedCount: Number(row.assessed_count),
      rejectedCount: Number(row.rejected_count),
      structuralRejectedCount: Number(row.structural_rejected_count),
    }));
  }

  autoBlockCoin(entry: AutoBlacklistEntry): void {
    this.#database.prepare(`
      INSERT INTO coin_auto_blocks (
        symbol, blocked_at, blocked_until, reason, assessed_count,
        rejected_count, structural_rejected_count, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(symbol) DO UPDATE SET
        blocked_at = excluded.blocked_at,
        blocked_until = excluded.blocked_until,
        reason = excluded.reason,
        assessed_count = excluded.assessed_count,
        rejected_count = excluded.rejected_count,
        structural_rejected_count = excluded.structural_rejected_count,
        updated_at = excluded.updated_at
    `).run(
      entry.symbol,
      entry.blockedAt,
      entry.blockedUntil,
      entry.reason,
      entry.assessedCount,
      entry.rejectedCount,
      entry.structuralRejectedCount,
      Date.now(),
    );
  }

  releaseAutoBlockedCoin(symbol: string, releasedAt = Date.now()): void {
    this.#database.prepare(`
      UPDATE coin_auto_blocks SET blocked_until = ?, updated_at = ? WHERE symbol = ?
    `).run(releasedAt, releasedAt, symbol);
  }

  lastAutoBlockUntil(symbol: string): number | undefined {
    const row = this.#database.prepare(`
      SELECT blocked_until FROM coin_auto_blocks WHERE symbol = ?
    `).get(symbol) as Record<string, unknown> | undefined;
    return row ? Number(row.blocked_until) : undefined;
  }

  autoBlacklistAssessments(
    symbol: string,
    since: number,
    spotExchangeKey?: string,
    futuresExchangeKey?: string,
  ): StoredAssessmentOutcome[] {
    const rows = this.#database.prepare(`
      SELECT detected_at, status, reason, spot_exchange_key, futures_exchange_key
      FROM signals
      WHERE coin_symbol = ? AND detected_at >= ?
        AND (? IS NULL OR spot_exchange_key = ?)
        AND (? IS NULL OR futures_exchange_key = ?)
        AND assessment_started_at IS NOT NULL AND assessed_at IS NOT NULL
        AND status IN ('rejected', 'eligible', 'watching', 'opened')
      ORDER BY detected_at ASC
    `).all(
      symbol,
      since,
      spotExchangeKey ?? null,
      spotExchangeKey ?? null,
      futuresExchangeKey ?? null,
      futuresExchangeKey ?? null,
    ) as unknown as Array<Record<string, unknown>>;
    return rows.map((row) => ({
      detectedAt: Number(row.detected_at),
      status: String(row.status),
      ...(row.reason === null ? {} : { reason: String(row.reason) }),
      spotExchangeKey: String(row.spot_exchange_key),
      futuresExchangeKey: String(row.futures_exchange_key),
    }));
  }

  autoBlacklistCandidateCount(
    symbol: string,
    since: number,
    spotExchangeKey?: string,
    futuresExchangeKey?: string,
  ): number {
    const row = this.#database.prepare(`
      SELECT COUNT(*) AS count FROM signals
      WHERE coin_symbol = ? AND detected_at >= ?
        AND (? IS NULL OR spot_exchange_key = ?)
        AND (? IS NULL OR futures_exchange_key = ?)
    `).get(
      symbol,
      since,
      spotExchangeKey ?? null,
      spotExchangeKey ?? null,
      futuresExchangeKey ?? null,
      futuresExchangeKey ?? null,
    ) as Record<string, unknown>;
    return Number(row.count);
  }

  activeAutoBlacklistRoutes(now = Date.now()): AutoBlacklistRouteEntry[] {
    const rows = this.#database.prepare(`
      SELECT * FROM route_auto_blocks
      WHERE blocked_until > ? ORDER BY blocked_until ASC
    `).all(now) as unknown as Array<Record<string, unknown>>;
    return rows.map((row) => ({
      symbol: String(row.symbol),
      spotExchangeKey: String(row.spot_exchange_key),
      futuresExchangeKey: String(row.futures_exchange_key),
      blockedAt: Number(row.blocked_at),
      blockedUntil: Number(row.blocked_until),
      reason: String(row.reason),
      assessedCount: Number(row.assessed_count),
      rejectedCount: Number(row.rejected_count),
      structuralRejectedCount: Number(row.structural_rejected_count),
      dryRun: Number(row.dry_run) === 1,
    }));
  }

  autoBlockRoute(entry: AutoBlacklistRouteEntry): void {
    this.#database.prepare(`
      INSERT INTO route_auto_blocks (
        symbol, spot_exchange_key, futures_exchange_key, blocked_at, blocked_until,
        reason, assessed_count, rejected_count, structural_rejected_count, dry_run, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(symbol, spot_exchange_key, futures_exchange_key) DO UPDATE SET
        blocked_at = excluded.blocked_at,
        blocked_until = excluded.blocked_until,
        reason = excluded.reason,
        assessed_count = excluded.assessed_count,
        rejected_count = excluded.rejected_count,
        structural_rejected_count = excluded.structural_rejected_count,
        dry_run = excluded.dry_run,
        updated_at = excluded.updated_at
    `).run(
      entry.symbol,
      entry.spotExchangeKey,
      entry.futuresExchangeKey,
      entry.blockedAt,
      entry.blockedUntil,
      entry.reason,
      entry.assessedCount,
      entry.rejectedCount,
      entry.structuralRejectedCount,
      entry.dryRun ? 1 : 0,
      Date.now(),
    );
  }

  recordAutoBlacklistDecision(options: {
    readonly symbol: string;
    readonly spotExchangeKey: string;
    readonly futuresExchangeKey: string;
    readonly occurredAt: number;
    readonly action: 'none' | 'would-block-route' | 'blocked-route' | 'blocked-coin';
    readonly reason: string;
    readonly metricsJson: string;
  }): void {
    this.#database.prepare(`
      INSERT INTO auto_blacklist_decisions (
        symbol, spot_exchange_key, futures_exchange_key, occurred_at, action, reason, metrics_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      options.symbol,
      options.spotExchangeKey,
      options.futuresExchangeKey,
      options.occurredAt,
      options.action,
      options.reason,
      options.metricsJson,
    );
  }

  coinHasRecentApproval(symbol: string, since: number): boolean {
    const signal = this.#database.prepare(`
      SELECT 1 FROM signals
      WHERE coin_symbol = ? AND detected_at >= ?
        AND assessment_started_at IS NOT NULL
        AND (ever_eligible = 1 OR status IN ('eligible', 'watching', 'opened'))
      LIMIT 1
    `).get(symbol, since);
    if (signal) return true;
    const position = this.#database.prepare(`
      SELECT 1 FROM positions WHERE coin_symbol = ? AND opened_at >= ? LIMIT 1
    `).get(symbol, since);
    return position !== undefined;
  }

  initializePaperLegNotional(configuredValue: string): string {
    const row = this.#database.prepare(`
      SELECT configured_value, selected_value FROM paper_settings WHERE id = 1
    `).get() as Record<string, unknown> | undefined;
    if (!row || String(row.configured_value) !== configuredValue) {
      this.#database.prepare(`
        INSERT INTO paper_settings (id, configured_value, selected_value, updated_at)
        VALUES (1, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          configured_value = excluded.configured_value,
          selected_value = excluded.selected_value,
          updated_at = excluded.updated_at
      `).run(configuredValue, configuredValue, Date.now());
      return configuredValue;
    }
    return String(row.selected_value);
  }

  setPaperLegNotional(value: string): void {
    this.#database.prepare(`
      UPDATE paper_settings SET selected_value = ?, updated_at = ? WHERE id = 1
    `).run(value, Date.now());
  }

  initializePaperStartingBalance(configuredValue: string): string {
    const row = this.#database.prepare(`
      SELECT configured_value, selected_value FROM paper_balance_settings WHERE id = 1
    `).get() as Record<string, unknown> | undefined;
    if (!row || String(row.configured_value) !== configuredValue) {
      this.#database.prepare(`
        INSERT INTO paper_balance_settings (id, configured_value, selected_value, updated_at)
        VALUES (1, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          configured_value = excluded.configured_value,
          selected_value = excluded.selected_value,
          updated_at = excluded.updated_at
      `).run(configuredValue, configuredValue, Date.now());
      return configuredValue;
    }
    return String(row.selected_value);
  }

  setPaperStartingBalance(value: string): void {
    this.#database.prepare(`
      UPDATE paper_balance_settings SET selected_value = ?, updated_at = ? WHERE id = 1
    `).run(value, Date.now());
  }

  initializeCandidateFilterStrength(configuredValue: CandidateFilterStrength): CandidateFilterStrength {
    const row = this.#database.prepare(`
      SELECT configured_value, selected_value FROM candidate_filter_settings WHERE id = 1
    `).get() as Record<string, unknown> | undefined;
    if (!row || String(row.configured_value) !== configuredValue) {
      this.#database.prepare(`
        INSERT INTO candidate_filter_settings (id, configured_value, selected_value, updated_at)
        VALUES (1, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          configured_value = excluded.configured_value,
          selected_value = excluded.selected_value,
          updated_at = excluded.updated_at
      `).run(configuredValue, configuredValue, Date.now());
      return configuredValue;
    }
    const selected = String(row.selected_value);
    return selected === 'strict' || selected === 'balanced' || selected === 'flexible' || selected === 'manual'
      ? selected
      : configuredValue;
  }

  setCandidateFilterStrength(value: CandidateFilterStrength): void {
    const result = this.#database.prepare(`
      UPDATE candidate_filter_settings SET selected_value = ?, updated_at = ? WHERE id = 1
    `).run(value, Date.now());
    if (Number(result.changes) !== 1) throw new Error('Signal filter settings are not initialized');
  }

  initializeCandidateThresholdSettings(
    configuredEntryThresholdPercent: string,
    configuredMaxEntrySpreadPercent: string,
    configuredMinExpectedProfitUsdt: string,
  ): CandidateThresholdSettings {
    const row = this.#database.prepare(`
      SELECT configured_entry_threshold_percent, selected_entry_threshold_percent,
             configured_max_entry_spread_percent, selected_max_entry_spread_percent,
             configured_min_expected_profit_usdt, selected_min_expected_profit_usdt
      FROM candidate_threshold_settings WHERE id = 1
    `).get() as Record<string, unknown> | undefined;
    if (
      !row
      || String(row.configured_entry_threshold_percent) !== configuredEntryThresholdPercent
      || String(row.configured_max_entry_spread_percent) !== configuredMaxEntrySpreadPercent
      || String(row.configured_min_expected_profit_usdt) !== configuredMinExpectedProfitUsdt
    ) {
      this.#database.prepare(`
        INSERT INTO candidate_threshold_settings (
          id, configured_entry_threshold_percent, selected_entry_threshold_percent,
          configured_max_entry_spread_percent, selected_max_entry_spread_percent,
          configured_min_expected_profit_usdt, selected_min_expected_profit_usdt, updated_at
        ) VALUES (1, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          configured_entry_threshold_percent = excluded.configured_entry_threshold_percent,
          selected_entry_threshold_percent = excluded.selected_entry_threshold_percent,
          configured_max_entry_spread_percent = excluded.configured_max_entry_spread_percent,
          selected_max_entry_spread_percent = excluded.selected_max_entry_spread_percent,
          configured_min_expected_profit_usdt = excluded.configured_min_expected_profit_usdt,
          selected_min_expected_profit_usdt = excluded.selected_min_expected_profit_usdt,
          updated_at = excluded.updated_at
      `).run(
        configuredEntryThresholdPercent,
        configuredEntryThresholdPercent,
        configuredMaxEntrySpreadPercent,
        configuredMaxEntrySpreadPercent,
        configuredMinExpectedProfitUsdt,
        configuredMinExpectedProfitUsdt,
        Date.now(),
      );
      return {
        entryThresholdPercent: configuredEntryThresholdPercent,
        maxEntrySpreadPercent: configuredMaxEntrySpreadPercent,
        minExpectedProfitUsdt: configuredMinExpectedProfitUsdt,
      };
    }
    return {
      entryThresholdPercent: String(row.selected_entry_threshold_percent),
      maxEntrySpreadPercent: String(row.selected_max_entry_spread_percent),
      minExpectedProfitUsdt: String(row.selected_min_expected_profit_usdt),
    };
  }

  setCandidateThresholdSettings(settings: CandidateThresholdSettings): void {
    this.#database.prepare(`
      UPDATE candidate_threshold_settings
      SET selected_entry_threshold_percent = ?, selected_max_entry_spread_percent = ?,
          selected_min_expected_profit_usdt = ?, updated_at = ?
      WHERE id = 1
    `).run(
      settings.entryThresholdPercent,
      settings.maxEntrySpreadPercent,
      settings.minExpectedProfitUsdt,
      Date.now(),
    );
  }

  setSignalFilterSettings(
    strength: CandidateFilterStrength,
    settings: CandidateThresholdSettings,
    manual?: import('../strategy/candidate-filter.js').ManualAssessmentSettings,
  ): void {
    this.#database.exec('BEGIN IMMEDIATE');
    try {
      const strengthResult = this.#database.prepare(`
        UPDATE candidate_filter_settings SET selected_value = ?, updated_at = ? WHERE id = 1
      `).run(strength, Date.now());
      const thresholdResult = this.#database.prepare(`
        UPDATE candidate_threshold_settings
        SET selected_entry_threshold_percent = ?, selected_max_entry_spread_percent = ?,
            selected_min_expected_profit_usdt = ?, updated_at = ?
        WHERE id = 1
      `).run(
        settings.entryThresholdPercent,
        settings.maxEntrySpreadPercent,
        settings.minExpectedProfitUsdt,
        Date.now(),
      );
      if (Number(strengthResult.changes) !== 1 || Number(thresholdResult.changes) !== 1) {
        throw new Error('Signal filter settings are not initialized');
      }
      if (manual) this.#setJsonSetting('manual-assessment', manual);
      this.#database.exec('COMMIT');
    } catch (error) {
      this.#database.exec('ROLLBACK');
      throw error;
    }
  }

  initializeAutoSaveSettings(defaultValue: AutoSaveSettings): AutoSaveSettings {
    return this.#initializeJsonSetting('auto-save', defaultValue);
  }

  initializeManualAssessmentSettings<T>(defaultValue: T): T {
    return this.#initializeJsonSetting('manual-assessment', defaultValue);
  }

  initializeCapitalRiskSettings(defaultValue: CapitalRiskSettings): CapitalRiskSettings {
    return this.#initializeJsonSetting('capital-risk', defaultValue);
  }

  setCapitalRiskSettings(value: CapitalRiskSettings): void {
    this.#setJsonSetting('capital-risk', value);
  }

  positionRiskPlan(positionId: string): PositionRiskPlan | undefined {
    const row = this.#database.prepare('SELECT plan_json FROM position_risk_plans WHERE position_id = ?').get(positionId);
    if (!row) return undefined;
    const plan = JSON.parse(String(row.plan_json)) as PositionRiskPlan & {lossTriggerUsdt?: string | null};
    // Read old plans without rewriting history or reactivating their hardExitAt.
    return {
      maxLegUsdt: plan.maxLegUsdt,
      maxImmediateLossUsdt: plan.maxImmediateLossUsdt !== undefined ? plan.maxImmediateLossUsdt : plan.lossTriggerUsdt ?? null,
      minAddIntervalMs: plan.minAddIntervalMs,
    };
  }

  setAutoSaveSettings(value: AutoSaveSettings): void {
    this.#setJsonSetting('auto-save', value);
  }

  initializeEntryStrategySettings(defaultValue: EntryStrategySettings): EntryStrategySettings {
    return this.#initializeJsonSetting('entry-strategy', defaultValue);
  }

  setEntryStrategySettings(value: EntryStrategySettings): void {
    this.#setJsonSetting('entry-strategy', value);
  }

  initializeAutoBlacklistSettings(defaultValue: AutoBlacklistSettings): AutoBlacklistSettings {
    return this.#initializeJsonSetting('auto-blacklist-v2', defaultValue);
  }

  setAutoBlacklistSettings(value: AutoBlacklistSettings): void {
    this.#setJsonSetting('auto-blacklist-v2', value);
  }

  initializeMaxConcurrentPositions(defaultValue: number): number {
    return this.#initializeJsonSetting('max-concurrent-positions', defaultValue);
  }

  setMaxConcurrentPositions(value: number): void {
    this.#setJsonSetting('max-concurrent-positions', value);
  }

  initializeMinEntryNotional(mode: 'paper' | 'live', configuredValue: string): string {
    const row = this.#database.prepare(`
      SELECT configured_value, selected_value FROM entry_notional_settings WHERE mode = ?
    `).get(mode) as Record<string, unknown> | undefined;
    if (!row || String(row.configured_value) !== configuredValue) {
      this.#database.prepare(`
        INSERT INTO entry_notional_settings (mode, configured_value, selected_value, updated_at)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(mode) DO UPDATE SET
          configured_value = excluded.configured_value,
          selected_value = excluded.selected_value,
          updated_at = excluded.updated_at
      `).run(mode, configuredValue, configuredValue, Date.now());
      return configuredValue;
    }
    return String(row.selected_value);
  }

  setMinEntryNotional(mode: 'paper' | 'live', value: string): void {
    this.#database.prepare(`
      UPDATE entry_notional_settings SET selected_value = ?, updated_at = ? WHERE mode = ?
    `).run(value, Date.now(), mode);
  }

  transitionSlot(from: SlotState, to: SlotState, options: {
    readonly positionId?: string;
    readonly cooldownUntil?: number;
    readonly error?: string;
  } = {}): void {
    const result = this.#database.prepare(`
      UPDATE slot
      SET state = ?, position_id = ?, cooldown_until = ?, last_error = ?, updated_at = ?
      WHERE id = 1 AND state = ?
    `).run(
      to,
      options.positionId ?? null,
      options.cooldownUntil ?? null,
      options.error ?? null,
      Date.now(),
      from,
    );
    if (Number(result.changes) !== 1) {
      throw new Error(`Конкурентное изменение слота: ожидалось состояние ${from}.`);
    }
    this.#database.prepare(`
      INSERT INTO transitions (occurred_at, from_state, to_state, position_id, message)
      VALUES (?, ?, ?, ?, ?)
    `).run(Date.now(), from, to, options.positionId ?? null, options.error ?? null);
  }

  setSlotError(message: string): void {
    this.#database.prepare('UPDATE slot SET last_error = ?, updated_at = ? WHERE id = 1')
      .run(message, Date.now());
  }

  clearSlotError(): void {
    this.#database.prepare('UPDATE slot SET last_error = NULL, updated_at = ? WHERE id = 1')
      .run(Date.now());
  }

  recordSignal(signal: StoredSignal): void {
    this.#database.prepare(`
      INSERT OR IGNORE INTO signals (
        id, detected_at, updated_at, assessment_started_at, assessed_at,
        coin_symbol, spot_exchange_key, futures_exchange_key,
        raw_spread_percent, executable_spread_percent, net_edge_percent,
        quantity, spot_entry_notional_usdt, futures_entry_notional_usdt,
        trailing_started_at, trailing_peak_spread_percent, trailing_current_spread_percent,
        trailing_drop_percent, trailing_confirmations, ever_eligible, status, reason, reason_code
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      signal.id,
      signal.detectedAt,
      signal.updatedAt ?? signal.detectedAt,
      signal.assessmentStartedAt ?? null,
      signal.assessedAt ?? null,
      signal.coinSymbol,
      signal.spotExchangeKey,
      signal.futuresExchangeKey,
      signal.rawSpreadPercent,
      signal.executableSpreadPercent ?? null,
      signal.netEdgePercent ?? null,
      signal.quantity ?? null,
      signal.spotEntryNotionalUsdt ?? null,
      signal.futuresEntryNotionalUsdt ?? null,
      signal.trailingStartedAt ?? null,
      signal.trailingPeakSpreadPercent ?? null,
      signal.trailingCurrentSpreadPercent ?? null,
      signal.trailingDropPercent ?? null,
      signal.trailingConfirmations ?? 0,
      ['eligible', 'watching', 'opened'].includes(signal.status) ? 1 : 0,
      signal.status,
      signal.reason ?? null,
      signal.reasonCode ?? signalReasonCode(signal.reason) ?? null,
    );
  }

  markSignalChecking(id: string, rawSpreadPercent: string, startedAt = Date.now()): boolean {
    const result = this.#database.prepare(`
      UPDATE signals
      SET status = 'checking', raw_spread_percent = ?, assessment_started_at = ?,
          assessed_at = NULL, updated_at = ?, reason = NULL, reason_code = NULL
      WHERE id = ? AND status = 'candidate'
    `).run(rawSpreadPercent, startedAt, startedAt, id);
    return Number(result.changes) === 1;
  }

  completeSignal(id: string, result: {
    readonly status: 'rejected' | 'eligible' | 'opened';
    readonly rawSpreadPercent: string;
    readonly executableSpreadPercent?: string;
    readonly netEdgePercent?: string;
    readonly quantity?: string;
    readonly spotEntryNotionalUsdt?: string;
    readonly futuresEntryNotionalUsdt?: string;
    readonly reason?: string;
    readonly reasonCode?: SignalReasonCode;
    readonly assessedAt?: number;
  }): boolean {
    const assessedAt = result.assessedAt ?? Date.now();
    const update = this.#database.prepare(`
      UPDATE signals
      SET raw_spread_percent = ?, executable_spread_percent = ?, net_edge_percent = ?,
          quantity = ?, spot_entry_notional_usdt = ?, futures_entry_notional_usdt = ?,
          status = ?, reason = ?, reason_code = ?, assessed_at = ?, updated_at = ?,
          ever_eligible = CASE WHEN ? IN ('eligible', 'opened') THEN 1 ELSE ever_eligible END
      WHERE id = ? AND status = 'checking'
    `).run(
      result.rawSpreadPercent,
      result.executableSpreadPercent ?? null,
      result.netEdgePercent ?? null,
      result.quantity ?? null,
      result.spotEntryNotionalUsdt ?? null,
      result.futuresEntryNotionalUsdt ?? null,
      result.status,
      result.reason ?? null,
      result.reasonCode ?? signalReasonCode(result.reason) ?? null,
      assessedAt,
      assessedAt,
      result.status,
      id,
    );
    return Number(update.changes) === 1;
  }

  markSignalWatching(id: string, observation: {
    readonly startedAt: number;
    readonly peakSpreadPercent: string;
    readonly currentSpreadPercent: string;
    readonly dropPercent: string;
    readonly confirmations: number;
    readonly highEpisodes?: number;
  }): boolean {
    const result = this.#database.prepare(`
      UPDATE signals
      SET status = 'watching', trailing_started_at = ?, trailing_peak_spread_percent = ?,
          trailing_current_spread_percent = ?, trailing_drop_percent = ?,
          trailing_confirmations = ?, trailing_high_episodes = ?, ever_eligible = 1, updated_at = ?,
          reason = 'Approve подтверждён; ожидается разворот дельты от локального пика.',
          reason_code = NULL
      WHERE id = ? AND status = 'eligible'
    `).run(
      observation.startedAt,
      observation.peakSpreadPercent,
      observation.currentSpreadPercent,
      observation.dropPercent,
      observation.confirmations,
      observation.highEpisodes ?? 1,
      observation.startedAt,
      id,
    );
    return Number(result.changes) === 1;
  }

  updateSignalWatching(id: string, observation: {
    readonly observedAt: number;
    readonly peakSpreadPercent: string;
    readonly currentSpreadPercent: string;
    readonly dropPercent: string;
    readonly confirmations: number;
    readonly highEpisodes?: number;
  }): boolean {
    const result = this.#database.prepare(`
      UPDATE signals
      SET trailing_peak_spread_percent = ?, trailing_current_spread_percent = ?,
          trailing_drop_percent = ?, trailing_confirmations = ?, updated_at = ?
          , trailing_high_episodes = ?
      WHERE id = ? AND status = 'watching'
    `).run(
      observation.peakSpreadPercent,
      observation.currentSpreadPercent,
      observation.dropPercent,
      observation.confirmations,
      observation.observedAt,
      observation.highEpisodes ?? 1,
      id,
    );
    return Number(result.changes) === 1;
  }

  recordEntryWatchSample(sample: {
    readonly signalId: string;
    readonly sampledAt: number;
    readonly rawSpreadPercent: string;
    readonly peakSpreadPercent: string;
    readonly dropPercent: string;
    readonly highEpisodes: number;
    readonly reversalConfirmations: number;
  }): void {
    this.#database.prepare(`
      INSERT OR REPLACE INTO entry_watch_samples (
        signal_id, sampled_at, raw_spread_percent, peak_spread_percent,
        drop_percent, high_episodes, reversal_confirmations
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      sample.signalId,
      sample.sampledAt,
      sample.rawSpreadPercent,
      sample.peakSpreadPercent,
      sample.dropPercent,
      sample.highEpisodes,
      sample.reversalConfirmations,
    );
  }

  markSignalRechecking(id: string, rawSpreadPercent: string, startedAt = Date.now()): boolean {
    const result = this.#database.prepare(`
      UPDATE signals
      SET status = 'checking', raw_spread_percent = ?, assessment_started_at = ?,
          assessed_at = NULL, updated_at = ?,
          reason = 'Зафиксирован откат от пика; выполняется повторный полный assessment.',
          reason_code = NULL
      WHERE id = ? AND status = 'watching'
    `).run(rawSpreadPercent, startedAt, startedAt, id);
    return Number(result.changes) === 1;
  }

  expireSignal(id: string, reason: string, expiredAt = Date.now()): boolean {
    const result = this.#database.prepare(`
      UPDATE signals
      SET status = 'expired', reason = ?, reason_code = ?,
          assessed_at = COALESCE(assessed_at, ?), updated_at = ?
      WHERE id = ? AND status IN ('candidate', 'checking', 'eligible', 'watching')
    `).run(reason, signalReasonCode(reason) ?? null, expiredAt, expiredAt, id);
    return Number(result.changes) === 1;
  }

  expireTrailingSignals(reason: string, expiredAt = Date.now()): number {
    const result = this.#database.prepare(`
      UPDATE signals
      SET status = 'expired', reason = ?, reason_code = ?,
          assessed_at = COALESCE(assessed_at, ?), updated_at = ?
      WHERE status = 'watching' OR (status = 'checking' AND ever_eligible = 1)
    `).run(reason, signalReasonCode(reason) ?? null, expiredAt, expiredAt);
    return Number(result.changes);
  }

  expireUnexecutedSignals(reason: string, coinSymbol?: string): number {
    const now = Date.now();
    // Once an order intent exists, cancellation must finish/reconcile that
    // execution, not pretend the signal expired without any position.
    return Number(this.#database.prepare(`UPDATE signals
      SET status = 'expired', reason = ?, reason_code = ?, updated_at = ?, assessed_at = COALESCE(assessed_at, ?)
      WHERE status IN ('candidate','checking','eligible') AND (? IS NULL OR coin_symbol = ?)
        AND (status != 'eligible' OR assessed_at >= ?)
        AND NOT EXISTS (SELECT 1 FROM position_sources ps JOIN orders o ON o.position_id = ps.position_id
          WHERE ps.signal_id = signals.id)
    `).run(reason, signalReasonCode(reason) ?? null, now, now, coinSymbol ?? null, coinSymbol ?? null, now - 5_000).changes);
  }

  markSignalOpened(id: string, openedAt = Date.now()): boolean {
    const result = this.#database.prepare(`
      UPDATE signals SET status = 'opened', ever_eligible = 1, updated_at = ?
      WHERE id = ? AND status = 'eligible'
    `).run(openedAt, id);
    return Number(result.changes) === 1;
  }

  expirePendingSignals(olderThan: number, expiredAt = Date.now()): number {
    const result = this.#database.prepare(`
      UPDATE signals
      SET status = 'expired',
          reason = CASE
            WHEN status = 'checking' THEN 'Время проверки кандидата истекло.'
            ELSE 'Кандидат устарел до начала проверки.'
          END,
          reason_code = CASE
            WHEN status = 'checking' THEN 'infrastructure'
            ELSE 'stale'
          END,
          assessed_at = ?, updated_at = ?
      WHERE (status = 'candidate' AND detected_at < ?)
         OR (status = 'checking' AND COALESCE(assessment_started_at, detected_at) < ?)
    `).run(expiredAt, expiredAt, olderThan, olderThan);
    return Number(result.changes);
  }

  createPosition(position: StoredPosition): void {
    this.#database.prepare(`
      INSERT INTO positions (
        id, mode, coin_symbol, spot_exchange_key, futures_exchange_key,
        spot_market_symbol, futures_market_symbol, quantity, spot_entry_price,
        futures_entry_price, opened_at, exit_threshold_percent, rescue_exit_enabled,
        rescue_pnl_tolerance_usdt, auto_save_at, save_activated_at, save_reason,
        entry_plan_mode, entry_plan_max_leg_notional_usdt, entry_plan_fractions_json,
        entry_plan_stage_index, scale_state, scale_max_leg_notional_usdt,
        scale_armed_at, scale_reversal_confirmations, scale_high_episodes,
        scale_rearm_ready, scale_count, state
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      position.id,
      position.mode,
      position.coinSymbol,
      position.spotExchangeKey,
      position.futuresExchangeKey,
      position.spotMarketSymbol,
      position.futuresMarketSymbol,
      position.quantity,
      position.spotEntryPrice,
      position.futuresEntryPrice,
      position.openedAt,
      position.exitThresholdPercent ?? null,
      position.rescueExitEnabled ? 1 : 0,
      position.rescuePnlToleranceUsdt ?? DEFAULT_RESCUE_PNL_TOLERANCE_USDT,
      position.autoSaveAt ?? null,
      position.saveActivatedAt ?? null,
      position.saveReason ?? null,
      position.entryPlanMode ?? 'full',
      position.entryPlanMaxLegNotionalUsdt ?? null,
      position.entryPlanFractions ? JSON.stringify(position.entryPlanFractions) : null,
      position.entryPlanStageIndex ?? 0,
      position.scaleState ?? 'idle',
      position.scaleMaxLegNotionalUsdt ?? DEFAULT_POSITION_SCALE_LEG_NOTIONAL_USDT,
      position.scaleArmedAt ?? null,
      position.scaleReversalConfirmations ?? 0,
      position.scaleHighEpisodes ?? 0,
      position.scaleRearmReady ? 1 : 0,
      position.scaleCount ?? 0,
      position.state,
    );
  }

  beginEntry(position: StoredPosition, maxConcurrentPositions = 1, riskPlan?: PositionRiskPlan, source?: {signalId:string;configJson:string}): void {
    this.#database.exec('BEGIN IMMEDIATE');
    try {
      if (source) {
        const signal = this.#database.prepare(`SELECT 1 FROM signals WHERE id = ? AND status = 'eligible'
          AND coin_symbol = ? AND spot_exchange_key = ? AND futures_exchange_key = ?`).get(
          source.signalId, position.coinSymbol, position.spotExchangeKey, position.futuresExchangeKey);
        if (!signal) throw new Error('Устаревшие данные: сигнал больше не имеет действующего approve.');
        if (this.#database.prepare('SELECT 1 FROM position_sources WHERE signal_id = ?').get(source.signalId)) {
          throw new Error('Сигнал уже использован для открытия позиции.');
        }
      }
      const slot = this.#database.prepare('SELECT state FROM slot WHERE id = 1').get() as Record<string, unknown>;
      if (slot.state !== 'UNLOCKED') throw new Error(`Торговый слот занят: ${String(slot.state)}.`);
      const active = this.#database.prepare(`
        SELECT COUNT(*) AS count FROM positions WHERE state IN ('open', 'recovering')
      `).get() as Record<string, unknown>;
      if (Number(active.count) >= maxConcurrentPositions) {
        throw new Error(`Достигнут лимит активных позиций: ${maxConcurrentPositions}.`);
      }
      const duplicate = this.#database.prepare(`
        SELECT 1 FROM positions
        WHERE state IN ('open', 'recovering') AND coin_symbol = ? LIMIT 1
      `).get(position.coinSymbol);
      if (duplicate) throw new Error(`Для ${position.coinSymbol} уже существует активная позиция.`);
      this.createPosition(position);
      if (riskPlan) this.#database.prepare('INSERT INTO position_risk_plans(position_id,plan_json) VALUES (?,?)')
        .run(position.id, JSON.stringify(riskPlan));
      if (source) this.#database.prepare('INSERT INTO position_sources(position_id,signal_id,config_json) VALUES (?,?,?)')
        .run(position.id,source.signalId,source.configJson);
      const result = this.#database.prepare(`
        UPDATE slot SET state = 'LOCKED_ENTERING', position_id = ?, updated_at = ?
        WHERE id = 1 AND state = 'UNLOCKED'
      `).run(position.id, Date.now());
      if (Number(result.changes) !== 1) throw new Error('Не удалось атомарно заблокировать слот.');
      this.#database.prepare(`
        INSERT INTO transitions (occurred_at, from_state, to_state, position_id)
        VALUES (?, 'UNLOCKED', 'LOCKED_ENTERING', ?)
      `).run(Date.now(), position.id);
      this.#database.exec('COMMIT');
    } catch (error) {
      this.#database.exec('ROLLBACK');
      throw error;
    }
  }

  signalIsEligible(id: string): boolean {
    return Boolean(this.#database.prepare("SELECT 1 FROM signals WHERE id = ? AND status = 'eligible'").get(id));
  }

  updatePositionQuantityAndPrices(
    id: string,
    quantity: string,
    spotEntryPrice: string,
    futuresEntryPrice: string,
  ): void {
    this.#database.prepare(`
      UPDATE positions SET quantity = ?, spot_entry_price = ?, futures_entry_price = ? WHERE id = ?
    `).run(quantity, spotEntryPrice, futuresEntryPrice, id);
  }

  markPositionOpen(id: string): void {
    this.#database.prepare("UPDATE positions SET state = 'open' WHERE id = ?").run(id);
  }

  setPositionExitThresholdPercent(id: string, value: string): void {
    const result = this.#database.prepare(`
      UPDATE positions SET exit_threshold_percent = ?
      WHERE id = ? AND state IN ('open', 'recovering')
    `).run(value, id);
    if (Number(result.changes) !== 1) throw new Error('Активная позиция для изменения цели не найдена.');
  }

  setPositionRescueSettings(id: string, enabled: boolean, toleranceUsdt: string): void {
    const now = Date.now();
    const result = this.#database.prepare(`
      UPDATE positions
      SET rescue_exit_enabled = ?, rescue_pnl_tolerance_usdt = ?,
          save_activated_at = CASE WHEN ? = 1 THEN COALESCE(save_activated_at, ?) ELSE NULL END,
          save_reason = CASE WHEN ? = 1 THEN COALESCE(save_reason, 'manual') ELSE NULL END
      WHERE id = ? AND state IN ('open', 'recovering')
    `).run(enabled ? 1 : 0, toleranceUsdt, enabled ? 1 : 0, now, enabled ? 1 : 0, id);
    if (Number(result.changes) !== 1) throw new Error('Активная позиция для изменения режима сейва не найдена.');
  }

  activatePositionSave(id: string, activatedAt: number, reason: string): void {
    this.#database.prepare(`
      UPDATE positions
      SET rescue_exit_enabled = 1, save_activated_at = ?, save_reason = ?,
          scale_state = 'idle', scale_armed_at = NULL,
          scale_peak_spread_percent = NULL, scale_reversal_confirmations = 0,
          scale_cooldown_until = NULL
      WHERE id = ? AND state = 'open'
    `).run(activatedAt, reason, id);
  }

  applyAutoSaveToOpenPositions(enabled: boolean, afterMinutes: number, now = Date.now()): void {
    if (enabled) {
      this.#database.prepare(`
        UPDATE positions
        SET auto_save_at = opened_at + ?
        WHERE state = 'open' AND rescue_exit_enabled = 0
      `).run(afterMinutes * 60_000);
    } else {
      this.#database.prepare(`
        UPDATE positions SET auto_save_at = NULL
        WHERE state = 'open' AND rescue_exit_enabled = 0
      `).run();
    }
    // Keep a write timestamp in the singleton settings row for operational auditability.
    this.#database.prepare(`
      UPDATE engine_settings SET updated_at = ? WHERE setting_key = 'auto-save'
    `).run(now);
  }

  backfillOpenPositionAutoSaveAt(afterMinutes: number): void {
    this.#database.prepare(`
      UPDATE positions SET auto_save_at = opened_at + ?
      WHERE state = 'open' AND rescue_exit_enabled = 0 AND auto_save_at IS NULL
    `).run(afterMinutes * 60_000);
  }

  setPositionScaleSettings(id: string, settings: {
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
  }): void {
    const result = this.#database.prepare(`
      UPDATE positions
      SET scale_state = ?, scale_max_leg_notional_usdt = ?, scale_armed_at = ?,
          scale_peak_spread_percent = ?, scale_reversal_confirmations = ?,
          scale_cooldown_until = ?, scale_last_error = ?, scale_high_episodes = ?,
          scale_rearm_ready = ?, scale_wait_reason = ?
      WHERE id = ? AND state IN ('open', 'recovering')
    `).run(
      settings.state,
      settings.maxLegNotionalUsdt,
      settings.armedAt ?? null,
      settings.peakSpreadPercent ?? null,
      settings.reversalConfirmations ?? 0,
      settings.cooldownUntil ?? null,
      settings.lastError ?? null,
      settings.highEpisodes ?? 0,
      settings.rearmReady ? 1 : 0,
      settings.waitReason ?? null,
      id,
    );
    if (Number(result.changes) !== 1) throw new Error('Активная позиция для настройки долива не найдена.');
  }

  recordPositionMarketSample(sample: PositionMarketSample): void {
    this.#database.prepare(`
      INSERT OR REPLACE INTO position_market_samples (
        position_id, sampled_at, leg_notional_usdt, quantity,
        spot_entry_vwap, futures_entry_vwap, add_spread_percent,
        exit_spread_percent, net_pnl_usdt, spot_slippage_percent,
        futures_slippage_percent, valid
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      sample.positionId,
      sample.sampledAt,
      sample.legNotionalUsdt,
      sample.quantity,
      sample.spotEntryVwap,
      sample.futuresEntryVwap,
      sample.addSpreadPercent,
      sample.exitSpreadPercent,
      sample.netPnlUsdt,
      sample.spotSlippagePercent,
      sample.futuresSlippagePercent,
      sample.valid ? 1 : 0,
    );
  }

  positionScaleSamples(
    positionId: string,
    legNotionalUsdt: string,
    since: number,
  ): PositionScaleSamplePoint[] {
    const rows = this.#database.prepare(`
      SELECT sampled_at, add_spread_percent
      FROM position_market_samples
      WHERE position_id = ? AND leg_notional_usdt = ? AND sampled_at >= ? AND valid = 1
      ORDER BY sampled_at ASC
    `).all(positionId, legNotionalUsdt, since) as unknown as Array<Record<string, unknown>>;
    return rows.map((row) => ({
      sampledAt: Number(row.sampled_at),
      spreadPercent: String(row.add_spread_percent),
    }));
  }

  prunePositionMarketSamples(olderThan: number): void {
    // Raw data: 7 days, minute extrema: 180 days. Bounded batches avoid long write stalls.
    this.#database.prepare(`DELETE FROM position_market_samples WHERE rowid IN (
      SELECT rowid FROM position_market_samples WHERE sampled_at < ? LIMIT 5000
    )`).run(Math.min(olderThan, Date.now()-7*86_400_000));
    for(const [table,column,days] of [['position_minute_samples','bucket_at',180],['market_coverage','bucket_at',90],
      ['market_l2_observations','checked_at',90],['market_episodes','last_seen_at',90],['signal_events','occurred_at',90],['entry_watch_samples','sampled_at',30]] as const) {
      this.#database.prepare(`DELETE FROM ${table} WHERE rowid IN (SELECT rowid FROM ${table} WHERE ${column} < ? LIMIT 5000)`)
        .run(Date.now()-days*86_400_000);
    }
  }

  recordMarketCoverage(rows:readonly MarketCoverageRow[]):void {
    this.#database.exec('BEGIN IMMEDIATE');
    try {
      const statement=this.#database.prepare(`INSERT INTO market_coverage
        (bucket_at,route,samples,coin_checks,valid_checks,above030,above055,above100,above300,max_gap_ms,last_checked_at)
        VALUES (?,?,1,?,?,?,?,?,?,?,?) ON CONFLICT(bucket_at,route) DO UPDATE SET
        samples=samples+1,coin_checks=coin_checks+excluded.coin_checks,valid_checks=valid_checks+excluded.valid_checks,
        above030=above030+excluded.above030,above055=above055+excluded.above055,above100=above100+excluded.above100,
        above300=above300+excluded.above300,max_gap_ms=MAX(max_gap_ms,excluded.max_gap_ms),last_checked_at=excluded.last_checked_at`);
      for(const r of rows)statement.run(Math.floor(r.checkedAt/300000)*300000,r.route,r.coinChecks,r.validChecks,r.above030,r.above055,r.above100,r.above300,r.gapMs,r.checkedAt);
      this.#database.exec('COMMIT');
    }catch(error){this.#database.exec('ROLLBACK');throw error;}
  }

  recordMarketL2Observation(checkedAt:number,coin:string,route:string,payload:unknown):void {
    this.#database.prepare('INSERT INTO market_l2_observations(checked_at,coin,route,payload_json) VALUES (?,?,?,?)')
      .run(checkedAt,coin,route,JSON.stringify(payload));
  }

  recordPassiveEpisodes(episodes:readonly import('../domain/market-observatory.js').PassiveEpisode[]):void {
    this.#database.exec('BEGIN IMMEDIATE');
    try {
      const insert=this.#database.prepare(`INSERT INTO market_episodes(id,coin,route,started_at,last_seen_at,peak_delta,samples,ended_at,end_reason)
        VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET last_seen_at=excluded.last_seen_at,peak_delta=excluded.peak_delta,
          samples=excluded.samples,ended_at=excluded.ended_at,end_reason=excluded.end_reason`);
      for(const e of episodes)insert.run(e.id,e.coin,e.route,e.startedAt,e.lastSeenAt,e.peakDelta,e.samples,e.endedAt,e.endReason);
      this.#database.exec('COMMIT');
    }catch(error){this.#database.exec('ROLLBACK');throw error;}
  }

  beginPositionScaleAdjustment(adjustment: PositionScaleAdjustment): void {
    this.#database.exec('BEGIN IMMEDIATE');
    try {
      const slot = this.#database.prepare('SELECT state FROM slot WHERE id = 1').get() as Record<string, unknown>;
      if (slot.state !== 'UNLOCKED') throw new Error(`Торговый слот занят: ${String(slot.state)}.`);
      const position = this.#database.prepare(`
        SELECT state, scale_state FROM positions WHERE id = ?
      `).get(adjustment.positionId) as Record<string, unknown> | undefined;
      if (!position || position.state !== 'open') throw new Error('Открытая позиция для долива не найдена.');
      if (
        adjustment.triggerType !== 'manual-force'
        && !['armed', 'tracking'].includes(String(position.scale_state))
      ) {
        throw new Error('Долив позиции не был вооружён пользователем.');
      }
      const pending = this.#database.prepare(`
        SELECT 1 FROM position_scale_adjustments
        WHERE position_id = ? AND status IN ('pending', 'unknown') LIMIT 1
      `).get(adjustment.positionId);
      if (pending) throw new Error('Для позиции уже существует незавершённый долив.');
      this.#database.prepare(`
        INSERT INTO position_scale_adjustments (
          id, position_id, requested_leg_notional_usdt, created_at, trigger_type, status
        ) VALUES (?, ?, ?, ?, ?, 'pending')
      `).run(
        adjustment.id,
        adjustment.positionId,
        adjustment.requestedLegNotionalUsdt,
        adjustment.createdAt,
        adjustment.triggerType ?? 'automatic-statistical',
      );
      this.#database.prepare("UPDATE positions SET state = 'recovering' WHERE id = ?")
        .run(adjustment.positionId);
      const updated = this.#database.prepare(`
        UPDATE slot SET state = 'LOCKED_ENTERING', position_id = ?, updated_at = ?
        WHERE id = 1 AND state = 'UNLOCKED'
      `).run(adjustment.positionId, adjustment.createdAt);
      if (Number(updated.changes) !== 1) throw new Error('Не удалось заблокировать execution-lock для долива.');
      this.#database.prepare(`
        INSERT INTO transitions (occurred_at, from_state, to_state, position_id, message)
        VALUES (?, 'UNLOCKED', 'LOCKED_ENTERING', ?, 'position-scale')
      `).run(adjustment.createdAt, adjustment.positionId);
      this.#database.exec('COMMIT');
    } catch (error) {
      this.#database.exec('ROLLBACK');
      throw error;
    }
  }

  completePositionScaleAdjustment(options: {
    readonly adjustmentId: string;
    readonly positionId: string;
    readonly addedQuantity: string;
    readonly spotFillPrice: string;
    readonly futuresFillPrice: string;
    readonly newQuantity: string;
    readonly newSpotEntryPrice: string;
    readonly newFuturesEntryPrice: string;
    readonly completedAt: number;
    readonly nextScaleState?: PositionScaleState;
    readonly nextScaleNotionalUsdt?: string;
    readonly nextScaleArmedAt?: number;
    readonly nextEntryPlanStageIndex?: number;
    readonly nextEntryPlanFractions?: readonly string[];
    /** @deprecated Compatibility with adjustments created before staged entry plans. */
    readonly cooldownUntil?: number;
  }): void {
    this.#database.exec('BEGIN IMMEDIATE');
    try {
      const adjustment = this.#database.prepare(`
        UPDATE position_scale_adjustments
        SET added_quantity = ?, spot_fill_price = ?, futures_fill_price = ?,
            completed_at = ?, status = 'completed'
        WHERE id = ? AND position_id = ? AND status = 'pending'
      `).run(
        options.addedQuantity,
        options.spotFillPrice,
        options.futuresFillPrice,
        options.completedAt,
        options.adjustmentId,
        options.positionId,
      );
      if (Number(adjustment.changes) !== 1) throw new Error('Незавершённый долив для подтверждения не найден.');
      const position = this.#database.prepare(`
        UPDATE positions
        SET quantity = ?, spot_entry_price = ?, futures_entry_price = ?, state = 'open',
            scale_state = ?, scale_max_leg_notional_usdt = COALESCE(?, scale_max_leg_notional_usdt),
            scale_armed_at = ?, scale_count = scale_count + 1,
            entry_plan_stage_index = COALESCE(?, entry_plan_stage_index),
            entry_plan_fractions_json = COALESCE(?, entry_plan_fractions_json),
            scale_peak_spread_percent = NULL, scale_reversal_confirmations = 0,
            scale_high_episodes = 0, scale_rearm_ready = 0,
            scale_cooldown_until = ?, scale_last_error = NULL, scale_wait_reason = NULL
        WHERE id = ? AND state = 'recovering'
      `).run(
        options.newQuantity,
        options.newSpotEntryPrice,
        options.newFuturesEntryPrice,
        options.nextScaleState ?? (options.cooldownUntil ? 'cooldown' : 'idle'),
        options.nextScaleNotionalUsdt ?? null,
        options.nextScaleArmedAt ?? null,
        options.nextEntryPlanStageIndex ?? null,
        options.nextEntryPlanFractions ? JSON.stringify(options.nextEntryPlanFractions) : null,
        options.cooldownUntil ?? null,
        options.positionId,
      );
      if (Number(position.changes) !== 1) throw new Error('Позиция для применения долива не найдена.');
      this.#database.exec('COMMIT');
    } catch (error) {
      this.#database.exec('ROLLBACK');
      throw error;
    }
  }

  failPositionScaleAdjustment(options: {
    readonly adjustmentId: string;
    readonly positionId: string;
    readonly status: 'failed' | 'unknown';
    readonly reason: string;
    readonly reopenPosition: boolean;
    readonly cooldownUntil?: number;
  }): void {
    this.#database.exec('BEGIN IMMEDIATE');
    try {
      this.#database.prepare(`
        UPDATE position_scale_adjustments
        SET status = ?, reason = ?, completed_at = ?
        WHERE id = ? AND position_id = ? AND status = 'pending'
      `).run(options.status, options.reason, Date.now(), options.adjustmentId, options.positionId);
      if (options.reopenPosition) {
        this.#database.prepare(`
          UPDATE positions
          SET state = 'open', scale_state = 'cooldown', scale_armed_at = NULL,
              scale_peak_spread_percent = NULL, scale_reversal_confirmations = 0,
              scale_high_episodes = 0, scale_rearm_ready = 0,
              scale_cooldown_until = ?, scale_last_error = ?, scale_wait_reason = ?
          WHERE id = ? AND state = 'recovering'
        `).run(
          options.cooldownUntil ?? Date.now() + 30_000,
          options.reason,
          `Повторная попытка отложена после reject/ошибки: ${options.reason}`,
          options.positionId,
        );
      }
      this.#database.exec('COMMIT');
    } catch (error) {
      this.#database.exec('ROLLBACK');
      throw error;
    }
  }

  completedPositionScaleLots(positionId: string): CompletedPositionScaleLot[] {
    const rows = this.#database.prepare(`
      SELECT added_quantity, futures_fill_price, completed_at
      FROM position_scale_adjustments
      WHERE position_id = ? AND status = 'completed'
        AND added_quantity IS NOT NULL AND futures_fill_price IS NOT NULL AND completed_at IS NOT NULL
      ORDER BY completed_at ASC, id ASC
    `).all(positionId) as unknown as Array<Record<string, unknown>>;
    return rows.map((row) => ({
      addedQuantity: String(row.added_quantity),
      futuresFillPrice: String(row.futures_fill_price),
      completedAt: Number(row.completed_at),
    }));
  }

  completedPositionExitSlices(positionId: string): Array<{
    readonly quantity: string;
    readonly completedAt: number;
  }> {
    const rows = this.#database.prepare(`
      SELECT quantity, completed_at
      FROM position_exit_slices
      WHERE position_id = ?
      ORDER BY completed_at ASC, id ASC
    `).all(positionId) as unknown as Array<Record<string, unknown>>;
    return rows.map((row) => ({
      quantity: String(row.quantity),
      completedAt: Number(row.completed_at),
    }));
  }

  recordOrder(order: {
    readonly executionScope?: string;
    readonly id: string;
    readonly positionId: string;
    readonly clientOrderId: string;
    readonly exchangeKey: string;
    readonly symbol: string;
    readonly side: string;
    readonly purpose: string;
    readonly amount: string;
    readonly price?: string;
    readonly status: string;
    readonly rawOrderId?: string;
  }): void {
    this.#database.prepare(`
      INSERT INTO orders (
        id, position_id, client_order_id, exchange_key, symbol, side, purpose,
        amount, price, status, created_at, raw_order_id, execution_scope
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      order.id,
      order.positionId,
      order.clientOrderId,
      order.exchangeKey,
      order.symbol,
      order.side,
      order.purpose,
      order.amount,
      order.price ?? null,
      order.status,
      Date.now(),
      order.rawOrderId ?? null,
      order.executionScope ?? null,
    );
  }

  confirmOrder(order: {
    readonly id: string;
    readonly filledAmount: string;
    readonly averagePrice: string;
    readonly cost: string;
    readonly feeCost: string;
    readonly feeCurrency?: string;
    readonly feeCostUsdt?: string;
    readonly feeCostUsdtVerified: boolean;
    readonly remainingAmount: string;
    readonly terminal: boolean;
    readonly status: string;
    readonly rawOrderId?: string;
  }): void {
    this.#database.prepare(`
      UPDATE orders
      SET filled_amount = ?, average_price = ?, fill_cost = ?, fee_cost = ?, fee_currency = ?,
          fee_cost_usdt = ?, fee_cost_usdt_verified = ?, remaining_amount = ?, terminal = ?,
          status = ?, raw_order_id = ?, updated_at = ?
      WHERE id = ?
    `).run(
      order.filledAmount,
      order.averagePrice,
      order.cost,
      order.feeCost,
      order.feeCurrency ?? null,
      order.feeCostUsdt ?? null,
      order.feeCostUsdtVerified ? 1 : 0,
      order.remainingAmount,
      order.terminal ? 1 : 0,
      order.status,
      order.rawOrderId ?? null,
      Date.now(),
      order.id,
    );
  }

  actualOrderFeesUsdt(positionId: string): {
    readonly totalUsdt: string;
    readonly spotUsdt: string;
    readonly futuresUsdt: string;
    readonly entrySpotUsdt: string;
    readonly entryFuturesUsdt: string;
    readonly entryComplete: boolean;
    readonly complete: boolean;
  } {
    const rows = this.#database.prepare(`
      SELECT purpose, fee_cost_usdt, fee_cost_usdt_verified, status
      FROM orders WHERE position_id = ? AND status != 'failed'
    `).all(positionId) as unknown as Array<Record<string, unknown>>;
    const spot = rows.filter((row) => /spot/i.test(String(row.purpose))).reduce(
      (sum, row) => sum.plus(row.fee_cost_usdt === null ? '0' : String(row.fee_cost_usdt)),
      new Decimal(0),
    );
    const futures = rows.filter((row) => !/spot/i.test(String(row.purpose))).reduce(
      (sum, row) => sum.plus(row.fee_cost_usdt === null ? '0' : String(row.fee_cost_usdt)),
      new Decimal(0),
    );
    const entrySpot = rows.filter((row) => /spot.*entry/i.test(String(row.purpose))).reduce(
      (sum, row) => sum.plus(row.fee_cost_usdt === null ? '0' : String(row.fee_cost_usdt)),
      new Decimal(0),
    );
    const entryFutures = rows.filter((row) => /futures.*entry/i.test(String(row.purpose))).reduce(
      (sum, row) => sum.plus(row.fee_cost_usdt === null ? '0' : String(row.fee_cost_usdt)),
      new Decimal(0),
    );
    const entryRows = rows.filter((row) => /entry/i.test(String(row.purpose)));
    return {
      totalUsdt: spot.plus(futures).toString(),
      spotUsdt: spot.toString(),
      futuresUsdt: futures.toString(),
      entrySpotUsdt: entrySpot.toString(),
      entryFuturesUsdt: entryFutures.toString(),
      entryComplete: entryRows.length >= 2 && entryRows.every((row) => Number(row.fee_cost_usdt_verified) === 1),
      complete: rows.length > 0 && rows.every((row) => Number(row.fee_cost_usdt_verified) === 1),
    };
  }

  failOrder(id: string, status: 'failed' | 'unknown'): void {
    this.#database.prepare('UPDATE orders SET status = ? WHERE id = ?').run(status, id);
  }

  pruneSignals(olderThan: number): void {
    this.#database.prepare(`DELETE FROM signals WHERE id IN (
      SELECT id FROM signals WHERE detected_at < ? AND status NOT IN ('candidate','assessing','watching')
      ORDER BY detected_at LIMIT 5000
    )`).run(olderThan);
  }

  closePosition(
    id: string,
    pnlUsdt: string,
    closedAt = Date.now(),
    closeReason = 'unknown',
    legPnl?: { readonly spotPnlUsdt: string; readonly futuresPnlUsdt: string },
  ): void {
    this.#database.prepare(`
      UPDATE positions
      SET state = 'closed', closed_at = ?, pnl_usdt = ?, close_reason = ?,
          spot_realized_pnl_usdt = ?, futures_realized_pnl_usdt = ?
      WHERE id = ?
    `).run(
      closedAt,
      pnlUsdt,
      closeReason,
      legPnl?.spotPnlUsdt ?? null,
      legPnl?.futuresPnlUsdt ?? null,
      id,
    );
  }

  applyPositionExitSlice(options: {
    readonly sliceId: string;
    readonly positionId: string;
    readonly quantity: string;
    readonly remainingQuantity: string;
    readonly spotFillPrice: string;
    readonly futuresFillPrice: string;
    readonly spotPnlUsdt: string;
    readonly futuresPnlUsdt: string;
    readonly netPnlUsdt: string;
    readonly fundingPnlUsdt: string;
    readonly completedAt: number;
  }): void {
    this.#database.exec('BEGIN IMMEDIATE');
    try {
      const current = this.#database.prepare(`
        SELECT partial_realized_pnl_usdt, partial_spot_realized_pnl_usdt,
               partial_futures_realized_pnl_usdt, partial_exited_quantity,
               partial_funding_pnl_usdt
        FROM positions WHERE id = ? AND state IN ('open', 'recovering')
      `).get(options.positionId) as Record<string, unknown> | undefined;
      if (!current) throw new Error('Позиция для exit-slice не найдена.');
      const inserted = this.#database.prepare(`
        INSERT INTO position_exit_slices (
          id, position_id, quantity, spot_fill_price, futures_fill_price,
          spot_pnl_usdt, futures_pnl_usdt, net_pnl_usdt, completed_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        options.sliceId,
        options.positionId,
        options.quantity,
        options.spotFillPrice,
        options.futuresFillPrice,
        options.spotPnlUsdt,
        options.futuresPnlUsdt,
        options.netPnlUsdt,
        options.completedAt,
      );
      if (Number(inserted.changes) !== 1) throw new Error('Exit-slice не был сохранён.');
      const updated = this.#database.prepare(`
        UPDATE positions
        SET quantity = ?,
            partial_realized_pnl_usdt = ?,
            partial_spot_realized_pnl_usdt = ?,
            partial_futures_realized_pnl_usdt = ?,
            partial_exited_quantity = ?,
            partial_funding_pnl_usdt = ?
        WHERE id = ? AND state IN ('open', 'recovering')
      `).run(
        options.remainingQuantity,
        new Decimal(String(current.partial_realized_pnl_usdt ?? '0')).plus(options.netPnlUsdt).toString(),
        new Decimal(String(current.partial_spot_realized_pnl_usdt ?? '0')).plus(options.spotPnlUsdt).toString(),
        new Decimal(String(current.partial_futures_realized_pnl_usdt ?? '0')).plus(options.futuresPnlUsdt).toString(),
        new Decimal(String(current.partial_exited_quantity ?? '0')).plus(options.quantity).toString(),
        new Decimal(String(current.partial_funding_pnl_usdt ?? '0')).plus(options.fundingPnlUsdt).toString(),
        options.positionId,
      );
      if (Number(updated.changes) !== 1) throw new Error('Позиция для exit-slice не найдена.');
      this.#database.exec('COMMIT');
    } catch (error) {
      this.#database.exec('ROLLBACK');
      throw error;
    }
  }

  markPositionRecovering(id: string): void {
    this.#database.prepare("UPDATE positions SET state = 'recovering' WHERE id = ?").run(id);
  }

  activePosition(): StoredPosition | undefined {
    return this.activePositions()[0];
  }

  activePositions(): StoredPosition[] {
    const rows = this.#database.prepare(`
      SELECT * FROM positions
      WHERE state IN ('open', 'recovering')
      ORDER BY opened_at ASC, id ASC
    `).all() as unknown as Array<Record<string, unknown>>;
    return rows.map((row) => this.#positionFromRow(row));
  }

  recentSignals(limit = 20): StoredSignal[] {
    const rows = this.#database.prepare(`
      SELECT * FROM signals ORDER BY updated_at DESC, detected_at DESC LIMIT ?
    `).all(limit) as unknown as Record<string, unknown>[];
    return rows.map((row) => ({
      id: String(row.id),
      detectedAt: Number(row.detected_at),
      updatedAt: Number(row.updated_at),
      ...(row.assessment_started_at === null ? {} : { assessmentStartedAt: Number(row.assessment_started_at) }),
      ...(row.assessed_at === null ? {} : { assessedAt: Number(row.assessed_at) }),
      coinSymbol: String(row.coin_symbol),
      spotExchangeKey: String(row.spot_exchange_key),
      futuresExchangeKey: String(row.futures_exchange_key),
      rawSpreadPercent: String(row.raw_spread_percent),
      ...(row.executable_spread_percent === null ? {} : { executableSpreadPercent: String(row.executable_spread_percent) }),
      ...(row.net_edge_percent === null ? {} : { netEdgePercent: String(row.net_edge_percent) }),
      ...(row.quantity === null ? {} : { quantity: String(row.quantity) }),
      ...(row.spot_entry_notional_usdt === null ? {} : { spotEntryNotionalUsdt: String(row.spot_entry_notional_usdt) }),
      ...(row.futures_entry_notional_usdt === null ? {} : { futuresEntryNotionalUsdt: String(row.futures_entry_notional_usdt) }),
      ...(row.trailing_started_at === null ? {} : { trailingStartedAt: Number(row.trailing_started_at) }),
      ...(row.trailing_peak_spread_percent === null ? {} : { trailingPeakSpreadPercent: String(row.trailing_peak_spread_percent) }),
      ...(row.trailing_current_spread_percent === null ? {} : { trailingCurrentSpreadPercent: String(row.trailing_current_spread_percent) }),
      ...(row.trailing_drop_percent === null ? {} : { trailingDropPercent: String(row.trailing_drop_percent) }),
      ...(row.trailing_started_at === null ? {} : { trailingConfirmations: Number(row.trailing_confirmations) }),
      ...(row.trailing_high_episodes === null ? {} : { trailingHighEpisodes: Number(row.trailing_high_episodes) }),
      status: String(row.status),
      ...(row.reason === null ? {} : { reason: String(row.reason) }),
      ...(row.reason_code === null ? {} : { reasonCode: String(row.reason_code) as SignalReasonCode }),
    }));
  }

  venueSignalCounts(since: number): Array<{ readonly direction: string; readonly count: number }> {
    const rows = this.#database.prepare(`
      SELECT spot_exchange_key || '->' || futures_exchange_key AS direction, COUNT(*) AS count
      FROM signals WHERE detected_at >= ?
      GROUP BY spot_exchange_key, futures_exchange_key ORDER BY count DESC
    `).all(since) as unknown as Array<Record<string, unknown>>;
    return rows.map((row) => ({ direction: String(row.direction), count: Number(row.count) }));
  }

  recordBalanceSnapshots(records: readonly BalanceSnapshotRecord[]): void {
    if (records.length === 0) return;
    this.#database.exec('BEGIN IMMEDIATE');
    try {
      const statement = this.#database.prepare(`
        INSERT INTO balance_snapshots (
          snapshot_id, mode, bucket_at, captured_at, exchange_id, account_key,
          account_type, currency, free_usdt, used_usdt, equity_usdt,
          realized_pnl_usdt, unrealized_pnl_usdt, source_status,
          source_updated_at, scope_version, snapshot_kind
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(snapshot_id) DO UPDATE SET
          captured_at = excluded.captured_at,
          free_usdt = excluded.free_usdt,
          used_usdt = excluded.used_usdt,
          equity_usdt = excluded.equity_usdt,
          realized_pnl_usdt = excluded.realized_pnl_usdt,
          unrealized_pnl_usdt = excluded.unrealized_pnl_usdt,
          source_status = excluded.source_status,
          source_updated_at = excluded.source_updated_at,
          scope_version = excluded.scope_version
      `);
      for (const record of records) {
        statement.run(
          record.snapshotId,
          record.mode,
          record.bucketAt,
          record.capturedAt,
          record.exchangeId,
          record.accountKey,
          record.accountType,
          record.currency,
          record.freeUsdt,
          record.usedUsdt,
          record.equityUsdt,
          record.realizedPnlUsdt,
          record.unrealizedPnlUsdt,
          record.sourceStatus,
          record.sourceUpdatedAt,
          record.scopeVersion,
          record.snapshotKind,
        );
      }
      this.#database.exec('COMMIT');
    } catch (error) {
      this.#database.exec('ROLLBACK');
      throw error;
    }
  }

  equityHistory(mode: TradingMode, since: number): EquityHistoryPoint[] {
    const rows = this.#database.prepare(`
      SELECT bucket_at, scope_version, account_key, equity_usdt,
             realized_pnl_usdt, unrealized_pnl_usdt, source_status
      FROM balance_snapshots
      WHERE mode = ? AND bucket_at >= ? AND snapshot_kind = 'hourly'
      ORDER BY bucket_at ASC, account_key ASC
    `).all(mode, since) as unknown as Array<Record<string, unknown>>;
    const grouped = new Map<number, Array<Record<string, unknown>>>();
    for (const row of rows) {
      const bucket = Number(row.bucket_at);
      const current = grouped.get(bucket) ?? [];
      current.push(row);
      grouped.set(bucket, current);
    }
    return [...grouped.entries()].map(([bucketAt, bucketRows]) => {
      const totalEquity = bucketRows.reduce(
        (sum, row) => sum.plus(String(row.equity_usdt)),
        new Decimal(0),
      );
      const strategyPnl = bucketRows.reduce(
        (sum, row) => sum.plus(String(row.realized_pnl_usdt)).plus(String(row.unrealized_pnl_usdt)),
        new Decimal(0),
      );
      const scopeVersions = new Set(bucketRows.map((row) => String(row.scope_version)));
      const partial = bucketRows.some((row) => !['paper', 'live'].includes(String(row.source_status)))
        || scopeVersions.size !== 1;
      return {
        bucketAt,
        totalEquityUsdt: totalEquity.toString(),
        strategyPnlUsdt: strategyPnl.toString(),
        coverage: partial ? 'partial' : 'complete',
        scopeVersion: [...scopeVersions].sort().join('+'),
        accountCount: bucketRows.length,
      };
    });
  }

  routeProfitability(mode: TradingMode, limit = 10): RouteProfitabilityRow[] {
    const rows = this.#database.prepare(`
      SELECT spot_exchange_key, futures_exchange_key, pnl_usdt, opened_at, closed_at,
             quantity, spot_entry_price, futures_entry_price
      FROM positions
      WHERE mode = ? AND state = 'closed' AND pnl_usdt IS NOT NULL
      ORDER BY closed_at ASC
    `).all(mode) as unknown as Array<Record<string, unknown>>;
    const grouped = new Map<string, Array<Record<string, unknown>>>();
    for (const row of rows) {
      const key = `${String(row.spot_exchange_key)}->${String(row.futures_exchange_key)}`;
      const current = grouped.get(key) ?? [];
      current.push(row);
      grouped.set(key, current);
    }
    return [...grouped.values()].map((group): RouteProfitabilityRow => {
      const sortedPnl = group.map((row) => new Decimal(String(row.pnl_usdt))).sort((a, b) => a.cmp(b));
      const closedTrades = group.length;
      const profitableCloses = sortedPnl.filter((pnl) => pnl.gt(0)).length;
      const netPnl = sortedPnl.reduce((sum, pnl) => sum.plus(pnl), new Decimal(0));
      const median = sortedPnl.length % 2 === 1
        ? sortedPnl[Math.floor(sortedPnl.length / 2)] as Decimal
        : (sortedPnl[sortedPnl.length / 2 - 1] as Decimal).plus(sortedPnl[sortedPnl.length / 2] as Decimal).div(2);
      const exposureHours = group.reduce((sum, row) => {
        const legNotional = new Decimal(String(row.quantity)).mul(String(row.spot_entry_price));
        const hours = Math.max(1, Number(row.closed_at) - Number(row.opened_at)) / 3_600_000;
        return sum.plus(legNotional.mul(hours).div(1000));
      }, new Decimal(0));
      return {
        spotExchangeKey: String(group[0]?.spot_exchange_key),
        futuresExchangeKey: String(group[0]?.futures_exchange_key),
        closedTrades,
        profitableCloses,
        winRatePercent: new Decimal(profitableCloses).div(closedTrades).mul(100).toString(),
        netPnlUsdt: netPnl.toString(),
        medianPnlUsdt: median.toString(),
        worstTradePnlUsdt: (sortedPnl[0] as Decimal).toString(),
        profitPerThousandUsdtHour: exposureHours.gt(0) ? netPnl.div(exposureHours).toString() : null,
        sampleConfidence: closedTrades >= 30 ? 'usable' : closedTrades >= 20 ? 'developing' : 'insufficient',
      };
    }).sort((left, right) => (
      right.profitableCloses - left.profitableCloses
      || new Decimal(right.netPnlUsdt).cmp(left.netPnlUsdt)
    )).slice(0, limit);
  }

  venueRoleProfitability(mode: TradingMode, limit = 10): VenueRoleProfitabilityRow[] {
    const rows = this.#database.prepare(`
      SELECT spot_exchange_key, futures_exchange_key, pnl_usdt,
             spot_realized_pnl_usdt, futures_realized_pnl_usdt
      FROM positions
      WHERE mode = ? AND state = 'closed' AND pnl_usdt IS NOT NULL
    `).all(mode) as unknown as Array<Record<string, unknown>>;
    const grouped = new Map<string, { role: 'spot' | 'futures'; exchangeKey: string; values: Decimal[]; exact: boolean }>();
    for (const row of rows) {
      const total = new Decimal(String(row.pnl_usdt));
      for (const role of ['spot', 'futures'] as const) {
        const exchangeKey = String(row[`${role}_exchange_key`]);
        const raw = row[`${role}_realized_pnl_usdt`];
        const exact = raw !== null && raw !== undefined;
        const value = exact ? new Decimal(String(raw)) : total.div(2);
        const key = `${exchangeKey}:${role}`;
        const current = grouped.get(key) ?? { role, exchangeKey, values: [], exact: true };
        current.values.push(value);
        current.exact &&= exact;
        grouped.set(key, current);
      }
    }
    return [...grouped.values()].map((group): VenueRoleProfitabilityRow => {
      const values = group.values.sort((a, b) => a.cmp(b));
      const count = values.length;
      const profitable = values.filter((value) => value.gt(0)).length;
      const net = values.reduce((sum, value) => sum.plus(value), new Decimal(0));
      const median = count % 2 === 1
        ? values[Math.floor(count / 2)] as Decimal
        : (values[count / 2 - 1] as Decimal).plus(values[count / 2] as Decimal).div(2);
      return {
        exchangeKey: group.exchangeKey,
        role: group.role,
        closedTrades: count,
        profitableCloses: profitable,
        winRatePercent: new Decimal(profitable).div(count).mul(100).toString(),
        netPnlUsdt: net.toString(),
        medianPnlUsdt: median.toString(),
        worstTradePnlUsdt: (values[0] as Decimal).toString(),
        pnlSource: group.exact ? 'per-leg-ledger' : 'estimated-from-total',
        sampleConfidence: count >= 30 ? 'usable' : count >= 20 ? 'developing' : 'insufficient',
      };
    }).sort((left, right) => (
      right.profitableCloses - left.profitableCloses
      || new Decimal(right.netPnlUsdt).cmp(left.netPnlUsdt)
    )).slice(0, limit);
  }

  realizedPnlToday(now = Date.now(), mode?: TradingMode): string {
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    const rows = this.#database.prepare(`
      SELECT pnl_usdt, partial_realized_pnl_usdt FROM positions WHERE state = 'closed' AND closed_at >= ? AND closed_at <= ? AND (? IS NULL OR mode = ?)
    `).all(start.getTime(), now, mode ?? null, mode ?? null) as unknown as Array<Record<string, unknown>>;
    const partials = this.#database.prepare(`
      SELECT e.net_pnl_usdt FROM position_exit_slices e JOIN positions p ON p.id=e.position_id
      WHERE e.completed_at >= ? AND e.completed_at <= ? AND (? IS NULL OR p.mode=?)
      UNION ALL
      SELECT a.net_pnl_usdt FROM position_abort_cashflows a JOIN positions p ON p.id=a.position_id
      WHERE a.completed_at >= ? AND a.completed_at <= ? AND (? IS NULL OR p.mode=?)
    `).all(start.getTime(),now,mode ?? null,mode ?? null,start.getTime(),now,mode ?? null,mode ?? null) as Array<Record<string,unknown>>;
    return partials.reduce((sum,row) => sum.plus(String(row.net_pnl_usdt)), rows.reduce(
      (sum, row) => sum.plus(String(row.pnl_usdt ?? '0')).minus(String(row.partial_realized_pnl_usdt ?? '0')),
      new Decimal(0),
    )).toString();
  }

  /** Manual Paper risk-budget reset; never changes trade PnL or wallet cashflows. */
  paperDailyLossResetUsdt(now = Date.now()): string {
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    const rows = this.#database.prepare(`
      SELECT credit_usdt FROM paper_daily_loss_resets WHERE day_start = ? AND reset_at <= ?
    `).all(start.getTime(), now) as Array<Record<string, unknown>>;
    return rows.reduce((sum, row) => sum.plus(String(row.credit_usdt)), new Decimal(0)).toString();
  }

  dailyLossLimitPnl(now: number, mode: TradingMode): string {
    const credit = mode === 'paper' ? this.paperDailyLossResetUsdt(now) : '0';
    return new Decimal(this.realizedPnlToday(now, mode)).plus(credit).toString();
  }

  resetPaperDailyLoss(requestId: string, reason: string, now = Date.now()): string {
    if (!requestId.trim() || requestId.length > 128 || !reason.trim() || reason.length > 500
      || !Number.isSafeInteger(now) || now < 0) throw new Error('Некорректный запрос сброса Paper-лимита.');
    this.#database.exec('BEGIN IMMEDIATE');
    try {
      const runtime = this.runtimeState();
      // Legacy simulated closed orders predate the terminal/verified-fee columns.
      // They are history, not outstanding execution; never rewrite them for a reset.
      const unresolved = this.#database.prepare(`SELECT COUNT(*) AS n FROM orders o
        JOIN positions p ON p.id = o.position_id WHERE p.mode = 'paper'
        AND (o.status IN ('pending', 'unknown') OR (o.status NOT IN ('closed', 'failed') AND o.terminal = 0))`)
        .get() as Record<string, unknown>;
      if (runtime.mode !== 'paper' || runtime.entriesEnabled || runtime.slotState !== 'UNLOCKED'
        || this.activePositions().length > 0 || Number(unresolved.n) > 0) {
        throw new Error('Сброс доступен только в Paper с выключенными входами, без позиций и незавершённых ордеров.');
      }
      const existing = this.#database.prepare('SELECT credit_usdt FROM paper_daily_loss_resets WHERE request_id = ?')
        .get(requestId) as Record<string, unknown> | undefined;
      if (existing) {
        this.#database.exec('COMMIT');
        return String(existing.credit_usdt);
      }
      const before = this.dailyLossLimitPnl(now, 'paper');
      const credit = Decimal.max(0, new Decimal(before).neg()).toString();
      const start = new Date(now);
      start.setHours(0, 0, 0, 0);
      this.#database.prepare(`INSERT INTO paper_daily_loss_resets
        (request_id, day_start, reset_at, pnl_before_usdt, credit_usdt, reason) VALUES (?, ?, ?, ?, ?, ?)`)
        .run(requestId, start.getTime(), now, before, credit, reason);
      this.#database.exec('COMMIT');
      return credit;
    } catch (error) {
      this.#database.exec('ROLLBACK');
      throw error;
    }
  }

  unresolvedExecutionCount(mode: TradingMode): number {
    const row = this.#database.prepare(`
      SELECT COUNT(*) AS n FROM orders o JOIN positions p ON p.id = o.position_id
      WHERE p.mode = ? AND (o.status IN ('pending','unknown') OR (o.status != 'failed' AND o.terminal = 0)
        OR (CAST(o.filled_amount AS REAL)>0 AND o.fee_cost_usdt_verified != 1))
    `).get(mode) as Record<string,unknown>;
    return Number(row.n);
  }

  executionCashflowUsdt(positionId: string, mode: TradingMode, spotFeePercent: string, futuresFeePercent: string, executionScope?: string): {
    netPnlUsdt: string; spotPnlUsdt: string; futuresPnlUsdt: string;
  } {
    const rows = this.#database.prepare(`SELECT * FROM orders WHERE position_id = ? AND status != 'failed' AND (? IS NULL OR execution_scope = ?)`)
      .all(positionId, executionScope ?? null, executionScope ?? null) as Array<Record<string,unknown>>;
    let spot = new Decimal(0); let futures = new Decimal(0);
    for (const row of rows) {
      if (Number(row.terminal) !== 1 || row.fill_cost === null || (mode === 'live' && Number(row.fee_cost_usdt_verified) !== 1)) {
        throw new Error('Расходы/исполнения unwind не подтверждены; reconciliation обязательна.');
      }
      const cost = new Decimal(String(row.fill_cost));
      const isSpot = String(row.exchange_key).endsWith(':spot');
      const fees = mode === 'live' ? new Decimal(String(row.fee_cost_usdt)) : cost.mul(isSpot ? spotFeePercent : futuresFeePercent).div(100);
      const cashflow = (row.side === 'sell' ? cost : cost.neg()).minus(fees);
      if (isSpot) spot = spot.plus(cashflow); else futures = futures.plus(cashflow);
    }
    return {netPnlUsdt:spot.plus(futures).toString(),spotPnlUsdt:spot.toString(),futuresPnlUsdt:futures.toString()};
  }

  recordScaleAbortCashflow(positionId: string, adjustmentId: string, pnl: {netPnlUsdt:string;spotPnlUsdt:string;futuresPnlUsdt:string}): void {
    this.#database.exec('BEGIN IMMEDIATE');
    try {
      const inserted = this.#database.prepare(`INSERT OR IGNORE INTO position_abort_cashflows
        (id,position_id,completed_at,net_pnl_usdt,spot_pnl_usdt,futures_pnl_usdt) VALUES (?,?,?,?,?,?)`)
        .run(adjustmentId,positionId,Date.now(),pnl.netPnlUsdt,pnl.spotPnlUsdt,pnl.futuresPnlUsdt);
      if (Number(inserted.changes) === 1) {
        const p = this.#database.prepare('SELECT * FROM positions WHERE id=?').get(positionId) as Record<string,unknown>;
        this.#database.prepare(`UPDATE positions SET partial_realized_pnl_usdt=?,partial_spot_realized_pnl_usdt=?,partial_futures_realized_pnl_usdt=? WHERE id=?`)
          .run(new Decimal(String(p.partial_realized_pnl_usdt)).plus(pnl.netPnlUsdt).toString(),
            new Decimal(String(p.partial_spot_realized_pnl_usdt)).plus(pnl.spotPnlUsdt).toString(),
            new Decimal(String(p.partial_futures_realized_pnl_usdt)).plus(pnl.futuresPnlUsdt).toString(),positionId);
      }
      this.#database.exec('COMMIT');
    } catch (error) { this.#database.exec('ROLLBACK'); throw error; }
  }

  tradeStatistics(mode: TradingMode, since?: number): TradeStatistics {
    const rows = this.#database.prepare(`
      SELECT pnl_usdt, opened_at, closed_at
      FROM positions
      WHERE state = 'closed' AND mode = ? AND pnl_usdt IS NOT NULL
        AND (? IS NULL OR closed_at >= ?)
      ORDER BY closed_at ASC
    `).all(mode, since ?? null, since ?? null) as unknown as Array<Record<string, unknown>>;

    let wins = 0;
    let losses = 0;
    let breakeven = 0;
    let netPnl = new Decimal(0);
    let grossProfit = new Decimal(0);
    let grossLoss = new Decimal(0);
    let best: Decimal | undefined;
    let worst: Decimal | undefined;
    let equity = new Decimal(0);
    let peak = new Decimal(0);
    let maxDrawdown = new Decimal(0);
    let totalHoldingMs = 0;

    for (const row of rows) {
      const pnl = new Decimal(String(row.pnl_usdt));
      netPnl = netPnl.plus(pnl);
      if (pnl.gt(0)) {
        wins += 1;
        grossProfit = grossProfit.plus(pnl);
      } else if (pnl.lt(0)) {
        losses += 1;
        grossLoss = grossLoss.plus(pnl.abs());
      } else {
        breakeven += 1;
      }
      best = best === undefined ? pnl : Decimal.max(best, pnl);
      worst = worst === undefined ? pnl : Decimal.min(worst, pnl);
      equity = equity.plus(pnl);
      peak = Decimal.max(peak, equity);
      maxDrawdown = Decimal.max(maxDrawdown, peak.minus(equity));
      totalHoldingMs += Math.max(0, Number(row.closed_at) - Number(row.opened_at));
    }

    const count = rows.length;
    return {
      closedTrades: count,
      wins,
      losses,
      breakeven,
      winRatePercent: count === 0 ? '0' : new Decimal(wins).div(count).mul(100).toString(),
      netPnlUsdt: netPnl.toString(),
      grossProfitUsdt: grossProfit.toString(),
      grossLossUsdt: grossLoss.toString(),
      averagePnlUsdt: count === 0 ? '0' : netPnl.div(count).toString(),
      bestTradePnlUsdt: best?.toString() ?? null,
      worstTradePnlUsdt: worst?.toString() ?? null,
      profitFactor: grossLoss.gt(0) ? grossProfit.div(grossLoss).toString() : null,
      maxDrawdownUsdt: maxDrawdown.toString(),
      averageHoldingMs: count === 0 ? 0 : Math.round(totalHoldingMs / count),
    };
  }

  recentTrades(mode: TradingMode, limit = 20): TradeHistoryItem[] {
    const rows = this.#database.prepare(`
      SELECT p.*,
        (SELECT o.price FROM orders o
          WHERE o.position_id = p.id AND o.purpose = 'spot-exit' AND o.status = 'closed'
          ORDER BY o.created_at DESC LIMIT 1) AS spot_exit_price,
        (SELECT o.price FROM orders o
          WHERE o.position_id = p.id AND o.purpose = 'futures-exit' AND o.status = 'closed'
          ORDER BY o.created_at DESC LIMIT 1) AS futures_exit_price
      FROM positions p
      WHERE p.state = 'closed' AND p.mode = ? AND p.pnl_usdt IS NOT NULL
      ORDER BY p.closed_at DESC LIMIT ?
    `).all(mode, limit) as unknown as Array<Record<string, unknown>>;

    return rows.map((row) => {
      const spotEntry = new Decimal(String(row.spot_entry_price));
      const futuresEntry = new Decimal(String(row.futures_entry_price));
      const spotExit = row.spot_exit_price === null ? undefined : new Decimal(String(row.spot_exit_price));
      const futuresExit = row.futures_exit_price === null ? undefined : new Decimal(String(row.futures_exit_price));
      const pnl = new Decimal(String(row.pnl_usdt));
      return {
        id: String(row.id),
        mode: String(row.mode) as TradingMode,
        coinSymbol: String(row.coin_symbol),
        spotExchangeKey: String(row.spot_exchange_key),
        futuresExchangeKey: String(row.futures_exchange_key),
        quantity: String(row.quantity),
        spotEntryPrice: spotEntry.toString(),
        futuresEntryPrice: futuresEntry.toString(),
        spotExitPrice: spotExit?.toString() ?? null,
        futuresExitPrice: futuresExit?.toString() ?? null,
        entrySpreadPercent: futuresEntry.minus(spotEntry).div(spotEntry).mul(100).toString(),
        exitSpreadPercent: spotExit && futuresExit
          ? futuresExit.minus(spotExit).div(spotExit).mul(100).toString()
          : null,
        openedAt: Number(row.opened_at),
        closedAt: Number(row.closed_at),
        holdingMs: Math.max(0, Number(row.closed_at) - Number(row.opened_at)),
        pnlUsdt: pnl.toString(),
        result: pnl.gt(0) ? 'win' : pnl.lt(0) ? 'loss' : 'breakeven',
        closeReason: row.close_reason === null ? 'unknown' : String(row.close_reason),
      };
    });
  }

  paperBalanceTrades(): PaperBalanceTrade[] {
    const rows = this.#database.prepare(`
      SELECT p.id, p.spot_exchange_key, p.futures_exchange_key, p.quantity,
        p.spot_entry_price, p.futures_entry_price, p.pnl_usdt, p.spot_realized_pnl_usdt, p.futures_realized_pnl_usdt,
        (SELECT o.price FROM orders o
          WHERE o.position_id = p.id
            AND o.purpose IN ('spot-exit', 'emergency-spot-exit')
            AND o.status = 'closed'
          ORDER BY o.created_at DESC LIMIT 1) AS spot_exit_price,
        (SELECT o.price FROM orders o
          WHERE o.position_id = p.id
            AND o.purpose IN ('futures-exit', 'emergency-futures-exit')
            AND o.status = 'closed'
          ORDER BY o.created_at DESC LIMIT 1) AS futures_exit_price
      FROM positions p
      WHERE p.state = 'closed' AND p.mode = 'paper' AND p.pnl_usdt IS NOT NULL
      ORDER BY p.closed_at ASC
    `).all() as unknown as Array<Record<string, unknown>>;

    return rows.map((row) => ({
      id: String(row.id),
      spotExchangeKey: String(row.spot_exchange_key),
      futuresExchangeKey: String(row.futures_exchange_key),
      quantity: String(row.quantity),
      spotEntryPrice: String(row.spot_entry_price),
      futuresEntryPrice: String(row.futures_entry_price),
      spotExitPrice: row.spot_exit_price === null ? null : String(row.spot_exit_price),
      futuresExitPrice: row.futures_exit_price === null ? null : String(row.futures_exit_price),
      totalPnlUsdt: String(row.pnl_usdt),
      ...(row.spot_realized_pnl_usdt == null ? {} : {spotPnlUsdt:String(row.spot_realized_pnl_usdt)}),
      ...(row.futures_realized_pnl_usdt == null ? {} : {futuresPnlUsdt:String(row.futures_realized_pnl_usdt)}),
    }));
  }

  #positionFromRow(row: Record<string, unknown>): StoredPosition {
    return {
      id: String(row.id),
      mode: String(row.mode) as TradingMode,
      coinSymbol: String(row.coin_symbol),
      spotExchangeKey: String(row.spot_exchange_key),
      futuresExchangeKey: String(row.futures_exchange_key),
      spotMarketSymbol: String(row.spot_market_symbol),
      futuresMarketSymbol: String(row.futures_market_symbol),
      quantity: String(row.quantity),
      spotEntryPrice: String(row.spot_entry_price),
      futuresEntryPrice: String(row.futures_entry_price),
      openedAt: Number(row.opened_at),
      ...(row.exit_threshold_percent === null ? {} : { exitThresholdPercent: String(row.exit_threshold_percent) }),
      rescueExitEnabled: Number(row.rescue_exit_enabled) === 1,
      rescuePnlToleranceUsdt: row.rescue_pnl_tolerance_usdt === null
        ? DEFAULT_RESCUE_PNL_TOLERANCE_USDT
        : String(row.rescue_pnl_tolerance_usdt),
      ...(row.auto_save_at === null ? {} : { autoSaveAt: Number(row.auto_save_at) }),
      ...(row.save_activated_at === null ? {} : { saveActivatedAt: Number(row.save_activated_at) }),
      ...(row.save_reason === null ? {} : { saveReason: String(row.save_reason) }),
      entryPlanMode: String(row.entry_plan_mode ?? 'full') as 'full' | 'staged',
      ...(row.entry_plan_max_leg_notional_usdt === null
        ? {}
        : { entryPlanMaxLegNotionalUsdt: String(row.entry_plan_max_leg_notional_usdt) }),
      ...(row.entry_plan_fractions_json === null
        ? {}
        : { entryPlanFractions: JSON.parse(String(row.entry_plan_fractions_json)) as string[] }),
      entryPlanStageIndex: Number(row.entry_plan_stage_index ?? 0),
      scaleState: String(row.scale_state ?? 'idle') as PositionScaleState,
      scaleMaxLegNotionalUsdt: row.scale_max_leg_notional_usdt === null
        ? DEFAULT_POSITION_SCALE_LEG_NOTIONAL_USDT
        : String(row.scale_max_leg_notional_usdt),
      ...(row.scale_armed_at === null ? {} : { scaleArmedAt: Number(row.scale_armed_at) }),
      ...(row.scale_peak_spread_percent === null
        ? {}
        : { scalePeakSpreadPercent: String(row.scale_peak_spread_percent) }),
      scaleReversalConfirmations: Number(row.scale_reversal_confirmations ?? 0),
      scaleHighEpisodes: Number(row.scale_high_episodes ?? 0),
      scaleRearmReady: Number(row.scale_rearm_ready ?? 0) === 1,
      ...(row.scale_wait_reason === null ? {} : { scaleWaitReason: String(row.scale_wait_reason) }),
      scaleCount: Number(row.scale_count ?? 0),
      ...(row.scale_cooldown_until === null ? {} : { scaleCooldownUntil: Number(row.scale_cooldown_until) }),
      ...(row.scale_last_error === null ? {} : { scaleLastError: String(row.scale_last_error) }),
      partialRealizedPnlUsdt: String(row.partial_realized_pnl_usdt ?? '0'),
      partialSpotRealizedPnlUsdt: String(row.partial_spot_realized_pnl_usdt ?? '0'),
      partialFuturesRealizedPnlUsdt: String(row.partial_futures_realized_pnl_usdt ?? '0'),
      partialExitedQuantity: String(row.partial_exited_quantity ?? '0'),
      partialFundingPnlUsdt: String(row.partial_funding_pnl_usdt ?? '0'),
      state: String(row.state) as StoredPosition['state'],
      ...(row.closed_at === null ? {} : { closedAt: Number(row.closed_at) }),
      ...(row.pnl_usdt === null ? {} : { pnlUsdt: String(row.pnl_usdt) }),
    };
  }

  #migrate(): void {
    this.#database.exec(`
      CREATE TABLE IF NOT EXISTS position_sources (
        position_id TEXT PRIMARY KEY REFERENCES positions(id),signal_id TEXT NOT NULL,config_json TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS market_coverage (
        bucket_at INTEGER NOT NULL,route TEXT NOT NULL,samples INTEGER NOT NULL,coin_checks INTEGER NOT NULL,valid_checks INTEGER NOT NULL,
        above030 INTEGER NOT NULL,above055 INTEGER NOT NULL,above100 INTEGER NOT NULL,above300 INTEGER NOT NULL,
        max_gap_ms INTEGER NOT NULL,last_checked_at INTEGER NOT NULL,PRIMARY KEY(bucket_at,route)
      );
      CREATE TABLE IF NOT EXISTS market_l2_observations (
        id INTEGER PRIMARY KEY,checked_at INTEGER NOT NULL,coin TEXT NOT NULL,route TEXT NOT NULL,payload_json TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS market_episodes (
        id TEXT PRIMARY KEY,coin TEXT NOT NULL,route TEXT NOT NULL,started_at INTEGER NOT NULL,last_seen_at INTEGER NOT NULL,
        peak_delta REAL NOT NULL,samples INTEGER NOT NULL,ended_at INTEGER,end_reason TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_market_episodes_time ON market_episodes(last_seen_at);
      CREATE INDEX IF NOT EXISTS idx_market_observations_time ON market_l2_observations(checked_at);
      CREATE TABLE IF NOT EXISTS config_events (
        id INTEGER PRIMARY KEY,occurred_at INTEGER NOT NULL,setting_key TEXT NOT NULL,value_json TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS signal_events (
        id INTEGER PRIMARY KEY,signal_id TEXT NOT NULL,occurred_at INTEGER NOT NULL,event_type TEXT NOT NULL,payload_json TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_signal_events_signal ON signal_events(signal_id,id);
      CREATE TABLE IF NOT EXISTS position_minute_samples (
        position_id TEXT NOT NULL,bucket_at INTEGER NOT NULL,sample_count INTEGER NOT NULL,
        min_exit REAL NOT NULL,max_exit REAL NOT NULL,min_pnl REAL NOT NULL,max_pnl REAL NOT NULL,
        last_quality INTEGER NOT NULL,PRIMARY KEY(position_id,bucket_at)
      );
      CREATE TABLE IF NOT EXISTS position_risk_plans (
        position_id TEXT PRIMARY KEY REFERENCES positions(id), plan_json TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS position_abort_cashflows (
        id TEXT PRIMARY KEY, position_id TEXT NOT NULL REFERENCES positions(id), completed_at INTEGER NOT NULL,
        net_pnl_usdt TEXT NOT NULL, spot_pnl_usdt TEXT NOT NULL, futures_pnl_usdt TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS runtime_state (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        mode TEXT NOT NULL,
        entries_enabled INTEGER NOT NULL DEFAULT 0,
        updated_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS paper_daily_loss_resets (
        request_id TEXT PRIMARY KEY,
        day_start INTEGER NOT NULL,
        reset_at INTEGER NOT NULL,
        pnl_before_usdt TEXT NOT NULL,
        credit_usdt TEXT NOT NULL,
        reason TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_paper_daily_loss_resets_day ON paper_daily_loss_resets(day_start);
      CREATE TABLE IF NOT EXISTS watch_settings (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        configured_ids TEXT NOT NULL,
        selected_ids TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS dashboard_watch_settings (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        price_ids TEXT NOT NULL,
        delta_ids TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS paper_settings (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        configured_value TEXT NOT NULL,
        selected_value TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS paper_balance_settings (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        configured_value TEXT NOT NULL,
        selected_value TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS candidate_filter_settings (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        configured_value TEXT NOT NULL,
        selected_value TEXT NOT NULL CHECK (selected_value IN ('strict', 'balanced', 'flexible', 'manual')),
        updated_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS candidate_threshold_settings (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        configured_entry_threshold_percent TEXT NOT NULL,
        selected_entry_threshold_percent TEXT NOT NULL,
        configured_max_entry_spread_percent TEXT NOT NULL,
        selected_max_entry_spread_percent TEXT NOT NULL,
        configured_min_expected_profit_usdt TEXT NOT NULL,
        selected_min_expected_profit_usdt TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS entry_notional_settings (
        mode TEXT PRIMARY KEY CHECK (mode IN ('paper', 'live')),
        configured_value TEXT NOT NULL,
        selected_value TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS engine_settings (
        setting_key TEXT PRIMARY KEY,
        value_json TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS coin_blacklist (
        symbol TEXT PRIMARY KEY,
        added_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS auto_blacklist_settings (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        duration_minutes INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS coin_auto_blocks (
        symbol TEXT PRIMARY KEY,
        blocked_at INTEGER NOT NULL,
        blocked_until INTEGER NOT NULL,
        reason TEXT NOT NULL,
        assessed_count INTEGER NOT NULL,
        rejected_count INTEGER NOT NULL,
        structural_rejected_count INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_coin_auto_blocks_until ON coin_auto_blocks(blocked_until);
      CREATE TABLE IF NOT EXISTS route_auto_blocks (
        symbol TEXT NOT NULL,
        spot_exchange_key TEXT NOT NULL,
        futures_exchange_key TEXT NOT NULL,
        blocked_at INTEGER NOT NULL,
        blocked_until INTEGER NOT NULL,
        reason TEXT NOT NULL,
        assessed_count INTEGER NOT NULL,
        rejected_count INTEGER NOT NULL,
        structural_rejected_count INTEGER NOT NULL,
        dry_run INTEGER NOT NULL DEFAULT 0 CHECK (dry_run IN (0, 1)),
        updated_at INTEGER NOT NULL,
        PRIMARY KEY(symbol, spot_exchange_key, futures_exchange_key)
      );
      CREATE INDEX IF NOT EXISTS idx_route_auto_blocks_until ON route_auto_blocks(blocked_until);
      CREATE TABLE IF NOT EXISTS auto_blacklist_decisions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        symbol TEXT NOT NULL,
        spot_exchange_key TEXT NOT NULL,
        futures_exchange_key TEXT NOT NULL,
        occurred_at INTEGER NOT NULL,
        action TEXT NOT NULL,
        reason TEXT NOT NULL,
        metrics_json TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_auto_blacklist_decisions_time
        ON auto_blacklist_decisions(occurred_at DESC);
      CREATE TABLE IF NOT EXISTS slot (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        state TEXT NOT NULL,
        position_id TEXT,
        cooldown_until INTEGER,
        last_error TEXT,
        updated_at INTEGER NOT NULL
      );
      INSERT OR IGNORE INTO slot (id, state, updated_at) VALUES (1, 'UNLOCKED', 0);
      CREATE TABLE IF NOT EXISTS signals (
        id TEXT PRIMARY KEY,
        detected_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        assessment_started_at INTEGER,
        assessed_at INTEGER,
        coin_symbol TEXT NOT NULL,
        spot_exchange_key TEXT NOT NULL,
        futures_exchange_key TEXT NOT NULL,
        raw_spread_percent TEXT NOT NULL,
        executable_spread_percent TEXT,
        net_edge_percent TEXT,
        quantity TEXT,
        spot_entry_notional_usdt TEXT,
        futures_entry_notional_usdt TEXT,
        trailing_started_at INTEGER,
        trailing_peak_spread_percent TEXT,
        trailing_current_spread_percent TEXT,
        trailing_drop_percent TEXT,
        trailing_confirmations INTEGER NOT NULL DEFAULT 0,
        trailing_high_episodes INTEGER NOT NULL DEFAULT 1,
        ever_eligible INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL,
        reason TEXT,
        reason_code TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_signals_detected ON signals(detected_at DESC);
      CREATE TABLE IF NOT EXISTS entry_watch_samples (
        signal_id TEXT NOT NULL,
        sampled_at INTEGER NOT NULL,
        raw_spread_percent TEXT NOT NULL,
        peak_spread_percent TEXT NOT NULL,
        drop_percent TEXT NOT NULL,
        high_episodes INTEGER NOT NULL,
        reversal_confirmations INTEGER NOT NULL,
        PRIMARY KEY(signal_id, sampled_at),
        FOREIGN KEY(signal_id) REFERENCES signals(id) ON DELETE CASCADE
      );
      CREATE INDEX IF NOT EXISTS idx_entry_watch_samples_time
        ON entry_watch_samples(sampled_at);
      CREATE TABLE IF NOT EXISTS positions (
        id TEXT PRIMARY KEY,
        mode TEXT NOT NULL,
        coin_symbol TEXT NOT NULL,
        spot_exchange_key TEXT NOT NULL,
        futures_exchange_key TEXT NOT NULL,
        spot_market_symbol TEXT NOT NULL,
        futures_market_symbol TEXT NOT NULL,
        quantity TEXT NOT NULL,
        spot_entry_price TEXT NOT NULL,
        futures_entry_price TEXT NOT NULL,
        opened_at INTEGER NOT NULL,
        exit_threshold_percent TEXT,
        rescue_exit_enabled INTEGER NOT NULL DEFAULT 0 CHECK (rescue_exit_enabled IN (0, 1)),
        rescue_pnl_tolerance_usdt TEXT NOT NULL DEFAULT '0.1',
        auto_save_at INTEGER,
        save_activated_at INTEGER,
        save_reason TEXT,
        entry_plan_mode TEXT NOT NULL DEFAULT 'full' CHECK (entry_plan_mode IN ('full', 'staged')),
        entry_plan_max_leg_notional_usdt TEXT,
        entry_plan_fractions_json TEXT,
        entry_plan_stage_index INTEGER NOT NULL DEFAULT 0,
        scale_state TEXT NOT NULL DEFAULT 'idle' CHECK (scale_state IN ('idle', 'armed', 'tracking', 'cooldown')),
        scale_max_leg_notional_usdt TEXT NOT NULL DEFAULT '25',
        scale_armed_at INTEGER,
        scale_peak_spread_percent TEXT,
        scale_reversal_confirmations INTEGER NOT NULL DEFAULT 0,
        scale_high_episodes INTEGER NOT NULL DEFAULT 0,
        scale_rearm_ready INTEGER NOT NULL DEFAULT 0 CHECK (scale_rearm_ready IN (0, 1)),
        scale_wait_reason TEXT,
        scale_count INTEGER NOT NULL DEFAULT 0,
        scale_cooldown_until INTEGER,
        scale_last_error TEXT,
        closed_at INTEGER,
        pnl_usdt TEXT,
        spot_realized_pnl_usdt TEXT,
        futures_realized_pnl_usdt TEXT,
        partial_realized_pnl_usdt TEXT NOT NULL DEFAULT '0',
        partial_spot_realized_pnl_usdt TEXT NOT NULL DEFAULT '0',
        partial_futures_realized_pnl_usdt TEXT NOT NULL DEFAULT '0',
        partial_exited_quantity TEXT NOT NULL DEFAULT '0',
        partial_funding_pnl_usdt TEXT NOT NULL DEFAULT '0',
        close_reason TEXT,
        state TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS orders (
        id TEXT PRIMARY KEY,
        position_id TEXT NOT NULL,
        client_order_id TEXT NOT NULL UNIQUE,
        exchange_key TEXT NOT NULL,
        symbol TEXT NOT NULL,
        side TEXT NOT NULL,
        purpose TEXT NOT NULL,
        amount TEXT NOT NULL,
        price TEXT,
        status TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER,
        raw_order_id TEXT,
        filled_amount TEXT,
        average_price TEXT,
        fill_cost TEXT,
        remaining_amount TEXT,
        fee_cost TEXT,
        fee_currency TEXT,
        fee_cost_usdt TEXT,
        fee_cost_usdt_verified INTEGER NOT NULL DEFAULT 0,
        terminal INTEGER NOT NULL DEFAULT 0,
        FOREIGN KEY(position_id) REFERENCES positions(id)
      );
      CREATE TABLE IF NOT EXISTS position_exit_slices (
        id TEXT PRIMARY KEY,
        position_id TEXT NOT NULL,
        quantity TEXT NOT NULL,
        spot_fill_price TEXT NOT NULL,
        futures_fill_price TEXT NOT NULL,
        spot_pnl_usdt TEXT NOT NULL,
        futures_pnl_usdt TEXT NOT NULL,
        net_pnl_usdt TEXT NOT NULL,
        completed_at INTEGER NOT NULL,
        FOREIGN KEY(position_id) REFERENCES positions(id)
      );
      CREATE INDEX IF NOT EXISTS idx_position_exit_slices_position
        ON position_exit_slices(position_id, completed_at ASC);
      CREATE TABLE IF NOT EXISTS balance_snapshots (
        snapshot_id TEXT PRIMARY KEY,
        mode TEXT NOT NULL,
        bucket_at INTEGER NOT NULL,
        captured_at INTEGER NOT NULL,
        exchange_id TEXT NOT NULL,
        account_key TEXT NOT NULL,
        account_type TEXT NOT NULL,
        currency TEXT NOT NULL,
        free_usdt TEXT NOT NULL,
        used_usdt TEXT NOT NULL,
        equity_usdt TEXT NOT NULL,
        realized_pnl_usdt TEXT NOT NULL,
        unrealized_pnl_usdt TEXT NOT NULL,
        source_status TEXT NOT NULL,
        source_updated_at INTEGER NOT NULL,
        scope_version TEXT NOT NULL,
        snapshot_kind TEXT NOT NULL CHECK (snapshot_kind IN ('hourly', 'event'))
      );
      CREATE INDEX IF NOT EXISTS idx_balance_snapshots_history
        ON balance_snapshots(mode, bucket_at, snapshot_kind);
      CREATE TABLE IF NOT EXISTS position_market_samples (
        position_id TEXT NOT NULL,
        sampled_at INTEGER NOT NULL,
        leg_notional_usdt TEXT NOT NULL,
        quantity TEXT NOT NULL,
        spot_entry_vwap TEXT NOT NULL,
        futures_entry_vwap TEXT NOT NULL,
        add_spread_percent TEXT NOT NULL,
        exit_spread_percent TEXT NOT NULL,
        net_pnl_usdt TEXT NOT NULL,
        spot_slippage_percent TEXT NOT NULL,
        futures_slippage_percent TEXT NOT NULL,
        valid INTEGER NOT NULL CHECK (valid IN (0, 1)),
        PRIMARY KEY(position_id, sampled_at),
        FOREIGN KEY(position_id) REFERENCES positions(id)
      );
      CREATE INDEX IF NOT EXISTS idx_position_market_samples_lookup
        ON position_market_samples(position_id, leg_notional_usdt, sampled_at);
      CREATE TABLE IF NOT EXISTS position_scale_adjustments (
        id TEXT PRIMARY KEY,
        position_id TEXT NOT NULL,
        requested_leg_notional_usdt TEXT NOT NULL,
        added_quantity TEXT,
        spot_fill_price TEXT,
        futures_fill_price TEXT,
        created_at INTEGER NOT NULL,
        completed_at INTEGER,
        status TEXT NOT NULL CHECK (status IN ('pending', 'completed', 'failed', 'unknown')),
        reason TEXT,
        trigger_type TEXT NOT NULL DEFAULT 'automatic-statistical',
        FOREIGN KEY(position_id) REFERENCES positions(id)
      );
      CREATE INDEX IF NOT EXISTS idx_position_scale_adjustments_position
        ON position_scale_adjustments(position_id, created_at DESC);
      CREATE TABLE IF NOT EXISTS transitions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        occurred_at INTEGER NOT NULL,
        from_state TEXT NOT NULL,
        to_state TEXT NOT NULL,
        position_id TEXT,
        message TEXT
      );
    `);
    this.#ensureColumn('positions', 'close_reason', 'TEXT');
    this.#ensureColumn('orders', 'updated_at', 'INTEGER');
    const filterSchema = this.#database.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='candidate_filter_settings'").get() as { sql: string };
    if (!filterSchema.sql.includes("'manual'")) {
      // SQLite cannot ALTER a CHECK. Rebuild only this singleton, atomically preserving its values.
      this.#database.exec('BEGIN IMMEDIATE');
      try {
        this.#database.exec(`
          CREATE TABLE candidate_filter_settings_v2 (
            id INTEGER PRIMARY KEY CHECK (id = 1), configured_value TEXT NOT NULL,
            selected_value TEXT NOT NULL CHECK (selected_value IN ('strict','balanced','flexible','manual')),
            updated_at INTEGER NOT NULL
          );
          INSERT INTO candidate_filter_settings_v2 SELECT id,configured_value,selected_value,updated_at FROM candidate_filter_settings;
          DROP TABLE candidate_filter_settings;
          ALTER TABLE candidate_filter_settings_v2 RENAME TO candidate_filter_settings;
        `);
        this.#database.exec('COMMIT');
      } catch (error) {
        this.#database.exec('ROLLBACK');
        throw error;
      }
    }
    this.#ensureColumn('orders', 'execution_scope', 'TEXT');
    this.#ensureColumn('orders', 'filled_amount', 'TEXT');
    this.#ensureColumn('orders', 'average_price', 'TEXT');
    this.#ensureColumn('orders', 'fill_cost', 'TEXT');
    this.#ensureColumn('orders', 'remaining_amount', 'TEXT');
    this.#ensureColumn('orders', 'fee_cost', 'TEXT');
    this.#ensureColumn('orders', 'fee_currency', 'TEXT');
    this.#ensureColumn('orders', 'fee_cost_usdt', 'TEXT');
    this.#ensureColumn('orders', 'fee_cost_usdt_verified', 'INTEGER NOT NULL DEFAULT 0');
    this.#ensureColumn('orders', 'terminal', 'INTEGER NOT NULL DEFAULT 0');
    this.#ensureColumn('positions', 'spot_realized_pnl_usdt', 'TEXT');
    this.#ensureColumn('positions', 'futures_realized_pnl_usdt', 'TEXT');
    this.#ensureColumn('positions', 'partial_realized_pnl_usdt', "TEXT NOT NULL DEFAULT '0'");
    this.#ensureColumn('positions', 'partial_spot_realized_pnl_usdt', "TEXT NOT NULL DEFAULT '0'");
    this.#ensureColumn('positions', 'partial_futures_realized_pnl_usdt', "TEXT NOT NULL DEFAULT '0'");
    this.#ensureColumn('positions', 'partial_exited_quantity', "TEXT NOT NULL DEFAULT '0'");
    this.#ensureColumn('positions', 'partial_funding_pnl_usdt', "TEXT NOT NULL DEFAULT '0'");
    this.#ensureColumn('positions', 'exit_threshold_percent', 'TEXT');
    this.#ensureColumn('positions', 'rescue_exit_enabled', 'INTEGER NOT NULL DEFAULT 0');
    this.#ensureColumn('positions', 'rescue_pnl_tolerance_usdt', "TEXT NOT NULL DEFAULT '0.1'");
    this.#ensureColumn('positions', 'auto_save_at', 'INTEGER');
    this.#ensureColumn('positions', 'save_activated_at', 'INTEGER');
    this.#ensureColumn('positions', 'save_reason', 'TEXT');
    this.#ensureColumn('positions', 'entry_plan_mode', "TEXT NOT NULL DEFAULT 'full'");
    this.#ensureColumn('positions', 'entry_plan_max_leg_notional_usdt', 'TEXT');
    this.#ensureColumn('positions', 'entry_plan_fractions_json', 'TEXT');
    this.#ensureColumn('positions', 'entry_plan_stage_index', 'INTEGER NOT NULL DEFAULT 0');
    this.#ensureColumn('positions', 'scale_state', "TEXT NOT NULL DEFAULT 'idle'");
    this.#ensureColumn('positions', 'scale_max_leg_notional_usdt', "TEXT NOT NULL DEFAULT '25'");
    this.#ensureColumn('positions', 'scale_armed_at', 'INTEGER');
    this.#ensureColumn('positions', 'scale_peak_spread_percent', 'TEXT');
    this.#ensureColumn('positions', 'scale_reversal_confirmations', 'INTEGER NOT NULL DEFAULT 0');
    this.#ensureColumn('positions', 'scale_high_episodes', 'INTEGER NOT NULL DEFAULT 0');
    this.#ensureColumn('positions', 'scale_rearm_ready', 'INTEGER NOT NULL DEFAULT 0');
    this.#ensureColumn('positions', 'scale_wait_reason', 'TEXT');
    this.#ensureColumn('positions', 'scale_count', 'INTEGER NOT NULL DEFAULT 0');
    this.#ensureColumn('positions', 'scale_cooldown_until', 'INTEGER');
    this.#ensureColumn('positions', 'scale_last_error', 'TEXT');
    this.#ensureColumn('position_scale_adjustments', 'trigger_type', "TEXT NOT NULL DEFAULT 'automatic-statistical'");
    this.#ensureColumn('candidate_threshold_settings', 'configured_max_entry_spread_percent', "TEXT NOT NULL DEFAULT '3'");
    this.#ensureColumn('candidate_threshold_settings', 'selected_max_entry_spread_percent', "TEXT NOT NULL DEFAULT '3'");
    this.#ensureColumn('signals', 'quantity', 'TEXT');
    this.#ensureColumn('signals', 'spot_entry_notional_usdt', 'TEXT');
    this.#ensureColumn('signals', 'futures_entry_notional_usdt', 'TEXT');
    this.#ensureColumn('signals', 'updated_at', 'INTEGER');
    this.#ensureColumn('signals', 'assessment_started_at', 'INTEGER');
    this.#ensureColumn('signals', 'assessed_at', 'INTEGER');
    this.#ensureColumn('signals', 'trailing_started_at', 'INTEGER');
    this.#ensureColumn('signals', 'trailing_peak_spread_percent', 'TEXT');
    this.#ensureColumn('signals', 'trailing_current_spread_percent', 'TEXT');
    this.#ensureColumn('signals', 'trailing_drop_percent', 'TEXT');
    this.#ensureColumn('signals', 'trailing_confirmations', 'INTEGER NOT NULL DEFAULT 0');
    this.#ensureColumn('signals', 'trailing_high_episodes', 'INTEGER NOT NULL DEFAULT 1');
    this.#ensureColumn('signals', 'ever_eligible', 'INTEGER NOT NULL DEFAULT 0');
    this.#ensureColumn('signals', 'reason_code', 'TEXT');
    this.#database.exec('UPDATE signals SET updated_at = detected_at WHERE updated_at IS NULL');
    this.#database.exec("UPDATE signals SET ever_eligible = 1 WHERE status IN ('eligible', 'watching', 'opened')");
    this.#database.exec('CREATE INDEX IF NOT EXISTS idx_signals_updated ON signals(updated_at DESC)');
    this.#database.exec(`
      CREATE INDEX IF NOT EXISTS idx_orders_position ON orders(position_id,created_at);
      CREATE INDEX IF NOT EXISTS idx_positions_state_mode ON positions(state,mode,closed_at);
      CREATE INDEX IF NOT EXISTS idx_market_samples_time ON position_market_samples(sampled_at);
      CREATE TRIGGER IF NOT EXISTS signal_insert_event AFTER INSERT ON signals BEGIN
        INSERT INTO signal_events(signal_id,occurred_at,event_type,payload_json)
        VALUES(NEW.id,NEW.updated_at,'created',json_object('coin',NEW.coin_symbol,'spot',NEW.spot_exchange_key,'future',NEW.futures_exchange_key,
          'rawDelta',NEW.raw_spread_percent,'status',NEW.status,'mode',(SELECT mode FROM runtime_state WHERE id=1)));
      END;
      CREATE TRIGGER IF NOT EXISTS signal_update_event AFTER UPDATE ON signals
      WHEN NEW.status IS NOT OLD.status OR NEW.reason IS NOT OLD.reason OR NEW.executable_spread_percent IS NOT OLD.executable_spread_percent BEGIN
        INSERT INTO signal_events(signal_id,occurred_at,event_type,payload_json)
        VALUES(NEW.id,NEW.updated_at,'transition',json_object('from',OLD.status,'to',NEW.status,'rawDelta',NEW.raw_spread_percent,
          'delta',NEW.executable_spread_percent,'reason',NEW.reason,'reasonCode',NEW.reason_code,'quantity',NEW.quantity));
      END;
      CREATE TRIGGER IF NOT EXISTS config_insert_event AFTER INSERT ON engine_settings BEGIN
        INSERT INTO config_events(occurred_at,setting_key,value_json) VALUES(NEW.updated_at,NEW.setting_key,NEW.value_json);
      END;
      CREATE TRIGGER IF NOT EXISTS config_update_event AFTER UPDATE ON engine_settings WHEN NEW.value_json IS NOT OLD.value_json BEGIN
        INSERT INTO config_events(occurred_at,setting_key,value_json) VALUES(NEW.updated_at,NEW.setting_key,NEW.value_json);
      END;
      CREATE TRIGGER IF NOT EXISTS position_sample_rollup AFTER INSERT ON position_market_samples BEGIN
        INSERT INTO position_minute_samples(position_id,bucket_at,sample_count,min_exit,max_exit,min_pnl,max_pnl,last_quality)
        VALUES(NEW.position_id,(NEW.sampled_at/60000)*60000,1,CAST(NEW.exit_spread_percent AS REAL),CAST(NEW.exit_spread_percent AS REAL),CAST(NEW.net_pnl_usdt AS REAL),CAST(NEW.net_pnl_usdt AS REAL),NEW.valid)
        ON CONFLICT(position_id,bucket_at) DO UPDATE SET sample_count=sample_count+1,
          min_exit=MIN(min_exit,excluded.min_exit),max_exit=MAX(max_exit,excluded.max_exit),
          min_pnl=MIN(min_pnl,excluded.min_pnl),max_pnl=MAX(max_pnl,excluded.max_pnl),last_quality=excluded.last_quality;
      END;
    `);
    // Only explicitly selected non-secret settings. Capture legacy singleton tables too.
    const auditedSettings: Record<string, readonly string[]> = {
      candidate_filter_settings: ['selected_value'],
      candidate_threshold_settings: ['selected_entry_threshold_percent','selected_max_entry_spread_percent','selected_min_expected_profit_usdt'],
      paper_settings: ['selected_value'], paper_balance_settings: ['selected_value'],
      entry_notional_settings: ['mode','selected_value'], watch_settings: ['selected_ids'],
      dashboard_watch_settings: ['price_ids','delta_ids'], runtime_state: ['mode','entries_enabled'],
    };
    for (const [table, fields] of Object.entries(auditedSettings)) {
      const json = fields.flatMap(field => [`'${field}'`,`NEW.${field}`]).join(',');
      const changed = fields.map(field => `NEW.${field} IS NOT OLD.${field}`).join(' OR ');
      for (const event of ['INSERT','UPDATE']) this.#database.exec(`
        CREATE TRIGGER IF NOT EXISTS audit_${table}_${event.toLowerCase()} AFTER ${event} ON ${table}
        ${event === 'UPDATE' ? `WHEN ${changed}` : ''} BEGIN
          INSERT INTO config_events(occurred_at,setting_key,value_json) VALUES(NEW.updated_at,'${table}',json_object(${json}));
        END;
      `);
    }
  }

  #ensureColumn(table: string, column: string, definition: string): void {
    const columns = this.#database.prepare(`PRAGMA table_info(${table})`).all() as unknown as Array<Record<string, unknown>>;
    if (columns.some((item) => item.name === column)) return;
    this.#database.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }

  #initializeJsonSetting<T>(key: string, defaultValue: T): T {
    const row = this.#database.prepare(`
      SELECT value_json FROM engine_settings WHERE setting_key = ?
    `).get(key) as Record<string, unknown> | undefined;
    if (!row) {
      this.#setJsonSetting(key, defaultValue);
      return defaultValue;
    }
    try {
      return JSON.parse(String(row.value_json)) as T;
    } catch {
      throw new Error(`Повреждены сохранённые настройки ${key}; требуется восстановление, автоматическая замена defaults запрещена.`);
    }
  }

  #setJsonSetting<T>(key: string, value: T): void {
    this.#database.prepare(`
      INSERT INTO engine_settings (setting_key, value_json, updated_at)
      VALUES (?, ?, ?)
      ON CONFLICT(setting_key) DO UPDATE SET
        value_json = excluded.value_json,
        updated_at = excluded.updated_at
    `).run(key, JSON.stringify(value), Date.now());
  }
}
