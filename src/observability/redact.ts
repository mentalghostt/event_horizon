const sensitiveValues = new Set<string>();
export function registerSensitiveValues(values: readonly (string | undefined)[]): void {
  for (const value of values) if (value && value.length >= 4) sensitiveValues.add(value);
}
export function redactText(value: string): string {
  let safe = value;
  for (const secret of sensitiveValues) safe = safe.replaceAll(secret,'[REDACTED]');
  return safe.replace(/((?:api[-_]?key|secret|password|passphrase|signature|authorization|access[-_]?token)["']?\s*[:=]\s*["']?)[^\s&"',}]+/gi,'$1[REDACTED]').slice(0,4096);
}
export function redactContext(value: unknown, depth = 0): unknown {
  if (typeof value === 'string') return redactText(value);
  if (depth > 6) return '[truncated]';
  if (Array.isArray(value)) return value.slice(0,100).map(item=>redactContext(item,depth+1));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value)
    .filter(([key])=>!/secret|api.?key|password|signature|authorization|token/i.test(key))
    .map(([key,item])=>[key,redactContext(item,depth+1)]));
  return value;
}
