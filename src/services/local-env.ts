import {resolve} from 'node:path';

/** One persistent file is used for both startup configuration and UI credential edits. */
export function loadLocalEnv(): string {
  const path = resolve(process.env.APP_ENV_FILE ?? 'config/.env');
  process.loadEnvFile(path);
  return path;
}
