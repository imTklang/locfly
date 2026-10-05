import type { Request } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';

const MINUTE = 60_000;
const base = { standardHeaders: 'draft-8', legacyHeaders: false } as const;
const ip = (req: Request) => ipKeyGenerator(req.ip ?? '0.0.0.0');
const emailOf = (req: Request) => (typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '');

/** Buscas disparam scrapers (caros); limita por IP. Ajustável por env. */
export const searchRateLimit = rateLimit({
  ...base,
  windowMs: MINUTE,
  limit: Number(process.env.SEARCH_RATE_LIMIT_PER_MIN) || 20,
  message: { error: 'Muitas buscas em pouco tempo. Aguarde um instante e tente de novo.' },
});

/** Teto geral da API por IP (protege rotas baratas contra varredura). */
export const apiRateLimit = rateLimit({
  ...base,
  windowMs: MINUTE,
  limit: Number(process.env.API_RATE_LIMIT_PER_MIN) || 300,
  message: { error: 'Muitas requisições. Tente novamente em instantes.' },
});

/** Tentativas de login por IP + e-mail: freia força bruta sem bloquear outros usuários do mesmo IP. */
export const loginRateLimit = rateLimit({
  ...base,
  windowMs: 15 * MINUTE,
  limit: 10,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => `${ip(req)}|${emailOf(req)}`,
  message: { error: 'Muitas tentativas de login. Aguarde 15 minutos ou redefina a senha.' },
});

export const registerRateLimit = rateLimit({
  ...base,
  windowMs: 60 * MINUTE,
  limit: Number(process.env.REGISTER_RATE_LIMIT_PER_HOUR) || 5,
  keyGenerator: ip,
  message: { error: 'Muitos cadastros deste endereço. Tente novamente mais tarde.' },
});

/** Pedidos de e-mail (redefinição/confirmação): evita usar a API para enviar spam a terceiros. */
export const emailRateLimit = rateLimit({
  ...base,
  windowMs: 15 * MINUTE,
  limit: 5,
  keyGenerator: (req) => `${ip(req)}|${emailOf(req)}`,
  message: { error: 'Muitos pedidos. Aguarde alguns minutos.' },
});
