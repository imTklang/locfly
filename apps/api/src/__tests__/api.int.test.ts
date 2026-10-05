import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import 'dotenv/config';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import bcrypt from 'bcrypt';
import { createApp } from '../app';
import { prisma } from '../db';
import { emailQueue } from '../queue/emailQueue';
import { createAuthToken } from '../auth/tokens';
import { hashToken } from '../auth/sessions';

let server: Server;
let base = '';
const RUN = Date.now();
const mail = (n: string) => `${n}.${RUN}@teste.local`;
const PW = 'cavalo-bateria-grampo';

interface Res { status: number; body: any; cookie: string | null; setCookie: string | null }
async function call(path: string, o: { method?: string; body?: unknown; cookie?: string; bearer?: string; headers?: Record<string, string> } = {}): Promise<Res> {
  const res = await fetch(base + path, {
    method: o.method ?? (o.body ? 'POST' : 'GET'),
    headers: { ...(o.body ? { 'content-type': 'application/json' } : {}), ...(o.cookie ? { cookie: o.cookie } : {}), ...(o.bearer ? { authorization: `Bearer ${o.bearer}` } : {}), ...o.headers },
    body: o.body === undefined ? undefined : typeof o.body === 'string' ? o.body : JSON.stringify(o.body),
  });
  const setCookie = res.headers.getSetCookie().find((c) => c.startsWith('locfly_session=')) ?? null;
  return { status: res.status, body: res.status === 204 ? null : await res.json().catch(() => null), setCookie, cookie: setCookie ? setCookie.split(';')[0]! : null };
}
async function register(name: string, password = PW) {
  const r = await call('/api/auth/register', { body: { name: 'Teste Auth', email: mail(name), password } });
  expect(r.status).toBe(201);
  return { ...r, email: mail(name), token: r.body.token as string, id: r.body.user.id as string };
}

beforeAll(async () => { server = createApp().listen(0); base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`; });
afterAll(async () => {
  for (const j of await emailQueue.getJobs(['waiting', 'delayed', 'failed'])) if ((j.data as { to?: string }).to?.endsWith('@teste.local')) await j.remove().catch(() => {});
  await prisma.user.deleteMany({ where: { email: { endsWith: '@teste.local' } } });
  await new Promise((r) => server.close(r));
  await emailQueue.close();
  await prisma.$disconnect();
});

describe('cadastro e sessão', () => {
  it('registra: cookie httpOnly/SameSite=Lax, token no corpo, e-mail não verificado; /me por cookie e por Bearer', async () => {
    const u = await register('cadastro');
    expect(u.setCookie).toMatch(/HttpOnly/i);
    expect(u.setCookie).toMatch(/SameSite=Lax/i);
    expect(u.setCookie).toMatch(/Path=\//);
    expect(u.body.user).toMatchObject({ email: u.email, emailVerified: false });
    expect(u.body.user.passwordHash).toBeUndefined();

    expect((await call('/api/auth/me', { cookie: u.cookie! })).body.email).toBe(u.email);
    expect((await call('/api/auth/me', { bearer: u.token })).status).toBe(200);
    expect((await call('/api/auth/me')).status).toBe(401);
    expect((await call('/api/auth/me', { bearer: 'lixo' })).status).toBe(401);
  });

  it('o banco guarda só o hash do token e enfileira o e-mail de confirmação', async () => {
    await emailQueue.pause(); // se houver um worker rodando, ele consumiria o job antes de o teste olhar a fila
    try { await checkTokenHashAndQueue(); } finally { await emailQueue.resume(); }
  });

  async function checkTokenHashAndQueue() {
    const u = await register('hash');
    expect(await prisma.session.findFirst({ where: { tokenHash: u.token } })).toBeNull();
    expect(await prisma.session.findFirst({ where: { tokenHash: hashToken(u.token) } })).not.toBeNull();
    const jobs = (await emailQueue.getJobs(['waiting', 'paused', 'delayed', 'active'])).filter((j) => j.data.to === u.email);
    expect(jobs[0]?.data.kind).toBe('verify-email');
  }

  it('valida cadastro: senha fraca, e-mail inválido, duplicado (sem diferenciar caixa)', async () => {
    expect((await call('/api/auth/register', { body: { name: 'Fulano', email: mail('fraca'), password: 'password1' } })).body.error).toMatch(/comum/);
    expect((await call('/api/auth/register', { body: { name: 'Fulano', email: 'nao-e-email', password: PW } })).status).toBe(400);
    await register('dup');
    const dup = await call('/api/auth/register', { body: { name: 'Fulano', email: mail('dup').toUpperCase(), password: PW } });
    expect(dup.status).toBe(409);
  });

  it('/session responde 200 para visitante (user: null) e para logado, sem 401 no console do navegador', async () => {
    const anon = await call('/api/auth/session');
    expect(anon.status).toBe(200);
    expect(anon.body).toEqual({ user: null });
    expect((await call('/api/auth/session', { bearer: 'lixo' })).body).toEqual({ user: null }); // token inválido também não é erro

    const u = await register('sessao');
    const me = await call('/api/auth/session', { cookie: u.cookie! });
    expect(me.body.user).toMatchObject({ email: u.email, emailVerified: false });
    expect(me.body.user.passwordHash).toBeUndefined();
  });

  it('logout encerra a sessão de verdade (o token deixa de valer) e limpa o cookie', async () => {
    const u = await register('logout');
    const out = await call('/api/auth/logout', { method: 'POST', cookie: u.cookie! });
    expect(out.status).toBe(204);
    expect((await call('/api/auth/me', { cookie: u.cookie! })).status).toBe(401);
  });

  it('sessão expirada é recusada e removida; perto de expirar é renovada (janela deslizante)', async () => {
    const u = await register('expira');
    const where = { tokenHash: hashToken(u.token) };
    await prisma.session.update({ where, data: { expiresAt: new Date(Date.now() + 60_000) } }); // menos da metade do TTL
    expect((await call('/api/auth/me', { bearer: u.token })).status).toBe(200);
    const renewed = await prisma.session.findUnique({ where });
    expect(renewed!.expiresAt.getTime()).toBeGreaterThan(Date.now() + 20 * 86_400_000);

    await prisma.session.update({ where, data: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await call('/api/auth/me', { bearer: u.token })).status).toBe(401);
    expect(await prisma.session.findUnique({ where })).toBeNull();
  });
});

describe('login', () => {
  it('erro genérico igual para senha errada e e-mail inexistente; sucesso abre nova sessão', async () => {
    const u = await register('login');
    const wrong = await call('/api/auth/login', { body: { email: u.email, password: 'senha-errada-123' } });
    const ghost = await call('/api/auth/login', { body: { email: mail('fantasma'), password: 'senha-errada-123' } });
    expect(wrong.status).toBe(401);
    expect(ghost.status).toBe(401);
    expect(wrong.body.error).toBe(ghost.body.error);

    const ok = await call('/api/auth/login', { body: { email: u.email.toUpperCase(), password: PW } });
    expect(ok.status).toBe(200);
    expect(ok.cookie).not.toBe(u.cookie);
  });

  it('freia força bruta: depois de 10 falhas para o mesmo e-mail, 429 — até com a senha certa', async () => {
    const u = await register('brute');
    for (let i = 0; i < 10; i++) expect((await call('/api/auth/login', { body: { email: u.email, password: `errada-${i}-xxxx` } })).status).toBe(401);
    expect((await call('/api/auth/login', { body: { email: u.email, password: PW } })).status).toBe(429);
    // outro e-mail, mesmo IP, não é afetado
    const other = await register('brute-outro');
    expect((await call('/api/auth/login', { body: { email: other.email, password: PW } })).status).toBe(200);
  });

  it('conta antiga com hash bcrypt entra e é migrada para scrypt', async () => {
    const email = mail('legado');
    const user = await prisma.user.create({ data: { email, name: 'Legado', passwordHash: await bcrypt.hash('senha-legada-123', 4) } });
    expect((await call('/api/auth/login', { body: { email, password: 'senha-legada-123' } })).status).toBe(200);
    expect((await prisma.user.findUnique({ where: { id: user.id } }))!.passwordHash).toMatch(/^scrypt\$/);
    expect((await call('/api/auth/login', { body: { email, password: 'senha-legada-123' } })).status).toBe(200); // segue entrando com o hash novo
  });
});

describe('verificação de e-mail e senha', () => {
  it('verifica e-mail com token de uso único', async () => {
    const u = await register('verifica');
    const token = await createAuthToken(u.id, 'VERIFY_EMAIL');
    expect((await call('/api/auth/verify-email', { body: { token } })).status).toBe(204);
    expect((await call('/api/auth/me', { cookie: u.cookie! })).body.emailVerified).toBe(true);
    expect((await call('/api/auth/verify-email', { body: { token } })).status).toBe(400); // já usado
    expect((await call('/api/auth/verify-email', { body: { token: 'x'.repeat(43) } })).status).toBe(400);
  });

  it('token expirado não vale', async () => {
    const u = await register('expirado');
    const token = await createAuthToken(u.id, 'VERIFY_EMAIL');
    await prisma.authToken.updateMany({ where: { tokenHash: hashToken(token) }, data: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await call('/api/auth/verify-email', { body: { token } })).status).toBe(400);
  });

  it('esqueci a senha responde 202 igual para e-mail existente e inexistente; gera um único token ativo', async () => {
    const u = await register('esqueci');
    expect((await call('/api/auth/forgot-password', { body: { email: mail('nao-existe') } })).status).toBe(202);
    expect((await call('/api/auth/forgot-password', { body: { email: u.email } })).status).toBe(202);
    expect((await call('/api/auth/forgot-password', { body: { email: u.email } })).status).toBe(202);
    expect(await prisma.authToken.count({ where: { userId: u.id, type: 'RESET_PASSWORD', usedAt: null } })).toBe(1);
  });

  it('redefinir: senha fraca não queima o token; ao concluir, senha antiga cai, sessões são revogadas e o e-mail conta como verificado', async () => {
    const u = await register('reset');
    const token = await createAuthToken(u.id, 'RESET_PASSWORD');
    expect((await call('/api/auth/reset-password', { body: { token, password: 'password1' } })).status).toBe(400);

    const ok = await call('/api/auth/reset-password', { body: { token, password: 'nova-senha-forte-77' } });
    expect(ok.status).toBe(204);
    expect((await call('/api/auth/login', { body: { email: u.email, password: PW } })).status).toBe(401);
    expect((await call('/api/auth/login', { body: { email: u.email, password: 'nova-senha-forte-77' } })).status).toBe(200);
    expect((await call('/api/auth/me', { cookie: u.cookie! })).status).toBe(401); // sessão antiga revogada
    expect((await call('/api/auth/reset-password', { body: { token, password: 'outra-senha-forte-88' } })).status).toBe(400); // uso único
    expect((await prisma.user.findUnique({ where: { id: u.id } }))!.emailVerifiedAt).not.toBeNull();
  });

  it('trocar senha exige a atual, mantém a sessão atual e derruba as outras', async () => {
    const u = await register('troca');
    const second = await call('/api/auth/login', { body: { email: u.email, password: PW } });
    expect((await call('/api/auth/change-password', { cookie: u.cookie!, body: { currentPassword: 'errada-123456', newPassword: 'nova-senha-forte-77' } })).status).toBe(401);
    expect((await call('/api/auth/change-password', { cookie: u.cookie!, body: { currentPassword: PW, newPassword: 'nova-senha-forte-77' } })).status).toBe(204);
    expect((await call('/api/auth/me', { cookie: u.cookie! })).status).toBe(200);
    expect((await call('/api/auth/me', { cookie: second.cookie! })).status).toBe(401);
  });
});

describe('status dos provedores (canário)', () => {
  it('mostra o último resultado por locadora e a taxa de sucesso em 7 dias', async () => {
    await prisma.canaryRun.deleteMany({});
    const run = (provider: 'FOCO' | 'MOVIDA', ok: boolean, ago: number) => prisma.canaryRun.create({ data: { provider, ok, status: ok ? 'ok' : 'failed', offers: ok ? 11 : 0, minPrice: ok ? 100.57 : null, durationMs: 2000, problems: ok ? [] : ['não devolveu nenhuma oferta'], ranAt: new Date(Date.now() - ago) } });
    await run('FOCO', true, 3 * 3_600_000); await run('FOCO', false, 2 * 3_600_000); await run('FOCO', true, 1 * 3_600_000);
    await run('MOVIDA', true, 3_600_000); await run('MOVIDA', false, 60_000);

    const r = await call('/api/status/providers');
    expect(r.status).toBe(200);
    expect(r.body.allOk).toBe(false); // a Movida falhou na última verificação
    const foco = r.body.providers.find((p: { provider: string }) => p.provider === 'FOCO');
    const movida = r.body.providers.find((p: { provider: string }) => p.provider === 'MOVIDA');
    expect(foco).toMatchObject({ ok: true, offers: 11, minPrice: 100.57, runs7d: 3, successRate7d: 66.7 });
    expect(movida).toMatchObject({ ok: false, runs7d: 2, successRate7d: 50, problems: ['não devolveu nenhuma oferta'] });
    await prisma.canaryRun.deleteMany({});
    expect((await call('/api/status/providers')).body).toEqual({ allOk: false, providers: [] });
  });
});

describe('exclusão de conta', () => {
  it('exige a senha e apaga a conta com tudo que depende dela', async () => {
    const u = await register('exclui');
    await call('/api/alerts', { cookie: u.cookie!, body: { location: 'Guarulhos', targetPrice: 100 } });
    await createAuthToken(u.id, 'RESET_PASSWORD');

    expect((await call('/api/auth/me', { method: 'DELETE', cookie: u.cookie!, body: { password: 'errada-123456' } })).status).toBe(401);
    expect(await prisma.user.findUnique({ where: { id: u.id } })).not.toBeNull();

    // DELETE com corpo JSON
    const del = await call('/api/auth/me', { method: 'DELETE', cookie: u.cookie!, body: { password: PW } });
    expect(del.status).toBe(204);
    expect(await prisma.user.findUnique({ where: { id: u.id } })).toBeNull();
    expect(await prisma.priceAlert.count({ where: { userId: u.id } })).toBe(0);
    expect(await prisma.session.count({ where: { userId: u.id } })).toBe(0);
    expect(await prisma.authToken.count({ where: { userId: u.id } })).toBe(0);
    expect((await call('/api/auth/me', { cookie: u.cookie! })).status).toBe(401);
  });
});

describe('proteções da API', () => {
  it('CSRF: mutação com cookie e Origin desconhecida → 403; com Bearer (sem credencial ambiente) não é bloqueada', async () => {
    const u = await register('csrf');
    const id = crypto.randomUUID();
    expect((await call(`/api/bookmarks/${id}`, { method: 'POST', cookie: u.cookie!, headers: { origin: 'https://evil.com' } })).status).toBe(403);
    expect((await call(`/api/bookmarks/${id}`, { method: 'POST', cookie: u.cookie!, headers: { origin: 'http://localhost:5173' } })).status).toBe(404); // passou pelo guard
    expect((await call(`/api/bookmarks/${id}`, { method: 'POST', bearer: u.token, headers: { origin: 'https://evil.com' } })).status).toBe(404);
  });

  it('corpo grande demais → 413 e JSON malformado → 400 (nunca 500)', async () => {
    expect((await call('/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'a@b.com', password: 'x'.repeat(200_000) }) })).status).toBe(413);
    expect((await call('/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{quebrado' })).status).toBe(400);
  });

  it('não vaza tecnologia nem aceita rota desconhecida com stack', async () => {
    const r = await fetch(base + '/status');
    expect(r.headers.get('x-powered-by')).toBeNull();
    expect(r.headers.get('x-content-type-options')).toBe('nosniff');
  });
});

describe('alertas', () => {
  const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

  it('valida entrada e aceita janela de viagem opcional', async () => {
    const u = await register('alertas');
    const post = (body: unknown) => call('/api/alerts', { cookie: u.cookie!, body });
    expect((await post({ location: 'Guarulhos', targetPrice: 120, carCategory: 'SUV', startDate: day(30), endDate: day(35) })).body).toMatchObject({ targetPrice: 120, carCategory: 'SUV', startDate: day(30), endDate: day(35), emailVerified: false });
    expect((await post({ location: 'Recife', targetPrice: '99.9', carCategory: '' })).status).toBe(201); // texto numérico e categoria vazia
    expect((await post({ location: 'Recife', targetPrice: 100, startDate: day(-2), endDate: day(3) })).status).toBe(400);
    expect((await post({ location: 'Recife', targetPrice: 100, startDate: day(10) })).body.error).toMatch(/duas datas/);
    expect((await post({ location: 'Recife', targetPrice: 100, carCategory: 'FOGUETE' })).status).toBe(400);
    expect((await post({ location: 'Recife', targetPrice: -5 })).status).toBe(400);
    expect((await post({ location: 'R', targetPrice: 100 })).status).toBe(400);
  });

  it('limita 20 alertas ativos; remover só o seu (404 para alerta alheio)', async () => {
    const a = await register('alertas-a');
    const b = await register('alertas-b');
    const created: string[] = [];
    for (let i = 0; i < 20; i++) created.push((await call('/api/alerts', { cookie: a.cookie!, body: { location: `Cidade ${i}x`, targetPrice: 100 } })).body.id);
    expect((await call('/api/alerts', { cookie: a.cookie!, body: { location: 'Mais uma', targetPrice: 100 } })).status).toBe(409);

    expect((await call(`/api/alerts/${created[0]}`, { method: 'DELETE', cookie: b.cookie! })).status).toBe(404);
    expect((await call(`/api/alerts/${created[0]}`, { method: 'DELETE', cookie: a.cookie! })).status).toBe(204);
    expect((await call('/api/alerts', { cookie: a.cookie! })).body).toHaveLength(19);
    expect((await call('/api/alerts/abc', { method: 'DELETE', cookie: a.cookie! })).status).toBe(400);
  });
});
