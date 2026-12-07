export type SignalReasonCode =
  | 'insufficient-balance'
  | 'capital-reserve'
  | 'sanity-limit'
  | 'below-entry-threshold'
  | 'below-min-profit'
  | 'low-volume'
  | 'insufficient-size'
  | 'insufficient-depth'
  | 'excessive-slippage'
  | 'non-positive-edge'
  | 'unsafe-unwind'
  | 'infrastructure'
  | 'stale'
  | 'blacklisted'
  | 'watch-expired'
  | 'slot-unavailable'
  | 'duplicate-position'
  | 'execution-failed'
  | 'unknown';

export function signalReasonCode(reason: string | undefined): SignalReasonCode | undefined {
  if (!reason) return undefined;
  if (/\[unwind\]/i.test(reason)) return 'unsafe-unwind';
  if (/\[cash\]/i.test(reason)) return 'insufficient-balance';
  if (/\[reserve\]/i.test(reason)) return 'capital-reserve';
  if (/sanity-limit|подозрительн/i.test(reason)) return 'sanity-limit';
  if (/Исполнимая дельта ниже порога/i.test(reason)) return 'below-entry-threshold';
  if (/Ожидаемая чистая прибыль .* ниже цели/i.test(reason)) return 'below-min-profit';
  if (/24-часовой объём .* ниже лимита/i.test(reason)) return 'low-volume';
  if (/размер .* ниже минимального входа|ниже min amount|ниже min cost|размер ноги ниже/i.test(reason)) {
    return 'insufficient-size';
  }
  if (/Нет .*глубин|Не удалось подобрать общий исполнимый размер|Глубины недостаточно/i.test(reason)) {
    return 'insufficient-depth';
  }
  if (/Проскальзывание выше лимита/i.test(reason)) return 'excessive-slippage';
  if (/результат после расходов неположительный/i.test(reason)) return 'non-positive-edge';
  // Preserve the actual freshness verdict even when wrapped in an assessment/REST error.
  // A timeout remains infrastructure; this does not turn unavailable data into a trade reject.
  if (/Устаревший REST-стакан|Устаревшие данные/i.test(reason)) return 'stale';
  if (/Проверка пропущена|Ошибка проверки кандидата|превысила .* секунд|публичный .*стакан .*недоступен/i.test(reason)) {
    return 'infrastructure';
  }
  if (/BBO не обновлялся|устарел до начала проверки|Устаревшие данные|assessment истёк/i.test(reason)) return 'stale';
  if (/blacklist/i.test(reason)) return 'blacklisted';
  if (/Наблюдение истекло|watch.*expired/i.test(reason)) return 'watch-expired';
  if (/новые входы остановлены|слот .*занят|лимит активных позиций/i.test(reason)) return 'slot-unavailable';
  if (/для монеты уже .*позици/i.test(reason)) return 'duplicate-position';
  if (/Открытие .*ошибк|исполнение .*ошибк/i.test(reason)) return 'execution-failed';
  return 'unknown';
}

export const SIGNAL_REASON_LABELS: Readonly<Record<SignalReasonCode, string>> = Object.freeze({
  'insufficient-balance': 'Недостаточно свободного баланса',
  'capital-reserve': 'Капитал зарезервирован / достигнут лимит',
  'sanity-limit': 'Дельта выше sanity-limit',
  'below-entry-threshold': 'Дельта ниже порога',
  'below-min-profit': 'Прибыль ниже цели',
  'low-volume': 'Недостаточный 24ч объём',
  'insufficient-size': 'Размер ниже минимума',
  'insufficient-depth': 'Недостаточная глубина',
  'excessive-slippage': 'Проскальзывание выше лимита',
  'non-positive-edge': 'Net edge неположительный',
  'unsafe-unwind': 'Небезопасный обратный выход',
  infrastructure: 'Ошибка инфраструктуры',
  stale: 'Устаревшие данные',
  blacklisted: 'Монета или маршрут в blacklist',
  'watch-expired': 'Наблюдение истекло',
  'slot-unavailable': 'Вход временно недоступен',
  'duplicate-position': 'Позиция по монете уже открыта',
  'execution-failed': 'Ошибка исполнения',
  unknown: 'Прочая причина',
});
