import { createReadStream } from 'node:fs';
import { access } from 'node:fs/promises';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { extname, resolve } from 'node:path';

import type { CoinUniverse } from '../types.js';
import { MarketState } from '../services/market-state.js';
import { ApiCredentialStore } from '../services/api-credential-store.js';
import { TradingControlError, TradingEngine } from '../strategy/trading-engine.js';
import type { TradingMode } from '../types.js';
import { buildDashboardSnapshot } from './snapshot.js';
import { RequestBudget, requireDashboardAuth, validBasicAuth, type DashboardAuth } from './access-policy.js';
import {redactText} from '../observability/redact.js';
import type {PublicFeedController} from '../services/public-feed-controller.js';

const STATIC_ROUTES: Readonly<Record<string, string>> = {
  '/': 'index.html',
  '/app.js': 'app.js',
  '/styles.css': 'styles.css',
};

const CONTENT_TYPES: Readonly<Record<string, string>> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
};

class HttpError extends Error {
  constructor(readonly statusCode: number, message: string) {
    super(message);
  }
}

export interface DashboardServerOptions {
  readonly listener?: Server;
  readonly auth?: DashboardAuth;
  readonly localOnly?: boolean;
  readonly readiness?: () => {ready: boolean; reason: string};
  readonly marketHealth?: () => ReturnType<PublicFeedController['health']>;
  readonly host: string;
  readonly port: number;
  readonly updateIntervalMs: number;
  readonly staleAfterMs: number;
  readonly universe: CoinUniverse;
  readonly state: MarketState;
  readonly tradingEngine: TradingEngine;
  readonly publicOrigin: string;
  readonly credentialStore: ApiCredentialStore;
}

export class DashboardServer {
  readonly #options: DashboardServerOptions;
  readonly #clients = new Set<ServerResponse>();
  readonly #server: Server;
  readonly #webRoot = resolve(process.cwd(), 'web');
  readonly #controlToken = randomBytes(32).toString('base64url');
  #broadcastTimer: NodeJS.Timeout | undefined;
  readonly #requestBudget = new RequestBudget();
  #cachedSnapshot: {at: number; value: ReturnType<DashboardServer['buildSnapshot']>} | undefined;

  constructor(options: DashboardServerOptions) {
    requireDashboardAuth(options.host, options.publicOrigin, options.auth, options.localOnly);
    this.#options = options;
    this.#server = options.listener ?? createServer();
    this.#server.removeAllListeners('request');
    this.#server.on('request', (request, response) => {
      void this.#handleRequest(request, response).catch((error: unknown) => {
        const statusCode = error instanceof HttpError
          ? error.statusCode
          : error instanceof TradingControlError ? 409 : 500;
        const message = error instanceof HttpError
          ? error.message
          : error instanceof Error ? error.message : 'Internal error';
        this.#json(response, statusCode, { error: redactText(message) });
      });
    });
    this.#server.requestTimeout = 15_000;
    this.#server.headersTimeout = 10_000;
    this.#server.keepAliveTimeout = 5_000;
    this.#server.maxRequestsPerSocket = 200;
  }

  get url(): string {
    return `http://${this.#options.host}:${this.#options.port}`;
  }

  async start(): Promise<void> {
    await access(resolve(this.#webRoot, 'index.html'));
    if (!this.#server.listening) await new Promise<void>((resolveStart, reject) => {
      const onError = (error: Error): void => reject(error);
      this.#server.once('error', onError);
      this.#server.listen(this.#options.port, this.#options.host, () => {
        this.#server.off('error', onError);
        resolveStart();
      });
    });

    this.#broadcastTimer = setInterval(() => this.#broadcast(), this.#options.updateIntervalMs);
  }

  async close(): Promise<void> {
    if (this.#broadcastTimer) clearInterval(this.#broadcastTimer);
    for (const client of this.#clients) client.end();
    this.#clients.clear();

    if (!this.#server.listening) return;
    await new Promise<void>((resolveClose, reject) => {
      this.#server.close((error) => error ? reject(error) : resolveClose());
    });
  }

  async #handleRequest(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const pathname = new URL(request.url ?? '/', this.url).pathname;

    if ((pathname === '/health' || pathname === '/livez') && request.method === 'GET') {
      this.#json(response, 200, {ok: true,phase:this.#options.tradingEngine.stopping ? 'draining' : 'running'});
      return;
    }

    const remote = request.socket.remoteAddress ?? 'unknown';
    const allowedHosts = [new URL(this.#options.publicOrigin).host, new URL(this.url).host];
    if (!request.headers.host || !allowedHosts.includes(request.headers.host)) throw new HttpError(403, 'Неверный Host dashboard.');
    if (!this.#requestBudget.allow(`all:${remote}`, 240)) throw new HttpError(429, 'Превышен лимит запросов dashboard.');
    if (this.#options.auth && !validBasicAuth(request.headers.authorization, this.#options.auth)) {
      response.setHeader('WWW-Authenticate', 'Basic realm="Trading bot", charset="UTF-8"');
      throw new HttpError(401, 'Требуется вход в dashboard.');
    }
    if (pathname === '/ready' && request.method === 'GET') {
      const status = this.#options.readiness?.() ?? {ready: true, reason: 'initialized'};
      this.#json(response, status.ready ? 200 : 503, status);
      return;
    }

    if (pathname === '/api/snapshot' && request.method === 'GET') {
      this.#json(response, 200, this.#snapshot());
      return;
    }
    if (pathname === '/api/market-health' && request.method === 'GET') {
      this.#json(response,200,this.#options.marketHealth?.() ?? {ready:false,reason:'diagnostics-unavailable'});
      return;
    }

    if (pathname === '/api/control/bootstrap' && request.method === 'GET') {
      this.#json(response, 200, {
        token: this.#controlToken,
        maxMode: this.#options.tradingEngine.snapshot().maxMode,
      });
      return;
    }

    if (pathname.startsWith('/api/control/') && request.method === 'POST') {
      this.#assertControlRequest(request);
      if (!this.#requestBudget.allow(`control:${remote}`, 60)) throw new HttpError(429, 'Слишком частые изменения настроек.');
      const body = await this.#readJsonBody(request);
      if (pathname === '/api/control/mode') {
        const mode = body.mode;
        if (mode !== 'shadow' && mode !== 'paper' && mode !== 'live') {
          this.#json(response, 400, { error: 'Некорректный режим.' });
          return;
        }
        this.#options.tradingEngine.setMode(mode as TradingMode);
      } else if (pathname === '/api/control/entries') {
        if (typeof body.enabled !== 'boolean') {
          this.#json(response, 400, { error: 'Поле enabled должно быть boolean.' });
          return;
        }
        this.#options.tradingEngine.setEntriesEnabled(body.enabled, 'web');
      } else if (pathname === '/api/control/exit') {
        if (body.positionId !== undefined && typeof body.positionId !== 'string') {
          this.#json(response, 400, { error: 'Поле positionId должно быть строкой.' });
          return;
        }
        this.#options.tradingEngine.requestSafeExit(
          typeof body.positionId === 'string' ? body.positionId : undefined,
        );
      } else if (pathname === '/api/control/paper-notional') {
        if (typeof body.value !== 'string') {
          this.#json(response, 400, { error: 'Поле value должно быть строкой.' });
          return;
        }
        this.#options.tradingEngine.setPaperLegNotionalUsdt(body.value);
      } else if (pathname === '/api/control/paper-starting-balance') {
        if (typeof body.value !== 'string') {
          this.#json(response, 400, { error: 'Поле value должно быть строкой.' });
          return;
        }
        this.#options.tradingEngine.setPaperStartingBalanceUsdt(body.value);
      } else if (pathname === '/api/control/capital-risk') {
        this.#options.tradingEngine.setCapitalRiskSettings(body);
      } else if (pathname === '/api/control/candidate-filter') {
        if (
          typeof body.strength !== 'string'
          || typeof body.entryThresholdPercent !== 'string'
          || typeof body.maxEntrySpreadPercent !== 'string'
          || typeof body.minExpectedProfitUsdt !== 'string'
        ) {
          this.#json(response, 400, { error: 'Нужны строковые поля strength, entryThresholdPercent, maxEntrySpreadPercent и minExpectedProfitUsdt.' });
          return;
        }
        this.#options.tradingEngine.setCandidateFilterSettings({
          strength: body.strength,
          entryThresholdPercent: body.entryThresholdPercent,
          maxEntrySpreadPercent: body.maxEntrySpreadPercent,
          minExpectedProfitUsdt: body.minExpectedProfitUsdt,
          ...(body.manual === undefined ? {} : { manual: body.manual }),
        });
      } else if (pathname === '/api/control/position-exit-target') {
        if (typeof body.positionId !== 'string' || typeof body.value !== 'string') {
          this.#json(response, 400, { error: 'Нужны строковые поля positionId и value.' });
          return;
        }
        this.#options.tradingEngine.setPositionExitThresholdPercent(body.positionId, body.value);
      } else if (pathname === '/api/control/position-rescue') {
        if (
          typeof body.positionId !== 'string'
          || typeof body.enabled !== 'boolean'
          || typeof body.toleranceUsdt !== 'string'
        ) {
          this.#json(response, 400, { error: 'Нужны поля positionId:string, enabled:boolean и toleranceUsdt:string.' });
          return;
        }
        this.#options.tradingEngine.setPositionRescueSettings(
          body.positionId,
          body.enabled,
          body.toleranceUsdt,
        );
      } else if (pathname === '/api/control/position-scale') {
        if (
          typeof body.positionId !== 'string'
          || typeof body.enabled !== 'boolean'
          || typeof body.maxLegNotionalUsdt !== 'string'
        ) {
          this.#json(response, 400, { error: 'Нужны поля positionId:string, enabled:boolean и maxLegNotionalUsdt:string.' });
          return;
        }
        this.#options.tradingEngine.setPositionScaleSettings(
          body.positionId,
          body.enabled,
          body.maxLegNotionalUsdt,
        );
      } else if (pathname === '/api/control/position-scale-preview') {
        if (typeof body.positionId !== 'string' || typeof body.maxLegNotionalUsdt !== 'string') {
          this.#json(response, 400, { error: 'Нужны строковые поля positionId и maxLegNotionalUsdt.' });
          return;
        }
        const preview = await this.#options.tradingEngine.previewManualPositionScale(
          body.positionId,
          body.maxLegNotionalUsdt,
        );
        this.#json(response, 200, { ok: true, preview });
        return;
      } else if (pathname === '/api/control/position-scale-confirm') {
        if (
          typeof body.confirmationId !== 'string'
          || (body.confirmationPhrase !== undefined && typeof body.confirmationPhrase !== 'string')
        ) {
          this.#json(response, 400, { error: 'Нужно строковое поле confirmationId.' });
          return;
        }
        await this.#options.tradingEngine.confirmManualPositionScale(
          body.confirmationId,
          typeof body.confirmationPhrase === 'string' ? body.confirmationPhrase : undefined,
        );
      } else if (pathname === '/api/control/min-entry-notional') {
        if (typeof body.value !== 'string') {
          this.#json(response, 400, { error: 'Поле value должно быть строкой.' });
          return;
        }
        this.#options.tradingEngine.setMinEntryNotionalUsdt(body.value);
      } else if (pathname === '/api/control/max-concurrent-positions') {
        if (typeof body.value !== 'string' && typeof body.value !== 'number') {
          this.#json(response, 400, { error: 'Поле value должно быть строкой или числом.' });
          return;
        }
        this.#options.tradingEngine.setMaxConcurrentPositions(body.value);
      } else if (pathname === '/api/control/exchanges') {
        if (!Array.isArray(body.ids) || !body.ids.every((id) => typeof id === 'string')) {
          this.#json(response, 400, { error: 'Поле ids должно быть массивом строк.' });
          return;
        }
        await this.#options.tradingEngine.setWatchedExchanges(body.ids);
      } else if (pathname === '/api/control/dashboard-exchanges') {
        if (
          (body.view !== 'prices' && body.view !== 'deltas')
          || !Array.isArray(body.ids)
          || !body.ids.every((id) => typeof id === 'string')
        ) {
          this.#json(response, 400, { error: 'Нужны view=prices|deltas и ids как массив строк.' });
          return;
        }
        await this.#options.tradingEngine.setDashboardWatchedExchanges(body.view, body.ids);
      } else if (pathname === '/api/control/coin-blacklist') {
        if (typeof body.symbol !== 'string' || typeof body.blacklisted !== 'boolean') {
          this.#json(response, 400, { error: 'Нужны поля symbol:string и blacklisted:boolean.' });
          return;
        }
        this.#options.tradingEngine.setCoinBlacklisted(body.symbol, body.blacklisted);
      } else if (pathname === '/api/control/auto-blacklist-duration') {
        if (typeof body.durationMinutes !== 'number') {
          this.#json(response, 400, { error: 'Поле durationMinutes должно быть числом.' });
          return;
        }
        this.#options.tradingEngine.setAutoBlacklistDurationMinutes(body.durationMinutes);
      } else if (pathname === '/api/control/auto-blacklist-settings') {
        this.#options.tradingEngine.setAutoBlacklistSettings(body);
      } else if (pathname === '/api/control/auto-save-settings') {
        if (body.applyToOpenPositions !== undefined && typeof body.applyToOpenPositions !== 'boolean') {
          this.#json(response, 400, { error: 'Поле applyToOpenPositions должно быть boolean.' });
          return;
        }
        const { applyToOpenPositions, ...settings } = body;
        this.#options.tradingEngine.setAutoSaveSettings(settings, applyToOpenPositions === true);
      } else if (pathname === '/api/control/entry-strategy-settings') {
        this.#options.tradingEngine.setEntryStrategySettings(body);
      } else if (pathname === '/api/control/coin-auto-blacklist') {
        if (typeof body.symbol !== 'string' || body.blocked !== false) {
          this.#json(response, 400, { error: 'Автоблокировку можно только снять вручную.' });
          return;
        }
        this.#options.tradingEngine.releaseAutoBlockedCoin(body.symbol);
      } else if (pathname === '/api/control/exchange-credentials') {
        if (typeof body.exchangeId !== 'string') {
          this.#json(response, 400, { error: 'Поле exchangeId должно быть строкой.' });
          return;
        }
        if (body.remove === true) {
          await this.#options.credentialStore.remove(body.exchangeId);
        } else {
          if (typeof body.apiKey !== 'string' || typeof body.secret !== 'string') {
            this.#json(response, 400, { error: 'Нужны строковые поля apiKey и secret.' });
            return;
          }
          if (body.password !== undefined && typeof body.password !== 'string') {
            this.#json(response, 400, { error: 'Поле password должно быть строкой.' });
            return;
          }
          await this.#options.credentialStore.save({
            exchangeId: body.exchangeId,
            apiKey: body.apiKey,
            secret: body.secret,
            ...(typeof body.password === 'string' ? { password: body.password } : {}),
          });
        }
      } else {
        this.#json(response, 404, { error: 'Not found' });
        return;
      }
      this.#cachedSnapshot = undefined;
      this.#json(response, 200, {
        ok: true,
        trading: this.#options.tradingEngine.snapshot(),
        marketViews: this.#options.tradingEngine.dashboardMarketViewSnapshot(),
        settings: this.#options.credentialStore.snapshot(),
      });
      return;
    }

    if (pathname === '/events' && request.method === 'GET') {
      if (this.#clients.size >= 20) {
        this.#json(response, 503, { error: 'Слишком много dashboard-подключений.' });
        return;
      }
      response.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
        'X-Content-Type-Options': 'nosniff',
      });
      response.write('retry: 2000\n\n');
      this.#clients.add(response);
      response.on('close', () => this.#clients.delete(response));
      this.#send(response);
      return;
    }

    const filename = STATIC_ROUTES[pathname];
    if (!filename || (request.method !== 'GET' && request.method !== 'HEAD')) {
      this.#json(response, 404, { error: 'Not found' });
      return;
    }

    const filePath = resolve(this.#webRoot, filename);
    response.writeHead(200, {
      'Content-Type': CONTENT_TYPES[extname(filename)] ?? 'application/octet-stream',
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'no-referrer',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
      'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'",
    });
    if (request.method === 'HEAD') { response.end(); return; }
    createReadStream(filePath)
      .on('error', () => {
        if (!response.headersSent) response.writeHead(500);
        response.end('Static file error');
      })
      .pipe(response);
  }

  #snapshot() {
    const now = Date.now();
    if (this.#cachedSnapshot && now - this.#cachedSnapshot.at < 250) return this.#cachedSnapshot.value;
    const value = this.buildSnapshot();
    this.#cachedSnapshot = {at: now, value};
    return value;
  }

  buildSnapshot() {
    const dashboardExchanges = this.#options.tradingEngine.dashboardExchangeSpecs;
    const trading = this.#options.tradingEngine.snapshot();
    return {
      ...buildDashboardSnapshot(
        this.#options.universe,
        this.#options.state,
        dashboardExchanges,
        this.#options.staleAfterMs,
        Date.now(),
        trading.entryThresholdPercent,
        this.#options.tradingEngine.dashboardDeltaExchangeSpecs,
      ),
      trading,
      marketHealth: this.#options.marketHealth?.(),
      marketViews: this.#options.tradingEngine.dashboardMarketViewSnapshot(),
      settings: this.#options.credentialStore.snapshot(),
    };
  }

  #broadcast(): void {
    if (this.#clients.size === 0) return;
    const serialized = `event: market\ndata: ${JSON.stringify(this.#snapshot())}\n\n`;
    for (const client of this.#clients) this.#send(client, serialized);
  }

  #send(response: ServerResponse, serialized?: string): void {
    // A slow dashboard must never grow an unbounded output buffer or delay orders.
    if (response.destroyed || response.writableLength > 2_000_000) {
      this.#clients.delete(response); response.destroy(); return;
    }
    if (response.writableNeedDrain) return;
    response.write(serialized ?? `event: market\ndata: ${JSON.stringify(this.#snapshot())}\n\n`);
  }

  #json(response: ServerResponse, statusCode: number, body: unknown): void {
    if (response.headersSent) return;
    response.writeHead(statusCode, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'no-referrer',
    });
    response.end(JSON.stringify(body));
  }

  #assertControlRequest(request: IncomingMessage): void {
    if (this.#options.tradingEngine.stopping) throw new HttpError(503, 'Бот завершает работу.');
    const origin = request.headers.origin;
    if (origin !== this.#options.publicOrigin) throw new HttpError(403, 'Управляющий запрос отклонён: неверный Origin.');
    if (request.headers['content-type'] !== 'application/json') {
      throw new HttpError(415, 'Управляющий запрос должен использовать application/json.');
    }
    const supplied = request.headers['x-control-token'];
    if (typeof supplied !== 'string') throw new HttpError(403, 'Отсутствует управляющий токен.');
    const expectedBuffer = Buffer.from(this.#controlToken);
    const suppliedBuffer = Buffer.from(supplied);
    if (expectedBuffer.length !== suppliedBuffer.length || !timingSafeEqual(expectedBuffer, suppliedBuffer)) {
      throw new HttpError(403, 'Управляющий токен недействителен.');
    }
  }

  async #readJsonBody(request: IncomingMessage): Promise<Record<string, unknown>> {
    let raw = '';
    let bytes = 0;
    for await (const chunk of request) {
      bytes += Buffer.byteLength(chunk);
      if (bytes > 8192) throw new HttpError(413, 'Тело запроса слишком велико.');
      raw += String(chunk);
      if (raw.length > 8192) throw new HttpError(413, 'Тело запроса слишком велико.');
    }
    if (!raw) return {};
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw) as unknown;
    } catch {
      throw new HttpError(400, 'Некорректный JSON.');
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new HttpError(400, 'Ожидался JSON-объект.');
    }
    return parsed as Record<string, unknown>;
  }
}
