import { Decimal } from 'decimal.js';

export const POSITION_SCALE_SAMPLE_INTERVAL_MS = 1_000;
export const DEFAULT_POSITION_SCALE_LEG_NOTIONAL_USDT = '25';
export const POSITION_SCALE_STATS_REFRESH_MS = 10_000;
export const POSITION_SCALE_LOOKBACK_MS = 6 * 60 * 60 * 1_000;
export const POSITION_SCALE_SAMPLE_RETENTION_MS = 24 * 60 * 60 * 1_000;
export const POSITION_SCALE_MIN_VALID_SAMPLES = 300;
export const POSITION_SCALE_MIN_EPISODES = 3;
export const POSITION_SCALE_REVERSAL_DROP_PERCENT = '0.03';
export const POSITION_SCALE_MAX_REVERSAL_DROP_PERCENT = '0.10';
export const POSITION_SCALE_REVERSAL_CONFIRMATIONS = 2;
export const POSITION_SCALE_COOLDOWN_MS = 5 * 60 * 1_000;
export const POSITION_SCALE_MAX_ADDITIONS = 3;

export type PositionScaleState = 'idle' | 'armed' | 'tracking' | 'cooldown';

export interface PositionScaleSamplePoint {
  readonly sampledAt: number;
  readonly spreadPercent: string;
}

export interface PositionScaleStatistics {
  readonly positionId: string;
  readonly calculatedAt: number;
  readonly legNotionalUsdt: string;
  readonly lookbackMs: number;
  readonly sampleCount: number;
  readonly medianSpreadPercent: string | null;
  readonly p90SpreadPercent: string | null;
  readonly p95SpreadPercent: string | null;
  readonly triggerSpreadPercent: string | null;
  readonly episodeCount: number;
  readonly ready: boolean;
}

export interface PositionScaleAdvance {
  readonly state: PositionScaleState;
  readonly peakSpreadPercent?: string;
  readonly reversalConfirmations: number;
  readonly trigger: boolean;
}

function quantile(sorted: readonly Decimal[], percentile: number): Decimal | undefined {
  if (sorted.length === 0) return undefined;
  const index = (sorted.length - 1) * percentile;
  const lower = Math.floor(index);
  const upper = Math.ceil(index);
  const lowerValue = sorted[lower];
  const upperValue = sorted[upper];
  if (!lowerValue || !upperValue) return undefined;
  if (lower === upper) return lowerValue;
  return lowerValue.plus(upperValue.minus(lowerValue).mul(index - lower));
}

export function calculatePositionScaleStatistics(options: {
  readonly positionId: string;
  readonly calculatedAt: number;
  readonly legNotionalUsdt: string;
  readonly samples: readonly PositionScaleSamplePoint[];
  readonly minimumTriggerSpreadPercent: string;
}): PositionScaleStatistics {
  const chronological = [...options.samples].sort((left, right) => left.sampledAt - right.sampledAt);
  const values = chronological
    .map((sample) => new Decimal(sample.spreadPercent))
    .filter((value) => value.isFinite())
    .sort((left, right) => left.cmp(right));
  const median = quantile(values, 0.5);
  const p80 = quantile(values, 0.8);
  const p90 = quantile(values, 0.9);
  const p95 = quantile(values, 0.95);
  const trigger = p90
    ? Decimal.max(p90, options.minimumTriggerSpreadPercent)
    : undefined;
  const rearm = p80 ?? trigger;
  let episodeCount = 0;
  let above = false;
  let previousAt: number | undefined;
  if (trigger && rearm) {
    for (const sample of chronological) {
      const value = new Decimal(sample.spreadPercent);
      if (previousAt !== undefined && sample.sampledAt - previousAt > 60_000) above = false;
      if (!above && value.gte(trigger)) {
        episodeCount += 1;
        above = true;
      } else if (above && value.lt(rearm)) {
        above = false;
      }
      previousAt = sample.sampledAt;
    }
  }
  return {
    positionId: options.positionId,
    calculatedAt: options.calculatedAt,
    legNotionalUsdt: new Decimal(options.legNotionalUsdt).toString(),
    lookbackMs: POSITION_SCALE_LOOKBACK_MS,
    sampleCount: values.length,
    medianSpreadPercent: median?.toString() ?? null,
    p90SpreadPercent: p90?.toString() ?? null,
    p95SpreadPercent: p95?.toString() ?? null,
    triggerSpreadPercent: trigger?.toString() ?? null,
    episodeCount,
    ready: values.length >= POSITION_SCALE_MIN_VALID_SAMPLES
      && episodeCount >= POSITION_SCALE_MIN_EPISODES,
  };
}

export function advancePositionScale(options: {
  readonly state: PositionScaleState;
  readonly currentSpreadPercent: string;
  readonly statistics: PositionScaleStatistics;
  readonly peakSpreadPercent?: string;
  readonly reversalConfirmations: number;
}): PositionScaleAdvance {
  if (options.state === 'idle' || options.state === 'cooldown' || !options.statistics.ready) {
    return { state: options.state, reversalConfirmations: 0, trigger: false };
  }
  const current = new Decimal(options.currentSpreadPercent);
  const threshold = options.statistics.triggerSpreadPercent === null
    ? undefined
    : new Decimal(options.statistics.triggerSpreadPercent);
  if (!threshold) return { state: 'armed', reversalConfirmations: 0, trigger: false };
  if (options.state === 'armed') {
    return current.gte(threshold)
      ? {
          state: 'tracking',
          peakSpreadPercent: current.toString(),
          reversalConfirmations: 0,
          trigger: false,
        }
      : { state: 'armed', reversalConfirmations: 0, trigger: false };
  }

  const peak = Decimal.max(options.peakSpreadPercent ?? current, current);
  if (current.gte(peak)) {
    return {
      state: 'tracking',
      peakSpreadPercent: current.toString(),
      reversalConfirmations: 0,
      trigger: false,
    };
  }
  const drop = peak.minus(current);
  if (drop.gt(POSITION_SCALE_MAX_REVERSAL_DROP_PERCENT)) {
    return { state: 'armed', reversalConfirmations: 0, trigger: false };
  }
  const confirmations = drop.gte(POSITION_SCALE_REVERSAL_DROP_PERCENT)
    ? options.reversalConfirmations + 1
    : 0;
  return {
    state: 'tracking',
    peakSpreadPercent: peak.toString(),
    reversalConfirmations: confirmations,
    trigger: confirmations >= POSITION_SCALE_REVERSAL_CONFIRMATIONS,
  };
}
