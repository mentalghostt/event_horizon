import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

export async function checkJsonHealth(url, timeoutMs = 5000) {
  try {
    const response = await fetch(url, {signal: AbortSignal.timeout(timeoutMs), cache: 'no-store'});
    if (!response.ok) return {ok: false, error: `HTTP ${response.status}`};
    const body = await response.json();
    return body?.ok === true ? {ok: true} : {ok: false, error: 'Expected JSON ok=true'};
  } catch (error) {
    return {ok: false, error: error instanceof Error ? error.message : String(error)};
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const result = await checkJsonHealth('http://127.0.0.1:3000/health');
  if (!result.ok) process.stderr.write(`${result.error}\n`);
  process.exitCode = result.ok ? 0 : 1;
}
