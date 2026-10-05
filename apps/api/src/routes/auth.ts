import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { prisma } from '../db';
import { logger } from '../logger';
import { requireAuth, type AuthRequest } from '../middleware/auth';
import { emailRateLimit, loginRateLimit, registerRateLimit } from '../middleware/rateLimit';
import { hashPassword, needsRehash, passwordProblem, verifyDummy, verifyPassword, PASSWORD_MAX } from '../auth/password';
import { clearSessionCookie, createSession, extractToken, hashToken, revokeAllSessions, revokeSession, setSessionCookie, validateSession } from '../auth/sessions';
import { consumeAuthToken, createAuthToken } from '../auth/tokens';
import { emailQueue } from '../queue/emailQueue';

const router = Router();

const email = z.string().trim().toLowerCase().max(254).pipe(z.email('E-mail inválido'));
const registerSchema = z.object({ name: z.string().trim().min(2, 'Nome deve ter pelo menos 2 caracteres').max(100), email, password: z.string().max(PASSWORD_MAX, `A senha deve ter no máximo ${PASSWORD_MAX} caracteres`) });
const loginSchema = z.object({ email, password: z.string().min(1).max(PASSWORD_MAX) });
const tokenSchema = z.object({ token: z.string().min(20).max(200) });

const firstIssue = (e: z.ZodError) => e.issues[0]?.message ?? 'Dados inválidos';

function publicUser(u: { id: string; name: string | null; email: string; emailVerifiedAt: Date | null }) {
  return { id: u.id, name: u.name, email: u.email, emailVerified: u.emailVerifiedAt !== null };
}

/** Abre a sessão: cookie httpOnly + token no corpo (o front atual ainda o usa como Bearer; a Fase 5 deixa só o cookie). */
async function startSession(req: Request, res: Response, user: Parameters<typeof publicUser>[0], status = 200) {
  const { token, expiresAt } = await createSession(user.id, { userAgent: req.headers['user-agent'], ip: req.ip });
  setSessionCookie(res, token, expiresAt);
  res.status(status).json({ token, user: publicUser(user) });
}

async function sendVerification(user: { id: string; email: string; name: string | null }) {
  const token = await createAuthToken(user.id, 'VERIFY_EMAIL');
  await emailQueue.add('verify-email', { kind: 'verify-email', to: user.email, userName: user.name, token });
}

router.post('/register', registerRateLimit, async (req: Request, res: Response) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) return void res.status(400).json({ error: firstIssue(parsed.error) });
  const { name, email: mail, password } = parsed.data;

  const problem = passwordProblem(password, mail);
  if (problem) return void res.status(400).json({ error: problem });

  if (await prisma.user.findFirst({ where: { email: { equals: mail, mode: 'insensitive' } }, select: { id: true } })) {
    return void res.status(409).json({ error: 'E-mail já cadastrado' });
  }
  const user = await prisma.user.create({ data: { name, email: mail, passwordHash: await hashPassword(password) } });
  await sendVerification(user).catch((err) => logger.error({ err, userId: user.id }, '[auth] falha ao enfileirar confirmação de e-mail'));
  await startSession(req, res, user, 201);
});

router.post('/login', loginRateLimit, async (req: Request, res: Response) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) return void res.status(400).json({ error: firstIssue(parsed.error) });
  const { email: mail, password } = parsed.data;

  const user = await prisma.user.findFirst({ where: { email: { equals: mail, mode: 'insensitive' } } });
  if (!user) {
    await verifyDummy(password); // mesmo custo de uma verificação real: não revela se a conta existe
    return void res.status(401).json({ error: 'Credenciais inválidas' });
  }
  if (!(await verifyPassword(password, user.passwordHash))) {
    return void res.status(401).json({ error: 'Credenciais inválidas' });
  }
  if (needsRehash(user.passwordHash)) {
    await prisma.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(password) } }).catch((err) => logger.warn({ err }, '[auth] falha ao atualizar hash legado'));
  }
  await startSession(req, res, user);
});

router.post('/logout', requireAuth, async (req: AuthRequest, res: Response) => {
  if (req.sessionToken) await revokeSession(req.sessionToken);
  clearSessionCookie(res);
  res.status(204).send();
});

/**
 * "Quem sou eu?" sem erro: 200 com o usuário, ou `{ user: null }` para visitante. O front usa esta rota ao carregar
 * (um 401 aqui apareceria como erro vermelho no console de todo visitante); `/me` segue exigindo login.
 */
router.get('/session', async (req: Request, res: Response) => {
  const found = extractToken(req);
  const session = found ? await validateSession(found.token) : null;
  res.json({ user: session ? publicUser(session.user) : null });
});

router.get('/me', requireAuth, async (req: AuthRequest, res: Response) => {
  const user = await prisma.user.findUnique({ where: { id: req.userId }, select: { id: true, name: true, email: true, emailVerifiedAt: true, createdAt: true } });
  if (!user) return void res.status(404).json({ error: 'Usuário não encontrado' });
  res.json({ ...publicUser(user), createdAt: user.createdAt });
});

router.post('/verify-email', async (req: Request, res: Response) => {
  const parsed = tokenSchema.safeParse(req.body);
  if (!parsed.success) return void res.status(400).json({ error: 'Link inválido' });
  const userId = await consumeAuthToken(parsed.data.token, 'VERIFY_EMAIL');
  if (!userId) return void res.status(400).json({ error: 'Link inválido ou expirado' });
  await prisma.user.update({ where: { id: userId }, data: { emailVerifiedAt: new Date() } });
  res.status(204).send();
});

router.post('/resend-verification', requireAuth, emailRateLimit, async (req: AuthRequest, res: Response) => {
  const user = await prisma.user.findUnique({ where: { id: req.userId } });
  if (!user) return void res.status(404).json({ error: 'Usuário não encontrado' });
  if (user.emailVerifiedAt) return void res.status(409).json({ error: 'E-mail já confirmado' });
  await sendVerification(user);
  res.status(202).json({ ok: true });
});

/** Sempre 202, exista a conta ou não (não revela quais e-mails estão cadastrados). */
router.post('/forgot-password', emailRateLimit, async (req: Request, res: Response) => {
  const parsed = z.object({ email }).safeParse(req.body);
  if (!parsed.success) return void res.status(400).json({ error: firstIssue(parsed.error) });

  const user = await prisma.user.findFirst({ where: { email: { equals: parsed.data.email, mode: 'insensitive' } } });
  if (user) {
    const token = await createAuthToken(user.id, 'RESET_PASSWORD');
    await emailQueue.add('reset-password', { kind: 'reset-password', to: user.email, userName: user.name, token });
  }
  res.status(202).json({ ok: true });
});

router.post('/reset-password', async (req: Request, res: Response) => {
  const parsed = tokenSchema.extend({ password: z.string().max(PASSWORD_MAX) }).safeParse(req.body);
  if (!parsed.success) return void res.status(400).json({ error: firstIssue(parsed.error) });

  // valida a senha antes de queimar o token (erro de digitação não deve invalidar o link)
  const peek = await prisma.authToken.findUnique({ where: { tokenHash: hashToken(parsed.data.token) }, include: { user: { select: { email: true } } } });
  const problem = passwordProblem(parsed.data.password, peek?.user.email);
  if (problem) return void res.status(400).json({ error: problem });

  const userId = await consumeAuthToken(parsed.data.token, 'RESET_PASSWORD');
  if (!userId) return void res.status(400).json({ error: 'Link inválido ou expirado' });

  await prisma.user.update({ where: { id: userId }, data: { passwordHash: await hashPassword(parsed.data.password) } });
  // abrir o link enviado ao e-mail prova que a pessoa controla a caixa de entrada
  await prisma.user.updateMany({ where: { id: userId, emailVerifiedAt: null }, data: { emailVerifiedAt: new Date() } });
  await revokeAllSessions(userId); // quem tinha a senha antiga perde o acesso
  res.status(204).send();
});

router.post('/change-password', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = z.object({ currentPassword: z.string().min(1).max(PASSWORD_MAX), newPassword: z.string().max(PASSWORD_MAX) }).safeParse(req.body);
  if (!parsed.success) return void res.status(400).json({ error: firstIssue(parsed.error) });

  const user = await prisma.user.findUnique({ where: { id: req.userId } });
  if (!user || !(await verifyPassword(parsed.data.currentPassword, user.passwordHash))) {
    return void res.status(401).json({ error: 'Senha atual incorreta' });
  }
  const problem = passwordProblem(parsed.data.newPassword, user.email);
  if (problem) return void res.status(400).json({ error: problem });

  await prisma.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(parsed.data.newPassword) } });
  await revokeAllSessions(user.id, req.sessionTokenHash); // mantém só a sessão atual
  res.status(204).send();
});

/** Exclusão de conta (LGPD): exige a senha; apaga sessões, tokens, alertas e favoritos em cascata. */
router.delete('/me', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = z.object({ password: z.string().min(1).max(PASSWORD_MAX) }).safeParse(req.body);
  if (!parsed.success) return void res.status(400).json({ error: 'Informe a senha para confirmar' });

  const user = await prisma.user.findUnique({ where: { id: req.userId } });
  if (!user || !(await verifyPassword(parsed.data.password, user.passwordHash))) {
    return void res.status(401).json({ error: 'Senha incorreta' });
  }
  await prisma.user.delete({ where: { id: user.id } });
  clearSessionCookie(res);
  logger.info({ userId: user.id }, '[auth] conta excluída');
  res.status(204).send();
});

export default router;
