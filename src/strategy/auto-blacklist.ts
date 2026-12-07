export const AUTO_BLACKLIST_WINDOW_MS = 10 * 60_000;
export const AUTO_BLACKLIST_APPROVAL_PROTECTION_MS = 24 * 60 * 60_000;
export const AUTO_BLACKLIST_MIN_ASSESSMENTS = 12;
export const AUTO_BLACKLIST_MIN_DOMINANT_STRUCTURAL_REJECTIONS = 10;
export const AUTO_BLACKLIST_DEFAULT_DURATION_MINUTES = 60;
export const AUTO_BLACKLIST_MIN_DURATION_MINUTES = 1;
export const AUTO_BLACKLIST_MAX_DURATION_MINUTES = 7 * 24 * 60;

export type StructuralRejectionClass =
  | 'insufficient-size'
  | 'sanity-limit'
  | 'low-volume'
  | 'insufficient-depth';

export interface AutoBlacklistAssessment {
  readonly detectedAt: number;
  readonly status: string;
  readonly reason?: string;
}

export interface AutoBlacklistDecision {
  readonly shouldBlock: boolean;
  readonly assessedCount: number;
  readonly rejectedCount: number;
  readonly structuralRejectedCount: number;
  readonly dominantStructuralClass?: StructuralRejectionClass;
  readonly dominantStructuralCount: number;
  readonly candidateCount: number;
  readonly candidateRatePerMinute: string;
  readonly rejectRatioPercent: string;
  readonly dominantStructuralRatioPercent: string;
  readonly protectedByRecentApproval: boolean;
}

export function structuralRejectionClass(reason: string | undefined): StructuralRejectionClass | undefined {
  // Current unwind depth/budget is transient and route-specific; never turn it
  // into a structural coin-wide ban through the appended minimum-size detail.
  if (/\[(?:cash|reserve|unwind)\]/i.test(reason ?? '')) return undefined;
  if (!reason) return undefined;
  if (/Исполнимый размер .* ниже минимального входа/i.test(reason)) return 'insufficient-size';
  if (/sanity-limit/i.test(reason)) return 'sanity-limit';
  if (/24-часовой объём .* ниже лимита/i.test(reason)) return 'low-volume';
  if (/Нет общей исполнимой глубины|Не удалось подобрать общий исполнимый размер|Глубины недостаточно/i.test(reason)) {
    return 'insufficient-depth';
  }
  return undefined;
}

export function isInfrastructureRejection(reason: string | undefined): boolean {
  if (!reason) return false;
  return /Проверка пропущена|Ошибка проверки кандидата|Проверка кандидата превысила|публичный REST-стакан временно недоступен/i
    .test(reason);
}

export function structuralRejectionLabel(value: StructuralRejectionClass): string {
  const labels: Record<StructuralRejectionClass, string> = {
    'insufficient-size': 'размер ниже минимального входа',
    'sanity-limit': 'дельта выше sanity-limit',
    'low-volume': 'недостаточный 24ч объём',
    'insufficient-depth': 'недостаточная глубина',
  };
  return labels[value];
}

export function evaluateAutoBlacklist(
  assessments: readonly AutoBlacklistAssessment[],
  protectedByRecentApproval: boolean,
  settings: AutoBlacklistSettings = DEFAULT_AUTO_BLACKLIST_SETTINGS,
  candidateCount = assessments.length,
): AutoBlacklistDecision {
  const relevant = assessments.filter(
    (item) => item.status !== 'rejected' || !isInfrastructureRejection(item.reason),
  );
  const rejected = relevant.filter((item) => item.status === 'rejected');
  const structuralCounts = new Map<StructuralRejectionClass, number>();
  for (const item of rejected) {
    const rejectionClass = structuralRejectionClass(item.reason);
    if (!rejectionClass || !settings.structuralClasses.includes(rejectionClass)) continue;
    structuralCounts.set(rejectionClass, (structuralCounts.get(rejectionClass) ?? 0) + 1);
  }
  const dominant = [...structuralCounts.entries()]
    .sort((left, right) => right[1] - left[1])[0];
  const structuralRejectedCount = [...structuralCounts.values()]
    .reduce((sum, count) => sum + count, 0);
  const assessedCount = relevant.length;
  const rejectedCount = rejected.length;
  const dominantStructuralClass = dominant?.[0];
  const dominantStructuralCount = dominant?.[1] ?? 0;
  const candidateRate = candidateCount / settings.windowMinutes;
  const rejectRatio = assessedCount === 0 ? 0 : rejectedCount / assessedCount * 100;
  const dominantRatio = rejectedCount === 0 ? 0 : dominantStructuralCount / rejectedCount * 100;
  const shouldBlock = settings.enabled
    && !protectedByRecentApproval
    && candidateCount >= settings.minimumCandidates
    && candidateRate >= Number(settings.minimumCandidateRatePerMinute)
    && assessedCount >= settings.minimumAssessments
    && rejectRatio >= Number(settings.minimumRejectRatioPercent)
    && dominantStructuralCount >= settings.minimumDominantStructuralCount
    && dominantRatio >= Number(settings.minimumDominantStructuralRatioPercent);

  return {
    shouldBlock,
    assessedCount,
    rejectedCount,
    structuralRejectedCount,
    ...(dominantStructuralClass ? { dominantStructuralClass } : {}),
    dominantStructuralCount,
    candidateCount,
    candidateRatePerMinute: String(candidateRate),
    rejectRatioPercent: String(rejectRatio),
    dominantStructuralRatioPercent: String(dominantRatio),
    protectedByRecentApproval,
  };
}
import {
  DEFAULT_AUTO_BLACKLIST_SETTINGS,
  type AutoBlacklistSettings,
} from '../domain/strategy-settings.js';
