import type { Page, Route } from '@playwright/test';

/** API falsa em memória: cobre os endpoints que o front usa, com a busca preenchendo aos poucos como a real. */

const ORIGIN = 'http://localhost:5173';
const PASSWORD = 'cavalo-bateria-grampo';

export const mkOffer = (over: Record<string, unknown>) => ({
  id: crypto.randomUUID(), offerKey: 'X:x', provider: 'FOCO', groupCode: 'B', model: 'Fiat Mobi', category: 'ECONOMICO', price: 100,
  prepaidPrice: null, transmission: 'Manual', hasAC: true, seats: 5, deepLink: 'https://example.com/reservar', imageUrl: null,
  source: 'LIVE', capturedAt: new Date().toISOString(), ...over,
});

export const OFFERS = {
  focoMobi: mkOffer({ id: 'o-foco-mobi', offerKey: 'FOCO:b', provider: 'FOCO', model: 'Fiat Mobi', category: 'ECONOMICO', price: 100.57, prepaidPrice: 80.46 }),
  focoSpin: mkOffer({ id: 'o-foco-spin', offerKey: 'FOCO:i+', provider: 'FOCO', model: 'Chevrolet Spin', category: 'VAN', price: 247.49, transmission: 'Automático', seats: 7 }),
  unidasKwid: mkOffer({ id: 'o-unidas-kwid', offerKey: 'UNIDAS:am', provider: 'UNIDAS', model: 'Renault Kwid', category: 'ECONOMICO', price: 95.06 }),
  movidaTcross: mkOffer({ id: 'o-movida-tcross', offerKey: 'MOVIDA:hw', provider: 'MOVIDA', model: 'VW T-Cross', category: 'SUV', price: 117.61, transmission: 'Automático' }),
  movidaMobi: mkOffer({ id: 'o-movida-mobi', offerKey: 'MOVIDA:ax', provider: 'MOVIDA', model: 'Fiat Mobi, Renault Kwid', category: 'ECONOMICO', price: 91.92 }),
};

const phases = [
  { status: 'RUNNING', providers: [{ provider: 'FOCO', status: 'ok', offers: 2, durationMs: 2100 }], offers: [OFFERS.focoMobi, OFFERS.focoSpin] },
  { status: 'RUNNING', providers: [{ provider: 'FOCO', status: 'ok', offers: 2, durationMs: 2100 }, { provider: 'UNIDAS', status: 'ok', offers: 1, durationMs: 4400 }], offers: [OFFERS.focoMobi, OFFERS.focoSpin, OFFERS.unidasKwid] },
  { status: 'DONE', providers: [{ provider: 'FOCO', status: 'ok', offers: 2, durationMs: 2100 }, { provider: 'UNIDAS', status: 'ok', offers: 1, durationMs: 4400 }, { provider: 'MOVIDA', status: 'ok', offers: 2, durationMs: 9000 }, { provider: 'LOCALIZA', status: 'failed', offers: 0, durationMs: 120000, error: 'timeout' }], offers: [OFFERS.focoMobi, OFFERS.focoSpin, OFFERS.unidasKwid, OFFERS.movidaTcross, OFFERS.movidaMobi] },
];

export interface MockOptions {
  /** começa autenticado */
  loggedIn?: boolean;
  emailVerified?: boolean;
  /** intervalo entre fases da busca (o front faz polling a cada 1,5 s) */
  phaseEveryPolls?: number;
  /** a busca nunca sai de PENDING (simula worker parado) */
  stuckPending?: boolean;
}

export async function mockApi(page: Page, opts: MockOptions = {}) {
  const state = {
    loggedIn: opts.loggedIn ?? false,
    emailVerified: opts.emailVerified ?? true,
    polls: 0,
    bookmarks: new Set<string>(),
    alerts: [] as Array<Record<string, unknown>>,
    searchBodies: [] as unknown[],
    alertBodies: [] as unknown[],
  };
  const user = () => ({ id: 'u1', name: 'Maria Demo', email: 'maria@demo.local', emailVerified: state.emailVerified });
  const all = Object.values(OFFERS);

  const cors = { 'access-control-allow-origin': ORIGIN, 'access-control-allow-credentials': 'true', 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'GET,POST,DELETE,OPTIONS' };
  const json = (route: Route, status: number, body?: unknown) =>
    route.fulfill({ status, headers: { ...cors, 'content-type': 'application/json' }, body: body === undefined ? '' : JSON.stringify(body) });

  await page.route('http://localhost:4000/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const p = url.pathname;
    const m = req.method();
    if (m === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const body = req.postData() ? JSON.parse(req.postData()!) : undefined;

    if (p === '/api/auth/session') return json(route, 200, { user: state.loggedIn ? user() : null });
    if (p === '/api/auth/me' && m === 'GET') return state.loggedIn ? json(route, 200, user()) : json(route, 401, { error: 'Não autenticado' });
    if (p === '/api/auth/login') {
      if (body.password !== PASSWORD) return json(route, 401, { error: 'Credenciais inválidas' });
      state.loggedIn = true;
      return json(route, 200, { token: 't', user: user() });
    }
    if (p === '/api/auth/register') {
      if (body.password === 'password1') return json(route, 400, { error: 'Essa senha é muito comum. Escolha outra' });
      state.loggedIn = true; state.emailVerified = false;
      return json(route, 201, { token: 't', user: user() });
    }
    if (p === '/api/auth/logout') { state.loggedIn = false; return json(route, 204); }
    if (p === '/api/auth/forgot-password') return json(route, 202, { ok: true });
    if (p === '/api/auth/reset-password') return body.token === 'bad-token-bad-token-bad' ? json(route, 400, { error: 'Link inválido ou expirado' }) : json(route, 204);
    if (p === '/api/auth/verify-email') return json(route, 204);
    if (p === '/api/auth/resend-verification') return json(route, 202, { ok: true });

    if (p === '/api/searches' && m === 'POST') { state.searchBodies.push(body); state.polls = 0; return json(route, 202, { id: 's1', status: 'PENDING', reused: false }); }
    if (p === '/api/searches/s1' && opts.stuckPending) {
      const [first] = state.searchBodies.slice(-1) as Array<{ location: string; startDate: string; endDate: string }>;
      return json(route, 200, { id: 's1', status: 'PENDING', createdAt: new Date().toISOString(), completedAt: null, location: first?.location, startDate: first?.startDate, endDate: first?.endDate, providers: [], offers: [] });
    }
    if (p === '/api/searches/s1') {
      const phase = phases[Math.min(Math.floor(state.polls / (opts.phaseEveryPolls ?? 1)), phases.length - 1)]!;
      state.polls++;
      const [first] = state.searchBodies.slice(-1) as Array<{ location: string; startDate: string; endDate: string }>;
      return json(route, 200, { id: 's1', createdAt: new Date().toISOString(), completedAt: null, location: first?.location, startDate: first?.startDate, endDate: first?.endDate, ...phase });
    }

    if (p === '/api/bookmarks' && m === 'GET') return state.loggedIn ? json(route, 200, all.filter((o) => state.bookmarks.has(o.id))) : json(route, 401, { error: 'Não autenticado' });
    if (p.startsWith('/api/bookmarks/')) {
      const id = p.split('/').pop()!;
      if (m === 'POST') state.bookmarks.add(id); else state.bookmarks.delete(id);
      return json(route, m === 'POST' ? 201 : 204, m === 'POST' ? { id: 'b' } : undefined);
    }

    if (p === '/api/alerts' && m === 'GET') return state.loggedIn ? json(route, 200, state.alerts) : json(route, 401, { error: 'Não autenticado' });
    if (p === '/api/alerts' && m === 'POST') {
      state.alertBodies.push(body);
      const alert = { id: `a${state.alerts.length + 1}`, location: body.location, targetPrice: body.targetPrice, carCategory: body.carCategory ?? null, startDate: body.startDate ?? null, endDate: body.endDate ?? null, isActive: true, createdAt: new Date().toISOString(), lastNotifiedAt: null };
      state.alerts.push(alert);
      return json(route, 201, alert);
    }
    if (p.startsWith('/api/alerts/') && m === 'DELETE') { state.alerts = state.alerts.filter((a) => a.id !== p.split('/').pop()); return json(route, 204); }

    if (p === '/api/history') {
      const key = url.searchParams.get('offerKey');
      if (key === 'FOCO:b') return json(route, 200, { points: [{ capturedAt: '2026-10-01T10:00:00Z', price: 110 }, { capturedAt: '2026-10-03T10:00:00Z', price: 105.3 }, { capturedAt: '2026-10-05T10:00:00Z', price: 100.57 }], min: 100.57, max: 110, latest: 100.57, changePct: -8.6 });
      return json(route, 200, { points: [{ capturedAt: '2026-10-05T10:00:00Z', price: 117.61 }], min: 117.61, max: 117.61, latest: 117.61, changePct: null });
    }
    if (p === '/api/status/providers') {
      const now = new Date().toISOString();
      return json(route, 200, { allOk: false, providers: [
        { provider: 'LOCALIZA', ok: true, lastRunAt: now, offers: 25, minPrice: 94.24, durationMs: 35000, problems: [], successRate7d: 100, runs7d: 28 },
        { provider: 'MOVIDA', ok: true, lastRunAt: now, offers: 19, minPrice: 93.25, durationMs: 9300, problems: [], successRate7d: 96.4, runs7d: 28 },
        { provider: 'UNIDAS', ok: true, lastRunAt: now, offers: 15, minPrice: 81.95, durationMs: 4400, problems: [], successRate7d: 100, runs7d: 28 },
        { provider: 'FOCO', ok: false, lastRunAt: now, offers: 0, minPrice: null, durationMs: 960, problems: ['não devolveu nenhuma oferta'], successRate7d: 89.3, runs7d: 28 },
      ] });
    }
    return json(route, 404, { error: 'rota não simulada: ' + p });
  });

  return state;
}

export const future = (days: number) => new Date(Date.now() + days * 86_400_000).toLocaleDateString('en-CA');
