import { Decimal } from 'decimal.js';

import { parseRescuePnlToleranceUsdt } from './position-exit.js';

export interface AutoSaveSettings {
  readonly enabled: boolean;
  readonly afterMinutes: number;
  readonly defaultToleranceUsdt: string;
}

export interface EntryStrategySettings {
  readonly mode: 'full' | 'staged';
  readonly initialFractionDenominator: 1 | 2 | 4 | 8;
  readonly maxTranches: number;
  readonly minimumObservationMs: number;
  readonly maximumWatchMs: number;
  readonly requiredHighEpisodes: number;
  readonly rearmDropPercent: string;
  readonly reversalDropPercent: string;
  readonly reversalConfirmations: number;
  readonly minimumImprovementPercent: string;
  readonly reserveRemainingInLive: boolean;
}

export const STRUCTURAL_REJECTION_CLASSES = [
  'insufficient-size',
  'sanity-limit',
  'low-volume',
  'insufficient-depth',
] as const;

export type ConfigurableStructuralRejectionClass = typeof STRUCTURAL_REJECTION_CLASSES[number];

export interface AutoBlacklistSettings {
  readonly enabled: boolean;
  readonly dryRun: boolean;
  readonly windowMinutes: number;
  readonly minimumCandidates: number;
  readonly minimumAssessments: number;
  readonly minimumCandidateRatePerMinute: string;
  readonly minimumRejectRatioPercent: string;
  readonly minimumDominantStructuralCount: number;
  readonly minimumDominantStructuralRatioPercent: string;
  readonly structuralClasses: readonly ConfigurableStructuralRejectionClass[];
  readonly protectionMinutes: number;
  readonly durationMinutes: number;
  readonly routeFirst: boolean;
  readonly minimumRoutesForCoinBlock: number;
}

export const DEFAULT_ENTRY_STRATEGY_SETTINGS: EntryStrategySettings = Object.freeze({
  mode: 'staged',
  initialFractionDenominator: 8,
  maxTranches: 4,
  minimumObservationMs: 30_000,
  maximumWatchMs: 300_000,
  requiredHighEpisodes: 1,
  rearmDropPercent: '0.05',
  reversalDropPercent: '0.05',
  reversalConfirmations: 3,
  minimumImprovementPercent: '0.05',
  reserveRemainingInLive: true,
});

export const DEFAULT_AUTO_BLACKLIST_SETTINGS: AutoBlacklistSettings = Object.freeze({
  enabled: true,
  dryRun: true,
  windowMinutes: 10,
  minimumCandidates: 12,
  minimumAssessments: 12,
  minimumCandidateRatePerMinute: '1',
  minimumRejectRatioPercent: '95',
  minimumDominantStructuralCount: 10,
  minimumDominantStructuralRatioPercent: '80',
  structuralClasses: STRUCTURAL_REJECTION_CLASSES,
  protectionMinutes: 24 * 60,
  durationMinutes: 60,
  routeFirst: true,
  minimumRoutesForCoinBlock: 2,
});

function integer(value: unknown, name: string, minimum: number, maximum: number): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < minimum || parsed > maximum) {
    throw new Error(`${name} должен быть целым числом от ${minimum} до ${maximum}.`);
  }
  return parsed;
}

function decimal(
  value: unknown,
  name: string,
  minimum: string,
  maximum: string,
  allowMinimum = true,
): string {
  const normalized = String(value).trim();
  if (!/^-?\d+(?:\.\d{1,4})?$/.test(normalized)) {
    throw new Error(`${name} должен быть числом с точностью не более 4 знаков.`);
  }
  const parsed = new Decimal(normalized);
  const lowerValid = allowMinimum ? parsed.gte(minimum) : parsed.gt(minimum);
  if (!lowerValid || parsed.gt(maximum)) {
    throw new Error(`${name} должен быть ${allowMinimum ? 'от' : 'больше'} ${minimum} до ${maximum}.`);
  }
  return parsed.toString();
}

function boolean(value: unknown, name: string): boolean {
  if (typeof value !== 'boolean') throw new Error(`${name} должен быть boolean.`);
  return value;
}

function object(value: unknown, name: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${name} должен быть объектом.`);
  }
  return value as Record<string, unknown>;
}

export function parseAutoSaveSettings(value: unknown): AutoSaveSettings {
  const input = object(value, 'Настройки автосейва');
  return {
    enabled: boolean(input.enabled, 'Автосейв'),
    afterMinutes: integer(input.afterMinutes, 'Таймер автосейва', 1, 1440),
    defaultToleranceUsdt: parseRescuePnlToleranceUsdt(String(input.defaultToleranceUsdt)),
  };
}

export function parseEntryStrategySettings(value: unknown): EntryStrategySettings {
  const input = object(value, 'Настройки входа');
  if (input.mode !== 'full' && input.mode !== 'staged') {
    throw new Error('Режим входа должен быть full или staged.');
  }
  const denominator = integer(input.initialFractionDenominator, 'Начальная доля', 1, 8);
  if (![1, 2, 4, 8].includes(denominator)) throw new Error('Начальная доля должна быть 1, 1/2, 1/4 или 1/8.');
  const minimumObservationMs = integer(input.minimumObservationMs, 'Минимальное наблюдение', 5_000, 600_000);
  const maximumWatchMs = integer(input.maximumWatchMs, 'Максимальное наблюдение', 10_000, 3_600_000);
  if (maximumWatchMs <= minimumObservationMs) {
    throw new Error('Максимальное наблюдение должно быть длиннее минимального.');
  }
  return {
    mode: input.mode,
    initialFractionDenominator: denominator as 1 | 2 | 4 | 8,
    maxTranches: integer(input.maxTranches, 'Максимум траншей', 1, 8),
    minimumObservationMs,
    maximumWatchMs,
    requiredHighEpisodes: integer(input.requiredHighEpisodes, 'Число high-episodes', 1, 10),
    rearmDropPercent: decimal(input.rearmDropPercent, 'Rearm drop', '0.001', '5', false),
    reversalDropPercent: decimal(input.reversalDropPercent, 'Откат для входа', '0.001', '5', false),
    reversalConfirmations: integer(input.reversalConfirmations, 'Подтверждения отката', 1, 10),
    minimumImprovementPercent: decimal(input.minimumImprovementPercent, 'Минимальное улучшение', '0', '5'),
    reserveRemainingInLive: boolean(input.reserveRemainingInLive, 'Резервирование Live'),
  };
}

export function parseAutoBlacklistSettings(value: unknown): AutoBlacklistSettings {
  const input = object(value, 'Настройки auto-blacklist');
  if (!Array.isArray(input.structuralClasses)) throw new Error('Нужно выбрать structural-классы reject.');
  const structuralClasses = [...new Set(input.structuralClasses.map(String))];
  if (
    structuralClasses.length === 0
    || structuralClasses.some((item) => !(STRUCTURAL_REJECTION_CLASSES as readonly string[]).includes(item))
  ) {
    throw new Error('Список structural-классов содержит неизвестные значения.');
  }
  const windowMinutes = integer(input.windowMinutes, 'Окно auto-blacklist', 1, 1440);
  const minimumCandidates = integer(input.minimumCandidates, 'Минимум кандидатов', 1, 100_000);
  const minimumAssessments = integer(input.minimumAssessments, 'Минимум assessment', 1, 100_000);
  if (minimumAssessments > minimumCandidates) {
    throw new Error('Минимум assessment не может быть выше минимума кандидатов.');
  }
  return {
    enabled: boolean(input.enabled, 'Auto-blacklist'),
    dryRun: boolean(input.dryRun, 'Dry-run'),
    windowMinutes,
    minimumCandidates,
    minimumAssessments,
    minimumCandidateRatePerMinute: decimal(input.minimumCandidateRatePerMinute, 'Частота кандидатов', '0', '100000', false),
    minimumRejectRatioPercent: decimal(input.minimumRejectRatioPercent, 'Reject ratio', '0', '100', false),
    minimumDominantStructuralCount: integer(input.minimumDominantStructuralCount, 'Dominant reject count', 1, 100_000),
    minimumDominantStructuralRatioPercent: decimal(input.minimumDominantStructuralRatioPercent, 'Dominant reject ratio', '0', '100', false),
    structuralClasses: structuralClasses as ConfigurableStructuralRejectionClass[],
    protectionMinutes: integer(input.protectionMinutes, 'Защита approve/opened', 1, 30 * 24 * 60),
    durationMinutes: integer(input.durationMinutes, 'Длительность блока', 1, 7 * 24 * 60),
    routeFirst: boolean(input.routeFirst, 'Route-first'),
    minimumRoutesForCoinBlock: integer(input.minimumRoutesForCoinBlock, 'Маршруты для coin-block', 2, 100),
  };
}

export function stagedFractions(settings: EntryStrategySettings): readonly string[] {
  if (settings.mode === 'full' || settings.initialFractionDenominator === 1) return ['1'];
  const initial = new Decimal(1).div(settings.initialFractionDenominator);
  const fractions: Decimal[] = [initial];
  let remaining = new Decimal(1).minus(initial);
  while (fractions.length < settings.maxTranches && remaining.gt(0)) {
    const next = fractions.length === settings.maxTranches - 1
      ? remaining
      : Decimal.min(initial.mul(new Decimal(2).pow(Math.max(0, fractions.length - 1))), remaining);
    fractions.push(next);
    remaining = remaining.minus(next);
  }
  return fractions.map((item) => item.toString());
}

export function viableStagedFractions(options: {
  readonly settings: EntryStrategySettings;
  readonly maximumLegNotionalUsdt: string;
  readonly minimumLegNotionalUsdt: string;
}): readonly string[] {
  const maximum = new Decimal(options.maximumLegNotionalUsdt);
  const minimum = new Decimal(options.minimumLegNotionalUsdt);
  const fractions = stagedFractions(options.settings).map((fraction) => new Decimal(fraction));
  while (fractions.length > 1) {
    const tooSmall = fractions.findIndex((fraction) => maximum.mul(fraction).lt(minimum));
    if (tooSmall < 0) break;
    if (tooSmall < fractions.length - 1) {
      const current = fractions[tooSmall] as Decimal;
      const next = fractions[tooSmall + 1] as Decimal;
      fractions.splice(tooSmall, 2, current.plus(next));
    } else {
      const previous = fractions[tooSmall - 1] as Decimal;
      const current = fractions[tooSmall] as Decimal;
      fractions.splice(tooSmall - 1, 2, previous.plus(current));
    }
  }
  return fractions.length > 0 ? fractions.map((fraction) => fraction.toString()) : ['1'];
}
