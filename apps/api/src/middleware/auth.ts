import type { NextFunction, Request, Response } from 'express';
import { extractToken, validateSession } from '../auth/sessions';

export interface AuthRequest extends Request {
  userId?: string;
  /** hash da sessão atual (para "encerrar as outras sessões") */
  sessionTokenHash?: string;
  /** token bruto da sessão atual (logout) */
  sessionToken?: string;
  emailVerified?: boolean;
}

export async function requireAuth(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  const found = extractToken(req);
  if (!found) {
    res.status(401).json({ error: 'Não autenticado' });
    return;
  }
  const session = await validateSession(found.token);
  if (!session) {
    res.status(401).json({ error: 'Sessão inválida ou expirada' });
    return;
  }
  req.userId = session.user.id;
  req.sessionToken = found.token;
  req.sessionTokenHash = session.tokenHash;
  req.emailVerified = session.user.emailVerifiedAt !== null;
  next();
}
