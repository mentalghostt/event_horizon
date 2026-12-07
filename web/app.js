const elements = {
  connection: document.querySelector('#connection'),
  connectionLabel: document.querySelector('#connection-label'),
  live: document.querySelector('#metric-live'),
  stale: document.querySelector('#metric-stale'),
  unavailable: document.querySelector('#metric-unavailable'),
  errors: document.querySelector('#metric-errors'),
  source: document.querySelector('#source-badge'),
  title: document.querySelector('#view-title'),
  subtitle: document.querySelector('#matrix-subtitle'),
  caption: document.querySelector('#market-caption'),
  warning: document.querySelector('#warning'),
  head: document.querySelector('#market-head'),
  body: document.querySelector('#market-body'),
  search: document.querySelector('#coin-search'),
  filter: document.querySelector('#market-filter'),
  lastUpdate: document.querySelector('#last-update'),
  viewTabs: [...document.querySelectorAll('[data-view]')],
  toolbar: document.querySelector('.matrix-toolbar'),
  toolbarControls: document.querySelector('.toolbar-controls'),
  marketExchangeManager: document.querySelector('#market-exchange-manager'),
  marketExchangeTitle: document.querySelector('#market-exchange-title'),
  marketExchangeCount: document.querySelector('#market-exchange-count'),
  marketExchanges: document.querySelector('#market-exchanges'),
  marketExchangeSelect: document.querySelector('#market-exchange-select'),
  marketAddExchange: document.querySelector('#market-add-exchange'),
  marketExchangeStatus: document.querySelector('#market-exchange-status'),
  tableScroll: document.querySelector('#table-scroll'),
  matrixFooter: document.querySelector('#matrix-footer'),
  botPanel: document.querySelector('#bot-panel'),
  statisticsPanel: document.querySelector('#statistics-panel'),
  botSafety: document.querySelector('#bot-safety'),
  botMode: document.querySelector('#bot-mode'),
  botEntries: document.querySelector('#bot-entries'),
  botSlot: document.querySelector('#bot-slot'),
  botPnl: document.querySelector('#bot-pnl'),
  botPnlLabel: document.querySelector('#bot-pnl-label'),
  botDailyRiskReset: document.querySelector('#bot-daily-risk-reset'),
  botModeSelect: document.querySelector('#bot-mode-select'),
  paperLegNotional: document.querySelector('#paper-leg-notional'),
  paperLegNotionalSave: document.querySelector('#paper-leg-notional-save'),
  minEntryNotionalLabel: document.querySelector('#min-entry-notional-label'),
  minEntryNotional: document.querySelector('#min-entry-notional'),
  minEntryNotionalSave: document.querySelector('#min-entry-notional-save'),
  maxConcurrentPositions: document.querySelector('#max-concurrent-positions'),
  maxConcurrentPositionsSave: document.querySelector('#max-concurrent-positions-save'),
  sizingControlNote: document.querySelector('#sizing-control-note'),
  balanceSource: document.querySelector('#balance-source'),
  paperStartingBalance: document.querySelector('#paper-starting-balance'),
  paperStartingBalanceSave: document.querySelector('#paper-starting-balance-save'),
  exchangeBalances: document.querySelector('#exchange-balances'),
  balanceNote: document.querySelector('#balance-note'),
  candidateFilterBadge: document.querySelector('#candidate-filter-badge'),
  candidateFilterStrength: document.querySelector('#candidate-filter-strength'),
  candidateEntryThreshold: document.querySelector('#candidate-entry-threshold'),
  candidateMaxSpread: document.querySelector('#candidate-max-spread'),
  candidateMinProfit: document.querySelector('#candidate-min-profit'),
  candidateFilterSave: document.querySelector('#candidate-filter-save'),
  candidateFilterDescription: document.querySelector('#candidate-filter-description'),
  candidateFilterSafety: document.querySelector('#candidate-filter-safety'),
  candidateFilterSlippage: document.querySelector('#candidate-filter-slippage'),
  candidateFilterVolume: document.querySelector('#candidate-filter-volume'),
  candidateFilterLockedChecks: document.querySelector('#candidate-filter-locked-checks'),
  entryStrategyMode: document.querySelector('#entry-strategy-mode'),
  entryInitialFraction: document.querySelector('#entry-initial-fraction'),
  entryMaxTranches: document.querySelector('#entry-max-tranches'),
  entryMinObservation: document.querySelector('#entry-min-observation'),
  entryMaxObservation: document.querySelector('#entry-max-observation'),
  entryHighEpisodes: document.querySelector('#entry-high-episodes'),
  entryRearmDrop: document.querySelector('#entry-rearm-drop'),
  entryReversalDrop: document.querySelector('#entry-reversal-drop'),
  entryReversalConfirmations: document.querySelector('#entry-reversal-confirmations'),
  entryMinImprovement: document.querySelector('#entry-min-improvement'),
  entryReserveLive: document.querySelector('#entry-reserve-live'),
  entryStrategySave: document.querySelector('#entry-strategy-save'),
  entryStrategyStatus: document.querySelector('#entry-strategy-status'),
  autoSaveEnabled: document.querySelector('#auto-save-enabled'),
  autoSaveAfter: document.querySelector('#auto-save-after'),
  autoSaveTolerance: document.querySelector('#auto-save-tolerance'),
  autoSaveApplyOpen: document.querySelector('#auto-save-apply-open'),
  autoSaveSettingsSave: document.querySelector('#auto-save-settings-save'),
  autoSaveSettingsStatus: document.querySelector('#auto-save-settings-status'),
  botToggleEntries: document.querySelector('#bot-toggle-entries'),
  botSafeExit: document.querySelector('#bot-safe-exit'),
  botPosition: document.querySelector('#bot-position'),
  botPositionCount: document.querySelector('#bot-position-count'),
  botExchanges: document.querySelector('#bot-exchanges'),
  botExchangeLimit: document.querySelector('#bot-exchange-limit'),
  botExchangeSelect: document.querySelector('#bot-exchange-select'),
  botAddExchange: document.querySelector('#bot-add-exchange'),
  botExchangeStatus: document.querySelector('#bot-exchange-status'),
  botVenueCounts: document.querySelector('#bot-venue-counts'),
  botBlacklist: document.querySelector('#bot-blacklist'),
  botBlacklistCount: document.querySelector('#bot-blacklist-count'),
  botBlacklistInput: document.querySelector('#bot-blacklist-input'),
  botBlacklistOptions: document.querySelector('#bot-blacklist-options'),
  botAddBlacklist: document.querySelector('#bot-add-blacklist'),
  botBlacklistStatus: document.querySelector('#bot-blacklist-status'),
  autoBlacklistHours: document.querySelector('#auto-blacklist-hours'),
  autoBlacklistMinutes: document.querySelector('#auto-blacklist-minutes'),
  autoBlacklistSave: document.querySelector('#auto-blacklist-save'),
  autoBlacklistStatus: document.querySelector('#auto-blacklist-status'),
  autoBlacklistEnabled: document.querySelector('#auto-blacklist-enabled'),
  autoBlacklistDryRun: document.querySelector('#auto-blacklist-dry-run'),
  autoBlacklistWindow: document.querySelector('#auto-blacklist-window'),
  autoBlacklistCandidates: document.querySelector('#auto-blacklist-candidates'),
  autoBlacklistAssessments: document.querySelector('#auto-blacklist-assessments'),
  autoBlacklistRate: document.querySelector('#auto-blacklist-rate'),
  autoBlacklistRejectRatio: document.querySelector('#auto-blacklist-reject-ratio'),
  autoBlacklistDominantCount: document.querySelector('#auto-blacklist-dominant-count'),
  autoBlacklistDominantRatio: document.querySelector('#auto-blacklist-dominant-ratio'),
  autoBlacklistProtection: document.querySelector('#auto-blacklist-protection'),
  autoBlacklistMinRoutes: document.querySelector('#auto-blacklist-min-routes'),
  autoBlacklistRouteFirst: document.querySelector('#auto-blacklist-route-first'),
  autoBlacklistClasses: [...document.querySelectorAll('[data-auto-blacklist-class]')],
  botSignals: document.querySelector('#bot-signals'),
  safetyNote: document.querySelector('#safety-note'),
  tradeStatsMode: document.querySelector('#trade-stats-mode'),
  tradeStatsPeriod: document.querySelector('#trade-stats-period'),
  tradeStatsSource: document.querySelector('#trade-stats-source'),
  tradeStatPnl: document.querySelector('#trade-stat-pnl'),
  tradeStatCount: document.querySelector('#trade-stat-count'),
  tradeStatWinRate: document.querySelector('#trade-stat-win-rate'),
  tradeStatAverage: document.querySelector('#trade-stat-average'),
  tradeStatProfitFactor: document.querySelector('#trade-stat-profit-factor'),
  tradeStatDrawdown: document.querySelector('#trade-stat-drawdown'),
  tradeStatHolding: document.querySelector('#trade-stat-holding'),
  tradeStatBestWorst: document.querySelector('#trade-stat-best-worst'),
  tradeOutcomes: document.querySelector('#trade-outcomes'),
  tradeHistoryBody: document.querySelector('#trade-history-body'),
  equityChart: document.querySelector('#equity-chart'),
  equityChartSource: document.querySelector('#equity-chart-source'),
  equityChartNote: document.querySelector('#equity-chart-note'),
  routeProfitabilityBody: document.querySelector('#route-profitability-body'),
  venueProfitabilityBody: document.querySelector('#venue-profitability-body'),
  settingsPanel: document.querySelector('#settings-panel'),
  themeSelect: document.querySelector('#theme-select'),
  themeStatus: document.querySelector('#theme-status'),
  themePreviewLabel: document.querySelector('#theme-preview-label'),
  settingsRestartBadge: document.querySelector('#settings-restart-badge'),
  credentialExchange: document.querySelector('#credential-exchange'),
  credentialApiKey: document.querySelector('#credential-api-key'),
  credentialSecret: document.querySelector('#credential-secret'),
  credentialPassword: document.querySelector('#credential-password'),
  credentialSave: document.querySelector('#credential-save'),
  credentialList: document.querySelector('#credential-list'),
  credentialStatus: document.querySelector('#credential-status'),
};

let latestSnapshot;
let activeView = 'prices';
let controlToken;
let selectedStatsMode = 'paper';
let selectedStatsPeriod = 'today';
let exchangeControlBusy = false;
let marketExchangeControlBusy = false;
const marketExchangeSelectionByView = new Map();
let blacklistControlBusy = false;
let autoBlacklistControlBusy = false;
let notionalControlBusy = false;
let minNotionalControlBusy = false;
let maxConcurrentPositionsControlBusy = false;
let paperBalanceControlBusy = false;
let candidateFilterControlBusy = false;
let selectedCandidateFilterStrength;
let candidateFilterDirty = false;
let candidateManualDirty = false;
let entryStrategyControlBusy = false;
let entryStrategyDirty = false;
let autoSaveControlBusy = false;
let autoSaveDirty = false;
let capitalRiskDirty = false;
let capitalRiskBusy = false;
const capitalRiskFields = {
  maxPositionLegUsdt: document.querySelector('#risk-position-cap'),
  maxWalletUtilizationPercent: document.querySelector('#risk-wallet-use'),
  maxPlannedLossPercent: document.querySelector('#risk-entry-loss'),
  minAddIntervalMinutes: document.querySelector('#risk-add-interval'),
};
const capitalRiskSave = document.querySelector('#risk-settings-save');
let autoBlacklistSettingsDirty = false;
let credentialControlBusy = false;
const autoApplyTimers = new Map();
const autoApplyStatusByButton = new WeakMap();
const positionExitTargetDrafts = new Map();
const positionExitTargetBusy = new Set();
const positionRescueToleranceDrafts = new Map();
const positionRescueBusy = new Set();
const positionScaleNotionalDrafts = new Map();
const positionScaleBusy = new Set();
const THEME_STORAGE_KEY = 'event-horizon.color-theme';
const systemThemeQuery = window.matchMedia('(prefers-color-scheme: light)');
const THEMES = Object.freeze([
  Object.freeze({ id: 'system', label: 'Системная' }),
  Object.freeze({ id: 'standard', label: 'Dark Aero (темная)', previewLabel: 'MATTE AERO GLASS' }),
  Object.freeze({ id: 'sberbank-money', label: 'Сбербанк мод много денег (светлая)', previewLabel: 'SKY / WATER / AERO' }),
]);

function autoApplyStatus(button) {
  const cached = autoApplyStatusByButton.get(button);
  if (cached) return cached;
  const bar = button.closest('.settings-action-bar');
  const existing = bar?.querySelector('.auto-apply-status');
  const status = existing ?? document.createElement('span');
  if (!existing) {
    status.className = 'auto-apply-status';
    status.dataset.state = 'saved';
    status.textContent = 'Изменения применяются автоматически';
    bar?.append(status);
  }
  autoApplyStatusByButton.set(button, status);
  return status;
}

function setAutoApplyState(button, state, message) {
  const status = autoApplyStatus(button);
  status.dataset.state = state;
  status.textContent = message;
}

function registerAutoApplyButton(button) {
  button.hidden = true;
  button.setAttribute('aria-hidden', 'true');
  autoApplyStatus(button);
}

function scheduleAutoApply(key, button, options = {}) {
  const previous = autoApplyTimers.get(key);
  if (previous) window.clearTimeout(previous);
  setAutoApplyState(button, 'pending', 'Ожидаю завершения ввода…');
  const timer = window.setTimeout(() => {
    autoApplyTimers.delete(key);
    const validationMessage = options.validate?.();
    if (validationMessage) {
      setAutoApplyState(button, 'invalid', validationMessage);
      return;
    }
    if (button.disabled) {
      setAutoApplyState(button, 'invalid', 'Проверьте значения — изменения не применены');
      return;
    }
    setAutoApplyState(button, 'saving', 'Применяю…');
    button.click();
  }, options.delay ?? 700);
  autoApplyTimers.set(key, timer);
}

function scheduleAutoApplyAction(key, button, action, delay = 700) {
  const previous = autoApplyTimers.get(key);
  if (previous) window.clearTimeout(previous);
  setAutoApplyState(button, 'pending', 'Ожидаю завершения ввода…');
  const timer = window.setTimeout(() => {
    autoApplyTimers.delete(key);
    void action();
  }, delay);
  autoApplyTimers.set(key, timer);
}

const PARAMETER_HELP = Object.freeze([
  { selector: '#coin-search', help: 'Фильтрует текущую таблицу по тикеру или названию монеты. На работу торгового ядра не влияет.' },
  { selector: '#market-filter', help: 'Меняет только отображаемый набор строк таблицы: все монеты, общие рынки, входные дельты или проблемы.' },
  { selector: '#bot-mode-select', help: 'Выбирает режим исполнения: Shadow только наблюдает, Paper симулирует сделки, Live использует реальные API. Режим меняется только без активных позиций.' },
  { selector: '#paper-leg-notional', help: 'Максимальная сумма в USDT для каждой отдельной ноги Paper-позиции. Фактический вход может быть меньше из-за стакана, баланса и риск-проверок.' },
  { selector: '#min-entry-notional', help: 'Минимальная допустимая сумма каждой ноги новой позиции. Сигнал с меньшим исполнимым объёмом получит reject.' },
  { selector: '#max-concurrent-positions', help: 'Ограничивает количество одновременно открытых позиций. Уменьшение лимита не закрывает существующие сделки; новое значение не может быть ниже их текущего количества.' },
  { selector: '#bot-toggle-entries', help: 'Разрешает или запрещает открытие новых позиций. Мониторинг, сопровождение и закрытие уже открытых позиций продолжаются.' },
  { selector: '#bot-safe-exit', help: 'Запрашивает безопасное закрытие всех открытых позиций по актуальным стаканам. Новые входы при этом не создаются.' },
  { selector: '#paper-starting-balance', help: 'Задаёт базовый Paper-баланс каждой Spot- и Futures-ноги. Накопленный Paper PnL сохраняется; менять можно только без входов и позиций.' },
  { selector: '#candidate-filter-strength', help: 'Одновременно меняет профиль safety buffer, допустимое проскальзывание и минимальную ликвидность. Защитные проверки остаются обязательными во всех режимах.' },
  { selector: '#candidate-filter-safety', help: 'Дополнительный запас в процентных пунктах: вычитается из ожидаемой доходности сверх комиссий и учтённого funding. Больше запас — меньше approve; меньше запас — выше риск, что расходы съедят прибыль. Это не комиссия и не гарантированный предел убытка. Редактируется в режиме «Вручную».' },
  { selector: '#candidate-filter-slippage', help: 'Максимально допустимое ухудшение средней цены относительно лучшей цены стакана для каждой ноги — как при входе, так и при обратном выходе. При доливе проверяется выход всем увеличенным объёмом. Бот уменьшает размер до допустимого, но не ниже минимального входа. Ноль разрешает только лучший уровень; сам bid/ask-спред и комиссии отдельно проверяются по бюджету убытка. Реальное исполнение не гарантировано. Редактируется в режиме «Вручную».' },
  { selector: '#candidate-filter-volume', help: 'Минимальный оборот за последние 24 часа в USDT для КАЖДОГО выбранного рынка Spot и Futures, а не всей биржи. Больше — строже фильтр ликвидности; меньше — допускаются менее торгуемые рынки. Ноль отключает только этот фильтр, но не проверку стакана и размера хеджа. Большой суточный объём сам по себе не гарантирует глубину сейчас. Редактируется в режиме «Вручную».' },
  { selector: '#candidate-entry-threshold', help: 'Минимальная исполнимая дельта после проверки стаканов, начиная с которой сигнал допускается к дальнейшему assessment.' },
  { selector: '#candidate-max-spread', help: 'Верхняя граница правдоподобной дельты. Более высокие значения считаются подозрительными и отклоняются как возможная ошибка рынка или данных.' },
  { selector: '#candidate-min-profit', help: 'Минимальная ожидаемая чистая прибыль позиции в USDT после комиссий, известного funding, slippage и safety buffer.' },
  { selector: '#entry-strategy-mode', help: 'Staged открывает позицию частями и оставляет запас для улучшения средней цены. Full после наблюдения использует весь разрешённый размер сразу.' },
  { selector: '#entry-initial-fraction', help: 'Доля максимального разрешённого размера, которой открывается первый транш в режиме Staged.' },
  { selector: '#entry-max-tranches', help: 'Максимальное количество частей позиции, включая первоначальный вход и последующие автоматические доливы.' },
  { selector: '#entry-min-observation', help: 'Минимальное время наблюдения за approved-сигналом. До его окончания откат не приводит к открытию позиции.' },
  { selector: '#entry-max-observation', help: 'Предельное время ожидания подходящего отката. После него устаревший ENTRY_WATCH истекает без открытия.' },
  { selector: '#entry-high-episodes', help: 'Сколько независимых локальных максимумов дельты нужно увидеть перед разрешением входа на откате.' },
  { selector: '#entry-rearm-drop', help: 'На сколько процентных пунктов дельта должна отступить от максимума, чтобы следующий подъём считался новым независимым хаем.' },
  { selector: '#entry-reversal-drop', help: 'Размер отката от лучшей замеченной дельты, после которого бот немедленно повторяет assessment перед входом.' },
  { selector: '#entry-reversal-confirmations', help: 'Количество последовательных обновлений, подтверждающих откат. Защищает от открытия по одиночному шумовому тику.' },
  { selector: '#entry-min-improvement', help: 'Минимальное улучшение дельты относительно предыдущего транша, необходимое для следующего поэтапного долива.' },
  { selector: '#entry-reserve-live', help: 'В Live резервирует неиспользованный остаток лимита под будущие транши этой позиции, чтобы его не заняли другие входы.' },
  { selector: '#risk-position-cap', help: 'Совокупный максимум USDT на каждую ногу позиции: первый вход плюс все автоматические и ручные доливы. Не сумма одного долива. Фиксируется при открытии; увеличение настройки не расширяет старые позиции. Меньший бюджет снижает концентрацию, но может не пройти минимумы биржи.' },
  { selector: '#risk-wallet-use', help: 'Какая доля капитала отдельного кошелька может быть занята ботом. Учитываются открытые ноги, комиссии и резервы будущих траншей других позиций. Например, 70% оставляет около 30% резерва. Применяется сразу; снижение запрещает новый риск, но не закрывает существующие позиции.' },
  { selector: '#risk-entry-loss', help: 'Допустимый расчётный убыток немедленного закрытия при проверке нового входа или долива, в процентах от бюджета одной ноги. Например, 1% при бюджете 50 USDT запрещает вход, если обратное закрытие с комиссиями и резервом исполнения теряет 0,50 USDT или больше. Для долива проверяется вся увеличенная позиция. Этот лимит не закрывает открытую позицию. 0 отключает денежную проверку, но сохраняет проверки глубины и проскальзывания. Фиксируется при открытии.' },
  { selector: '#risk-add-interval', help: 'Минимальная пауза от первого входа или последнего исполненного долива до следующего. Действует и для кнопки «Долить сейчас»: она пропускает ожидание уровня, но не лимиты риска. Не даёт быстро потратить весь бюджет на одном расширении спреда. 0 отключает паузу; значение фиксируется для новых позиций.' },
  { selector: '#auto-save-enabled', help: 'Автоматически переводит слишком долго открытую позицию в режим Save. Таймер включает Save и сохраняет обе ноги открытыми. Затем позиция ждёт подтверждённый net PnL в пределах допуска; ручной выход доступен в любой момент.' },
  { selector: '#auto-save-apply-open', help: 'Применяет новый таймер автосейва не только к будущим, но и к уже открытым позициям.' },
  { selector: '#auto-save-after', help: 'Через сколько минут после открытия позиция автоматически перейдёт в режим Save. Автосейв можно полностью отключить.' },
  { selector: '#auto-save-tolerance', help: 'Максимальный допустимый убыток net PnL для выхода из позиции в режиме Save с учётом комиссий и известного funding.' },
  { selector: '#bot-exchange-select', help: 'Выбирает биржу для добавления в мониторинг. В Paper доступен каталог CCXT Pro, в Live — только биржи с настроенными API-доступами.' },
  { selector: '#bot-blacklist-input', help: 'Тикер монеты для ручного blacklist. Заблокированная монета не поставляет новые торговые кандидаты.' },
  { selector: '#auto-blacklist-enabled', help: 'Включает анализ спамящих кандидатов и автоматические решения по временной блокировке маршрута или монеты.' },
  { selector: '#auto-blacklist-dry-run', help: 'Рассчитывает и журналирует решения автоблокировки, но ничего не блокирует. Рекомендуется для проверки настроек на накопленной статистике.' },
  { selector: '#auto-blacklist-hours', help: 'Часовая часть срока временной автоблокировки. Итоговая длительность складывается с указанными минутами.' },
  { selector: '#auto-blacklist-minutes', help: 'Минутная часть срока временной автоблокировки. Итоговая длительность должна быть не меньше одной минуты.' },
  { selector: '#auto-blacklist-window', help: 'Размер скользящего окна статистики, внутри которого считаются кандидаты, assessment и reject.' },
  { selector: '#auto-blacklist-candidates', help: 'Минимальное количество появлений монеты в кандидатах за окно до рассмотрения автоблокировки.' },
  { selector: '#auto-blacklist-assessments', help: 'Минимальное количество завершённых проверок кандидатов. Не позволяет банить монету по слишком маленькой выборке.' },
  { selector: '#auto-blacklist-rate', help: 'Минимальная средняя частота кандидатов в минуту. Отсекает редкие сигналы, которые не являются спамом.' },
  { selector: '#auto-blacklist-reject-ratio', help: 'Минимальная доля проверок, закончившихся reject, необходимая для автоматической блокировки.' },
  { selector: '#auto-blacklist-dominant-count', help: 'Минимальное число reject по одной доминирующей структурной причине, например недостаточной глубине.' },
  { selector: '#auto-blacklist-dominant-ratio', help: 'Какая доля всех reject должна приходиться на одну структурную причину, чтобы проблема считалась устойчивой.' },
  { selector: '#auto-blacklist-protection', help: 'Период защиты после качественного approve или торгового события. В это время монета не попадёт в автоблокировку.' },
  { selector: '#auto-blacklist-min-routes', help: 'Сколько отдельных проблемных маршрутов одной монеты нужно накопить перед блокировкой монеты целиком.' },
  { selector: '#auto-blacklist-route-first', help: 'Сначала блокирует только конкретную пару Spot → Futures. Монета целиком блокируется лишь после накопления нескольких плохих маршрутов.' },
  { selector: '[data-auto-blacklist-class="insufficient-size"]', help: 'Учитывает reject из-за недостаточного исполнимого размера позиции в статистике автоблокировки.' },
  { selector: '[data-auto-blacklist-class="sanity-limit"]', help: 'Учитывает reject из-за выхода дельты за sanity-limit, что часто указывает на ошибочный или несопоставимый рынок.' },
  { selector: '[data-auto-blacklist-class="low-volume"]', help: 'Учитывает reject из-за недостаточного суточного объёма рынка.' },
  { selector: '[data-auto-blacklist-class="insufficient-depth"]', help: 'Учитывает reject из-за недостаточной глубины стакана для безопасного исполнения обеих ног.' },
  { selector: '[data-position-exit-target]', help: 'Целевая дельта выхода этой позиции. При достижении порога бот повторно проверяет исполнимый VWAP и пытается закрыть обе ноги.' },
  { selector: '[data-position-rescue-tolerance]', help: 'Допустимый net-убыток для ручного режима Save. Учитываются комиссии и подтверждённый funding.' },
  { selector: '[data-position-scale-notional]', help: 'Максимальная сумма нового долива на каждую ногу. Фактический объём ограничивается балансами, стаканами и всеми повторными risk-check.' },
  { selector: '#trade-stats-mode', help: 'Выбирает, по какому режиму показывать статистику закрытых сделок: Paper или Live.' },
  { selector: '#trade-stats-period', help: 'Ограничивает период расчёта статистики: сегодня, последние семь дней или всё накопленное время.' },
  { selector: '#theme-select', help: 'Меняет цветовую тему только в этом браузере. На торговую логику и сохранённые настройки бота не влияет.' },
  { selector: '#credential-exchange', help: 'Биржа CCXT, для которой сохраняются или удаляются локальные API-доступы.' },
  { selector: '#credential-api-key', help: 'Публичная часть API-доступа биржи. Значение сохраняется локально и не возвращается обратно в браузер.' },
  { selector: '#credential-secret', help: 'Секретная часть API-доступа. Используйте отдельный ключ без права вывода средств и с IP allowlist.' },
  { selector: '#credential-password', help: 'Дополнительная passphrase, которую требуют некоторые биржи. Оставьте пустой, если биржа её не использует.' },
]);

const parameterHelpTooltip = document.createElement('div');
parameterHelpTooltip.className = 'parameter-help-tooltip';
parameterHelpTooltip.id = 'parameter-help-tooltip';
parameterHelpTooltip.setAttribute('role', 'tooltip');
parameterHelpTooltip.hidden = true;
document.body.append(parameterHelpTooltip);
let activeParameterHelpAnchor;

function parameterHelpAnchor(control) {
  return control.closest('label') ?? control;
}

function installParameterHelp(root = document) {
  for (const item of PARAMETER_HELP) {
    const controls = [
      ...(root instanceof Element && root.matches(item.selector) ? [root] : []),
      ...root.querySelectorAll(item.selector),
    ];
    for (const control of controls) {
      const anchor = parameterHelpAnchor(control);
      anchor.classList.add('parameter-help-anchor');
      anchor.dataset.parameterHelp = item.help;
      control.setAttribute('aria-description', item.help);
    }
  }
}

function positionParameterHelp(anchor) {
  const anchorRect = anchor.getBoundingClientRect();
  const tooltipRect = parameterHelpTooltip.getBoundingClientRect();
  const gap = 10;
  const edge = 12;
  let top = anchorRect.bottom + gap;
  let placement = 'bottom';
  if (top + tooltipRect.height > window.innerHeight - edge && anchorRect.top - tooltipRect.height - gap >= edge) {
    top = anchorRect.top - tooltipRect.height - gap;
    placement = 'top';
  }
  const centeredLeft = anchorRect.left + (anchorRect.width - tooltipRect.width) / 2;
  const left = Math.min(
    window.innerWidth - tooltipRect.width - edge,
    Math.max(edge, centeredLeft),
  );
  parameterHelpTooltip.style.left = `${Math.round(left)}px`;
  parameterHelpTooltip.style.top = `${Math.round(Math.max(edge, top))}px`;
  parameterHelpTooltip.dataset.placement = placement;
}

function showParameterHelp(anchor) {
  const help = anchor.dataset.parameterHelp;
  if (!help) return;
  if (activeParameterHelpAnchor && activeParameterHelpAnchor !== anchor) {
    activeParameterHelpAnchor.classList.remove('parameter-help-active');
  }
  activeParameterHelpAnchor = anchor;
  anchor.classList.add('parameter-help-active');
  parameterHelpTooltip.textContent = help;
  parameterHelpTooltip.hidden = false;
  positionParameterHelp(anchor);
  parameterHelpTooltip.dataset.visible = 'true';
}

function hideParameterHelp(anchor) {
  if (!activeParameterHelpAnchor || (anchor && activeParameterHelpAnchor !== anchor)) return;
  activeParameterHelpAnchor.classList.remove('parameter-help-active');
  activeParameterHelpAnchor = undefined;
  parameterHelpTooltip.dataset.visible = 'false';
  parameterHelpTooltip.hidden = true;
}

document.addEventListener('pointerover', (event) => {
  const anchor = event.target instanceof Element
    ? event.target.closest('[data-parameter-help]')
    : null;
  if (anchor) showParameterHelp(anchor);
});

document.addEventListener('pointerout', (event) => {
  const anchor = event.target instanceof Element
    ? event.target.closest('[data-parameter-help]')
    : null;
  if (anchor && !anchor.contains(event.relatedTarget)) hideParameterHelp(anchor);
});

document.addEventListener('focusin', (event) => {
  const anchor = event.target instanceof Element
    ? event.target.closest('[data-parameter-help]')
    : null;
  if (anchor) showParameterHelp(anchor);
});

document.addEventListener('focusout', (event) => {
  const anchor = event.target instanceof Element
    ? event.target.closest('[data-parameter-help]')
    : null;
  if (anchor && !anchor.contains(event.relatedTarget)) hideParameterHelp(anchor);
});

window.addEventListener('resize', () => {
  if (activeParameterHelpAnchor) positionParameterHelp(activeParameterHelpAnchor);
});

document.addEventListener('scroll', () => hideParameterHelp(), true);

function readStoredTheme() {
  try {
    return window.localStorage.getItem(THEME_STORAGE_KEY);
  } catch {
    return null;
  }
}

function applyTheme(themeId, persist = false) {
  const preference = THEMES.find((item) => item.id === themeId) ?? THEMES[0];
  const resolvedThemeId = preference.id === 'system'
    ? (systemThemeQuery.matches ? 'sberbank-money' : 'standard')
    : preference.id;
  const resolvedTheme = THEMES.find((item) => item.id === resolvedThemeId);
  const resolvedModeLabel = resolvedThemeId === 'sberbank-money' ? 'СВЕТЛАЯ' : 'ТЕМНАЯ';
  document.documentElement.dataset.themePreference = preference.id;
  document.documentElement.dataset.theme = resolvedThemeId;
  document.documentElement.style.colorScheme = resolvedThemeId === 'sberbank-money' ? 'light' : 'dark';
  document.querySelector('meta[name="color-scheme"]').content =
    resolvedThemeId === 'sberbank-money' ? 'light' : 'dark';
  elements.themeSelect.value = preference.id;
  elements.themeStatus.textContent = preference.id === 'system'
    ? `СИСТЕМНАЯ · ${resolvedModeLabel}`
    : preference.label.toLocaleUpperCase('ru-RU');
  elements.themePreviewLabel.textContent = preference.id === 'system'
    ? `SYSTEM · ${resolvedTheme.previewLabel}`
    : preference.previewLabel;
  if (persist) {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, preference.id);
    } catch {
      // The theme still applies for this page when persistent storage is unavailable.
    }
  }
}

function initializeThemeSelector() {
  const fragment = document.createDocumentFragment();
  for (const theme of THEMES) {
    const option = document.createElement('option');
    option.value = theme.id;
    option.textContent = theme.label;
    fragment.append(option);
  }
  elements.themeSelect.replaceChildren(fragment);
  applyTheme(readStoredTheme());
}

function setConnection(state, label) {
  elements.connection.dataset.state = state;
  elements.connectionLabel.textContent = label;
}

function formatAge(ageMs) {
  if (ageMs === undefined || ageMs === null) return '—';
  if (ageMs < 1000) return '<1с';
  return `${Math.floor(ageMs / 1000)}с`;
}

function appendText(parent, className, text) {
  const element = document.createElement('span');
  element.className = className;
  element.textContent = text;
  parent.append(element);
  return element;
}

function formatSignalTime(value) {
  const timestamp = Number(value);
  if (!Number.isFinite(timestamp)) return '—';
  return new Date(timestamp).toLocaleTimeString('ru-RU', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function appendAsset(cell, row, includeRank = false) {
  if (includeRank) appendText(cell, 'asset-rank', `#${row.rank}`);
  appendText(cell, 'asset-symbol', row.symbol);
  appendText(cell, 'asset-name', row.name);
}

function appendExchangeHeading(cell, exchange, marketType = exchange.marketType) {
  const content = document.createElement('div');
  content.className = 'exchange-heading';
  appendText(content, '', exchange.id.toUpperCase());
  appendText(content, 'market-type', marketType === 'spot' ? 'spot' : 'futures');
  cell.append(content);
}

function marketViewExchangeIds(snapshot, view = activeView) {
  const configured = snapshot.marketViews?.[view];
  if (Array.isArray(configured) && configured.length > 0) return configured;
  return [...new Set(snapshot.exchanges.map((exchange) => exchange.id))];
}

function exchangesForMarketView(snapshot, view = activeView) {
  const selected = new Set(marketViewExchangeIds(snapshot, view));
  return snapshot.exchanges.filter((exchange) => selected.has(exchange.id));
}

function renderQuoteCell(row, exchange) {
  const quote = row.quotes[exchange.key];
  const cell = document.createElement('td');
  cell.className = 'exchange-column';

  if (!quote) {
    cell.classList.add('is-unavailable');
    appendText(cell, 'quote-status', 'Нет данных');
    return cell;
  }

  const tooltip = [quote.marketSymbol, quote.message].filter(Boolean).join(' · ');
  if (tooltip) cell.title = tooltip;

  if (quote.status !== 'live') {
    const labels = {
      connecting: 'Подключение…',
      unavailable: 'N/A · нет рынка',
      unsupported: 'Не поддерживается',
      error: 'Ошибка потока',
    };
    cell.classList.add(quote.status === 'error' ? 'is-error' : 'is-unavailable');
    appendText(cell, 'quote-status', labels[quote.status] ?? quote.status);
    return cell;
  }

  cell.classList.add(quote.stale ? 'is-stale' : 'is-live');
  const quoteBlock = document.createElement('div');
  quoteBlock.className = 'quote';
  appendText(quoteBlock, 'quote-label', 'BID');
  appendText(quoteBlock, 'quote-value', quote.bid);
  appendText(quoteBlock, 'quote-label', 'ASK');
  appendText(quoteBlock, 'quote-value', quote.ask);
  appendText(quoteBlock, 'quote-age', formatAge(quote.ageMs));
  cell.append(quoteBlock);
  return cell;
}

function renderPriceHeader(exchanges) {
  const row = document.createElement('tr');

  const rank = document.createElement('th');
  rank.className = 'rank-column';
  rank.scope = 'col';
  rank.textContent = '#';
  row.append(rank);

  const asset = document.createElement('th');
  asset.className = 'asset-column';
  asset.scope = 'col';
  asset.textContent = 'Монета';
  row.append(asset);

  for (const exchange of exchanges) {
    const heading = document.createElement('th');
    heading.className = 'exchange-column';
    heading.scope = 'col';
    appendExchangeHeading(heading, exchange);
    row.append(heading);
  }

  elements.head.replaceChildren(row);
}

function renderDeltaHeader(spots) {
  const row = document.createElement('tr');

  const asset = document.createElement('th');
  asset.className = 'delta-asset-column';
  asset.scope = 'col';
  asset.textContent = 'Монета';
  row.append(asset);

  const futures = document.createElement('th');
  futures.className = 'delta-futures-column';
  futures.scope = 'col';
  futures.textContent = 'Futures ↓ / Spot →';
  row.append(futures);

  for (const spot of spots) {
    const heading = document.createElement('th');
    heading.className = 'delta-spot-column';
    heading.scope = 'col';
    appendExchangeHeading(heading, spot, 'spot');
    row.append(heading);
  }

  elements.head.replaceChildren(row);
}

function rowMatches(row, exchanges) {
  const query = elements.search.value.trim().toUpperCase();
  if (query && !row.symbol.toUpperCase().includes(query) && !row.name.toUpperCase().includes(query)) {
    return false;
  }

  const filter = elements.filter.value;
  if (filter === 'cross') {
    return exchanges.every((exchange) => row.quotes[exchange.key]?.status === 'live');
  }
  if (filter === 'entry') {
    return Object.values(row.spreads).some((spread) => spread.tone === 'entry');
  }
  if (filter === 'issues') {
    return exchanges.some((exchange) => {
      const quote = row.quotes[exchange.key];
      return !quote || quote.status !== 'live' || quote.stale;
    });
  }
  return true;
}

function appendEmptyRow(colSpan) {
  const emptyRow = document.createElement('tr');
  const emptyCell = document.createElement('td');
  emptyCell.className = 'loading-cell';
  emptyCell.colSpan = colSpan;
  emptyCell.textContent = 'По текущему фильтру монеты не найдены';
  emptyRow.append(emptyCell);
  elements.body.replaceChildren(emptyRow);
}

function renderPriceRows(snapshot, visibleRows, exchanges) {
  if (visibleRows.length === 0) {
    appendEmptyRow(exchanges.length + 2);
    return;
  }

  const fragment = document.createDocumentFragment();
  for (const row of visibleRows) {
    const tableRow = document.createElement('tr');

    const rank = document.createElement('td');
    rank.className = 'rank-column';
    rank.textContent = String(row.rank);
    tableRow.append(rank);

    const asset = document.createElement('td');
    asset.className = 'asset-column';
    appendAsset(asset, row);
    tableRow.append(asset);

    for (const exchange of exchanges) {
      tableRow.append(renderQuoteCell(row, exchange));
    }
    fragment.append(tableRow);
  }

  elements.body.replaceChildren(fragment);
}

function renderDeltaRows(snapshot, visibleRows, spots, futures) {
  if (visibleRows.length === 0 || spots.length === 0 || futures.length === 0) {
    appendEmptyRow(spots.length + 2);
    return;
  }

  const fragment = document.createDocumentFragment();
  for (const row of visibleRows) {
    futures.forEach((future, futureIndex) => {
      const tableRow = document.createElement('tr');
      tableRow.className = futureIndex === 0 ? 'delta-row coin-start' : 'delta-row';

      if (futureIndex === 0) {
        const asset = document.createElement('td');
        asset.className = 'delta-asset-column delta-coin-cell';
        asset.rowSpan = futures.length;
        appendAsset(asset, row, true);
        tableRow.append(asset);
      }

      const futuresCell = document.createElement('td');
      futuresCell.className = 'delta-futures-column';
      appendExchangeHeading(futuresCell, future, 'futures');
      tableRow.append(futuresCell);

      for (const spot of spots) {
        const directionKey = `${spot.key}->${future.key}`;
        const spread = row.spreads[directionKey];
        const deltaCell = document.createElement('td');
        deltaCell.className = 'delta-spot-column delta-cell';
        if (spot.id === future.id) deltaCell.classList.add('is-diagonal');
        deltaCell.title = `${row.symbol}: ${spot.id.toUpperCase()} Spot → ${future.id.toUpperCase()} Futures`;
        appendText(
          deltaCell,
          `spread-value spread-${spread?.tone ?? 'none'}`,
          spread?.value ?? '—',
        );
        tableRow.append(deltaCell);
      }

      fragment.append(tableRow);
    });
  }

  elements.body.replaceChildren(fragment);
}

function renderTable(snapshot) {
  const exchanges = exchangesForMarketView(snapshot, activeView);
  const visibleRows = snapshot.rows.filter((row) => rowMatches(row, exchanges));
  const spots = exchanges.filter((exchange) => exchange.marketType === 'spot');
  const futures = exchanges.filter((exchange) => exchange.marketType === 'swap');

  if (activeView === 'deltas') {
    renderDeltaHeader(spots);
    renderDeltaRows(snapshot, visibleRows, spots, futures);
    return;
  }

  renderPriceHeader(exchanges);
  renderPriceRows(snapshot, visibleRows, exchanges);
}

function formatPercent(value) {
  if (value === undefined || value === null) return '—';
  const parsed = Number(value);
  return Number.isFinite(parsed) ? `${parsed.toFixed(3)}%` : '—';
}

function formatUsdt(value, signed = true) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return '—';
  const sign = signed && parsed > 0 ? '+' : '';
  return `${sign}${parsed.toFixed(4)} USDT`;
}

function formatLegNotional(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? `${parsed.toFixed(2)} USDT` : '—';
}

function positionDeltaSnapshot(snapshot, position) {
  const spotEntry = Number(position.spotEntryPrice);
  const futuresEntry = Number(position.futuresEntryPrice);
  const entrySpreadPercent = Number.isFinite(spotEntry) && spotEntry > 0 && Number.isFinite(futuresEntry)
    ? ((futuresEntry - spotEntry) / spotEntry) * 100
    : undefined;
  const row = snapshot.rows?.find((item) => item.symbol === position.coinSymbol);
  const spotQuote = row?.quotes?.[position.spotExchangeKey];
  const futuresQuote = row?.quotes?.[position.futuresExchangeKey];
  const quotesAreExecutable = spotQuote?.status === 'live'
    && futuresQuote?.status === 'live'
    && !spotQuote.stale
    && !futuresQuote.stale;
  const spotExitBid = Number(spotQuote?.bid);
  const futuresExitAsk = Number(futuresQuote?.ask);
  const exitSpreadPercent = quotesAreExecutable
    && Number.isFinite(spotExitBid)
    && spotExitBid > 0
    && Number.isFinite(futuresExitAsk)
    ? ((futuresExitAsk - spotExitBid) / spotExitBid) * 100
    : undefined;
  const quoteAgeMs = quotesAreExecutable
    ? Math.max(Number(spotQuote.ageMs) || 0, Number(futuresQuote.ageMs) || 0)
    : undefined;

  return {
    entrySpreadPercent,
    exitSpreadPercent,
    spotExitBid: Number.isFinite(spotExitBid) ? spotExitBid : undefined,
    futuresExitAsk: Number.isFinite(futuresExitAsk) ? futuresExitAsk : undefined,
    quoteAgeMs,
  };
}

function appendPositionMetric(parent, label, value, tone = 'neutral') {
  const metric = document.createElement('div');
  metric.className = 'position-delta-metric';
  metric.dataset.tone = tone;
  appendText(metric, 'position-delta-label', label);
  appendText(metric, 'position-delta-value', value);
  parent.append(metric);
}

function appendBalanceLeg(cell, leg) {
  cell.className = 'balance-leg';
  const values = document.createElement('div');
  values.className = 'balance-leg-values';
  for (const [label, value] of [
    ['Свободно', leg.freeUsdt],
    ['В позиции', leg.usedUsdt],
    ['Equity', leg.equityUsdt],
  ]) {
    const item = document.createElement('span');
    const caption = document.createElement('small');
    caption.textContent = label;
    item.append(caption, document.createTextNode(formatLegNotional(value)));
    values.append(item);
  }
  cell.append(values);
  if (leg.realizedPnlUsdt !== undefined || leg.unrealizedPnlUsdt !== undefined) {
    appendText(
      cell,
      'balance-leg-pnl',
      `Realized ${formatUsdt(leg.realizedPnlUsdt ?? 0)} · текущий ${formatUsdt(leg.unrealizedPnlUsdt ?? 0)}`,
    );
  }
  if (leg.error) cell.title = leg.error;
}

function renderExchangeBalances(trading) {
  const sourceLabels = {
    'paper-simulation': 'Paper ledger · SQLite · USDT',
    'live-private-api': 'Live · приватный read-only balance API · USDT',
    unavailable: 'Доступно в режимах Paper и Live',
  };
  elements.balanceSource.textContent = sourceLabels[trading.balanceSource] ?? 'Paper / Live · USDT';

  const editable = trading.paperStartingBalanceEditable && !paperBalanceControlBusy;
  const activePositionCount = trading.activePositions?.length ?? (trading.activePosition ? 1 : 0);
  if (document.activeElement !== elements.paperStartingBalance) {
    elements.paperStartingBalance.value = trading.paperStartingBalanceUsdt ?? '';
  }
  elements.paperStartingBalance.min = trading.paperStartingBalanceMinUsdt ?? '1';
  elements.paperStartingBalance.max = trading.paperStartingBalanceMaxUsdt ?? '10000000';
  elements.paperStartingBalance.disabled = !editable;
  elements.paperStartingBalanceSave.disabled = !editable;
  elements.paperStartingBalanceSave.textContent = paperBalanceControlBusy ? 'Сохранение…' : 'Сохранить баланс';
  const editHint = trading.mode !== 'paper'
    ? 'Базовый баланс редактируется только в Paper.'
    : trading.entriesEnabled
      ? 'Сначала остановите новые входы.'
      : trading.slotState !== 'UNLOCKED'
        ? 'Баланс нельзя менять при занятом торговом слоте.'
        : activePositionCount > 0
          ? 'Базовый баланс нельзя менять при открытых позициях.'
        : 'Новое значение применяется ко всем spot- и futures-ногам; накопленный Paper PnL сохраняется.';
  elements.paperStartingBalance.title = editHint;
  elements.paperStartingBalanceSave.title = editHint;

  const fragment = document.createDocumentFragment();
  const rows = trading.exchangeBalances ?? [];
  for (const balance of rows) {
    const row = document.createElement('tr');
    const exchange = document.createElement('td');
    exchange.className = 'balance-exchange';
    exchange.textContent = balance.exchangeId.toUpperCase();
    const spot = document.createElement('td');
    appendBalanceLeg(spot, balance.spot);
    const futures = document.createElement('td');
    appendBalanceLeg(futures, balance.futures);
    const updated = document.createElement('td');
    const statuses = [balance.spot.status, balance.futures.status];
    const status = statuses.includes('error')
      ? 'error'
      : statuses.every((value) => value === 'paper')
        ? 'paper'
        : statuses.every((value) => value === 'live') ? 'live' : 'unavailable';
    const statusLabel = {
      paper: 'SIMULATED',
      live: 'LIVE',
      error: 'ЧАСТИЧНАЯ ОШИБКА',
      unavailable: 'НЕДОСТУПНО',
    }[status];
    const statusElement = appendText(updated, 'balance-status', statusLabel);
    statusElement.dataset.status = status;
    const oldestUpdate = Math.min(Number(balance.spot.updatedAt), Number(balance.futures.updatedAt));
    appendText(updated, 'balance-updated', Number.isFinite(oldestUpdate)
      ? `${formatAge(Math.max(0, Date.now() - oldestUpdate))} назад`
      : '—');
    const errors = [balance.spot.error, balance.futures.error].filter(Boolean);
    if (errors.length > 0) updated.title = errors.join('\n');
    row.append(exchange, spot, futures, updated);
    fragment.append(row);
  }
  if (rows.length === 0) {
    const row = document.createElement('tr');
    const cell = document.createElement('td');
    cell.colSpan = 4;
    cell.className = 'empty-trades';
    cell.textContent = 'Балансы выбранных бирж пока недоступны';
    row.append(cell);
    fragment.append(row);
  }
  elements.exchangeBalances.replaceChildren(fragment);
  elements.balanceNote.textContent = trading.mode === 'paper'
    ? 'Каждая биржа имеет отдельные Spot/Futures Paper-ноги. Свободно учитывает зарезервированный вход и входную комиссию; Equity — закрытый PnL и текущую оценку позиции с комиссиями и funding.'
    : trading.mode === 'live'
      ? 'Показываются реальные USDT free / used / total. Ошибка одной биржи не останавливает торговый монитор; перед ордером баланс всё равно перепроверяется отдельно.'
      : 'Переключитесь в Paper для симулируемых балансов. Live-балансы читаются только при явно подтверждённом Live-запуске с API-ключами без права вывода.';
}

function renderCandidateFilter(trading) {
  const strengthLabels = {
    strict: 'Строгий',
    balanced: 'Сбалансированный',
    flexible: 'Гибкий',
    manual: 'Вручную',
  };
  const descriptions = {
    strict: 'Меньше сигналов: повышенный запас edge, более жёсткое проскальзывание и повышенное требование к ликвидности.',
    balanced: 'Базовые параметры проекта: компромисс между числом approve и качеством исполнения.',
    flexible: 'Больше сигналов: меньший дополнительный запас, шире slippage и ниже порог объёма. Все защитные проверки сохраняются.',
    manual: 'Ручные значения ниже применяются автоматически после паузы. Проверки свежести, бюджета, хеджа и чистой прибыли остаются обязательными.',
  };
  const available = trading.candidateFilterStrengths ?? ['strict', 'balanced', 'flexible'];
  const activeStrength = trading.candidateFilterStrength ?? 'balanced';
  if (!selectedCandidateFilterStrength || !available.includes(selectedCandidateFilterStrength)) {
    selectedCandidateFilterStrength = activeStrength;
  }
  const selected = selectedCandidateFilterStrength;
  elements.candidateFilterStrength.value = selected;
  if (!candidateFilterDirty && document.activeElement !== elements.candidateEntryThreshold) {
    elements.candidateEntryThreshold.value = trading.entryThresholdPercent ?? '';
  }
  if (!candidateFilterDirty && document.activeElement !== elements.candidateMaxSpread) {
    elements.candidateMaxSpread.value = trading.maxEntrySpreadPercent ?? '';
  }
  if (!candidateFilterDirty && document.activeElement !== elements.candidateMinProfit) {
    elements.candidateMinProfit.value = trading.minExpectedProfitUsdt ?? '0';
  }
  const profile = trading.candidateFilterProfiles?.[selected] ?? trading.candidateFilterProfile;
  const manualControls = [
    [elements.candidateFilterSafety, 'safetyBufferPercent'],
    [elements.candidateFilterSlippage, 'maxSlippagePercent'],
    [elements.candidateFilterVolume, 'min24hQuoteVolumeUsdt'],
  ];
  for (const [input, field] of manualControls) {
    if ((!candidateManualDirty || selected !== 'manual') && document.activeElement !== input) input.value = profile?.[field] ?? '';
  }
  const editable = trading.candidateFilterEditable && !candidateFilterControlBusy;
  for (const [input] of manualControls) input.disabled = !editable || selected !== 'manual';
  elements.candidateFilterStrength.disabled = !editable;
  elements.candidateEntryThreshold.disabled = !editable;
  elements.candidateMaxSpread.disabled = !editable;
  elements.candidateMinProfit.disabled = !editable;
  for (const option of elements.candidateFilterStrength.options) {
    option.disabled = !available.includes(option.value);
  }
  const requestedThreshold = Number(elements.candidateEntryThreshold.value);
  const requestedMaxSpread = Number(elements.candidateMaxSpread.value);
  const requestedProfit = Number(elements.candidateMinProfit.value);
  const thresholdValid = Number.isFinite(requestedThreshold)
    && requestedThreshold > 0
    && Number.isFinite(requestedMaxSpread)
    && requestedMaxSpread > requestedThreshold
    && requestedMaxSpread <= 100;
  const profitValid = Number.isFinite(requestedProfit) && requestedProfit >= 0 && requestedProfit <= 100000;
  const manualValid = selected !== 'manual' || manualControls.every(([input]) => input.value.trim() !== '' && input.checkValidity());
  const manualUnchanged = selected !== 'manual' || manualControls.every(([input, field]) => Number(input.value) === Number(trading.candidateFilterProfiles?.manual?.[field]));
  elements.candidateFilterSave.disabled = !editable
    || !available.includes(selected)
    || !thresholdValid
    || !profitValid
    || !manualValid
    || (
      selected === activeStrength
      && requestedThreshold === Number(trading.entryThresholdPercent)
      && requestedMaxSpread === Number(trading.maxEntrySpreadPercent)
      && requestedProfit === Number(trading.minExpectedProfitUsdt ?? 0)
      && manualUnchanged
    );
  elements.candidateFilterSave.textContent = candidateFilterControlBusy ? 'Сохранение…' : 'Сохранить фильтр';
  elements.candidateFilterBadge.textContent = `АКТИВЕН · ${(strengthLabels[activeStrength] ?? activeStrength).toUpperCase()}`;
  elements.candidateFilterDescription.textContent = `${descriptions[selected] ?? ''} `
    + `Approve требует не менее ${formatPercent(trading.entryThresholdPercent)} исполнимой дельты `
    + `и ${formatUsdt(trading.minExpectedProfitUsdt ?? 0, false)} ожидаемой чистой прибыли на фактическом размере. `
    + `Выше ${formatPercent(trading.maxEntrySpreadPercent)} сигнал считается подозрительным и получает reject.`;
  const hint = trading.entriesEnabled
    ? 'Перед изменением фильтра остановите новые входы.'
    : 'Изменение применяется к следующим candidate и повторным recheck; активная позиция не затрагивается.';
  elements.candidateFilterStrength.title = hint;
  elements.candidateEntryThreshold.title = hint;
  elements.candidateMaxSpread.title = 'Порог должен быть выше минимальной дельты. Сигналы выше него фиксируются как reject.';
  elements.candidateMinProfit.title = 'Ожидаемая чистая прибыль рассчитывается от исполнимого объёма после комиссий, funding и safety buffer.';
  elements.candidateFilterSave.title = hint;
  elements.candidateFilterLockedChecks.replaceChildren();
  for (const check of trading.candidateFilterLockedChecks ?? []) {
    appendText(elements.candidateFilterLockedChecks, 'candidate-filter-locked-check', check);
  }
}

function renderEntryStrategySettings(trading) {
  const settings = trading.entryStrategySettings;
  if (!settings) return;
  if (!entryStrategyDirty) {
    elements.entryStrategyMode.value = settings.mode;
    elements.entryInitialFraction.value = String(settings.initialFractionDenominator);
    elements.entryMaxTranches.value = String(settings.maxTranches);
    elements.entryMinObservation.value = String(settings.minimumObservationMs / 1000);
    elements.entryMaxObservation.value = String(settings.maximumWatchMs / 1000);
    elements.entryHighEpisodes.value = String(settings.requiredHighEpisodes);
    elements.entryRearmDrop.value = settings.rearmDropPercent;
    elements.entryReversalDrop.value = settings.reversalDropPercent;
    elements.entryReversalConfirmations.value = String(settings.reversalConfirmations);
    elements.entryMinImprovement.value = settings.minimumImprovementPercent;
    elements.entryReserveLive.checked = settings.reserveRemainingInLive;
  }
  const controls = [
    elements.entryStrategyMode, elements.entryInitialFraction, elements.entryMaxTranches,
    elements.entryMinObservation, elements.entryMaxObservation, elements.entryHighEpisodes,
    elements.entryRearmDrop, elements.entryReversalDrop, elements.entryReversalConfirmations,
    elements.entryMinImprovement, elements.entryReserveLive,
  ];
  const editable = !trading.entriesEnabled && !entryStrategyControlBusy;
  for (const control of controls) control.disabled = !editable;
  const minimumSeconds = Number(elements.entryMinObservation.value);
  const maximumSeconds = Number(elements.entryMaxObservation.value);
  const valid = Number.isFinite(minimumSeconds) && minimumSeconds >= 5
    && Number.isFinite(maximumSeconds) && maximumSeconds > minimumSeconds;
  elements.entryStrategySave.disabled = !editable || !entryStrategyDirty || !valid;
  elements.entryStrategySave.textContent = entryStrategyControlBusy ? 'Сохранение…' : 'Сохранить механизм входа';
  elements.entryStrategyStatus.textContent = trading.entriesEnabled
    ? 'Чтобы изменить механизм, остановите новые входы. Активные позиции и их текущий план не меняются.'
    : `${settings.mode === 'staged' ? `Staged 1/${settings.initialFractionDenominator}, до ${settings.maxTranches} траншей` : 'Full-entry'} · минимум ${settings.minimumObservationMs / 1000}с · high-episodes ${settings.requiredHighEpisodes}.`;
}

function renderCapitalRiskSettings(trading) {
  const settings = trading.capitalRiskSettings;
  const editable = Boolean(settings) && !trading.entriesEnabled && trading.slotState === 'UNLOCKED' && !capitalRiskBusy;
  for (const [key, field] of Object.entries(capitalRiskFields)) {
    if (settings && !capitalRiskDirty && document.activeElement !== field) field.value = String(settings[key]);
    field.disabled = !editable;
  }
  capitalRiskSave.disabled = !editable || !capitalRiskDirty || !Object.values(capitalRiskFields).every(field => field.value !== '' && field.checkValidity());
  document.querySelector('#risk-settings-status').textContent = !settings ? 'Требуется обновление сервера.'
    : trading.entriesEnabled ? 'Для изменения остановите новые входы.' : 'Автоприменение. Это защитные лимиты, не гарантия доходности или максимального убытка.';
}

function renderAutoSaveSettings(trading) {
  const settings = trading.autoSaveSettings;
  if (!settings) return;
  if (!autoSaveDirty) {
    elements.autoSaveEnabled.checked = settings.enabled;
    elements.autoSaveAfter.value = String(settings.afterMinutes);
    elements.autoSaveTolerance.value = settings.defaultToleranceUsdt;
    elements.autoSaveApplyOpen.checked = false;
  }
  for (const control of [elements.autoSaveEnabled, elements.autoSaveAfter, elements.autoSaveTolerance, elements.autoSaveApplyOpen]) {
    control.disabled = autoSaveControlBusy;
  }
  const valid = Number.isInteger(Number(elements.autoSaveAfter.value))
    && Number(elements.autoSaveAfter.value) >= 1
    && Number(elements.autoSaveAfter.value) <= 1440
    && Number.isFinite(Number(elements.autoSaveTolerance.value))
    && Number(elements.autoSaveTolerance.value) >= 0;
  elements.autoSaveSettingsSave.disabled = autoSaveControlBusy || !autoSaveDirty || !valid;
  elements.autoSaveSettingsSave.textContent = autoSaveControlBusy ? 'Сохранение…' : 'Сохранить автосейв';
  elements.autoSaveSettingsStatus.textContent = settings.enabled
    ? `Новые позиции перейдут в save через ${settings.afterMinutes} мин; это не принудительное закрытие.`
    : 'Автосейв отключён. Ручная кнопка «Засейвить» и hard-risk блокировки сохраняются.';
}

function renderAutoBlacklistSettings(trading, snapshot) {
  const settings = trading.autoBlacklistSettings;
  if (!settings) return;
  if (!autoBlacklistSettingsDirty) {
    elements.autoBlacklistEnabled.checked = settings.enabled;
    elements.autoBlacklistDryRun.checked = settings.dryRun;
    elements.autoBlacklistWindow.value = String(settings.windowMinutes);
    elements.autoBlacklistCandidates.value = String(settings.minimumCandidates);
    elements.autoBlacklistAssessments.value = String(settings.minimumAssessments);
    elements.autoBlacklistRate.value = settings.minimumCandidateRatePerMinute;
    elements.autoBlacklistRejectRatio.value = settings.minimumRejectRatioPercent;
    elements.autoBlacklistDominantCount.value = String(settings.minimumDominantStructuralCount);
    elements.autoBlacklistDominantRatio.value = settings.minimumDominantStructuralRatioPercent;
    elements.autoBlacklistProtection.value = String(settings.protectionMinutes);
    elements.autoBlacklistMinRoutes.value = String(settings.minimumRoutesForCoinBlock);
    elements.autoBlacklistRouteFirst.checked = settings.routeFirst;
    for (const control of elements.autoBlacklistClasses) {
      control.checked = settings.structuralClasses.includes(control.dataset.autoBlacklistClass);
    }
    const autoHours = Math.floor(settings.durationMinutes / 60);
    const autoMinutes = settings.durationMinutes % 60;
    elements.autoBlacklistHours.value = String(autoHours);
    elements.autoBlacklistMinutes.value = String(autoMinutes);
  }
  const controls = [
    elements.autoBlacklistEnabled, elements.autoBlacklistDryRun, elements.autoBlacklistWindow,
    elements.autoBlacklistCandidates, elements.autoBlacklistAssessments, elements.autoBlacklistRate,
    elements.autoBlacklistRejectRatio, elements.autoBlacklistDominantCount,
    elements.autoBlacklistDominantRatio, elements.autoBlacklistProtection,
    elements.autoBlacklistMinRoutes, elements.autoBlacklistRouteFirst,
    elements.autoBlacklistHours, elements.autoBlacklistMinutes, ...elements.autoBlacklistClasses,
  ];
  for (const control of controls) control.disabled = autoBlacklistControlBusy;
  const duration = requestedAutoBlacklistDurationMinutes();
  const selectedClasses = elements.autoBlacklistClasses.filter((control) => control.checked);
  const valid = Number.isInteger(duration) && duration >= 1 && duration <= 7 * 24 * 60
    && selectedClasses.length > 0
    && Number(elements.autoBlacklistAssessments.value) <= Number(elements.autoBlacklistCandidates.value);
  elements.autoBlacklistSave.disabled = autoBlacklistControlBusy || !valid;
  elements.autoBlacklistSave.textContent = autoBlacklistControlBusy ? 'Сохранение…' : 'Сохранить автоблокировку';
  const routeBlocks = (trading.autoBlacklistedRoutes ?? []).filter((entry) => Number(entry.blockedUntil) > snapshot.serverTime);
  elements.autoBlacklistStatus.textContent = autoBlacklistControlBusy
    ? 'Сохраняем настройки auto-blacklist…'
    : `${settings.enabled ? 'Включён' : 'Отключён'}${settings.dryRun ? ' · DRY-RUN: решения только журналируются' : ' · боевые блокировки'} · активных route-block: ${routeBlocks.length}.`;
}

function formatDuration(durationMs) {
  if (!Number.isFinite(durationMs) || durationMs <= 0) return '—';
  const seconds = Math.floor(durationMs / 1000);
  if (seconds < 60) return `${seconds}с`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}м ${seconds % 60}с`;
  const hours = Math.floor(minutes / 60);
  return `${hours}ч ${minutes % 60}м`;
}

function statsPeriodStart(period) {
  if (period === 'all') return 0;
  if (period === 'sevenDays') return Date.now() - 7 * 24 * 60 * 60 * 1000;
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  return start.getTime();
}

function renderTradeStatistics(trading) {
  const bundle = trading.tradeStatistics?.[selectedStatsMode];
  const stats = bundle?.[selectedStatsPeriod];
  if (!bundle || !stats) return;

  elements.tradeStatsMode.value = selectedStatsMode;
  elements.tradeStatsPeriod.value = selectedStatsPeriod;
  elements.tradeStatsSource.textContent = `SQLite · ${selectedStatsMode.toUpperCase()} · закрытые позиции · история: последние 20 · ${new Date(trading.tradeStatistics.calculatedAt).toLocaleTimeString('ru-RU')}`;

  elements.tradeStatPnl.textContent = formatUsdt(stats.netPnlUsdt);
  elements.tradeStatPnl.dataset.tone = Number(stats.netPnlUsdt) > 0 ? 'positive' : Number(stats.netPnlUsdt) < 0 ? 'negative' : 'neutral';
  elements.tradeStatCount.textContent = String(stats.closedTrades);
  elements.tradeStatWinRate.textContent = stats.closedTrades ? `${Number(stats.winRatePercent).toFixed(1)}%` : '—';
  elements.tradeStatAverage.textContent = stats.closedTrades ? formatUsdt(stats.averagePnlUsdt) : '—';
  elements.tradeStatProfitFactor.textContent = stats.profitFactor !== null
    ? Number(stats.profitFactor).toFixed(2)
    : Number(stats.grossProfitUsdt) > 0 ? '∞' : '—';
  elements.tradeStatDrawdown.textContent = formatUsdt(stats.maxDrawdownUsdt, false);
  elements.tradeStatHolding.textContent = formatDuration(stats.averageHoldingMs);
  elements.tradeStatBestWorst.textContent = stats.closedTrades
    ? `${formatUsdt(stats.bestTradePnlUsdt)} / ${formatUsdt(stats.worstTradePnlUsdt)}`
    : '—';

  elements.tradeOutcomes.replaceChildren();
  const outcomes = [
    ['Победы', stats.wins, 'positive'],
    ['Убытки', stats.losses, 'negative'],
    ['Без результата', stats.breakeven, 'neutral'],
    ['Gross profit', formatUsdt(stats.grossProfitUsdt), 'positive'],
    ['Gross loss', formatUsdt(stats.grossLossUsdt, false), 'negative'],
  ];
  for (const [label, value, tone] of outcomes) {
    const chip = document.createElement('span');
    chip.dataset.tone = tone;
    appendText(chip, 'outcome-label', String(label));
    appendText(chip, 'outcome-value', String(value));
    elements.tradeOutcomes.append(chip);
  }

  const periodStart = statsPeriodStart(selectedStatsPeriod);
  const trades = (bundle.recentTrades ?? []).filter((trade) => trade.closedAt >= periodStart);
  if (trades.length === 0) {
    const row = document.createElement('tr');
    const cell = document.createElement('td');
    cell.colSpan = 7;
    cell.className = 'empty-trades';
    cell.textContent = `Закрытых ${selectedStatsMode.toUpperCase()}-сделок за выбранный период нет`;
    row.append(cell);
    elements.tradeHistoryBody.replaceChildren(row);
    return;
  }

  const fragment = document.createDocumentFragment();
  const reasonLabels = {
    'spread-convergence': 'Схождение',
    'time-stop': 'Time stop',
    'manual-safe-exit': 'Ручной выход',
    'pnl-rescue': 'Сейв по PnL',
    'entry-abort': 'Abort входа',
    unknown: 'Не указана',
  };
  for (const trade of trades) {
    const row = document.createElement('tr');
    const values = [
      new Date(trade.closedAt).toLocaleString('ru-RU'),
      trade.coinSymbol,
      `${trade.spotExchangeKey} → ${trade.futuresExchangeKey}`,
      `${formatPercent(trade.entrySpreadPercent)} / ${formatPercent(trade.exitSpreadPercent)}`,
      formatDuration(trade.holdingMs),
      reasonLabels[trade.closeReason] ?? trade.closeReason,
    ];
    for (const value of values) {
      const cell = document.createElement('td');
      cell.textContent = value;
      row.append(cell);
    }
    const pnlCell = document.createElement('td');
    pnlCell.className = `trade-pnl ${trade.result}`;
    pnlCell.textContent = formatUsdt(trade.pnlUsdt);
    row.append(pnlCell);
    fragment.append(row);
  }
  elements.tradeHistoryBody.replaceChildren(fragment);
}

function svgElement(name, attributes = {}) {
  const element = document.createElementNS('http://www.w3.org/2000/svg', name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value));
  return element;
}

function renderEquityChart(trading) {
  const points = trading.tradeStatistics?.equityHistory?.[selectedStatsMode] ?? [];
  elements.equityChart.replaceChildren();
  elements.equityChartSource.textContent = `SQLite · ${selectedStatsMode.toUpperCase()} · hourly snapshots`;
  if (points.length === 0) {
    const label = svgElement('text', { x: 500, y: 132, 'text-anchor': 'middle', class: 'equity-chart-empty' });
    label.textContent = 'История начнёт строиться после первого часового snapshot';
    elements.equityChart.append(label);
    elements.equityChartNote.textContent = 'Задним числом баланс не восстанавливается: график использует только сохранённые snapshots.';
    return;
  }
  const width = 1000;
  const height = 260;
  const padding = { left: 72, right: 24, top: 20, bottom: 36 };
  const values = points.map((point) => Number(point.totalEquityUsdt)).filter(Number.isFinite);
  if (values.length === 0) return;
  let minimum = Math.min(...values);
  let maximum = Math.max(...values);
  const span = Math.max(1, maximum - minimum);
  minimum -= span * 0.08;
  maximum += span * 0.08;
  const x = (index) => padding.left + index / Math.max(1, points.length - 1) * (width - padding.left - padding.right);
  const y = (value) => padding.top + (maximum - value) / Math.max(Number.EPSILON, maximum - minimum)
    * (height - padding.top - padding.bottom);
  for (let line = 0; line <= 4; line += 1) {
    const value = maximum - (maximum - minimum) * line / 4;
    const lineY = y(value);
    elements.equityChart.append(svgElement('line', { x1: padding.left, x2: width - padding.right, y1: lineY, y2: lineY, class: 'equity-grid-line' }));
    const label = svgElement('text', { x: padding.left - 10, y: lineY + 4, 'text-anchor': 'end', class: 'equity-axis-label' });
    label.textContent = `${value.toFixed(2)}`;
    elements.equityChart.append(label);
  }
  const path = points.map((point, index) => `${index === 0 ? 'M' : 'L'} ${x(index).toFixed(2)} ${y(Number(point.totalEquityUsdt)).toFixed(2)}`).join(' ');
  elements.equityChart.append(svgElement('path', { d: path, class: 'equity-total-line' }));
  for (let index = 0; index < points.length; index += 1) {
    const point = points[index];
    if (point.coverage !== 'partial' && index !== points.length - 1) continue;
    const marker = svgElement('circle', {
      cx: x(index),
      cy: y(Number(point.totalEquityUsdt)),
      r: point.coverage === 'partial' ? 5 : 4,
      class: point.coverage === 'partial' ? 'equity-point-partial' : 'equity-point',
    });
    const title = svgElement('title');
    title.textContent = `${new Date(point.bucketAt).toLocaleString('ru-RU')} · ${formatUsdt(point.totalEquityUsdt)} · ${point.coverage}`;
    marker.append(title);
    elements.equityChart.append(marker);
  }
  const first = points[0];
  const last = points[points.length - 1];
  for (const [position, point, anchor] of [[padding.left, first, 'start'], [width - padding.right, last, 'end']]) {
    const label = svgElement('text', { x: position, y: height - 10, 'text-anchor': anchor, class: 'equity-axis-label' });
    label.textContent = new Date(point.bucketAt).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    elements.equityChart.append(label);
  }
  const partialCount = points.filter((point) => point.coverage === 'partial').length;
  elements.equityChartNote.textContent = `Точек: ${points.length}; последняя equity ${formatUsdt(last.totalEquityUsdt)}; partial coverage: ${partialCount}. Пополнения не считаются торговой прибылью.`;
}

function appendProfitabilityRows(body, rows, roleTable = false) {
  const fragment = document.createDocumentFragment();
  if (rows.length === 0) {
    const row = document.createElement('tr');
    const cell = document.createElement('td');
    cell.colSpan = 6;
    cell.className = 'empty-trades';
    cell.textContent = 'Недостаточно закрытых позиций';
    row.append(cell);
    fragment.append(row);
  }
  for (const item of rows.slice(0, 10)) {
    const row = document.createElement('tr');
    const label = roleTable
      ? `${item.exchangeKey} · ${item.role.toUpperCase()}`
      : `${item.spotExchangeKey} → ${item.futuresExchangeKey}`;
    const values = [
      label,
      item.profitableCloses,
      item.closedTrades,
      `${Number(item.winRatePercent).toFixed(1)}%`,
      formatUsdt(item.netPnlUsdt),
      roleTable
        ? (item.pnlSource === 'per-leg-ledger' ? 'по ноге' : 'оценка 50/50')
        : ({ insufficient: 'мало данных', developing: 'набор данных', usable: 'достаточно' }[item.sampleConfidence] ?? item.sampleConfidence),
    ];
    for (const value of values) {
      const cell = document.createElement('td');
      cell.textContent = String(value);
      row.append(cell);
    }
    row.dataset.confidence = item.sampleConfidence;
    fragment.append(row);
  }
  body.replaceChildren(fragment);
}

function renderStatistics(trading) {
  renderTradeStatistics(trading);
  renderEquityChart(trading);
  appendProfitabilityRows(
    elements.routeProfitabilityBody,
    trading.tradeStatistics?.routeProfitability?.[selectedStatsMode] ?? [],
  );
  appendProfitabilityRows(
    elements.venueProfitabilityBody,
    trading.tradeStatistics?.venueRoleProfitability?.[selectedStatsMode] ?? [],
    true,
  );
}

function createActivePositionCard(snapshot, trading, position, monitored) {
  const indicativeDelta = positionDeltaSnapshot(snapshot, position);
  const delta = monitored
    ? {
        entrySpreadPercent: indicativeDelta.entrySpreadPercent,
        exitSpreadPercent: Number(monitored.exitSpreadPercent),
        spotExitBid: monitored.spotExitVwap,
        futuresExitAsk: monitored.futuresExitVwap,
        quoteAgeMs: Math.max(0, Date.now() - monitored.checkedAt),
      }
    : indicativeDelta;
  const targetValue = position.exitThresholdPercent ?? trading.exitThresholdPercent;
  const target = Number(targetValue);
  const rescueEnabled = position.rescueExitEnabled === true;
  const rescueToleranceValue = position.rescuePnlToleranceUsdt ?? '0.1';
  const rescueTolerance = Number(rescueToleranceValue);
  const scaleStatistics = trading.positionScaleStatisticsList?.find(
    (statistics) => statistics.positionId === position.id,
  );
  const scaleState = position.scaleState ?? 'idle';
  const scaleActive = scaleState === 'armed' || scaleState === 'tracking';
  const scaleNotionalValue = position.scaleMaxLegNotionalUsdt ?? trading.minEntryNotionalUsdt ?? '25';
  const current = delta.exitSpreadPercent;
  const entry = delta.entrySpreadPercent;
  const currentTone = !monitored
    ? 'neutral'
    : Number.isFinite(current) && Number.isFinite(target) && current <= target
      ? 'positive'
      : Number.isFinite(current) && Number.isFinite(entry) && current < entry ? 'warning' : 'negative';
  const fundingConfirmed = monitored?.fundingSource !== 'unavailable' && monitored?.feesVerified !== false;
  const netPnl = fundingConfirmed ? Number(monitored?.netPnlUsdt) : Number.NaN;
  const pnlTone = rescueEnabled && Number.isFinite(netPnl) && Number.isFinite(rescueTolerance)
    && netPnl >= -rescueTolerance
    ? 'positive'
    : Number.isFinite(netPnl) && netPnl > 0
    ? 'positive'
    : Number.isFinite(netPnl) && netPnl < 0 ? 'negative' : 'neutral';
  const box = document.createElement('div');
  box.className = 'position-card';
  const details = document.createElement('div');
  details.className = 'position-card-details';
  appendText(details, 'position-symbol', position.coinSymbol);
  appendText(details, 'position-direction', `${position.spotExchangeKey} → ${position.futuresExchangeKey}`);
  appendText(details, 'position-detail', `Количество: ${position.quantity}`);
  appendText(details, 'position-detail', `Spot / Futures: ${formatLegNotional(Number(position.quantity) * Number(position.spotEntryPrice))} / ${formatLegNotional(Number(position.quantity) * Number(position.futuresEntryPrice))}`);
  appendText(details, 'position-detail', `Открыта: ${new Date(position.openedAt).toLocaleString('ru-RU')}`);
  const rescueStatus = appendText(
    details,
    'position-rescue-status',
    rescueEnabled
      ? `СЕЙВ · ждём net PnL ≥ −${formatUsdt(rescueToleranceValue, false)}`
      : 'AUTO · цель дельты',
  );
  rescueStatus.dataset.enabled = String(rescueEnabled);
  const fundingLabel = !monitored
    ? 'funding ожидает монитор'
    : monitored.fundingSource === 'unavailable'
      ? 'funding проверяется'
      : `funding ${formatUsdt(monitored.fundingPnlUsdt)} · событий ${monitored.fundingEventCount}`;
  appendText(
    details,
    'position-pnl-breakdown',
    monitored
      ? `До расходов ${formatUsdt(monitored.grossPnlUsdt)} · комиссии −${formatUsdt(monitored.feesUsdt, false)} · ${fundingLabel}`
      : fundingLabel,
  );
  box.append(details);

  const metrics = document.createElement('div');
  metrics.className = 'position-delta-grid';
  appendPositionMetric(metrics, 'Дельта входа', formatPercent(entry));
  appendPositionMetric(metrics, monitored ? 'Дельта выхода · VWAP' : 'Дельта выхода · BBO', formatPercent(current), currentTone);
  appendPositionMetric(metrics, rescueEnabled ? 'Цель закрытия · пауза' : 'Цель закрытия', `≤ ${formatPercent(target)}`, rescueEnabled ? 'neutral' : 'positive');
  appendPositionMetric(metrics, 'Текущий PnL · net', monitored && fundingConfirmed ? formatUsdt(monitored.netPnlUsdt) : '—', pnlTone);
  const convergence = Number.isFinite(entry) && Number.isFinite(current) ? entry - current : undefined;
  metrics.title = Number.isFinite(current)
    ? `Схождение ${convergence >= 0 ? '+' : ''}${convergence.toFixed(3)} п.п. · Spot sell ${delta.spotExitBid} · Futures buy ${delta.futuresExitAsk} · ${formatAge(delta.quoteAgeMs)} назад`
    : 'Ожидаются свежие котировки обеих ног.';
  box.append(metrics);

  const actions = document.createElement('div');
  actions.className = 'position-card-actions';
  const targetEditor = document.createElement('div');
  targetEditor.className = 'position-exit-target-editor';
  const targetLabel = document.createElement('label');
  appendText(targetLabel, '', 'Цель выхода');
  const inputBox = document.createElement('span');
  inputBox.className = 'paper-notional-input';
  const targetInput = document.createElement('input');
  targetInput.type = 'number';
  targetInput.inputMode = 'decimal';
  targetInput.min = '-10';
  targetInput.max = '10';
  targetInput.step = '0.0001';
  targetInput.dataset.positionExitTarget = position.id;
  const draft = positionExitTargetDrafts.get(position.id);
  targetInput.value = draft ?? targetValue;
  const backendSupportsPerPositionTarget = Array.isArray(trading.activePositions);
  targetInput.disabled = position.state !== 'open'
    || positionExitTargetBusy.has(position.id)
    || !backendSupportsPerPositionTarget;
  if (!backendSupportsPerPositionTarget) targetInput.title = 'Функция активируется после безопасного перезапуска backend.';
  else if (rescueEnabled) targetInput.title = 'Цель сохраняется и редактируется, но не применяется, пока включён сейв по PnL.';
  appendText(inputBox, '', '%');
  inputBox.prepend(targetInput);
  targetLabel.append(inputBox);
  const saveTarget = document.createElement('button');
  saveTarget.type = 'button';
  saveTarget.className = 'control-button primary position-target-save';
  saveTarget.dataset.savePositionExitTarget = position.id;
  const requestedTarget = Number(targetInput.value);
  saveTarget.disabled = targetInput.disabled
    || !Number.isFinite(requestedTarget)
    || requestedTarget < -10
    || requestedTarget > 10
    || requestedTarget === Number(targetValue);
  saveTarget.textContent = positionExitTargetBusy.has(position.id) ? '…' : 'Сохранить';
  targetEditor.append(targetLabel, saveTarget);
  actions.append(targetEditor);

  const rescueEditor = document.createElement('div');
  rescueEditor.className = 'position-rescue-editor';
  const rescueLabel = document.createElement('label');
  appendText(rescueLabel, '', 'Допуск сейва');
  const rescueInputBox = document.createElement('span');
  rescueInputBox.className = 'paper-notional-input';
  const rescueInput = document.createElement('input');
  rescueInput.type = 'number';
  rescueInput.inputMode = 'decimal';
  rescueInput.min = '0';
  rescueInput.max = '100000';
  rescueInput.step = '0.0001';
  rescueInput.dataset.positionRescueTolerance = position.id;
  const rescueDraft = positionRescueToleranceDrafts.get(position.id);
  rescueInput.value = rescueDraft ?? rescueToleranceValue;
  const backendSupportsRescue = Array.isArray(trading.activePositions)
    && Object.hasOwn(position, 'rescueExitEnabled');
  rescueInput.disabled = position.state !== 'open'
    || positionRescueBusy.has(position.id)
    || !backendSupportsRescue;
  if (!backendSupportsRescue) rescueInput.title = 'Функция активируется после безопасного перезапуска backend.';
  else rescueInput.title = 'Допустимый итоговый убыток по расчётному net PnL после комиссий и известного funding.';
  appendText(rescueInputBox, '', 'USDT');
  rescueInputBox.prepend(rescueInput);
  rescueLabel.append(rescueInputBox);
  const rescueToggle = document.createElement('button');
  rescueToggle.type = 'button';
  rescueToggle.className = 'control-button position-rescue-toggle';
  rescueToggle.dataset.togglePositionRescue = position.id;
  rescueToggle.dataset.enabled = String(rescueEnabled);
  const requestedTolerance = Number(rescueInput.value);
  const rescueToleranceChanged = Number.isFinite(requestedTolerance)
    && requestedTolerance !== Number(rescueToleranceValue);
  rescueToggle.disabled = rescueInput.disabled
    || !Number.isFinite(requestedTolerance)
    || requestedTolerance < 0
    || requestedTolerance > 100000;
  rescueToggle.textContent = positionRescueBusy.has(position.id)
    ? '…'
    : rescueEnabled && rescueToleranceChanged
      ? 'Обновить'
      : rescueEnabled ? 'Отменить сейв' : 'Засейвить';
  rescueToggle.title = 'Решение принимается по исполнимым exit VWAP; окончательный fill и PnL могут немного отличаться из-за движения рынка.';
  rescueEditor.append(rescueLabel, rescueToggle);
  actions.append(rescueEditor);

  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'control-button danger position-close-button';
  close.dataset.safeExitPosition = position.id;
  close.textContent = position.state === 'recovering' ? 'Требуется recovery' : 'Закрыть позицию';
  close.disabled = position.state !== 'open';
  actions.append(close);
  box.append(actions);

  const scalePanel = document.createElement('div');
  scalePanel.className = 'position-scale-panel';
  scalePanel.dataset.state = scaleState;
  const scaleSummary = document.createElement('div');
  scaleSummary.className = 'position-scale-summary';
  const scaleHeading = document.createElement('div');
  scaleHeading.className = 'position-scale-heading';
  appendText(
    scaleHeading,
    'position-scale-title',
    position.entryPlanMode === 'staged' ? 'STAGED-ДОЛИВ ОБЕИХ НОГ' : 'СТАТИСТИЧЕСКИЙ ДОЛИВ ОБЕИХ НОГ',
  );
  const scaleStateLabels = {
    idle: 'не активирован',
    armed: 'ждём уровень',
    tracking: 'следим за пиком',
    cooldown: 'cooldown',
  };
  appendText(scaleHeading, 'position-scale-state', scaleStateLabels[scaleState] ?? scaleState);
  scaleSummary.append(scaleHeading);
  const sampleCount = scaleStatistics?.sampleCount ?? 0;
  const requiredSamples = trading.positionScaleMinValidSamples ?? 300;
  const episodeCount = scaleStatistics?.episodeCount ?? 0;
  const requiredEpisodes = trading.positionScaleMinEpisodes ?? 3;
  const scaleFacts = document.createElement('div');
  scaleFacts.className = 'position-scale-facts';
  appendText(scaleFacts, '', `сейчас ${formatPercent(monitored?.scaleAddSpreadPercent)}`);
  appendText(scaleFacts, '', `P90 ${formatPercent(scaleStatistics?.p90SpreadPercent)}`);
  appendText(scaleFacts, '', `P95 ${formatPercent(scaleStatistics?.p95SpreadPercent)}`);
  appendText(scaleFacts, '', `уровень ${formatPercent(scaleStatistics?.triggerSpreadPercent)}`);
  appendText(scaleFacts, '', `samples ${sampleCount}/${requiredSamples}`);
  appendText(scaleFacts, '', `пики ${episodeCount}/${requiredEpisodes}`);
  if (position.entryPlanMode === 'staged') {
    appendText(scaleFacts, '', `этап ${(position.entryPlanStageIndex ?? 0) + 1}/${position.entryPlanFractions?.length ?? '—'}`);
  }
  if (scaleState === 'tracking') {
    appendText(scaleFacts, '', `локальный пик ${formatPercent(position.scalePeakSpreadPercent)}`);
  }
  scaleSummary.append(scaleFacts);
  const scaleNote = document.createElement('span');
  scaleNote.className = 'position-scale-note';
  scaleNote.textContent = position.scaleWaitReason
    ?? (scaleStatistics?.ready
      ? 'Статистика готова; после отката бот повторит полный assessment и только затем увеличит Spot + Futures Short.'
      : `Сбор раз в ${(trading.positionScaleSampleIntervalMs ?? 1000) / 1000}с из уже полученных L2-стаканов; дополнительных запросов нет.`);
  scaleSummary.append(scaleNote);
  scalePanel.append(scaleSummary);

  const scaleEditor = document.createElement('div');
  scaleEditor.className = 'position-scale-editor';
  const scaleLabel = document.createElement('label');
  appendText(scaleLabel, '', 'Максимум на каждую ногу');
  const scaleInputBox = document.createElement('span');
  scaleInputBox.className = 'paper-notional-input';
  const scaleInput = document.createElement('input');
  scaleInput.type = 'number';
  scaleInput.inputMode = 'decimal';
  scaleInput.min = trading.minEntryNotionalUsdt ?? '5';
  scaleInput.max = trading.paperLegNotionalUsdt ?? '100000';
  scaleInput.step = '0.01';
  scaleInput.dataset.positionScaleNotional = position.id;
  scaleInput.value = positionScaleNotionalDrafts.get(position.id) ?? scaleNotionalValue;
  const backendSupportsScale = trading.positionScalePaperOnly === true
    && Object.hasOwn(position, 'scaleState');
  const scaleCooldownActive = scaleState === 'cooldown'
    && Number(position.scaleCooldownUntil ?? 0) > Date.now();
  scaleInput.disabled = !backendSupportsScale
    || trading.mode !== 'paper'
    || position.state !== 'open'
    || positionScaleBusy.has(position.id)
    || scaleCooldownActive;
  scaleInput.title = backendSupportsScale
    ? 'Это максимум нового входа на Spot и Futures по отдельности; фактический размер может быть меньше по глубине и балансам.'
    : 'Функция активируется после безопасного перезапуска backend.';
  appendText(scaleInputBox, '', 'USDT');
  scaleInputBox.prepend(scaleInput);
  scaleLabel.append(scaleInputBox);
  const scaleToggle = document.createElement('button');
  scaleToggle.type = 'button';
  scaleToggle.className = 'control-button position-scale-toggle';
  scaleToggle.dataset.togglePositionScale = position.id;
  scaleToggle.dataset.enabled = String(scaleActive);
  const requestedScaleNotional = Number(scaleInput.value);
  const scaleNotionalChanged = Number.isFinite(requestedScaleNotional)
    && requestedScaleNotional !== Number(scaleNotionalValue);
  const canCancelScale = backendSupportsScale && scaleActive && position.state === 'open';
  const canEnableScale = backendSupportsScale
    && trading.mode === 'paper'
    && trading.entriesEnabled
    && position.state === 'open'
    && !rescueEnabled
    && !scaleCooldownActive
    && Number(position.scaleCount ?? 0) < Number(trading.positionScaleMaxAdditions ?? 3);
  scaleToggle.disabled = positionScaleBusy.has(position.id)
    || scaleInput.disabled
    || (!canCancelScale && !canEnableScale)
    || !Number.isFinite(requestedScaleNotional)
    || requestedScaleNotional < Number(scaleInput.min)
    || requestedScaleNotional > Number(scaleInput.max);
  scaleToggle.textContent = positionScaleBusy.has(position.id)
    ? '…'
    : scaleActive && scaleNotionalChanged
      ? 'Обновить ожидание'
      : scaleActive ? 'Отменить ожидание' : 'Добавить маржи';
  scaleToggle.title = 'Кнопка не добавляет collateral: она вооружает увеличение обеих хеджирующих ног после статистического пика и повторной проверки.';
  const scaleForce = document.createElement('button');
  scaleForce.type = 'button';
  scaleForce.className = 'control-button danger position-scale-force';
  scaleForce.dataset.forcePositionScale = position.id;
  scaleForce.textContent = positionScaleBusy.has(position.id) ? '…' : 'Долить сейчас';
  scaleForce.disabled = positionScaleBusy.has(position.id)
    || !backendSupportsScale
    || !['paper', 'live'].includes(trading.mode)
    || trading.slotState !== 'UNLOCKED'
    || position.state !== 'open'
    || rescueEnabled
    || !Number.isFinite(requestedScaleNotional)
    || requestedScaleNotional < Number(scaleInput.min)
    || requestedScaleNotional > Number(scaleInput.max);
  scaleForce.title = rescueEnabled
    ? 'Сначала явно отмените save. Увеличение риска не снимает save автоматически.'
    : 'Обходит только ожидание samples/хаёв/P90. Стаканы, балансы, ликвидность, slippage, комиссии, funding, min profit и execution-lock перепроверяются.';
  const scaleCount = document.createElement('span');
  scaleCount.className = 'position-scale-count';
  scaleCount.textContent = `доливов ${position.scaleCount ?? 0}/${trading.positionScaleMaxAdditions ?? 3}`;
  scaleEditor.append(scaleLabel, scaleToggle, scaleForce, scaleCount);
  scalePanel.append(scaleEditor);
  box.append(scalePanel);
  installParameterHelp(box);
  return box;
}

function renderBot(snapshot) {
  const trading = snapshot.trading;
  if (!trading) return;
  const activePositionCount = trading.activePositions?.length ?? (trading.activePosition ? 1 : 0);
  const modeLabels = { shadow: 'SHADOW', paper: 'PAPER', live: 'LIVE' };
  elements.botMode.textContent = modeLabels[trading.mode] ?? trading.mode;
  elements.botMode.dataset.mode = trading.mode;
  elements.botEntries.textContent = trading.entriesEnabled ? 'ВКЛЮЧЕНЫ' : 'ВЫКЛЮЧЕНЫ';
  elements.botEntries.dataset.enabled = String(trading.entriesEnabled);
  elements.botSlot.textContent = trading.slotState;
  const currentModeStats = trading.mode === 'paper' || trading.mode === 'live'
    ? trading.tradeStatistics?.[trading.mode]?.today
    : undefined;
  const dailyRiskReset = trading.mode === 'paper' && Number(trading.paperDailyLossResetUsdt) > 0;
  const displayedPnl = dailyRiskReset ? trading.dailyLossLimitPnl : currentModeStats?.netPnlUsdt;
  elements.botPnl.textContent = displayedPnl === undefined ? '—' : formatUsdt(displayedPnl);
  elements.botPnl.dataset.tone = Number(displayedPnl) > 0
    ? 'positive'
    : Number(displayedPnl) < 0 ? 'negative' : 'neutral';
  if (elements.botPnlLabel) elements.botPnlLabel.textContent = dailyRiskReset
    ? 'Дневной риск-счётчик · Paper' : 'Realized PnL · текущий режим';
  if (elements.botDailyRiskReset) {
    elements.botDailyRiskReset.hidden = !dailyRiskReset;
    elements.botDailyRiskReset.textContent = dailyRiskReset
      ? `PnL сделок: ${formatUsdt(trading.realizedPnlToday)} · сброшено ${formatUsdt(trading.paperDailyLossResetUsdt)}`
      : '';
    elements.botDailyRiskReset.title = 'Ручной сброс лимита Paper на сегодня. История PnL и балансы не изменены; новые убытки учитываются.';
  }
  elements.botModeSelect.value = trading.mode;
  elements.botModeSelect.disabled = trading.slotState !== 'UNLOCKED' || activePositionCount > 0;
  for (const option of elements.botModeSelect.options) {
    const rank = { shadow: 0, paper: 1, live: 2 }[option.value] ?? 99;
    const maxRank = { shadow: 0, paper: 1, live: 2 }[trading.maxMode] ?? 0;
    option.disabled = rank > maxRank || option.value === 'live';
  }
  const notionalEditable = trading.paperLegNotionalEditable && !notionalControlBusy;
  if (document.activeElement !== elements.paperLegNotional) {
    elements.paperLegNotional.value = trading.paperLegNotionalUsdt;
  }
  elements.paperLegNotional.min = trading.paperLegNotionalMinUsdt;
  elements.paperLegNotional.max = trading.paperLegNotionalMaxUsdt;
  elements.paperLegNotional.disabled = !notionalEditable;
  elements.paperLegNotionalSave.disabled = !notionalEditable;
  elements.paperLegNotionalSave.textContent = notionalControlBusy ? 'Сохранение…' : 'Сохранить максимум';
  const notionalHint = trading.mode !== 'paper'
    ? 'Переключитесь в Paper, чтобы изменить лимит.'
    : trading.entriesEnabled
      ? 'Сначала остановите новые входы.'
      : trading.slotState !== 'UNLOCKED'
        ? 'Лимит нельзя менять при занятом слоте.'
        : activePositionCount > 0
          ? 'Лимит нельзя менять при открытых позициях.'
        : `Допустимо ${trading.paperLegNotionalMinUsdt}–${trading.paperLegNotionalMaxUsdt} USDT. Фактический вход может быть меньше по стаканам.`;
  elements.paperLegNotional.title = notionalHint;
  elements.paperLegNotionalSave.title = notionalHint;
  const minimumEditable = trading.minEntryNotionalEditable && !minNotionalControlBusy;
  elements.minEntryNotionalLabel.textContent = `Минимальный вход · ${trading.mode.toUpperCase()}`;
  if (document.activeElement !== elements.minEntryNotional) {
    elements.minEntryNotional.value = trading.minEntryNotionalUsdt;
  }
  elements.minEntryNotional.min = trading.minEntryNotionalMinUsdt;
  elements.minEntryNotional.max = trading.minEntryNotionalMaxUsdt;
  elements.minEntryNotional.disabled = !minimumEditable;
  elements.minEntryNotionalSave.disabled = !minimumEditable;
  elements.minEntryNotionalSave.textContent = minNotionalControlBusy ? 'Сохранение…' : 'Сохранить минимум';
  const minimumHint = trading.mode !== 'paper' && trading.mode !== 'live'
    ? 'Переключитесь в Paper; Live настраивается только после безопасного Live-запуска.'
    : trading.entriesEnabled
      ? 'Сначала остановите новые входы.'
      : trading.slotState !== 'UNLOCKED'
        ? 'Минимальный вход нельзя менять при занятом слоте.'
        : activePositionCount > 0
          ? 'Минимальный вход нельзя менять при открытых позициях.'
        : `Допустимо ${trading.minEntryNotionalMinUsdt}–${trading.minEntryNotionalMaxUsdt} USDT.`;
  elements.minEntryNotional.title = minimumHint;
  elements.minEntryNotionalSave.title = minimumHint;
  const concurrentPositionsEditable = (trading.maxConcurrentPositionsEditable ?? trading.slotState === 'UNLOCKED')
    && !maxConcurrentPositionsControlBusy;
  if (document.activeElement !== elements.maxConcurrentPositions) {
    elements.maxConcurrentPositions.value = String(trading.maxConcurrentPositions ?? 1);
  }
  elements.maxConcurrentPositions.min = String(Math.max(
    trading.minConcurrentPositions ?? 1,
    activePositionCount,
  ));
  elements.maxConcurrentPositions.max = String(trading.maxConcurrentPositionsLimit ?? 10);
  elements.maxConcurrentPositions.disabled = !concurrentPositionsEditable;
  elements.maxConcurrentPositionsSave.disabled = !concurrentPositionsEditable;
  elements.maxConcurrentPositionsSave.textContent = maxConcurrentPositionsControlBusy
    ? 'Сохранение…'
    : 'Сохранить количество позиций';
  const concurrentPositionsHint = trading.slotState !== 'UNLOCKED'
    ? 'Лимит нельзя менять во время исполнения торговой операции.'
    : `Допустимо ${elements.maxConcurrentPositions.min}–${elements.maxConcurrentPositions.max}. Уже открытые позиции не закрываются.`;
  elements.maxConcurrentPositions.title = concurrentPositionsHint;
  elements.maxConcurrentPositionsSave.title = concurrentPositionsHint;
  elements.sizingControlNote.textContent = trading.mode === 'live'
    ? `Live: верхний размер каждой ноги определяется её свободным USDT-балансом; резерв ${trading.liveBalanceReservePercent}% не используется для новых ордеров.`
    : trading.mode === 'paper'
      ? `Paper: максимум ${trading.paperLegNotionalUsdt} USDT/нога, минимум ${trading.paperMinEntryNotionalUsdt} USDT; одновременно до ${trading.maxConcurrentPositions ?? 1} позиций, фактический вход ограничен свободным балансом.`
      : `Shadow использует конфигурационный максимум ${trading.legNotionalUsdt} USDT/нога и минимум ${trading.minEntryNotionalUsdt} USDT.`;
  elements.botToggleEntries.textContent = trading.entriesEnabled
    ? 'Остановить новые входы'
    : 'Включить новые входы';
  elements.botToggleEntries.classList.toggle('primary', !trading.entriesEnabled);
  elements.botToggleEntries.classList.toggle('danger', trading.entriesEnabled);
  elements.botSafeExit.disabled = activePositionCount === 0;
  elements.botSafeExit.textContent = activePositionCount > 1
    ? 'Безопасно закрыть все позиции'
    : 'Безопасно закрыть позицию';
  renderExchangeBalances(trading);
  renderCandidateFilter(trading);
  renderEntryStrategySettings(trading);
  renderAutoSaveSettings(trading);
  renderCapitalRiskSettings(trading);

  const safety = trading.mode === 'live'
    ? 'LIVE: реальные ордера разрешены конфигурацией. Новые входы включаются отдельно.'
    : trading.mode === 'paper'
      ? 'PAPER: ордера и PnL симулируются, обращения к приватным торговым API отсутствуют.'
      : 'SHADOW: бот записывает сигналы, но не создаёт даже виртуальные позиции.';
  elements.botSafety.textContent = trading.lastError ? `${safety} Ошибка: ${trading.lastError}` : safety;
  elements.botSafety.dataset.mode = trading.mode;
  elements.safetyNote.textContent = `${modeLabels[trading.mode]} · новые входы ${trading.entriesEnabled ? 'включены' : 'выключены'} · позиций ${activePositionCount}/${trading.maxConcurrentPositions ?? 1}`;

  const watchedExchanges = trading.watchedExchanges ?? [];
  const availableExchanges = trading.availableExchanges ?? watchedExchanges;
  const remainingExchanges = availableExchanges.filter((id) => !watchedExchanges.includes(id));
  const exchangeLimitEnabled = trading.watchedExchangeLimitEnabled ?? true;
  const exchangeLimitReached = exchangeLimitEnabled
    && watchedExchanges.length >= trading.maxWatchedExchanges;
  const exchangeControlsEnabled = trading.exchangeChangesAllowed && !exchangeControlBusy;
  elements.botExchangeLimit.textContent = exchangeLimitEnabled
    ? `${watchedExchanges.length}/${trading.maxWatchedExchanges}`
    : `${watchedExchanges.length} · без лимита`;
  elements.botExchanges.replaceChildren();
  for (const id of watchedExchanges) {
    const chip = document.createElement('span');
    chip.className = 'exchange-chip';
    appendText(chip, 'exchange-chip-label', id.toUpperCase());
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.dataset.removeExchange = id;
    remove.setAttribute('aria-label', `Удалить биржу ${id.toUpperCase()}`);
    remove.title = watchedExchanges.length <= 1
      ? 'Нужно оставить хотя бы одну биржу'
      : exchangeControlsEnabled ? `Удалить ${id.toUpperCase()}` : 'Сначала остановите новые входы';
    remove.textContent = '×';
    remove.disabled = !exchangeControlsEnabled || watchedExchanges.length <= 1;
    chip.append(remove);
    elements.botExchanges.append(chip);
  }

  elements.botExchangeSelect.replaceChildren();
  if (remainingExchanges.length === 0 || exchangeLimitReached) {
    const option = document.createElement('option');
    option.value = '';
    option.textContent = exchangeLimitReached ? 'Достигнут Live-лимит' : 'Все биржи добавлены';
    elements.botExchangeSelect.append(option);
  } else {
    for (const id of remainingExchanges) {
      const option = document.createElement('option');
      option.value = id;
      option.textContent = id.toUpperCase();
      elements.botExchangeSelect.append(option);
    }
  }
  elements.botExchangeSelect.disabled = !exchangeControlsEnabled || exchangeLimitReached || remainingExchanges.length === 0;
  elements.botAddExchange.disabled = elements.botExchangeSelect.disabled;
  elements.botAddExchange.textContent = exchangeControlBusy ? 'Применение…' : 'Добавить';
  elements.botExchangeStatus.textContent = exchangeControlBusy
    ? 'Обновляем рынки и WebSocket-потоки…'
    : trading.entriesEnabled
        ? 'Чтобы изменить список, остановите новые входы.'
        : trading.slotState !== 'UNLOCKED'
          ? 'Изменение доступно только при свободном торговом слоте.'
          : activePositionCount > 0
            ? 'Список бирж нельзя менять при открытых позициях.'
          : exchangeLimitReached
            ? watchedExchanges.length === availableExchanges.length
              ? 'Все поддерживаемые биржи уже добавлены.'
              : `Live-лимит ${trading.maxWatchedExchanges}: удалите биржу или увеличьте MAX_WATCHED_EXCHANGES в .env и перезапустите сервис.`
            : trading.mode === 'live'
              ? 'Live показывает только биржи с загруженными API-доступами. Добавление безопасно инициализирует private Spot/Futures clients.'
              : 'Paper: ограничения количества нет; каталог берётся из установленного CCXT Pro. Добавление проверяет и подключает доступные Spot и USDT Futures рынки.';
  elements.botVenueCounts.replaceChildren();
  for (const venue of (trading.venueSignalCounts ?? []).slice(0, 4)) {
    const row = document.createElement('div');
    appendText(row, 'venue-direction', venue.direction);
    appendText(row, 'venue-count', `${venue.count} сигналов / 24ч`);
    elements.botVenueCounts.append(row);
  }

  const manualBlacklistedCoins = [...new Set(trading.blacklistedCoins ?? [])];
  const autoBlacklistedCoins = (trading.autoBlacklistedCoins ?? [])
    .filter((entry) => Number(entry.blockedUntil) > snapshot.serverTime);
  const blacklistedCoins = [...new Set([
    ...manualBlacklistedCoins,
    ...autoBlacklistedCoins.map((entry) => entry.symbol),
  ])];
  const availableCoins = [...new Set(trading.availableCoins ?? [])];
  elements.botBlacklistCount.textContent = String(blacklistedCoins.length);
  elements.botBlacklist.replaceChildren();
  for (const symbol of manualBlacklistedCoins) {
    const chip = document.createElement('span');
    chip.className = 'exchange-chip blacklist-chip';
    appendText(chip, 'exchange-chip-label', symbol);
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.dataset.removeBlacklistedCoin = symbol;
    remove.setAttribute('aria-label', `Удалить ${symbol} из blacklist`);
    remove.title = `Снова разрешить новые сигналы ${symbol}`;
    remove.textContent = '×';
    remove.disabled = blacklistControlBusy;
    chip.append(remove);
    elements.botBlacklist.append(chip);
  }
  for (const entry of autoBlacklistedCoins.filter((item) => !manualBlacklistedCoins.includes(item.symbol))) {
    const chip = document.createElement('span');
    chip.className = 'exchange-chip blacklist-chip auto-blacklist-chip';
    const remaining = Math.max(0, Number(entry.blockedUntil) - snapshot.serverTime);
    appendText(chip, 'exchange-chip-label', `${entry.symbol} · AUTO ${formatDuration(remaining)}`);
    chip.title = `${entry.reason} · до ${new Date(entry.blockedUntil).toLocaleString('ru-RU')}`;
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.dataset.removeAutoBlacklistedCoin = entry.symbol;
    remove.setAttribute('aria-label', `Досрочно снять автоблокировку ${entry.symbol}`);
    remove.title = 'Досрочно снять автоблокировку';
    remove.textContent = '×';
    remove.disabled = blacklistControlBusy;
    chip.append(remove);
    elements.botBlacklist.append(chip);
  }

  elements.botBlacklistOptions.replaceChildren();
  for (const symbol of availableCoins.filter((symbol) => !manualBlacklistedCoins.includes(symbol))) {
    const option = document.createElement('option');
    option.value = symbol;
    elements.botBlacklistOptions.append(option);
  }
  elements.botBlacklistInput.disabled = blacklistControlBusy;
  const requestedSymbol = elements.botBlacklistInput.value.trim().toUpperCase();
  const canAddToBlacklist = availableCoins.includes(requestedSymbol)
    && !manualBlacklistedCoins.includes(requestedSymbol);
  elements.botAddBlacklist.disabled = blacklistControlBusy || !canAddToBlacklist;
  elements.botAddBlacklist.textContent = blacklistControlBusy ? 'Применение…' : 'Заблокировать';
  const activeCoinIsBlacklisted = (trading.activePositions ?? (trading.activePosition ? [trading.activePosition] : []))
    .some((position) => blacklistedCoins.includes(position.coinSymbol.toUpperCase()));
  elements.botBlacklistStatus.textContent = blacklistControlBusy
    ? 'Обновляем blacklist…'
    : activeCoinIsBlacklisted
      ? 'Новые входы заблокированы; существующая позиция продолжает безопасно сопровождаться.'
      : `Ручных блокировок: ${manualBlacklistedCoins.length}; временных автоматических: ${autoBlacklistedCoins.length}.`;

  renderAutoBlacklistSettings(trading, snapshot);

  const activePositions = trading.activePositions ?? (trading.activePosition ? [trading.activePosition] : []);
  const activeMetrics = trading.activePositionMetricsList ?? (trading.activePositionMetrics
    ? [trading.activePositionMetrics]
    : []);
  elements.botPositionCount.textContent = `${activePositions.length}/${trading.maxConcurrentPositions ?? 1}`;
  if (activePositions.length > 0) {
    const focusedInput = document.activeElement instanceof HTMLInputElement
      ? document.activeElement
      : undefined;
    const focusedTargetId = focusedInput?.dataset.positionExitTarget;
    const focusedRescueId = focusedInput?.dataset.positionRescueTolerance;
    const focusedScaleId = focusedInput?.dataset.positionScaleNotional;
    const focusedSelection = document.activeElement instanceof HTMLInputElement
      ? document.activeElement.selectionStart
      : null;
    const cards = activePositions.map((position) => createActivePositionCard(
      snapshot,
      trading,
      position,
      activeMetrics.find((metrics) => metrics.positionId === position.id),
    ));
    elements.botPosition.className = 'active-position-list';
    elements.botPosition.replaceChildren(...cards);
    if (focusedTargetId) {
      const replacement = elements.botPosition.querySelector(`[data-position-exit-target="${CSS.escape(focusedTargetId)}"]`);
      replacement?.focus();
      if (replacement instanceof HTMLInputElement && focusedSelection !== null) {
        replacement.setSelectionRange(focusedSelection, focusedSelection);
      }
    } else if (focusedRescueId) {
      const replacement = elements.botPosition.querySelector(`[data-position-rescue-tolerance="${CSS.escape(focusedRescueId)}"]`);
      replacement?.focus();
      if (replacement instanceof HTMLInputElement && focusedSelection !== null) {
        replacement.setSelectionRange(focusedSelection, focusedSelection);
      }
    } else if (focusedScaleId) {
      const replacement = elements.botPosition.querySelector(`[data-position-scale-notional="${CSS.escape(focusedScaleId)}"]`);
      replacement?.focus();
      if (replacement instanceof HTMLInputElement && focusedSelection !== null) {
        replacement.setSelectionRange(focusedSelection, focusedSelection);
      }
    }
  } else {
    elements.botPosition.className = 'empty-state';
    elements.botPosition.textContent = 'Позиции отсутствуют';
  }

  const signalFragment = document.createDocumentFragment();
  const signals = trading.recentSignals ?? [];
  if (signals.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.textContent = 'Сигналы с выбранных бирж пока не зафиксированы';
    signalFragment.append(empty);
  } else {
    const reasonLabels = {
      'sanity-limit': 'Дельта выше sanity-limit',
      'below-entry-threshold': 'Дельта ниже порога',
      'below-min-profit': 'Прибыль ниже цели',
      'low-volume': 'Недостаточный 24ч объём',
      'insufficient-size': 'Размер ниже минимума',
      'insufficient-depth': 'Недостаточная глубина',
      'excessive-slippage': 'Проскальзывание',
      'non-positive-edge': 'Неположительный edge',
      'unsafe-unwind': 'Небезопасный обратный выход',
      infrastructure: 'Ошибка инфраструктуры',
      stale: 'Устаревшие данные',
      blacklisted: 'Blacklist',
      'watch-expired': 'Наблюдение истекло',
      'slot-unavailable': 'Слот недоступен',
      'duplicate-position': 'Позиция уже открыта',
      'execution-failed': 'Ошибка исполнения',
      unknown: 'Прочая причина',
    };
    for (const signal of signals.slice(0, 20)) {
      const item = document.createElement('div');
      item.className = 'signal-item';
      appendText(item, 'signal-time', formatSignalTime(signal.detectedAt ?? signal.updatedAt));
      appendText(item, 'signal-symbol', signal.coinSymbol);
      appendText(item, 'signal-direction', `${signal.spotExchangeKey} → ${signal.futuresExchangeKey}`);
      appendText(
        item,
        'signal-spread',
        formatPercent(signal.status === 'watching'
          ? signal.trailingCurrentSpreadPercent
          : signal.executableSpreadPercent ?? signal.rawSpreadPercent),
      );
      let sizeText = '—';
      let netText = '—';
      if (Number(signal.spotEntryNotionalUsdt) > 0 && Number(signal.futuresEntryNotionalUsdt) > 0) {
        sizeText = `${formatLegNotional(signal.spotEntryNotionalUsdt)} / ${formatLegNotional(signal.futuresEntryNotionalUsdt)}`;
        const expectedProfit = Math.min(
          Number(signal.spotEntryNotionalUsdt),
          Number(signal.futuresEntryNotionalUsdt),
        ) * Number(signal.netEdgePercent ?? 0) / 100;
        if (Number.isFinite(expectedProfit) && ['eligible', 'watching', 'opened', 'approved'].includes(signal.status)) {
          netText = formatUsdt(expectedProfit);
        }
      }
      appendText(item, 'signal-size', sizeText);
      appendText(item, 'signal-net', netText);
      if (signal.status === 'watching') {
        item.title = `Пик ${formatPercent(signal.trailingPeakSpreadPercent)} · сейчас ${formatPercent(signal.trailingCurrentSpreadPercent)}`
          + ` · откат ${formatPercent(signal.trailingDropPercent)} · подтверждение ${signal.trailingConfirmations ?? 0}/${trading.trailingEntryReversalConfirmations ?? 2}`;
      }
      const statusLabels = {
        candidate: 'candidate',
        checking: 'checking',
        watching: 'watching',
        rejected: 'reject',
        eligible: 'approve',
        opened: 'approve',
        approved: 'approve',
        expired: 'expired',
      };
      item.dataset.status = signal.status;
      appendText(item, `signal-status status-${signal.status}`, statusLabels[signal.status] ?? signal.status);
      const reason = signal.reasonCode ? reasonLabels[signal.reasonCode] : signal.reason;
      appendText(item, 'signal-reason', reason ?? (signal.status === 'watching' ? 'Ожидание разворота' : '—'));
      if (signal.reason) item.title = signal.reason;
      signalFragment.append(item);
    }
  }
  elements.botSignals.replaceChildren(signalFragment);
}

function renderSettings(snapshot) {
  const settings = snapshot.settings;
  if (!settings) {
    elements.settingsRestartBadge.textContent = 'ОЖИДАЕТ АКТИВАЦИИ';
    elements.credentialExchange.disabled = true;
    elements.credentialApiKey.disabled = true;
    elements.credentialSecret.disabled = true;
    elements.credentialPassword.disabled = true;
    elements.credentialSave.disabled = true;
    elements.credentialStatus.textContent = 'Backend настроек активируется после безопасного перезапуска текущей симуляции.';
    return;
  }
  const supported = settings.supportedExchangeIds ?? [];
  const selectedExchange = elements.credentialExchange.value;
  elements.credentialExchange.replaceChildren();
  for (const id of supported) {
    const option = document.createElement('option');
    option.value = id;
    option.textContent = id.toUpperCase();
    elements.credentialExchange.append(option);
  }
  if (supported.includes(selectedExchange)) elements.credentialExchange.value = selectedExchange;

  elements.settingsRestartBadge.textContent = settings.restartRequired
    ? 'ТРЕБУЕТСЯ ПЕРЕЗАПУСК'
    : 'КОНФИГУРАЦИЯ ПРИМЕНЕНА';
  elements.settingsRestartBadge.dataset.pending = String(settings.restartRequired);
  elements.credentialExchange.disabled = credentialControlBusy;
  elements.credentialApiKey.disabled = credentialControlBusy;
  elements.credentialSecret.disabled = credentialControlBusy;
  elements.credentialPassword.disabled = credentialControlBusy;
  elements.credentialSave.disabled = credentialControlBusy
    || !elements.credentialExchange.value
    || !elements.credentialApiKey.value.trim()
    || !elements.credentialSecret.value.trim();
  elements.credentialSave.textContent = credentialControlBusy ? 'Сохранение…' : 'Сохранить доступ';

  elements.credentialList.replaceChildren();
  const configured = settings.configuredExchanges ?? [];
  if (configured.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.textContent = 'API-доступы пока не настроены';
    elements.credentialList.append(empty);
  } else {
    for (const item of configured) {
      const row = document.createElement('div');
      row.className = 'credential-row';
      const main = document.createElement('div');
      main.className = 'credential-row-main';
      const name = document.createElement('strong');
      name.textContent = item.exchangeId.toUpperCase();
      const meta = document.createElement('span');
      meta.textContent = `${item.source === 'local-env' ? '.env' : 'системное окружение'}`
        + `${item.hasPassword ? ' · passphrase задан' : ''}`
        + `${item.restartRequired ? ' · ожидает перезапуска' : ''}`;
      main.append(name, meta);
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'control-button danger';
      remove.dataset.removeExchangeCredentials = item.exchangeId;
      remove.textContent = 'Удалить доступ';
      remove.disabled = credentialControlBusy || item.source === 'environment';
      remove.title = item.source === 'environment'
        ? 'Системные переменные окружения нельзя удалить из dashboard.'
        : 'Удалить локальные значения из .env после подтверждения.';
      row.append(main, remove);
      elements.credentialList.append(row);
    }
  }
  elements.credentialStatus.textContent = credentialControlBusy
    ? 'Обновляем локальную конфигурацию…'
    : settings.restartRequired
      ? 'Изменения сохранены, но текущие private clients не меняются. Выполните безопасный перезапуск после закрытия позиций.'
      : `Настроено API-доступов: ${configured.length}. В Live можно наблюдать только эти биржи.`;
}

function renderMarketExchangeManager(snapshot) {
  const marketView = activeView === 'prices' || activeView === 'deltas' ? activeView : null;
  elements.marketExchangeManager.hidden = marketView === null;
  if (!marketView) return;

  const selectedIds = marketViewExchangeIds(snapshot, marketView);
  const availableIds = snapshot.marketViews?.availableExchanges ?? selectedIds;
  const remainingIds = availableIds.filter((id) => !selectedIds.includes(id));
  const preferredId = marketExchangeSelectionByView.get(marketView)
    ?? elements.marketExchangeSelect.value;
  const changesAllowed = (snapshot.marketViews?.changesAllowed ?? true) && !marketExchangeControlBusy;
  elements.marketExchangeTitle.textContent = marketView === 'prices'
    ? 'Биржи таблицы «Цены»'
    : 'Биржи таблицы «Дельты Spot / Futures»';
  elements.marketExchangeCount.textContent = `${selectedIds.length} · без лимита`;
  elements.marketExchanges.replaceChildren();

  for (const id of selectedIds) {
    const chip = document.createElement('span');
    chip.className = 'exchange-chip';
    appendText(chip, 'exchange-chip-label', id.toUpperCase());
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.dataset.removeMarketExchange = id;
    remove.setAttribute('aria-label', `Убрать ${id.toUpperCase()} из текущей таблицы`);
    remove.title = selectedIds.length <= 1
      ? 'В таблице должна остаться хотя бы одна биржа'
      : `Убрать ${id.toUpperCase()} только из текущей таблицы`;
    remove.textContent = '×';
    remove.disabled = !changesAllowed || selectedIds.length <= 1;
    chip.append(remove);
    elements.marketExchanges.append(chip);
  }

  elements.marketExchangeSelect.replaceChildren();
  if (remainingIds.length === 0) {
    const option = document.createElement('option');
    option.value = '';
    option.textContent = 'Все биржи добавлены';
    elements.marketExchangeSelect.append(option);
  } else {
    for (const id of remainingIds) {
      const option = document.createElement('option');
      option.value = id;
      option.textContent = id.toUpperCase();
      elements.marketExchangeSelect.append(option);
    }
  }
  const selectedId = remainingIds.includes(preferredId)
    ? preferredId
    : remainingIds[0] ?? '';
  elements.marketExchangeSelect.value = selectedId;
  if (selectedId) marketExchangeSelectionByView.set(marketView, selectedId);
  else marketExchangeSelectionByView.delete(marketView);
  elements.marketExchangeSelect.disabled = !changesAllowed || remainingIds.length === 0;
  elements.marketAddExchange.disabled = elements.marketExchangeSelect.disabled;
  elements.marketAddExchange.textContent = marketExchangeControlBusy ? 'Подключение…' : 'Добавить';
  elements.marketExchangeStatus.textContent = marketExchangeControlBusy
    ? 'Подключаем публичные Spot/Futures потоки выбранной биржи…'
    : 'Список относится только к этой таблице. Торговый бот и сопровождение активных позиций не меняются.';
}

function updateViewMeta(snapshot) {
  const viewExchanges = exchangesForMarketView(snapshot, activeView);
  const spots = viewExchanges.filter((exchange) => exchange.marketType === 'spot');
  const futures = viewExchanges.filter((exchange) => exchange.marketType === 'swap');

  if (activeView === 'deltas') {
    elements.title.textContent = 'Дельты Spot / Futures';
    elements.subtitle.textContent = `${snapshot.rows.length} монет · ${spots.length} Spot × ${futures.length} Futures · ${snapshot.rows.length * spots.length * futures.length} дельт`;
    elements.caption.textContent = 'Дельты между Spot ask по горизонтали и Futures bid по вертикали';
  } else if (activeView === 'prices') {
    elements.title.textContent = `Цены топ‑${snapshot.rows.length} монет`;
    elements.subtitle.textContent = `${snapshot.rows.length} монет · ${viewExchanges.length / 2} бирж · ${viewExchanges.length} рынков · bid / ask`;
    elements.caption.textContent = 'Актуальные bid и ask топовых криптовалют на Spot и Futures рынках';
  } else if (activeView === 'bot') {
    elements.title.textContent = 'Торговое ядро';
    elements.subtitle.textContent = 'Режим, риск-контроль, позиция и журнал сигналов';
    elements.caption.textContent = 'Состояние торгового бота';
  } else if (activeView === 'statistics') {
    elements.title.textContent = 'Статистика';
    elements.subtitle.textContent = 'Сделки, часовая equity и прибыльность маршрутов';
    elements.caption.textContent = 'Статистика торгового бота';
  } else {
    elements.title.textContent = 'Настройки';
    elements.subtitle.textContent = 'Оформление, API-доступы бирж и безопасная конфигурация Live';
    elements.caption.textContent = 'Настройки торгового бота';
  }

  const botView = activeView === 'bot';
  const statisticsView = activeView === 'statistics';
  const settingsView = activeView === 'settings';
  elements.toolbarControls.hidden = botView || statisticsView || settingsView;
  renderMarketExchangeManager(snapshot);
  elements.tableScroll.hidden = botView || statisticsView || settingsView;
  elements.matrixFooter.hidden = botView || statisticsView || settingsView;
  elements.botPanel.hidden = !botView;
  elements.statisticsPanel.hidden = !statisticsView;
  elements.settingsPanel.hidden = !settingsView;

  for (const tab of elements.viewTabs) {
    const selected = tab.dataset.view === activeView;
    tab.classList.toggle('is-active', selected);
    tab.setAttribute('aria-selected', String(selected));
  }
}

function render(snapshot) {
  latestSnapshot = snapshot;
  renderFeedHealth(snapshot.marketHealth);
  const summary = snapshot.summary;
  elements.live.textContent = String(summary.live);
  elements.stale.textContent = String(summary.stale);
  elements.unavailable.textContent = String(summary.unavailable);
  elements.errors.textContent = String(summary.error);
  elements.source.textContent = snapshot.source;
  const entryFilterOption = [...elements.filter.options].find((option) => option.value === 'entry');
  if (entryFilterOption) {
    entryFilterOption.textContent = `Дельта ≥ ${formatPercent(snapshot.trading?.entryThresholdPercent ?? 0.55)}`;
  }
  elements.lastUpdate.textContent = `Последнее обновление: ${new Date(snapshot.serverTime).toLocaleTimeString('ru-RU')}`;

  if (snapshot.warning) {
    elements.warning.hidden = false;
    elements.warning.textContent = snapshot.warning;
  } else {
    elements.warning.hidden = true;
    elements.warning.textContent = '';
  }

  updateViewMeta(snapshot);
  renderBot(snapshot);
  if (snapshot.trading) renderStatistics(snapshot.trading);
  renderSettings(snapshot);
  if (activeView === 'prices' || activeView === 'deltas') renderTable(snapshot);
}

function renderFeedHealth(health) {
  const label = document.getElementById('feed-health-label');
  const rows = document.getElementById('feed-health-roles');
  if (!label || !rows || !health) return;
  const healthy = health.roles.filter(r => r.groups.length && r.groups.every(g => g.state === 'streaming') && r.summary.live > 0).length;
  label.textContent = `Все источники: ${healthy}/${health.roles.length} ролей передают данные · свежих BBO ${health.summary.live} · ошибок ${health.summary.error} · устаревших ${health.summary.stale}`;
  if (!document.getElementById('feed-diagnostics').open) return;
  const fragment = document.createDocumentFragment();
  for (const role of health.roles) {
    const row = document.createElement('div'); row.className = 'feed-health-row';
    const confirmed = role.groups.reduce((n,g) => n + g.confirmed,0);
    const failures = role.groups.filter(g => g.state !== 'streaming');
    const error = role.error || failures.find(g => g.error)?.error;
    const nextRetry = role.retryAt || failures.find(g => g.retryAt)?.retryAt;
    // All upstream messages are plain text, never HTML.
    row.textContent = `${role.exchangeKey} · ${role.channel} · ${role.state}${role.qualified ? '' : ' (профиль не квалифицирован)'} · свежих ${role.summary.live}/${role.subscribed} · подтверждено данными ${confirmed} · групп ${role.groups.length} · очередь ${role.publicQueue}${error ? ' · ' + error : ''}${nextRetry > Date.now() ? ' · повтор ' + new Date(nextRetry).toLocaleTimeString('ru-RU') : ''}`;
    fragment.append(row);
  }
  rows.replaceChildren(fragment);
}

async function loadControlToken() {
  const response = await fetch('/api/control/bootstrap', { cache: 'no-store' });
  if (!response.ok) throw new Error('Не удалось получить управляющий токен');
  const body = await response.json();
  controlToken = body.token;
}

async function control(path, body, mayRefreshToken = true) {
  if (!controlToken) await loadControlToken();
  const response = await fetch(`/api/control/${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Control-Token': controlToken,
    },
    body: JSON.stringify(body),
  });

  if (response.status === 403 && mayRefreshToken) {
    controlToken = undefined;
    return control(path, body, false);
  }

  const contentType = response.headers.get('content-type') ?? '';
  const raw = await response.text();
  let result;
  if (contentType.includes('application/json')) {
    try {
      result = raw ? JSON.parse(raw) : {};
    } catch {
      throw new Error(`Сервер вернул повреждённый JSON (HTTP ${response.status}).`);
    }
  } else {
    throw new Error(
      `Сервер управления вернул HTTP ${response.status} вместо JSON. Обновите страницу и повторите действие.`,
    );
  }
  if (!response.ok) throw new Error(result.error ?? 'Управляющий запрос отклонён');
  return result;
}

elements.search.addEventListener('input', () => latestSnapshot && renderTable(latestSnapshot));
elements.filter.addEventListener('change', () => latestSnapshot && renderTable(latestSnapshot));
elements.themeSelect.addEventListener('change', () => applyTheme(elements.themeSelect.value, true));
systemThemeQuery.addEventListener('change', () => {
  if (document.documentElement.dataset.themePreference === 'system') applyTheme('system');
});
for (const tab of elements.viewTabs) {
  tab.addEventListener('click', () => {
    activeView = tab.dataset.view;
    if (latestSnapshot) render(latestSnapshot);
  });
}

elements.botModeSelect.addEventListener('change', async () => {
  try {
    await control('mode', { mode: elements.botModeSelect.value });
  } catch (error) {
    window.alert(error instanceof Error ? error.message : String(error));
    if (latestSnapshot) renderBot(latestSnapshot);
  }
});

elements.botToggleEntries.addEventListener('click', async () => {
  if (!latestSnapshot?.trading) return;
  const enabled = !latestSnapshot.trading.entriesEnabled;
  if (enabled && latestSnapshot.trading.mode === 'paper') {
    const confirmed = window.confirm('Включить автоматические PAPER-сделки? Реальные ордера отправляться не будут.');
    if (!confirmed) return;
  }
  try {
    await control('entries', { enabled });
  } catch (error) {
    window.alert(error instanceof Error ? error.message : String(error));
  }
});

elements.botSafeExit.addEventListener('click', async () => {
  const count = latestSnapshot?.trading?.activePositions?.length
    ?? (latestSnapshot?.trading?.activePosition ? 1 : 0);
  const confirmed = window.confirm(count > 1
    ? `Остановить новые входы и последовательно закрыть все активные позиции (${count})?`
    : 'Запросить контролируемое закрытие активной позиции?');
  if (!confirmed) return;
  try {
    await control('exit', {});
  } catch (error) {
    window.alert(error instanceof Error ? error.message : String(error));
  }
});

elements.botPosition.addEventListener('click', async (event) => {
  const target = event.target instanceof Element
    ? event.target.closest('[data-safe-exit-position], [data-save-position-exit-target], [data-toggle-position-rescue], [data-toggle-position-scale], [data-force-position-scale]')
    : null;
  const targetSaveId = target?.dataset.savePositionExitTarget;
  if (targetSaveId) {
    const value = positionExitTargetDrafts.get(targetSaveId)
      ?? target.closest('.position-card')?.querySelector('[data-position-exit-target]')?.value;
    if (value === undefined || positionExitTargetBusy.has(targetSaveId)) return;
    const metrics = latestSnapshot?.trading?.activePositionMetricsList?.find(
      (item) => item.positionId === targetSaveId,
    ) ?? latestSnapshot?.trading?.activePositionMetrics;
    if (
      Number.isFinite(Number(metrics?.exitSpreadPercent))
      && Number(metrics.exitSpreadPercent) <= Number(value)
      && !window.confirm('Текущая дельта уже достигла этой цели. Сохранение может запустить закрытие позиции на следующем торговом цикле. Продолжить?')
    ) return;
    positionExitTargetBusy.add(targetSaveId);
    if (latestSnapshot) renderBot(latestSnapshot);
    try {
      const result = await control('position-exit-target', { positionId: targetSaveId, value: String(value) });
      positionExitTargetDrafts.delete(targetSaveId);
      if (latestSnapshot) latestSnapshot = { ...latestSnapshot, trading: result.trading };
    } catch (error) {
      window.alert(error instanceof Error ? error.message : String(error));
    } finally {
      positionExitTargetBusy.delete(targetSaveId);
      if (latestSnapshot) renderBot(latestSnapshot);
    }
    return;
  }
  const rescuePositionId = target?.dataset.togglePositionRescue;
  if (rescuePositionId) {
    if (positionRescueBusy.has(rescuePositionId)) return;
    const position = latestSnapshot?.trading?.activePositions?.find((item) => item.id === rescuePositionId);
    if (!position) return;
    const tolerance = positionRescueToleranceDrafts.get(rescuePositionId)
      ?? target.closest('.position-card')?.querySelector('[data-position-rescue-tolerance]')?.value;
    const requestedTolerance = Number(tolerance);
    if (!Number.isFinite(requestedTolerance) || requestedTolerance < 0 || requestedTolerance > 100000) return;
    const toleranceChanged = requestedTolerance !== Number(position.rescuePnlToleranceUsdt ?? 0.1);
    const enabled = position.rescueExitEnabled === true && !toleranceChanged ? false : true;
    const metrics = latestSnapshot?.trading?.activePositionMetricsList?.find(
      (item) => item.positionId === rescuePositionId,
    );
    if (enabled) {
      const currentPnl = Number(metrics?.netPnlUsdt);
      const closesImmediately = metrics?.fundingSource !== 'unavailable'
        && Number.isFinite(currentPnl)
        && currentPnl >= -requestedTolerance;
      const message = closesImmediately
        ? `Текущий net PnL уже не ниже −${requestedTolerance} USDT. Сейв может закрыть ${position.coinSymbol} на следующем торговом цикле. Продолжить?`
        : `Включить сейв для ${position.coinSymbol}? Обычная цель дельты будет на паузе; бот дождётся net PnL не ниже −${requestedTolerance} USDT. Ручное закрытие и hard-risk блокировки сохраняются.`;
      if (!window.confirm(message)) return;
    }
    positionRescueBusy.add(rescuePositionId);
    if (latestSnapshot) renderBot(latestSnapshot);
    try {
      const result = await control('position-rescue', {
        positionId: rescuePositionId,
        enabled,
        toleranceUsdt: String(tolerance),
      });
      positionRescueToleranceDrafts.delete(rescuePositionId);
      if (latestSnapshot) latestSnapshot = { ...latestSnapshot, trading: result.trading };
    } catch (error) {
      window.alert(error instanceof Error ? error.message : String(error));
    } finally {
      positionRescueBusy.delete(rescuePositionId);
      if (latestSnapshot) renderBot(latestSnapshot);
    }
    return;
  }
  const forceScalePositionId = target?.dataset.forcePositionScale;
  if (forceScalePositionId) {
    if (positionScaleBusy.has(forceScalePositionId)) return;
    const position = latestSnapshot?.trading?.activePositions?.find((item) => item.id === forceScalePositionId);
    if (!position) return;
    const maxLegNotionalUsdt = positionScaleNotionalDrafts.get(forceScalePositionId)
      ?? target.closest('.position-card')?.querySelector('[data-position-scale-notional]')?.value;
    if (!Number.isFinite(Number(maxLegNotionalUsdt)) || Number(maxLegNotionalUsdt) <= 0) return;
    positionScaleBusy.add(forceScalePositionId);
    if (latestSnapshot) renderBot(latestSnapshot);
    try {
      const previewResult = await control('position-scale-preview', {
        positionId: forceScalePositionId,
        maxLegNotionalUsdt: String(maxLegNotionalUsdt),
      });
      const preview = previewResult.preview;
      const message = [
        `Долить ${preview.coinSymbol} сейчас?`,
        `${preview.spotDirection} / ${preview.futuresDirection}`,
        `Ноги: ${formatLegNotional(preview.spotEntryNotionalUsdt)} / ${formatLegNotional(preview.futuresEntryNotionalUsdt)}`,
        `Исполнимая дельта: ${formatPercent(preview.executableSpreadPercent)}`,
        `Ожидаемый net: ${formatUsdt(preview.expectedNetProfitUsdt)}`,
        `Новая blended entry-дельта: ${formatPercent(preview.newBlendedEntrySpreadPercent)}`,
        'Будут повторно проверены свежие стаканы, балансы и все защитные ограничения.',
      ].join('\n');
      let confirmationPhrase;
      if (preview.mode === 'live') {
        confirmationPhrase = window.prompt(`${message}\n\nДля LIVE введите дословно:\n${preview.confirmationPhrase}`);
        if (confirmationPhrase !== preview.confirmationPhrase) return;
      } else if (!window.confirm(message)) return;
      const result = await control('position-scale-confirm', {
        confirmationId: preview.confirmationId,
        ...(confirmationPhrase ? { confirmationPhrase } : {}),
      });
      positionScaleNotionalDrafts.delete(forceScalePositionId);
      if (latestSnapshot) latestSnapshot = { ...latestSnapshot, trading: result.trading };
    } catch (error) {
      window.alert(error instanceof Error ? error.message : String(error));
    } finally {
      positionScaleBusy.delete(forceScalePositionId);
      if (latestSnapshot) renderBot(latestSnapshot);
    }
    return;
  }
  const scalePositionId = target?.dataset.togglePositionScale;
  if (scalePositionId) {
    if (positionScaleBusy.has(scalePositionId)) return;
    const position = latestSnapshot?.trading?.activePositions?.find((item) => item.id === scalePositionId);
    if (!position) return;
    const maxLegNotionalUsdt = positionScaleNotionalDrafts.get(scalePositionId)
      ?? target.closest('.position-card')?.querySelector('[data-position-scale-notional]')?.value;
    const requestedNotional = Number(maxLegNotionalUsdt);
    if (!Number.isFinite(requestedNotional) || requestedNotional <= 0) return;
    const scaleActive = position.scaleState === 'armed' || position.scaleState === 'tracking';
    const changed = requestedNotional !== Number(position.scaleMaxLegNotionalUsdt ?? requestedNotional);
    const enabled = scaleActive && !changed ? false : true;
    if (enabled) {
      const message = `Вооружить статистический долив ${position.coinSymbol} максимум на ${requestedNotional} USDT для каждой ноги? `
        + 'Это не перенос collateral: после накопления статистики, локального пика и повторного полного assessment бот купит дополнительный Spot и откроет такой же дополнительный Futures Short.';
      if (!window.confirm(message)) return;
    }
    positionScaleBusy.add(scalePositionId);
    if (latestSnapshot) renderBot(latestSnapshot);
    try {
      const result = await control('position-scale', {
        positionId: scalePositionId,
        enabled,
        maxLegNotionalUsdt: String(maxLegNotionalUsdt),
      });
      positionScaleNotionalDrafts.delete(scalePositionId);
      if (latestSnapshot) latestSnapshot = { ...latestSnapshot, trading: result.trading };
    } catch (error) {
      window.alert(error instanceof Error ? error.message : String(error));
    } finally {
      positionScaleBusy.delete(scalePositionId);
      if (latestSnapshot) renderBot(latestSnapshot);
    }
    return;
  }
  const positionId = target?.dataset.safeExitPosition;
  if (!positionId) return;
  const position = latestSnapshot?.trading?.activePositions?.find((item) => item.id === positionId)
    ?? (latestSnapshot?.trading?.activePosition?.id === positionId
      ? latestSnapshot.trading.activePosition
      : undefined);
  const confirmed = window.confirm(
    `Остановить новые входы и контролируемо закрыть позицию ${position?.coinSymbol ?? positionId}?`,
  );
  if (!confirmed) return;
  try {
    await control('exit', { positionId });
  } catch (error) {
    window.alert(error instanceof Error ? error.message : String(error));
  }
});

elements.botPosition.addEventListener('input', (event) => {
  const targetInput = event.target instanceof HTMLInputElement
    ? event.target.closest('[data-position-exit-target]')
    : null;
  const targetPositionId = targetInput?.dataset.positionExitTarget;
  if (targetPositionId) {
    positionExitTargetDrafts.set(targetPositionId, targetInput.value);
    const save = targetInput.closest('.position-card')?.querySelector('[data-save-position-exit-target]');
    const position = latestSnapshot?.trading?.activePositions?.find((item) => item.id === targetPositionId)
      ?? latestSnapshot?.trading?.activePosition;
    const requested = Number(targetInput.value);
    const current = Number(position?.exitThresholdPercent ?? latestSnapshot?.trading?.exitThresholdPercent);
    if (save instanceof HTMLButtonElement) {
      save.disabled = !Number.isFinite(requested) || requested < -10 || requested > 10 || requested === current;
    }
    return;
  }
  const rescueInput = event.target instanceof HTMLInputElement
    ? event.target.closest('[data-position-rescue-tolerance]')
    : null;
  const rescuePositionId = rescueInput?.dataset.positionRescueTolerance;
  if (rescuePositionId) {
    positionRescueToleranceDrafts.set(rescuePositionId, rescueInput.value);
    const toggle = rescueInput.closest('.position-card')?.querySelector('[data-toggle-position-rescue]');
    const position = latestSnapshot?.trading?.activePositions?.find((item) => item.id === rescuePositionId);
    const requested = Number(rescueInput.value);
    const changed = requested !== Number(position?.rescuePnlToleranceUsdt ?? 0.1);
    if (toggle instanceof HTMLButtonElement) {
      toggle.disabled = !Number.isFinite(requested) || requested < 0 || requested > 100000;
      toggle.textContent = position?.rescueExitEnabled === true && changed
        ? 'Обновить'
        : position?.rescueExitEnabled === true ? 'Отменить сейв' : 'Засейвить';
    }
    return;
  }
  const scaleInput = event.target instanceof HTMLInputElement
    ? event.target.closest('[data-position-scale-notional]')
    : null;
  const scalePositionId = scaleInput?.dataset.positionScaleNotional;
  if (scalePositionId) {
    positionScaleNotionalDrafts.set(scalePositionId, scaleInput.value);
    const toggle = scaleInput.closest('.position-card')?.querySelector('[data-toggle-position-scale]');
    const position = latestSnapshot?.trading?.activePositions?.find((item) => item.id === scalePositionId);
    const requested = Number(scaleInput.value);
    const changed = requested !== Number(position?.scaleMaxLegNotionalUsdt ?? requested);
    const active = position?.scaleState === 'armed' || position?.scaleState === 'tracking';
    if (toggle instanceof HTMLButtonElement) {
      toggle.disabled = !Number.isFinite(requested)
        || requested < Number(scaleInput.min)
        || requested > Number(scaleInput.max);
      toggle.textContent = active && changed
        ? 'Обновить ожидание'
        : active ? 'Отменить ожидание' : 'Добавить маржи';
    }
  }
});

async function autoApplySizingSettings() {
  if (!latestSnapshot?.trading || notionalControlBusy || minNotionalControlBusy) return;
  const trading = latestSnapshot.trading;
  const maxEditable = !elements.paperLegNotional.disabled;
  const minEditable = !elements.minEntryNotional.disabled;
  const desiredMax = Number(elements.paperLegNotional.value);
  const desiredMin = Number(elements.minEntryNotional.value);
  const currentMax = Number(trading.paperLegNotionalUsdt);
  const currentMin = Number(trading.minEntryNotionalUsdt);
  const maxChanged = maxEditable && Number.isFinite(desiredMax) && desiredMax !== currentMax;
  const minChanged = minEditable && Number.isFinite(desiredMin) && desiredMin !== currentMin;
  const statusButton = elements.paperLegNotionalSave;
  if ((maxEditable && (!elements.paperLegNotional.checkValidity() || !Number.isFinite(desiredMax)))
    || (minEditable && (!elements.minEntryNotional.checkValidity() || !Number.isFinite(desiredMin)))) {
    setAutoApplyState(statusButton, 'invalid', 'Проверьте допустимый диапазон');
    return;
  }
  if (maxEditable && minEditable && desiredMin > desiredMax) {
    setAutoApplyState(statusButton, 'invalid', 'Минимальный вход не может быть выше максимума ноги');
    return;
  }
  if (!maxChanged && !minChanged) {
    setAutoApplyState(statusButton, 'saved', 'Изменения уже применены');
    return;
  }
  notionalControlBusy = maxChanged;
  minNotionalControlBusy = minChanged;
  setAutoApplyState(statusButton, 'saving', 'Применяю лимиты…');
  renderBot(latestSnapshot);
  try {
    const operations = [];
    if (maxChanged && minChanged && desiredMax < currentMax) {
      operations.push(['min-entry-notional', { value: String(desiredMin) }]);
      operations.push(['paper-notional', { value: String(desiredMax) }]);
    } else {
      if (maxChanged) operations.push(['paper-notional', { value: String(desiredMax) }]);
      if (minChanged) operations.push(['min-entry-notional', { value: String(desiredMin) }]);
    }
    for (const [endpoint, payload] of operations) {
      const result = await control(endpoint, payload);
      latestSnapshot = { ...latestSnapshot, trading: result.trading };
    }
    setAutoApplyState(statusButton, 'saved', 'Сохранено');
  } catch (error) {
    setAutoApplyState(statusButton, 'error', 'Не удалось применить');
    window.alert(error instanceof Error ? error.message : String(error));
  } finally {
    notionalControlBusy = false;
    minNotionalControlBusy = false;
    if (latestSnapshot?.trading) renderBot(latestSnapshot);
  }
}

for (const input of [elements.paperLegNotional, elements.minEntryNotional]) {
  input.addEventListener('input', () => {
    scheduleAutoApplyAction('sizing-settings', elements.paperLegNotionalSave, autoApplySizingSettings);
  });
  input.addEventListener('change', () => {
    scheduleAutoApplyAction('sizing-settings', elements.paperLegNotionalSave, autoApplySizingSettings, 150);
  });
}

async function autoApplyMaxConcurrentPositions() {
  if (!latestSnapshot?.trading || maxConcurrentPositionsControlBusy) return;
  const desired = Number(elements.maxConcurrentPositions.value);
  const current = Number(latestSnapshot.trading.maxConcurrentPositions ?? 1);
  if (!elements.maxConcurrentPositions.checkValidity() || !Number.isSafeInteger(desired)) {
    setAutoApplyState(elements.maxConcurrentPositionsSave, 'invalid', 'Укажите допустимое целое количество позиций');
    return;
  }
  if (desired === current) {
    setAutoApplyState(elements.maxConcurrentPositionsSave, 'saved', 'Изменения уже применены');
    return;
  }
  maxConcurrentPositionsControlBusy = true;
  setAutoApplyState(elements.maxConcurrentPositionsSave, 'saving', 'Применяю лимит позиций…');
  renderBot(latestSnapshot);
  try {
    const result = await control('max-concurrent-positions', { value: String(desired) });
    latestSnapshot = { ...latestSnapshot, trading: result.trading };
    setAutoApplyState(elements.maxConcurrentPositionsSave, 'saved', 'Сохранено');
  } catch (error) {
    setAutoApplyState(elements.maxConcurrentPositionsSave, 'error', 'Не удалось применить');
    window.alert(error instanceof Error ? error.message : String(error));
  } finally {
    maxConcurrentPositionsControlBusy = false;
    if (latestSnapshot?.trading) renderBot(latestSnapshot);
  }
}

elements.maxConcurrentPositions.addEventListener('input', () => {
  scheduleAutoApplyAction(
    'max-concurrent-positions',
    elements.maxConcurrentPositionsSave,
    autoApplyMaxConcurrentPositions,
  );
});
elements.maxConcurrentPositions.addEventListener('change', () => {
  scheduleAutoApplyAction(
    'max-concurrent-positions',
    elements.maxConcurrentPositionsSave,
    autoApplyMaxConcurrentPositions,
    150,
  );
});
elements.maxConcurrentPositionsSave.addEventListener('click', () => {
  void autoApplyMaxConcurrentPositions();
});

elements.paperLegNotionalSave.addEventListener('click', async () => {
  if (notionalControlBusy) return;
  const value = elements.paperLegNotional.value.trim();
  notionalControlBusy = true;
  if (latestSnapshot?.trading) renderBot(latestSnapshot);
  try {
    const result = await control('paper-notional', { value });
    if (latestSnapshot) {
      latestSnapshot = { ...latestSnapshot, trading: result.trading };
      renderBot(latestSnapshot);
    }
  } catch (error) {
    window.alert(error instanceof Error ? error.message : String(error));
  } finally {
    notionalControlBusy = false;
    if (latestSnapshot?.trading) renderBot(latestSnapshot);
  }
});

elements.minEntryNotionalSave.addEventListener('click', async () => {
  if (minNotionalControlBusy) return;
  const value = elements.minEntryNotional.value.trim();
  minNotionalControlBusy = true;
  if (latestSnapshot?.trading) renderBot(latestSnapshot);
  try {
    const result = await control('min-entry-notional', { value });
    if (latestSnapshot) {
      latestSnapshot = { ...latestSnapshot, trading: result.trading };
      renderBot(latestSnapshot);
    }
  } catch (error) {
    window.alert(error instanceof Error ? error.message : String(error));
  } finally {
    minNotionalControlBusy = false;
    if (latestSnapshot?.trading) renderBot(latestSnapshot);
  }
});

elements.paperStartingBalanceSave.addEventListener('click', async () => {
  if (paperBalanceControlBusy) return;
  const value = elements.paperStartingBalance.value.trim();
  paperBalanceControlBusy = true;
  if (latestSnapshot?.trading) renderBot(latestSnapshot);
  try {
    const result = await control('paper-starting-balance', { value });
    if (latestSnapshot) {
      latestSnapshot = { ...latestSnapshot, trading: result.trading };
      renderBot(latestSnapshot);
    }
    setAutoApplyState(elements.paperStartingBalanceSave, 'saved', 'Сохранено');
  } catch (error) {
    setAutoApplyState(elements.paperStartingBalanceSave, 'error', 'Не удалось применить');
    window.alert(error instanceof Error ? error.message : String(error));
  } finally {
    paperBalanceControlBusy = false;
    if (latestSnapshot?.trading) renderBot(latestSnapshot);
  }
});

elements.paperStartingBalance.addEventListener('input', () => {
  scheduleAutoApply('paper-starting-balance', elements.paperStartingBalanceSave, {
    validate: () => elements.paperStartingBalance.checkValidity() ? '' : 'Проверьте допустимый диапазон',
  });
});

elements.paperStartingBalance.addEventListener('change', () => {
  scheduleAutoApply('paper-starting-balance', elements.paperStartingBalanceSave, {
    delay: 150,
    validate: () => elements.paperStartingBalance.checkValidity() ? '' : 'Проверьте допустимый диапазон',
  });
});

elements.candidateFilterStrength.addEventListener('change', () => {
  selectedCandidateFilterStrength = elements.candidateFilterStrength.value;
  candidateManualDirty = false;
  candidateFilterDirty = true;
  if (latestSnapshot?.trading) renderCandidateFilter(latestSnapshot.trading);
  scheduleAutoApply('candidate-filter', elements.candidateFilterSave, { delay: 150 });
});

for (const input of [elements.candidateEntryThreshold, elements.candidateMaxSpread, elements.candidateMinProfit,
  elements.candidateFilterSafety, elements.candidateFilterSlippage, elements.candidateFilterVolume]) {
  input.addEventListener('input', () => {
    candidateFilterDirty = true;
    if ([elements.candidateFilterSafety, elements.candidateFilterSlippage, elements.candidateFilterVolume].includes(input)) candidateManualDirty = true;
    if (latestSnapshot?.trading) renderCandidateFilter(latestSnapshot.trading);
    scheduleAutoApply('candidate-filter', elements.candidateFilterSave);
  });
}

elements.candidateFilterSave.addEventListener('click', async () => {
  if (candidateFilterControlBusy || !latestSnapshot?.trading) return;
  const payload = {
    strength: selectedCandidateFilterStrength ?? elements.candidateFilterStrength.value,
    entryThresholdPercent: elements.candidateEntryThreshold.value.trim(),
    maxEntrySpreadPercent: elements.candidateMaxSpread.value.trim(),
    minExpectedProfitUsdt: elements.candidateMinProfit.value.trim(),
    manual: {
      safetyBufferPercent: elements.candidateFilterSafety.value.trim(),
      maxSlippagePercent: elements.candidateFilterSlippage.value.trim(),
      min24hQuoteVolumeUsdt: elements.candidateFilterVolume.value.trim(),
    },
  };
  candidateFilterControlBusy = true;
  renderBot(latestSnapshot);
  try {
    const result = await control('candidate-filter', payload);
    selectedCandidateFilterStrength = result.trading.candidateFilterStrength;
    candidateFilterDirty = false;
    candidateManualDirty = false;
    latestSnapshot = { ...latestSnapshot, trading: result.trading };
    renderBot(latestSnapshot);
    setAutoApplyState(elements.candidateFilterSave, 'saved', 'Сохранено');
  } catch (error) {
    setAutoApplyState(elements.candidateFilterSave, 'error', 'Не удалось применить');
    window.alert(error instanceof Error ? error.message : String(error));
  } finally {
    candidateFilterControlBusy = false;
    if (latestSnapshot?.trading) renderBot(latestSnapshot);
  }
});

const entryStrategyControls = [
  elements.entryStrategyMode, elements.entryInitialFraction, elements.entryMaxTranches,
  elements.entryMinObservation, elements.entryMaxObservation, elements.entryHighEpisodes,
  elements.entryRearmDrop, elements.entryReversalDrop, elements.entryReversalConfirmations,
  elements.entryMinImprovement, elements.entryReserveLive,
];
for (const input of entryStrategyControls) {
  input.addEventListener('input', () => {
    entryStrategyDirty = true;
    if (latestSnapshot?.trading) renderEntryStrategySettings(latestSnapshot.trading);
    scheduleAutoApply('entry-strategy', elements.entryStrategySave);
  });
  input.addEventListener('change', () => {
    entryStrategyDirty = true;
    if (latestSnapshot?.trading) renderEntryStrategySettings(latestSnapshot.trading);
    scheduleAutoApply('entry-strategy', elements.entryStrategySave, { delay: 150 });
  });
}

elements.entryStrategySave.addEventListener('click', async () => {
  if (entryStrategyControlBusy || !latestSnapshot?.trading) return;
  const payload = {
    mode: elements.entryStrategyMode.value,
    initialFractionDenominator: Number(elements.entryInitialFraction.value),
    maxTranches: Number(elements.entryMaxTranches.value),
    minimumObservationMs: Number(elements.entryMinObservation.value) * 1000,
    maximumWatchMs: Number(elements.entryMaxObservation.value) * 1000,
    requiredHighEpisodes: Number(elements.entryHighEpisodes.value),
    rearmDropPercent: elements.entryRearmDrop.value,
    reversalDropPercent: elements.entryReversalDrop.value,
    reversalConfirmations: Number(elements.entryReversalConfirmations.value),
    minimumImprovementPercent: elements.entryMinImprovement.value,
    reserveRemainingInLive: elements.entryReserveLive.checked,
  };
  entryStrategyControlBusy = true;
  renderEntryStrategySettings(latestSnapshot.trading);
  try {
    const result = await control('entry-strategy-settings', payload);
    latestSnapshot = { ...latestSnapshot, trading: result.trading };
    entryStrategyDirty = false;
    setAutoApplyState(elements.entryStrategySave, 'saved', 'Сохранено');
  } catch (error) {
    setAutoApplyState(elements.entryStrategySave, 'error', 'Не удалось применить');
    window.alert(error instanceof Error ? error.message : String(error));
  } finally {
    entryStrategyControlBusy = false;
    if (latestSnapshot?.trading) renderEntryStrategySettings(latestSnapshot.trading);
  }
});

const autoSaveControls = [
  elements.autoSaveEnabled, elements.autoSaveAfter, elements.autoSaveTolerance, elements.autoSaveApplyOpen,
];
for (const input of autoSaveControls) {
  input.addEventListener('input', () => {
    autoSaveDirty = true;
    if (latestSnapshot?.trading) renderAutoSaveSettings(latestSnapshot.trading);
    scheduleAutoApply('auto-save-settings', elements.autoSaveSettingsSave);
  });
  input.addEventListener('change', () => {
    autoSaveDirty = true;
    if (latestSnapshot?.trading) renderAutoSaveSettings(latestSnapshot.trading);
    scheduleAutoApply('auto-save-settings', elements.autoSaveSettingsSave, { delay: 150 });
  });
}

elements.autoSaveSettingsSave.addEventListener('click', async () => {
  if (autoSaveControlBusy || !latestSnapshot?.trading) return;
  const applyToOpenPositions = elements.autoSaveApplyOpen.checked;
  if (applyToOpenPositions) {
    const confirmed = window.confirm('Пересчитать таймер автосейва для уже открытых позиций от времени их входа? Ордера отправлены не будут.');
    if (!confirmed) {
      elements.autoSaveApplyOpen.checked = false;
      setAutoApplyState(elements.autoSaveSettingsSave, 'invalid', 'Применение к открытым позициям отменено');
      return;
    }
  }
  const payload = {
    enabled: elements.autoSaveEnabled.checked,
    afterMinutes: Number(elements.autoSaveAfter.value),
    defaultToleranceUsdt: elements.autoSaveTolerance.value,
    applyToOpenPositions,
  };
  autoSaveControlBusy = true;
  renderAutoSaveSettings(latestSnapshot.trading);
  try {
    const result = await control('auto-save-settings', payload);
    latestSnapshot = { ...latestSnapshot, trading: result.trading };
    autoSaveDirty = false;
    setAutoApplyState(elements.autoSaveSettingsSave, 'saved', 'Сохранено');
  } catch (error) {
    setAutoApplyState(elements.autoSaveSettingsSave, 'error', 'Не удалось применить');
    window.alert(error instanceof Error ? error.message : String(error));
  } finally {
    autoSaveControlBusy = false;
    if (latestSnapshot?.trading) renderAutoSaveSettings(latestSnapshot.trading);
  }
});

for (const input of [elements.credentialApiKey, elements.credentialSecret, elements.credentialPassword]) {
  input.addEventListener('input', () => latestSnapshot && renderSettings(latestSnapshot));
}

elements.credentialSave.addEventListener('click', async () => {
  if (credentialControlBusy) return;
  credentialControlBusy = true;
  if (latestSnapshot) renderSettings(latestSnapshot);
  try {
    const result = await control('exchange-credentials', {
      exchangeId: elements.credentialExchange.value,
      apiKey: elements.credentialApiKey.value,
      secret: elements.credentialSecret.value,
      password: elements.credentialPassword.value,
    });
    elements.credentialApiKey.value = '';
    elements.credentialSecret.value = '';
    elements.credentialPassword.value = '';
    if (latestSnapshot) latestSnapshot = { ...latestSnapshot, settings: result.settings };
  } catch (error) {
    window.alert(error instanceof Error ? error.message : String(error));
  } finally {
    credentialControlBusy = false;
    if (latestSnapshot) renderSettings(latestSnapshot);
  }
});

elements.credentialList.addEventListener('click', async (event) => {
  const target = event.target instanceof Element
    ? event.target.closest('[data-remove-exchange-credentials]')
    : null;
  const exchangeId = target?.dataset.removeExchangeCredentials;
  if (!exchangeId || credentialControlBusy) return;
  if (!window.confirm(`Удалить локальные API-доступы ${exchangeId.toUpperCase()} из .env?`)) return;
  credentialControlBusy = true;
  if (latestSnapshot) renderSettings(latestSnapshot);
  try {
    const result = await control('exchange-credentials', { exchangeId, remove: true });
    if (latestSnapshot) latestSnapshot = { ...latestSnapshot, settings: result.settings };
  } catch (error) {
    window.alert(error instanceof Error ? error.message : String(error));
  } finally {
    credentialControlBusy = false;
    if (latestSnapshot) renderSettings(latestSnapshot);
  }
});

async function updateWatchedExchanges(ids) {
  if (exchangeControlBusy) return;
  exchangeControlBusy = true;
  if (latestSnapshot?.trading) renderBot(latestSnapshot);
  try {
    const result = await control('exchanges', { ids });
    if (latestSnapshot) {
      latestSnapshot = { ...latestSnapshot, trading: result.trading };
      renderBot(latestSnapshot);
    }
  } catch (error) {
    window.alert(error instanceof Error ? error.message : String(error));
  } finally {
    exchangeControlBusy = false;
    if (latestSnapshot?.trading) renderBot(latestSnapshot);
  }
}

async function updateMarketViewExchanges(view, ids) {
  if (marketExchangeControlBusy) return;
  marketExchangeControlBusy = true;
  if (latestSnapshot) renderMarketExchangeManager(latestSnapshot);
  try {
    const result = await control('dashboard-exchanges', { view, ids });
    if (latestSnapshot && result.marketViews) {
      latestSnapshot = { ...latestSnapshot, marketViews: result.marketViews };
      render(latestSnapshot);
    }
  } catch (error) {
    window.alert(error instanceof Error ? error.message : String(error));
  } finally {
    marketExchangeControlBusy = false;
    if (latestSnapshot) renderMarketExchangeManager(latestSnapshot);
  }
}

elements.marketExchangeSelect.addEventListener('change', () => {
  if (activeView !== 'prices' && activeView !== 'deltas') return;
  const id = elements.marketExchangeSelect.value;
  if (id) marketExchangeSelectionByView.set(activeView, id);
  else marketExchangeSelectionByView.delete(activeView);
});

elements.marketAddExchange.addEventListener('click', async () => {
  if (!latestSnapshot || (activeView !== 'prices' && activeView !== 'deltas')) return;
  const id = elements.marketExchangeSelect.value;
  if (!id) return;
  const view = activeView;
  await updateMarketViewExchanges(view, [...marketViewExchangeIds(latestSnapshot, view), id]);
});

elements.marketExchanges.addEventListener('click', async (event) => {
  const target = event.target instanceof Element
    ? event.target.closest('[data-remove-market-exchange]')
    : null;
  const id = target?.dataset.removeMarketExchange;
  if (!id || !latestSnapshot || (activeView !== 'prices' && activeView !== 'deltas')) return;
  const view = activeView;
  await updateMarketViewExchanges(
    view,
    marketViewExchangeIds(latestSnapshot, view).filter((exchangeId) => exchangeId !== id),
  );
});

elements.botAddExchange.addEventListener('click', async () => {
  const id = elements.botExchangeSelect.value;
  if (!id || !latestSnapshot?.trading) return;
  await updateWatchedExchanges([...latestSnapshot.trading.watchedExchanges, id]);
});

elements.botExchanges.addEventListener('click', async (event) => {
  const target = event.target instanceof Element
    ? event.target.closest('[data-remove-exchange]')
    : null;
  const id = target?.dataset.removeExchange;
  if (!id || !latestSnapshot?.trading) return;
  await updateWatchedExchanges(
    latestSnapshot.trading.watchedExchanges.filter((exchangeId) => exchangeId !== id),
  );
});

async function updateCoinBlacklist(symbol, blacklisted) {
  if (blacklistControlBusy) return;
  blacklistControlBusy = true;
  if (latestSnapshot?.trading) renderBot(latestSnapshot);
  try {
    const result = await control('coin-blacklist', { symbol, blacklisted });
    if (blacklisted) elements.botBlacklistInput.value = '';
    if (latestSnapshot) {
      latestSnapshot = { ...latestSnapshot, trading: result.trading };
      renderBot(latestSnapshot);
    }
  } catch (error) {
    window.alert(error instanceof Error ? error.message : String(error));
  } finally {
    blacklistControlBusy = false;
    if (latestSnapshot?.trading) renderBot(latestSnapshot);
  }
}

async function releaseAutoBlacklistedCoin(symbol) {
  if (blacklistControlBusy) return;
  blacklistControlBusy = true;
  if (latestSnapshot?.trading) renderBot(latestSnapshot);
  try {
    const result = await control('coin-auto-blacklist', { symbol, blocked: false });
    if (latestSnapshot) {
      latestSnapshot = { ...latestSnapshot, trading: result.trading };
      renderBot(latestSnapshot);
    }
  } catch (error) {
    window.alert(error instanceof Error ? error.message : String(error));
  } finally {
    blacklistControlBusy = false;
    if (latestSnapshot?.trading) renderBot(latestSnapshot);
  }
}

function requestedAutoBlacklistDurationMinutes() {
  return Number(elements.autoBlacklistHours.value) * 60
    + Number(elements.autoBlacklistMinutes.value);
}

function validateAutoBlacklistDurationInputs(delay = 700) {
  autoBlacklistSettingsDirty = true;
  if (latestSnapshot?.trading) renderAutoBlacklistSettings(latestSnapshot.trading, latestSnapshot);
  scheduleAutoApply('auto-blacklist-settings', elements.autoBlacklistSave, { delay });
}

elements.botBlacklistInput.addEventListener('input', () => {
  const trading = latestSnapshot?.trading;
  if (!trading) return;
  const symbol = elements.botBlacklistInput.value.trim().toUpperCase();
  elements.botAddBlacklist.disabled = blacklistControlBusy
    || !(trading.availableCoins ?? []).includes(symbol)
    || (trading.blacklistedCoins ?? []).includes(symbol);
});

elements.botBlacklistInput.addEventListener('keydown', async (event) => {
  if (event.key !== 'Enter' || elements.botAddBlacklist.disabled) return;
  event.preventDefault();
  await updateCoinBlacklist(elements.botBlacklistInput.value.trim().toUpperCase(), true);
});

elements.botAddBlacklist.addEventListener('click', async () => {
  const symbol = elements.botBlacklistInput.value.trim().toUpperCase();
  if (!symbol) return;
  await updateCoinBlacklist(symbol, true);
});

elements.botBlacklist.addEventListener('click', async (event) => {
  const autoTarget = event.target instanceof Element
    ? event.target.closest('[data-remove-auto-blacklisted-coin]')
    : null;
  const autoSymbol = autoTarget?.dataset.removeAutoBlacklistedCoin;
  if (autoSymbol) {
    await releaseAutoBlacklistedCoin(autoSymbol);
    return;
  }
  const target = event.target instanceof Element
    ? event.target.closest('[data-remove-blacklisted-coin]')
    : null;
  const symbol = target?.dataset.removeBlacklistedCoin;
  if (!symbol) return;
  await updateCoinBlacklist(symbol, false);
});

const autoBlacklistSettingsControls = [
  elements.autoBlacklistEnabled, elements.autoBlacklistDryRun, elements.autoBlacklistWindow,
  elements.autoBlacklistCandidates, elements.autoBlacklistAssessments, elements.autoBlacklistRate,
  elements.autoBlacklistRejectRatio, elements.autoBlacklistDominantCount,
  elements.autoBlacklistDominantRatio, elements.autoBlacklistProtection,
  elements.autoBlacklistMinRoutes, elements.autoBlacklistRouteFirst,
  elements.autoBlacklistHours, elements.autoBlacklistMinutes, ...elements.autoBlacklistClasses,
];
for (const input of autoBlacklistSettingsControls) {
  input.addEventListener('input', () => validateAutoBlacklistDurationInputs());
  input.addEventListener('change', () => validateAutoBlacklistDurationInputs(150));
}
elements.autoBlacklistSave.addEventListener('click', async () => {
  const durationMinutes = requestedAutoBlacklistDurationMinutes();
  if (elements.autoBlacklistSave.disabled) return;
  const payload = {
    enabled: elements.autoBlacklistEnabled.checked,
    dryRun: elements.autoBlacklistDryRun.checked,
    windowMinutes: Number(elements.autoBlacklistWindow.value),
    minimumCandidates: Number(elements.autoBlacklistCandidates.value),
    minimumAssessments: Number(elements.autoBlacklistAssessments.value),
    minimumCandidateRatePerMinute: elements.autoBlacklistRate.value,
    minimumRejectRatioPercent: elements.autoBlacklistRejectRatio.value,
    minimumDominantStructuralCount: Number(elements.autoBlacklistDominantCount.value),
    minimumDominantStructuralRatioPercent: elements.autoBlacklistDominantRatio.value,
    structuralClasses: elements.autoBlacklistClasses
      .filter((control) => control.checked)
      .map((control) => control.dataset.autoBlacklistClass),
    protectionMinutes: Number(elements.autoBlacklistProtection.value),
    durationMinutes,
    routeFirst: elements.autoBlacklistRouteFirst.checked,
    minimumRoutesForCoinBlock: Number(elements.autoBlacklistMinRoutes.value),
  };
  let dryRunFallback = false;
  if (!payload.dryRun && latestSnapshot?.trading?.autoBlacklistSettings?.dryRun !== false) {
    const confirmed = window.confirm('Включить реальные автоматические route/coin блокировки? Сначала рекомендуется накопить не менее недели dry-run решений.');
    if (!confirmed) {
      payload.dryRun = true;
      elements.autoBlacklistDryRun.checked = true;
      dryRunFallback = true;
    }
  }
  autoBlacklistControlBusy = true;
  if (latestSnapshot?.trading) renderBot(latestSnapshot);
  try {
    const result = await control('auto-blacklist-settings', payload);
    if (latestSnapshot) {
      latestSnapshot = { ...latestSnapshot, trading: result.trading };
      autoBlacklistSettingsDirty = false;
      renderBot(latestSnapshot);
    }
    setAutoApplyState(
      elements.autoBlacklistSave,
      'saved',
      dryRunFallback ? 'Сохранено в безопасном dry-run' : 'Сохранено',
    );
  } catch (error) {
    setAutoApplyState(elements.autoBlacklistSave, 'error', 'Не удалось применить');
    window.alert(error instanceof Error ? error.message : String(error));
  } finally {
    autoBlacklistControlBusy = false;
    if (latestSnapshot?.trading) renderBot(latestSnapshot);
  }
});

elements.tradeStatsMode.addEventListener('change', () => {
  selectedStatsMode = elements.tradeStatsMode.value;
  if (latestSnapshot?.trading) renderStatistics(latestSnapshot.trading);
});

elements.tradeStatsPeriod.addEventListener('change', () => {
  selectedStatsPeriod = elements.tradeStatsPeriod.value;
  if (latestSnapshot?.trading) renderStatistics(latestSnapshot.trading);
});

for (const field of Object.values(capitalRiskFields)) {
  for (const eventName of ['input', 'change']) field.addEventListener(eventName, () => {
    capitalRiskDirty = true;
    if (latestSnapshot?.trading) renderCapitalRiskSettings(latestSnapshot.trading);
    scheduleAutoApply('capital-risk', capitalRiskSave);
  });
}
capitalRiskSave.addEventListener('click', async () => {
  if (capitalRiskBusy || capitalRiskSave.disabled) return;
  const payload = Object.fromEntries(Object.entries(capitalRiskFields).map(([key, field]) => [key, field.value]));
  capitalRiskBusy = true;
  renderCapitalRiskSettings(latestSnapshot.trading);
  try {
    const result = await control('capital-risk', payload);
    capitalRiskDirty = false;
    latestSnapshot.trading = result.trading;
    setAutoApplyState(capitalRiskSave, 'saved', 'Сохранено');
  } catch (error) {
    setAutoApplyState(capitalRiskSave, 'error', error.message);
  } finally {
    capitalRiskBusy = false;
    renderCapitalRiskSettings(latestSnapshot.trading);
  }
});

for (const button of [
  capitalRiskSave,
  elements.paperLegNotionalSave,
  elements.minEntryNotionalSave,
  elements.maxConcurrentPositionsSave,
  elements.paperStartingBalanceSave,
  elements.candidateFilterSave,
  elements.entryStrategySave,
  elements.autoSaveSettingsSave,
  elements.autoBlacklistSave,
]) {
  registerAutoApplyButton(button);
}

installParameterHelp();
initializeThemeSelector();
void loadControlToken().catch((error) => console.error('Управление ботом недоступно', error));

const events = new EventSource('/events');
events.addEventListener('open', () => setConnection('live', 'Live'));
events.addEventListener('market', (event) => {
  try {
    render(JSON.parse(event.data));
    setConnection('live', 'Live');
  } catch (error) {
    console.error('Некорректное обновление market-data', error);
    setConnection('error', 'Ошибка данных');
  }
});
events.addEventListener('error', () => setConnection('connecting', 'Переподключение'));
