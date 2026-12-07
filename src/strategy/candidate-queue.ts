import { Decimal } from 'decimal.js';

import type { ArbitrageCandidate } from '../domain/arbitrage.js';

export const CANDIDATE_COIN_ROTATION_MS = 10_000;

/**
 * Низкая сырая дельта приоритетнее внутри доступной группы. Монеты, которые
 * только что проверялись, временно уходят во вторую группу, чтобы постоянный
 * поток одной монеты не блокировал остальные кандидаты.
 */
export function orderCandidatesForAssessment(
  candidates: readonly ArbitrageCandidate[],
  lastAssessmentAtByCoin: ReadonlyMap<string, number>,
  now: number,
  rotationMs = CANDIDATE_COIN_ROTATION_MS,
): ArbitrageCandidate[] {
  return [...candidates].sort((left, right) => {
    const leftLastAssessment = lastAssessmentAtByCoin.get(left.coinSymbol.toUpperCase());
    const rightLastAssessment = lastAssessmentAtByCoin.get(right.coinSymbol.toUpperCase());
    const leftIsRotating = leftLastAssessment !== undefined && now - leftLastAssessment < rotationMs;
    const rightIsRotating = rightLastAssessment !== undefined && now - rightLastAssessment < rotationMs;
    if (leftIsRotating !== rightIsRotating) return leftIsRotating ? 1 : -1;

    const spreadOrder = new Decimal(left.rawSpreadPercent).cmp(right.rawSpreadPercent);
    if (spreadOrder !== 0) return spreadOrder;
    const detectedOrder = left.detectedAt - right.detectedAt;
    if (detectedOrder !== 0) return detectedOrder;
    return `${left.coinSymbol}:${left.spotExchangeKey}:${left.futuresExchangeKey}`
      .localeCompare(`${right.coinSymbol}:${right.spotExchangeKey}:${right.futuresExchangeKey}`);
  });
}
