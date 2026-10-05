import * as Sentry from '@sentry/node';
import dotenv from 'dotenv';
import { setErrorReporter } from '@locfly/scrapers';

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

export { Sentry };
