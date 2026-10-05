import { rateLimit } from 'express-rate-limit';

const windowMs = 60_000;

/** Buscas disparam scrapers (caros); limita por IP. Ajustável por env. */
export const searchRateLimit = rateLimit({
  windowMs,
  limit: Number(process.env.SEARCH_RATE_LIMIT_PER_MIN) || 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Muitas buscas em pouco tempo. Aguarde um instante e tente de novo.' },
});
