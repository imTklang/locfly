import { randomBytes, scrypt as scryptCb, timingSafeEqual, type ScryptOptions } from 'node:crypto';
import bcrypt from 'bcrypt';
import { z } from 'zod';

const scrypt = (password: string, salt: Buffer, keylen: number, opts: ScryptOptions) =>
  new Promise<Buffer>((resolve, reject) => scryptCb(password, salt, keylen, opts, (err, key) => (err ? reject(err) : resolve(key))));

// OWASP: scrypt N=2^17,r=8,p=1 é o ideal; N=2^15 mantém ~100ms e 32MB por hash num servidor pequeno.
const PARAMS = { N: 2 ** 15, r: 8, p: 1, keylen: 64 } as const;
const MAXMEM = 128 * PARAMS.N * PARAMS.r * 2;

/** `scrypt$N$r$p$salt$hash` (base64). */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(password, salt, PARAMS.keylen, { N: PARAMS.N, r: PARAMS.r, p: PARAMS.p, maxmem: MAXMEM });
  return ['scrypt', PARAMS.N, PARAMS.r, PARAMS.p, salt.toString('base64'), key.toString('base64')].join('$');
}

async function verifyScrypt(password: string, stored: string): Promise<boolean> {
  const [, n, r, p, saltB64, hashB64] = stored.split('$');
  if (!n || !r || !p || !saltB64 || !hashB64) return false;
  const expected = Buffer.from(hashB64, 'base64');
  const key = await scrypt(password, Buffer.from(saltB64, 'base64'), expected.length, { N: Number(n), r: Number(r), p: Number(p), maxmem: 128 * Number(n) * Number(r) * 2 });
  return key.length === expected.length && timingSafeEqual(key, expected);
}

/** Aceita scrypt (atual) e bcrypt (legado — contas criadas antes da Fase 4). */
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  if (stored.startsWith('scrypt$')) return verifyScrypt(password, stored);
  if (stored.startsWith('$2')) return bcrypt.compare(password, stored);
  return false;
}

/** true se o hash é legado (bcrypt) ou usa parâmetros mais fracos que os atuais → regravar após login bem-sucedido. */
export function needsRehash(stored: string): boolean {
  if (!stored.startsWith('scrypt$')) return true;
  const [, n, r, p] = stored.split('$');
  return Number(n) < PARAMS.N || Number(r) < PARAMS.r || Number(p) < PARAMS.p;
}

let dummyHash: Promise<string> | undefined;
/** Gasta o mesmo tempo de uma verificação real (login de e-mail inexistente não revela que a conta não existe). */
export async function verifyDummy(password: string): Promise<void> {
  dummyHash ??= hashPassword('dummy-password-for-timing');
  await verifyScrypt(password, await dummyHash);
}

// ── Política de senha ──────────────────────────────────────────────────────

const COMMON = new Set([
  '12345678', '123456789', '1234567890', 'password', 'password1', 'senha123', 'senha1234', 'qwertyui', 'qwerty123',
  'abc12345', 'iloveyou', '11111111', '00000000', 'admin123', 'letmein1', 'welcome1', 'brasil123', 'mudar123',
  'abcd1234', '87654321', 'passw0rd', 'q1w2e3r4', '12341234', 'locfly123',
]);

export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;

/** Mensagem de erro (pt-BR) ou null se a senha é aceitável. `email` evita senhas derivadas do próprio login. */
export function passwordProblem(password: string, email?: string): string | null {
  if (password.length < PASSWORD_MIN) return `A senha deve ter pelo menos ${PASSWORD_MIN} caracteres`;
  if (password.length > PASSWORD_MAX) return `A senha deve ter no máximo ${PASSWORD_MAX} caracteres`;
  if (COMMON.has(password.toLowerCase())) return 'Essa senha é muito comum. Escolha outra';
  if (new Set(password).size <= 2) return 'A senha é muito repetitiva';
  const local = email?.split('@')[0]?.toLowerCase();
  if (local && local.length >= 4 && password.toLowerCase().includes(local)) return 'A senha não pode conter o seu e-mail';
  return null;
}

/** Schema Zod de senha (sem checar e-mail — use `passwordProblem` onde o e-mail é conhecido). */
export const passwordSchema = z.string().superRefine((v, ctx) => {
  const problem = passwordProblem(v);
  if (problem) ctx.addIssue({ code: 'custom', message: problem });
});
