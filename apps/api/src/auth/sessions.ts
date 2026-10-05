import { createHash, randomBytes } from 'node:crypto';
import type { Request, Response } from 'express';
import { prisma } from '../db';
import { config } from '../config';

export const SESSION_COOKIE = 'locfly_session';
const DAY = 86_400_000;

export const generateToken = () => randomBytes(32).toString('base64url');
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

const ttlMs = () => config().SESSION_TTL_DAYS * DAY;

export interface SessionMeta {
  userAgent?: string | undefined;
  ip?: string | undefined;
}

export async function createSession(userId: string, meta: SessionMeta = {}): Promise<{ token: string; expiresAt: Date }> {
  const token = generateToken();
  const expiresAt = new Date(Date.now() + ttlMs());
  await prisma.session.create({
    data: { userId, tokenHash: hashToken(token), expiresAt, userAgent: meta.userAgent?.slice(0, 300) ?? null, ip: meta.ip ?? null },
  });
  return { token, expiresAt };
}

export interface ValidSession {
  sessionId: string;
  tokenHash: string;
  user: { id: string; name: string | null; email: string; emailVerifiedAt: Date | null };
}

/** Valida o token; sessão expirada é removida; a validade é renovada (janela deslizante) quando passa da metade. */
export async function validateSession(token: string): Promise<ValidSession | null> {
  const tokenHash = hashToken(token);
  const session = await prisma.session.findUnique({
    where: { tokenHash },
    include: { user: { select: { id: true, name: true, email: true, emailVerifiedAt: true } } },
  });
  if (!session) return null;

  const now = Date.now();
  if (session.expiresAt.getTime() <= now) {
    await prisma.session.delete({ where: { id: session.id } }).catch(() => {});
    return null;
  }
  if (session.expiresAt.getTime() - now < ttlMs() / 2) {
    await prisma.session.update({ where: { id: session.id }, data: { expiresAt: new Date(now + ttlMs()), lastUsedAt: new Date(now) } }).catch(() => {});
  }
  return { sessionId: session.id, tokenHash, user: session.user };
}

export async function revokeSession(token: string): Promise<void> {
  await prisma.session.deleteMany({ where: { tokenHash: hashToken(token) } });
}

/** Encerra todas as sessões do usuário (exceto a indicada, se houver) — troca/redefinição de senha. */
export async function revokeAllSessions(userId: string, exceptTokenHash?: string): Promise<number> {
  const { count } = await prisma.session.deleteMany({
    where: { userId, ...(exceptTokenHash ? { tokenHash: { not: exceptTokenHash } } : {}) },
  });
  return count;
}

export async function deleteExpiredSessions(): Promise<number> {
  const { count } = await prisma.session.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  return count;
}

// ── Cookies ────────────────────────────────────────────────────────────────

export function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of (header ?? '').split(';')) {
    const i = part.indexOf('=');
    if (i < 1) continue;
    const name = part.slice(0, i).trim();
    const raw = part.slice(i + 1).trim().replace(/^"|"$/g, '');
    try {
      out[name] ??= decodeURIComponent(raw);
    } catch {
      out[name] ??= raw;
    }
  }
  return out;
}

export function setSessionCookie(res: Response, token: string, expiresAt: Date): void {
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: config().cookieSecure,
    sameSite: 'lax', // não é enviado em POST/DELETE vindos de outros sites (CSRF); links externos funcionam
    path: '/',
    expires: expiresAt,
  });
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE, { httpOnly: true, secure: config().cookieSecure, sameSite: 'lax', path: '/' });
}

/** Cookie tem prioridade; `Authorization: Bearer` continua aceito (compatibilidade com o front atual). */
export function extractToken(req: Request): { token: string; via: 'cookie' | 'bearer' } | null {
  const cookie = parseCookies(req.headers.cookie)[SESSION_COOKIE];
  if (cookie) return { token: cookie, via: 'cookie' };
  const auth = req.headers.authorization;
  if (auth?.startsWith('Bearer ') && auth.length > 7) return { token: auth.slice(7), via: 'bearer' };
  return null;
}
