import {spawn} from 'node:child_process';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {checkJsonHealth} from './healthcheck.mjs';

/** Watch the application from a separate event loop; Docker owns every restart. */
export function runContainer({
  entry = 'dist/main.js', args = ['--web'], signal,
  healthUrl = 'http://127.0.0.1:3000/health', startupGraceMs = 300_000,
  healthIntervalMs = 10_000, healthTimeoutMs = 5000,
  unhealthyThreshold = 6, shutdownGraceMs = 75_000,
} = {}) {
  return new Promise(resolveExit => {
    const child = spawn(process.execPath, [entry, ...args], {stdio: 'inherit'});
    const startedAt = Date.now();
    let failures = 0, checking = false, stopping = false, failed = false, finished = false;
    let forceTimer;
    const stop = (unhealthy = false) => {
      if (stopping || finished) return;
      stopping = true;
      failed = unhealthy;
      if (unhealthy) process.stderr.write('Application health failed repeatedly; stopping for Docker restart.\n');
      child.kill('SIGTERM');
      forceTimer = setTimeout(() => {
        process.stderr.write('Application shutdown deadline exceeded; terminating child.\n');
        child.kill('SIGKILL');
      }, shutdownGraceMs);
    };
    const shutdown = () => stop();
    const timer = setInterval(async () => {
      if (checking || stopping || finished || Date.now() - startedAt < startupGraceMs) return;
      checking = true;
      try {
        const health = await checkJsonHealth(healthUrl, healthTimeoutMs);
        if (finished || stopping) return;
        failures = health.ok ? 0 : failures + 1;
        if (failures >= unhealthyThreshold) stop(true);
      } finally {checking = false;}
    }, healthIntervalMs);
    const finish = code => {
      if (finished) return;
      finished = true;
      clearInterval(timer);
      clearTimeout(forceTimer);
      signal?.removeEventListener('abort', shutdown);
      resolveExit(failed ? 1 : stopping ? 0 : code ?? 1);
    };
    child.once('error', error => {process.stderr.write(`Application spawn failed: ${error.message}\n`); finish(1);});
    child.once('exit', code => finish(code));
    signal?.addEventListener('abort', shutdown, {once: true});
    if (signal?.aborted) shutdown();
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const controller = new AbortController();
  process.once('SIGTERM', () => controller.abort());
  process.once('SIGINT', () => controller.abort());
  process.exitCode = await runContainer({signal: controller.signal});
}
