import { Decimal } from 'decimal.js';

export const TRAILING_ENTRY_REVERSAL_DROP_PERCENT = '0.03';
export const TRAILING_ENTRY_REVERSAL_CONFIRMATIONS = 2;
export const TRAILING_ENTRY_MIN_OBSERVATION_MS = 2_000;
export const TRAILING_ENTRY_MAX_OBSERVATION_MS = 120_000;
export const TRAILING_ENTRY_STALE_TIMEOUT_MS = 15_000;
export const MAX_TRAILING_ENTRY_WATCHES = 10;

export interface TrailingEntryObservation {
  readonly startedAt: number;
  readonly peakSpreadPercent: string;
  readonly currentSpreadPercent: string;
  readonly reversalConfirmations: number;
  readonly highEpisodeCount?: number;
  readonly rearmReady?: boolean;
}

export interface TrailingEntryAdvance extends TrailingEntryObservation {
  readonly dropFromPeakPercent: string;
  readonly action: 'continue' | 'recheck' | 'expire';
}

export interface TrailingEntryPolicy {
  readonly minimumObservationMs: number;
  readonly maximumObservationMs: number;
  readonly requiredHighEpisodes: number;
  readonly rearmDropPercent: string;
  readonly reversalDropPercent: string;
  readonly reversalConfirmations: number;
}

const DEFAULT_POLICY: TrailingEntryPolicy = Object.freeze({
  minimumObservationMs: TRAILING_ENTRY_MIN_OBSERVATION_MS,
  maximumObservationMs: TRAILING_ENTRY_MAX_OBSERVATION_MS,
  requiredHighEpisodes: 1,
  rearmDropPercent: TRAILING_ENTRY_REVERSAL_DROP_PERCENT,
  reversalDropPercent: TRAILING_ENTRY_REVERSAL_DROP_PERCENT,
  reversalConfirmations: TRAILING_ENTRY_REVERSAL_CONFIRMATIONS,
});

/**
 * Trailing entry follows the cheap live BBO spread. A full executable order-book
 * assessment is deliberately deferred until a persistent retreat from the peak.
 */
export function advanceTrailingEntry(
  previous: TrailingEntryObservation,
  currentSpreadPercent: string,
  now: number,
  policy: TrailingEntryPolicy = DEFAULT_POLICY,
): TrailingEntryAdvance {
  const current = new Decimal(currentSpreadPercent);
  const previousPeak = new Decimal(previous.peakSpreadPercent);
  const peak = Decimal.max(previousPeak, current);
  const drop = Decimal.max(peak.minus(current), 0);

  const previousEpisodes = previous.highEpisodeCount ?? 1;
  const previousRearmReady = previous.rearmReady ?? false;
  if (now - previous.startedAt >= policy.maximumObservationMs) {
    return {
      ...previous,
      peakSpreadPercent: peak.toString(),
      currentSpreadPercent: current.toString(),
      highEpisodeCount: previousEpisodes,
      rearmReady: previousRearmReady,
      dropFromPeakPercent: drop.toString(),
      action: 'expire',
    };
  }

  const madeNewHigh = current.gt(previousPeak);
  const highEpisodeCount = madeNewHigh && previousRearmReady
    ? previousEpisodes + 1
    : previousEpisodes;
  const rearmReady = madeNewHigh && previousRearmReady
    ? false
    : previousRearmReady || drop.gte(policy.rearmDropPercent);
  const observationMature = now - previous.startedAt >= policy.minimumObservationMs;
  const reversalIsMeaningful = observationMature
    && highEpisodeCount >= policy.requiredHighEpisodes
    && drop.gte(policy.reversalDropPercent);
  const reversalConfirmations = madeNewHigh || !reversalIsMeaningful
    ? 0
    : previous.reversalConfirmations + 1;

  return {
    startedAt: previous.startedAt,
    peakSpreadPercent: peak.toString(),
    currentSpreadPercent: current.toString(),
    reversalConfirmations,
    highEpisodeCount,
    rearmReady,
    dropFromPeakPercent: drop.toString(),
    action: reversalConfirmations >= policy.reversalConfirmations
      ? 'recheck'
      : 'continue',
  };
}
