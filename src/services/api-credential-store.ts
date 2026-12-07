import { readFile, open, rename, unlink } from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {registerSensitiveValues} from '../observability/redact.js';

import type { ExchangeCredentials } from '../types.js';

export interface ExchangeCredentialStatus {
  readonly exchangeId: string;
  readonly configured: true;
  readonly hasPassword: boolean;
  readonly source: 'local-env' | 'environment';
  readonly restartRequired: boolean;
}

export interface ApiCredentialSettingsSnapshot {
  readonly storage: '.env';
  readonly secretsExposed: false;
  readonly supportedExchangeIds: readonly string[];
  readonly configuredExchanges: readonly ExchangeCredentialStatus[];
  readonly restartRequired: boolean;
}

const SECRET_MAX_LENGTH = 1024;

function keyPrefix(exchangeId: string): string {
  return `EXCHANGE_${exchangeId.toUpperCase()}_`;
}

function envValue(value: string): string {
  return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

export class ApiCredentialStore {
  #writeQueue: Promise<void> = Promise.resolve();
  readonly #path: string;
  readonly #supportedExchangeIds: readonly string[];
  readonly #runtimeCredentials: Readonly<Record<string, ExchangeCredentials>>;
  readonly #pendingIds = new Set<string>();
  readonly #removedIds = new Set<string>();
  #localCredentialIds = new Set<string>();
  #localPasswordIds = new Set<string>();

  constructor(
    path: string,
    supportedExchangeIds: readonly string[],
    runtimeCredentials: Readonly<Record<string, ExchangeCredentials>>,
  ) {
    this.#path = path;
    this.#supportedExchangeIds = [...supportedExchangeIds];
    this.#runtimeCredentials = runtimeCredentials;
  }

  async initialize(): Promise<void> {
    await this.#refreshLocalStatus();
  }

  snapshot(): ApiCredentialSettingsSnapshot {
    const configured = new Set([
      ...Object.keys(this.#runtimeCredentials).filter((id) => !this.#removedIds.has(id)),
      ...this.#localCredentialIds,
    ]);
    return {
      storage: '.env',
      secretsExposed: false,
      supportedExchangeIds: this.#supportedExchangeIds,
      configuredExchanges: [...configured].sort().map((exchangeId) => ({
        exchangeId,
        configured: true,
        hasPassword: this.#localPasswordIds.has(exchangeId)
          || Boolean(this.#runtimeCredentials[exchangeId]?.password),
        source: this.#localCredentialIds.has(exchangeId) ? 'local-env' : 'environment',
        restartRequired: this.#pendingIds.has(exchangeId),
      })),
      restartRequired: this.#pendingIds.size > 0,
    };
  }

  async save(options: {
    readonly exchangeId: string;
    readonly apiKey: string;
    readonly secret: string;
    readonly password?: string;
  }): Promise<void> {
    return this.#mutate(async () => {
    const exchangeId = this.#validateExchangeId(options.exchangeId);
    const apiKey = this.#validateSecret('API key', options.apiKey, false);
    const secret = this.#validateSecret('Secret', options.secret, false);
    const password = this.#validateSecret('Password / passphrase', options.password ?? '', true);
    const prefix = keyPrefix(exchangeId);
    const raw = await this.#read();
    const kept = raw.split(/\r?\n/).filter((line) => !this.#isCredentialLine(line, prefix));
    while (kept.at(-1) === '') kept.pop();
    kept.push(
      `${prefix}API_KEY=${envValue(apiKey)}`,
      `${prefix}SECRET=${envValue(secret)}`,
    );
    if (password) kept.push(`${prefix}PASSWORD=${envValue(password)}`);
    await this.#write(`${kept.join('\n')}\n`);
    this.#pendingIds.add(exchangeId);
    this.#removedIds.delete(exchangeId);
    await this.#refreshLocalStatus();
    });
  }

  async remove(rawExchangeId: string): Promise<void> {
    return this.#mutate(async () => {
    const exchangeId = this.#validateExchangeId(rawExchangeId);
    const prefix = keyPrefix(exchangeId);
    const raw = await this.#read();
    const kept = raw.split(/\r?\n/).filter((line) => !this.#isCredentialLine(line, prefix));
    while (kept.at(-1) === '') kept.pop();
    await this.#write(kept.length > 0 ? `${kept.join('\n')}\n` : '');
    this.#pendingIds.add(exchangeId);
    this.#removedIds.add(exchangeId);
    await this.#refreshLocalStatus();
    });
  }

  #validateExchangeId(raw: string): string {
    const exchangeId = raw.trim().toLowerCase();
    if (!this.#supportedExchangeIds.includes(exchangeId)) {
      throw new Error('Биржа не поддерживается установленной версией CCXT Pro.');
    }
    return exchangeId;
  }

  #validateSecret(label: string, raw: string, optional: boolean): string {
    const value = raw.trim();
    if (!optional && !value) throw new Error(`${label} не может быть пустым.`);
    if (value.length > SECRET_MAX_LENGTH) throw new Error(`${label} слишком длинный.`);
    if (/\r|\n|\0/.test(value)) throw new Error(`${label} содержит запрещённые символы.`);
    registerSensitiveValues([value]);
    return value;
  }

  #isCredentialLine(line: string, prefix: string): boolean {
    return new RegExp(`^\\s*${prefix}(?:API_KEY|SECRET|PASSWORD)\\s*=`).test(line);
  }

  async #read(): Promise<string> {
    try {
      return await readFile(this.#path, 'utf8');
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') return '';
      throw error;
    }
  }

  #mutate(work: () => Promise<void>): Promise<void> {
    const next = this.#writeQueue.then(work);
    this.#writeQueue = next.catch(()=>undefined);
    return next;
  }

  async #write(contents: string): Promise<void> {
    const temporary = `${this.#path}.${randomUUID()}.tmp`;
    try {
      const file = await open(temporary,'wx',0o600);
      try {await file.writeFile(contents,'utf8');await file.sync();} finally {await file.close();}
      await rename(temporary,this.#path);
    } finally {await unlink(temporary).catch(()=>undefined);}
  }

  async #refreshLocalStatus(): Promise<void> {
    const lines = (await this.#read()).split(/\r?\n/);
    const credentialIds = new Set<string>();
    const passwordIds = new Set<string>();
    for (const exchangeId of this.#supportedExchangeIds) {
      const prefix = keyPrefix(exchangeId);
      const hasApiKey = lines.some((line) => new RegExp(`^\\s*${prefix}API_KEY\\s*=`).test(line));
      const hasSecret = lines.some((line) => new RegExp(`^\\s*${prefix}SECRET\\s*=`).test(line));
      if (hasApiKey && hasSecret) credentialIds.add(exchangeId);
      if (lines.some((line) => new RegExp(`^\\s*${prefix}PASSWORD\\s*=`).test(line))) {
        passwordIds.add(exchangeId);
      }
    }
    this.#localCredentialIds = credentialIds;
    this.#localPasswordIds = passwordIds;
  }
}
