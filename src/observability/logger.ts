import {redactContext} from './redact.js';
export interface LogContext {
  readonly [key: string]: unknown;
}

export class StructuredLogger {
  info(event: string, context: LogContext = {}): void {
    this.#write('info', event, context);
  }

  warn(event: string, context: LogContext = {}): void {
    this.#write('warn', event, context);
  }

  error(event: string, context: LogContext = {}): void {
    this.#write('error', event, context);
  }

  #write(level: 'info' | 'warn' | 'error', event: string, context: LogContext): void {
    const safeContext = redactContext(context) as LogContext;
    process.stdout.write(`${JSON.stringify({
      timestamp: new Date().toISOString(),
      level,
      event,
      ...safeContext,
    })}\n`);
  }
}
