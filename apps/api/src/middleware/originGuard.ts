import type { NextFunction, Request, Response } from 'express';
import { config } from '../config';
import { SESSION_COOKIE, parseCookies } from '../auth/sessions';

const SAFE = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Defesa em profundidade contra CSRF (além do SameSite=Lax): requisição que muda estado e traz o cookie de sessão
 * só passa se o `Origin` (quando presente) for um dos permitidos. Chamadas com `Authorization: Bearer` não usam
 * credencial ambiente e não são afetadas.
 */
export function originGuard(req: Request, res: Response, next: NextFunction): void {
  if (SAFE.has(req.method)) return next();
  const origin = req.headers.origin;
  const hasSessionCookie = Boolean(parseCookies(req.headers.cookie)[SESSION_COOKIE]);
  if (hasSessionCookie && origin && !config().CORS_ORIGIN.includes(origin)) {
    res.status(403).json({ error: 'Origem não permitida' });
    return;
  }
  next();
}
