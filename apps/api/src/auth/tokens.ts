import type { AuthTokenType } from '../db';
import { prisma } from '../db';
import { generateToken, hashToken } from './sessions';

export const TOKEN_TTL_MS: Record<AuthTokenType, number> = {
  VERIFY_EMAIL: 48 * 3_600_000,
  RESET_PASSWORD: 60 * 60_000,
};

/** Cria um token de uso único (invalidando os anteriores do mesmo tipo) e devolve o valor bruto para o e-mail. */
export async function createAuthToken(userId: string, type: AuthTokenType): Promise<string> {
  const raw = generateToken();
  await prisma.$transaction([
    prisma.authToken.deleteMany({ where: { userId, type, usedAt: null } }),
    prisma.authToken.create({ data: { userId, type, tokenHash: hashToken(raw), expiresAt: new Date(Date.now() + TOKEN_TTL_MS[type]) } }),
  ]);
  return raw;
}

/** Consome o token de forma atômica (duas requisições simultâneas não o usam duas vezes). Devolve o userId ou null. */
export async function consumeAuthToken(raw: string, type: AuthTokenType): Promise<string | null> {
  const tokenHash = hashToken(raw);
  const token = await prisma.authToken.findUnique({ where: { tokenHash } });
  if (!token || token.type !== type) return null;

  const claimed = await prisma.authToken.updateMany({
    where: { id: token.id, usedAt: null, expiresAt: { gt: new Date() } },
    data: { usedAt: new Date() },
  });
  return claimed.count === 1 ? token.userId : null;
}

export async function deleteExpiredAuthTokens(): Promise<number> {
  const { count } = await prisma.authToken.deleteMany({
    where: { OR: [{ expiresAt: { lt: new Date() } }, { usedAt: { lt: new Date(Date.now() - 7 * 86_400_000) } }] },
  });
  return count;
}
