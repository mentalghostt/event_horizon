import { createHash, timingSafeEqual } from 'node:crypto';

export interface DashboardAuth { readonly username: string; readonly password: string }

export function requireDashboardAuth(host: string, publicOrigin: string, auth?: DashboardAuth, localOnly = false): void {
  const origin = new URL(publicOrigin);
  const localOrigin = ['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname) || origin.hostname.endsWith('.local');
  const loopbackBind = ['localhost', '127.0.0.1', '::1'].includes(host);
  // Explicit deployment contract: Docker publishes this bind only on the host loopback.
  const localContainerBind = localOnly && host === '0.0.0.0'
    && ['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname);
  if (!auth && (!localOrigin || !(loopbackBind || localContainerBind))) {
    throw new Error('Публичный dashboard требует DASHBOARD_AUTH_USER и DASHBOARD_AUTH_PASSWORD; Origin/CSRF token не являются аутентификацией.');
  }
  if (auth && (!auth.username || auth.username.includes(':') || auth.password.length < 20)) {
    throw new Error('Нужны имя пользователя без двоеточия и пароль dashboard не короче 20 символов.');
  }
  if (auth && !localOrigin && origin.protocol !== 'https:') throw new Error('Публичный dashboard требует HTTPS.');
}

export function validBasicAuth(header: string | undefined, auth: DashboardAuth): boolean {
  if (!header?.startsWith('Basic ') || header.length > 4096) return false;
  const supplied = Buffer.from(header.slice(6), 'base64').toString('utf8');
  const digest = (value: string) => createHash('sha256').update(value).digest();
  return timingSafeEqual(digest(supplied), digest(`${auth.username}:${auth.password}`));
}

export class RequestBudget {
  readonly #buckets = new Map<string, {startedAt: number; count: number}>();
  allow(key: string, maximum: number, now = Date.now()): boolean {
    for (const [id, bucket] of this.#buckets) if (now - bucket.startedAt >= 60_000) this.#buckets.delete(id);
    const bucket = this.#buckets.get(key);
    if (bucket) return ++bucket.count <= maximum;
    if (this.#buckets.size >= 1024) return false;
    this.#buckets.set(key, {startedAt: now, count: 1});
    return true;
  }
}
