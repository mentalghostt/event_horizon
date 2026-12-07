import { Decimal } from 'decimal.js';

import type { CandidateFilterStrength } from '../types.js';

export const CANDIDATE_FILTER_STRENGTHS = ['strict', 'balanced', 'flexible', 'manual'] as const;

export interface ManualAssessmentSettings {
  readonly safetyBufferPercent: string;
  readonly maxSlippagePercent: string;
  readonly min24hQuoteVolumeUsdt: string;
}

export function parseManualAssessmentSettings(value: unknown): ManualAssessmentSettings {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Нужны параметры ручного assessment.');
  const input = value as Record<string, unknown>;
  const parse = (key: string, label: string, max: string): string => {
    const raw = input[key];
    if (typeof raw !== 'string' || !/^\d+(?:\.\d{1,4})?$/.test(raw.trim())) {
      throw new Error(`${label}: введите число, не более четырёх знаков после точки.`);
    }
    const result = new Decimal(raw.trim());
    if (!result.isFinite() || result.lt(0) || result.gt(max)) throw new Error(`${label}: допустимо от 0 до ${max}.`);
    return result.toString();
  };
  return {
    safetyBufferPercent: parse('safetyBufferPercent', 'Safety buffer, %', '5'),
    maxSlippagePercent: parse('maxSlippagePercent', 'Max slippage / нога, %', '5'),
    min24hQuoteVolumeUsdt: parse('min24hQuoteVolumeUsdt', 'Min 24h volume / нога, USDT', '1000000000000'),
  };
}

export interface CandidateFilterProfile {
  readonly strength: CandidateFilterStrength;
  readonly safetyBufferPercent: string;
  readonly maxSlippagePercent: string;
  readonly min24hQuoteVolumeUsdt: string;
}

export function candidateFilterProfile(options: {
  readonly strength: CandidateFilterStrength;
  readonly baseSafetyBufferPercent: string;
  readonly baseMaxSlippagePercent: string;
  readonly baseMin24hQuoteVolumeUsdt: string;
  readonly manual?: ManualAssessmentSettings;
}): CandidateFilterProfile {
  if (options.strength === 'manual') {
    return { strength: 'manual', ...parseManualAssessmentSettings(options.manual ?? {
      safetyBufferPercent: options.baseSafetyBufferPercent,
      maxSlippagePercent: options.baseMaxSlippagePercent,
      min24hQuoteVolumeUsdt: options.baseMin24hQuoteVolumeUsdt,
    }) };
  }
  const safety = new Decimal(options.baseSafetyBufferPercent);
  const slippage = new Decimal(options.baseMaxSlippagePercent);
  const volume = new Decimal(options.baseMin24hQuoteVolumeUsdt);
  if (options.strength === 'strict') {
    return {
      strength: options.strength,
      safetyBufferPercent: safety.mul(2).toString(),
      maxSlippagePercent: slippage.mul(2).div(3).toString(),
      min24hQuoteVolumeUsdt: volume.mul(5).toString(),
    };
  }
  if (options.strength === 'flexible') {
    return {
      strength: options.strength,
      safetyBufferPercent: safety.mul('0.4').toString(),
      maxSlippagePercent: Decimal.min('0.3', slippage.mul(5).div(3)).toString(),
      min24hQuoteVolumeUsdt: volume.mul('0.25').toString(),
    };
  }
  return {
    strength: options.strength,
    safetyBufferPercent: safety.toString(),
    maxSlippagePercent: slippage.toString(),
    min24hQuoteVolumeUsdt: volume.toString(),
  };
}
