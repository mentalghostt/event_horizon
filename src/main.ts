import { dirname,resolve } from 'node:path';
import type {Server} from 'node:http';

import { exchangeSpecsForIds, loadConfig, parseEnabledExchangeIds, SUPPORTED_EXCHANGE_IDS } from './config.js';
import { OrderGateway } from './execution/order-gateway.js';
import { StructuredLogger } from './observability/logger.js';
import {MarketHealthRecorder} from './observability/market-health-recorder.js';
import { TradingRepository } from './persistence/trading-repository.js';
import { CcxtMarketDataService } from './services/ccxt-market-data.js';
import { ApiCredentialStore } from './services/api-credential-store.js';
import { loadCoinUniverse } from './services/coin-universe.js';
import { MarketState } from './services/market-state.js';
import { TradingEngine } from './strategy/trading-engine.js';
import { ConsoleDashboard } from './ui/console-dashboard.js';
import { DashboardServer } from './web/dashboard-server.js';
import {startWarmupServer} from './web/startup-server.js';
import {requireDashboardAuth} from './web/access-policy.js';
import {registerSensitiveValues,redactText} from './observability/redact.js';
import {loadLocalEnv} from './services/local-env.js';

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

let startupKeepAlive: NodeJS.Timeout | undefined;

function releaseStartupKeepAlive(): void {
  if (!startupKeepAlive) return;
  clearInterval(startupKeepAlive);
  startupKeepAlive = undefined;
}

async function main(): Promise<void> {
  // Некоторые CCXT-запросы во время холодного старта могут ненадолго оставить
  // только незавершённый Promise без активного libuv handle. В headless-режиме
  // Node тогда завершает процесс с кодом 0 до запуска HTTP-сервера. Таймер
  // удерживает процесс только до старта постоянных market/trading timers.
  startupKeepAlive = setInterval(() => undefined, 1_000);
  const envPath = loadLocalEnv();
  const config = loadConfig();
  registerSensitiveValues([config.dashboardAuth?.password,config.coinGeckoApiKey,
    ...Object.values(config.credentials).flatMap(value=>[value.apiKey,value.secret,value.password])]);
  const once = process.argv.includes('--once');
  const webMode = process.argv.includes('--web') || (!once && !process.argv.includes('--console'));
  requireDashboardAuth(config.webHost, config.publicOrigin, config.dashboardAuth, config.dashboardLocalOnly);
  const controller = new AbortController();
  const stop = (): void => controller.abort();
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  process.on('message', message => {if (message && typeof message === 'object' && 'type' in message && message.type === 'shutdown') stop();});
  let warmupServer: Server | undefined;
  let repository: TradingRepository | undefined;
  let marketData: CcxtMarketDataService | undefined;
  let orderGateway: OrderGateway | undefined;
  let tradingEngine: TradingEngine | undefined;
  let webServer: DashboardServer | undefined;
  let dashboard: ConsoleDashboard | undefined;
  let renderTimer: NodeJS.Timeout | undefined;
  let marketHealthRecorder:MarketHealthRecorder|undefined;
  try {
  if (webMode) warmupServer = await startWarmupServer(config.webHost,config.webPort);

  process.stdout.write('Загрузка топа монет и рынков CCXT…\n');
  const universe = await loadCoinUniverse({
    baseUrl: config.coinGeckoBaseUrl,
    apiKey: config.coinGeckoApiKey,
    limit: config.topCoinsLimit,
    cachePath:resolve(dirname(config.databasePath),'coin-universe.json'),
  });

  const logger = new StructuredLogger();
  const credentialStore = new ApiCredentialStore(
    envPath,
    SUPPORTED_EXCHANGE_IDS,
    config.credentials,
  );
  await credentialStore.initialize();
  repository = new TradingRepository(config.databasePath);
  const savedExchangeIds = repository.initializeWatchedExchanges(config.enabledExchangeIds);
  let runtimeExchangeIds = [...config.enabledExchangeIds];
  const availableRuntimeExchangeIds = config.startTradingMode === 'live'
    ? Object.keys(config.credentials)
    : SUPPORTED_EXCHANGE_IDS;
  try {
    const runtimeExchangeMaximum = config.startTradingMode === 'live'
      ? config.maxWatchedExchanges
      : availableRuntimeExchangeIds.length;
    runtimeExchangeIds = parseEnabledExchangeIds(
      savedExchangeIds.join(','),
      runtimeExchangeMaximum,
      availableRuntimeExchangeIds,
    );
  } catch {
    repository.setWatchedExchanges(runtimeExchangeIds);
  }
  const runtimeExchanges = exchangeSpecsForIds(runtimeExchangeIds);
  const savedDashboardExchanges = repository.initializeDashboardWatchedExchanges(runtimeExchangeIds);
  const normalizeDashboardExchangeIds = (ids: readonly string[]): string[] => {
    try {
      const parsed = parseEnabledExchangeIds(
        ids.join(','),
        SUPPORTED_EXCHANGE_IDS.length,
        SUPPORTED_EXCHANGE_IDS,
      );
      if (parsed.length === 0) throw new Error('Пустой список бирж таблицы.');
      return parsed;
    } catch {
      return [...runtimeExchangeIds];
    }
  };
  const dashboardExchangeSelections = {
    prices: normalizeDashboardExchangeIds(savedDashboardExchanges.prices),
    deltas: normalizeDashboardExchangeIds(savedDashboardExchanges.deltas),
  };
  if (dashboardExchangeSelections.prices.join(',') !== savedDashboardExchanges.prices.join(',')) {
    repository.setDashboardWatchedExchanges('prices', dashboardExchangeSelections.prices);
  }
  if (dashboardExchangeSelections.deltas.join(',') !== savedDashboardExchanges.deltas.join(',')) {
    repository.setDashboardWatchedExchanges('deltas', dashboardExchangeSelections.deltas);
  }
  const marketExchangeIds = [...new Set([
    ...runtimeExchangeIds,
    ...dashboardExchangeSelections.prices,
    ...dashboardExchangeSelections.deltas,
  ])];
  const marketExchanges = exchangeSpecsForIds(marketExchangeIds);

  const state = new MarketState(universe.coins, marketExchanges);
  marketData = new CcxtMarketDataService(
    marketExchanges,
    universe.coins,
    state,
    config.orderBookLimit,
  );
  await marketData.initialize();
  orderGateway = new OrderGateway(config, logger);
  tradingEngine = new TradingEngine({
    config,
    state,
    marketData,
    repository,
    gateway: orderGateway,
    logger,
    tradingExchanges: runtimeExchanges,
    dashboardExchangeSelections,
  });
  await tradingEngine.initialize();

  if (controller.signal.aborted) return;
  marketData.start(controller.signal);
  marketHealthRecorder=new MarketHealthRecorder(marketData,resolve(process.cwd(),'data','market-health.jsonl'),logger);
  tradingEngine.start(controller.signal);
  releaseStartupKeepAlive();
    if (once) {
      await wait(config.snapshotWaitMs);
      dashboard = new ConsoleDashboard(
        universe,
        state,
        runtimeExchanges,
        config.staleAfterMs,
        true,
      );
      dashboard.render();
      return;
    }

    if (webMode) {
      webServer = new DashboardServer({
        host: config.webHost,
        port: config.webPort,
        updateIntervalMs: config.renderIntervalMs,
        staleAfterMs: config.staleAfterMs,
        universe,
        state,
        tradingEngine,
        publicOrigin: config.publicOrigin,
        localOnly: config.dashboardLocalOnly,
        ...(config.dashboardAuth ? {auth: config.dashboardAuth} : {}),
        ...(warmupServer ? {listener: warmupServer} : {}),
        readiness: () => {
          const slot = repository!.runtimeState().slotState;
          const recovering = slot === 'RECOVERING' || slot === 'HALTED';
          const ready = !tradingEngine!.stopping && !recovering;
          return {ready,reason:tradingEngine!.stopping ? 'draining' : recovering ? 'reconciliation-required' : 'initialized'};
        },
        credentialStore,
        marketHealth: () => marketData!.health(config.staleAfterMs),
      });
      await webServer.start();
      process.stdout.write(`Веб-дашборд: ${webServer.url}\n`);
      process.stdout.write(`Режим торговли: ${tradingEngine.snapshot().mode}; новые входы: ${tradingEngine.snapshot().entriesEnabled ? 'включены' : 'выключены'}.\n`);
    } else {
      dashboard = new ConsoleDashboard(
        universe,
        state,
        runtimeExchanges,
        config.staleAfterMs,
        config.plainOutput,
      );
      dashboard.enter();
      dashboard.render();
    }

    const intervalMs = config.plainOutput
      ? Math.max(config.renderIntervalMs, 10_000)
      : config.renderIntervalMs;
    renderTimer = dashboard
      ? setInterval(() => dashboard?.render(), intervalMs)
      : undefined;

    await new Promise<void>((resolve) => {
      if (controller.signal.aborted) resolve();
      else controller.signal.addEventListener('abort', () => resolve(), { once: true });
    });
    if (renderTimer) clearInterval(renderTimer);
  } finally {
    controller.abort();
    if (renderTimer) clearInterval(renderTimer);
    tradingEngine?.stop();
    await marketHealthRecorder?.close();
    await webServer?.close();
    if (warmupServer?.listening) await new Promise<void>((resolve,reject)=>warmupServer!.close(error=>error ? reject(error) : resolve()));
    await tradingEngine?.drain();
    await marketData?.close();
    await orderGateway?.close();
    repository?.close();
    dashboard?.leave();
    releaseStartupKeepAlive();
    if (process.connected) process.disconnect?.();
  }
}

main().catch((error: unknown) => {
  releaseStartupKeepAlive();
  const message = error instanceof Error ? error.stack ?? error.message : String(error);
  process.stderr.write(`Критическая ошибка: ${redactText(message)}\n`);
  // Pending order intents are already durable; never leave a half-started process hanging.
  process.exit(1);
});
