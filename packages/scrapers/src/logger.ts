import pino from 'pino';

export const logger = pino(
  process.env.NODE_ENV === 'production'
    ? { level: 'info' }
    : {
        level: process.env.LOG_LEVEL ?? 'debug',
        transport: {
          target: 'pino-pretty',
          options: { colorize: true, translateTime: 'SYS:HH:MM:ss', ignore: 'pid,hostname' },
        },
      },
);

export type ErrorReporter = (err: unknown, context: Record<string, unknown>) => void;

let reporter: ErrorReporter = () => {};

/** Permite ao host (ex.: API com Sentry) receber os erros dos scrapers. */
export function setErrorReporter(fn: ErrorReporter): void {
  reporter = fn;
}

export function reportError(err: unknown, context: Record<string, unknown>): void {
  logger.error({ err, ...context }, 'scraper error');
  try {
    reporter(err, context);
  } catch (reportErr) {
    logger.warn({ err: reportErr }, 'error reporter falhou');
  }
}
