import * as Sentry from '@sentry/node';
import dotenv from 'dotenv';
import { setErrorReporter } from '@locfly/scrapers';
import { logger } from './logger';

dotenv.config();

export const sentryEnabled = !!process.env.SENTRY_DSN;

if (sentryEnabled) {
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.NODE_ENV ?? 'development',
    tracesSampleRate: 0.1,
  });
}

setErrorReporter((err, context) => {
  if (sentryEnabled) Sentry.captureException(err, { extra: context });
});

// Rede de segurança: uma promessa rejeitada e esquecida em algum scraper não deve derrubar API/worker (o Node
// encerraria o processo). Registra (e envia ao Sentry, se houver) e segue; erros realmente fatais continuam fatais.
process.on('unhandledRejection', (reason) => {
  logger.error({ err: reason }, '[process] unhandledRejection — registrado e ignorado para manter o serviço no ar');
  if (sentryEnabled) Sentry.captureException(reason);
});

export { Sentry };
