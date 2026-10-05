/// <reference lib="dom" /> // `page.evaluate` roda no navegador: usa document/window/fetch

import { z } from 'zod';
import type { BrowserContext, Page } from 'playwright';
import { ScraperParams, ScrapedOffer } from '../types';
import { newContext, closeBrowser } from '../browser';
import { devParams } from '../dev-params';
import { logger as log, reportError } from '../logger';

const HOME = 'https://www.localiza.com/brasil/pt-br';
const API = 'https://canaisdigitais-api.localiza.com/sitelocaliza-api-netcore/v1';
const DEEP_LINK = 'https://www.localiza.com/brasil/pt-br/grupos-de-carros';
const PICKUP_TIME = '10:00:00.000';
const DEFAULT_SERVICE_FEE_PCT = 15;

// ── Contrato da API (validado com Zod) ─────────────────────────────────────

const Agencias = z.array(z.object({
  codigoPais: z.string().optional(),
  agencias: z.array(z.object({
    codigoLocaliza: z.string(),
    codigoIata: z.string().nullish(),
    nome: z.string(),
    aeroporto: z.boolean(),
    enderecos: z.array(z.object({
      cidade: z.string().nullish(),
      cidadeMetropolitana: z.string().nullish(),
      uf: z.string().nullish(),
    }).passthrough()).default([]),
  }).passthrough()),
}).passthrough());

const Oferta = z.object({
  disponivel: z.boolean(),
  tarifa: z.object({
    valorDiaria: z.number(),
    percentualTaxaServico: z.number().nullish(),
  }).passthrough(),
  grupoVeiculo: z.object({
    nome: z.string(),
    codigoLocaliza: z.string(),
    imagemPadrao: z.string().nullish(),
    acessorios: z.array(z.object({ descricao: z.string() }).passthrough()).default([]),
    capacidade: z.object({ quantidadePassageiros: z.number().nullish() }).passthrough().nullish(),
    veiculos: z.array(z.object({ nome: z.string() }).passthrough()).default([]),
  }).passthrough(),
}).passthrough();
export const Cotacao = z.object({ ofertas: z.array(z.unknown()) }).passthrough();

type Oferta = z.infer<typeof Oferta>;
type Agencia = z.infer<typeof Agencias>[number]['agencias'][number];

// ── Helpers ────────────────────────────────────────────────────────────────

/** Categoria a partir do nome do grupo ("SUV AUTOMÁTICO", "PICK-UP COM AR", "EXECUTIVO HÍBRIDO"…). */
export function mapCategory(nome: string): ScrapedOffer['category'] {
  const s = nome.toUpperCase();
  if (/MINIVAN|FURG[ÃA]O|\bVAN\b/.test(s)) return 'VAN';
  if (/\bSUV\b|4X4/.test(s)) return 'SUV';
  if (/PICK-?UP/.test(s)) return 'INTERMEDIARIO';
  if (/EXECUT|PRIME|LUXO/.test(s)) return 'LUXO';
  if (/INTERMEDI/.test(s)) return 'INTERMEDIARIO';
  return 'ECONOMICO'; // Compacto / Econômico
}

const normalize = (s: string | null | undefined) => (s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** Quão bem a agência corresponde ao que o usuário digitou (0 = só casou por estar no mesmo estado). */
export function agenciaScore(a: Agencia, location: string): number {
  const q = normalize(location);
  if (!q) return 0;
  const end = (a.enderecos ?? [])[0]; // defensivo: o Zod garante a lista, mas esta função é pública
  const city = normalize(end?.cidade);
  const metro = normalize(end?.cidadeMetropolitana);
  const name = normalize(a.nome);
  let score = 0;
  if (normalize(a.codigoIata) === q) score = 100; // digitou o código do aeroporto (GRU)
  else if (city === q) score = 100;
  else if (metro === q) score = 60; // ex.: Guarulhos pertence à região metropolitana de São Paulo
  else if (new RegExp(`\\b${q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(name)) score = 50; // "Congonhas" no nome do aeroporto
  else if (city.startsWith(q)) score = 30;
  return score > 0 && a.aeroporto ? score + 10 : score; // empate: prefere aeroporto
}

/** Agências do Brasil de uma resposta de busca. */
function pickBrasil(paises: z.infer<typeof Agencias>): Agencia[] {
  return paises.filter(p => !p.codigoPais || p.codigoPais === '0055').flatMap(p => p.agencias);
}

/**
 * Escolhe a agência mais relevante para o texto digitado. A API devolve todas as agências do estado quando o
 * termo bate com o nome do estado (ex.: "São Paulo" listava Araçatuba primeiro), então ranqueamos por
 * correspondência e descartamos quem só casou pelo estado.
 */
export function pickAgencia(paises: z.infer<typeof Agencias>, location: string): Agencia | undefined {
  const todas = pickBrasil(paises);
  const ranked = todas.map(a => ({ a, score: agenciaScore(a, location) })).filter(x => x.score > 0);
  ranked.sort((x, y) => y.score - x.score); // estável: empate mantém a ordem da API
  return ranked[0]?.a;
}

/** A API informa a diária SEM a taxa de serviço; somamos para comparar com as demais locadoras. */
export function toOffers(ofertas: Oferta[]): ScrapedOffer[] {
  return ofertas.filter(o => o.disponivel && o.tarifa.valorDiaria > 0).map(o => {
    const g = o.grupoVeiculo;
    const feePct = o.tarifa.percentualTaxaServico ?? DEFAULT_SERVICE_FEE_PCT;
    const nomes = g.veiculos.map(v => v.nome.trim()).filter(Boolean);
    return {
      provider: 'LOCALIZA' as const,
      groupCode: g.codigoLocaliza,
      model: nomes.length ? nomes.slice(0, 3).join(', ') : g.nome,
      category: mapCategory(g.nome),
      price: Math.round(o.tarifa.valorDiaria * (1 + feePct / 100) * 100) / 100,
      transmission: g.acessorios.some(a => /autom[aá]tico/i.test(a.descricao)) ? 'Automático' : 'Manual',
      hasAC: g.acessorios.some(a => /ar-?\s?condicionado/i.test(a.descricao)),
      seats: g.capacidade?.quantidadePassageiros ?? 5,
      deepLink: DEEP_LINK,
      imageUrl: g.imagemPadrao ?? undefined,
      source: 'live' as const,
    };
  });
}

class StoreNotFoundError extends Error {}
class BlockedError extends Error {}

// ── Sessão aquecida ─────────────────────────────────────────────────────────
// A API fica atrás de um sensor anti-bot (Akamai): sem interação humana na página, a cotação devolve 403.
// Uma interação mínima com o formulário valida a sessão; depois disso, as buscas são só `fetch` de dentro da página.

export interface Session { context: BrowserContext; page: Page }
let sessionPromise: Promise<Session> | null = null;

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const ariaDia = (d: Date) => `${d.getDate()} de ${MESES[d.getMonth()]} de ${d.getFullYear()}`;

async function warmUp(): Promise<Session> {
  const context = await newContext();
  try {
    const page = await context.newPage();
    await page.goto(HOME, { waitUntil: 'domcontentloaded', timeout: 40_000 });
    await page.waitForTimeout(4_000);
    await page.getByText('Rejeitar', { exact: true }).click({ timeout: 2_000 }).catch(() => {});

    const pickDay = async (d: Date) => {
      for (let i = 0; i < 6 && (await page.locator(`button.mat-calendar-body-cell[aria-label="${ariaDia(d)}"]`).count()) === 0; i++) {
        await page.locator('button.mat-calendar-body-cell').first().focus();
        await page.keyboard.press('PageDown');
        await page.waitForTimeout(500);
      }
      await page.locator(`button.mat-calendar-body-cell[aria-label="${ariaDia(d)}"]`).click();
      await page.waitForTimeout(1_200);
    };

    const local = page.locator('input#mat-input-2').first();
    await local.click();
    await local.pressSequentially('Guarulhos', { delay: 110 });
    await page.waitForTimeout(3_000);
    await page.getByText(/Aeroporto De Guarulhos/i).first().click();
    await page.waitForTimeout(1_500);

    const retirada = page.locator('#pickup-date');
    await retirada.click();
    await page.waitForTimeout(800);
    await retirada.pressSequentially('0', { delay: 100 }); // abre o calendário
    await page.waitForTimeout(1_200);
    await pickDay(new Date(Date.now() + 30 * 86_400_000));
    await page.getByText('10:00', { exact: true }).first().click();
    await page.waitForTimeout(1_200);
    await pickDay(new Date(Date.now() + 35 * 86_400_000));
    await page.getByText('10:00', { exact: true }).last().click();
    await page.waitForTimeout(1_500);

    log.info('[LOCALIZA] sessão aquecida');
    return { context, page };
  } catch (err) {
    await context.close().catch(() => {});
    throw err;
  }
}

export function getSession(): Promise<Session> {
  if (!sessionPromise) {
    const p = warmUp();
    p.catch(() => { if (sessionPromise === p) sessionPromise = null; });
    sessionPromise = p;
  }
  return sessionPromise;
}

async function resetSession(): Promise<void> {
  const p = sessionPromise;
  sessionPromise = null;
  await p?.then(s => s.context.close()).catch(() => {});
}

// ── Coleta ─────────────────────────────────────────────────────────────────

/** Agências da Localiza que casam com cada termo (para montar o catálogo de cidades). */
export async function listLocalizaAgencias(queries: string[]): Promise<Agencia[]> {
  const session = await getSession();
  const out = new Map<string, Agencia>();
  for (const q of queries) {
    const res = await session.page.evaluate(async (a: { api: string; q: string }) => {
      const seg = (document.cookie.match(/(?:^|; )User-Segment=([^;]+)/) || [])[1] ?? crypto.randomUUID();
      const r = await fetch(`${a.api}/Agencias/localidade/${encodeURIComponent(a.q)}`, { credentials: 'include', headers: { 'x-platform-id': 'desktop', 'user-segment': seg } });
      return { ok: r.ok, json: r.ok ? await r.json().catch(() => null) : null };
    }, { api: API, q });
    const parsed = res.ok ? Agencias.safeParse(res.json) : null;
    if (parsed?.success) for (const a of pickBrasil(parsed.data)) out.set(a.codigoLocaliza, a);
  }
  return [...out.values()];
}

async function fetchCotacao(session: Session, params: ScraperParams): Promise<Oferta[]> {
  // Atenção: sem funções auxiliares nomeadas aqui dentro — o esbuild (tsx) injeta `__name`, que não existe na página.
  const raw = await session.page.evaluate(async (a: { api: string; location: string }) => {
    const seg = (document.cookie.match(/(?:^|; )User-Segment=([^;]+)/) || [])[1] ?? crypto.randomUUID();
    const headers = { 'x-platform-id': 'desktop', 'user-segment': seg, 'content-type': 'application/json', accept: 'application/json' };

    const ag = await fetch(`${a.api}/Agencias/localidade/${encodeURIComponent(a.location)}`, { headers, credentials: 'include' });
    return { status: ag.status, json: ag.ok ? await ag.json().catch(() => null) : null };
  }, { api: API, location: params.location });

  if (raw.status === 404) throw new StoreNotFoundError(`nenhuma agência da Localiza encontrada para "${params.location}"`);
  if (raw.status === 403) throw new BlockedError('busca de agências bloqueada (403)');
  if (raw.status !== 200) throw new Error(`Agencias/localidade retornou HTTP ${raw.status}`);

  const agencia = pickAgencia(Agencias.parse(raw.json), params.location);
  if (!agencia) throw new StoreNotFoundError(`nenhuma agência da Localiza encontrada para "${params.location}"`);
  log.info({ location: params.location, agencia: agencia.codigoLocaliza, nome: agencia.nome }, '[LOCALIZA] agência resolvida');

  const cot = await session.page.evaluate(async (a: { api: string; codigo: string; start: string; end: string; time: string }) => {
    const seg = (document.cookie.match(/(?:^|; )User-Segment=([^;]+)/) || [])[1] ?? crypto.randomUUID();
    const res = await fetch(`${a.api}/Cotacoes?codigoPaisAgenciaRetirada=0055&tipoOrdenacao=2&ascendente=true`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'x-platform-id': 'desktop', 'user-segment': seg, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        codigoAgenciaRetirada: a.codigo,
        dataHoraRetirada: `${a.start}T${a.time}`,
        reservaParceiro: false,
        codigoAgenciaDevolucao: a.codigo,
        dataHoraDevolucao: `${a.end}T${a.time}`,
        utilizarPontos: false,
        clienteId: null,
      }),
    });
    return { status: res.status, json: await res.json().catch(() => null) };
  }, { api: API, codigo: agencia.codigoLocaliza, start: params.startDate, end: params.endDate, time: PICKUP_TIME });

  if (cot.status === 403) throw new BlockedError('cotação bloqueada pelo anti-bot (403)');
  if (cot.status !== 200 && cot.status !== 201) throw new Error(`Cotacoes retornou HTTP ${cot.status}`);

  const { ofertas } = Cotacao.parse(cot.json);
  const validas: Oferta[] = [];
  for (const o of ofertas) {
    const parsed = Oferta.safeParse(o);
    if (parsed.success) validas.push(parsed.data);
  }
  if (validas.length < ofertas.length) log.warn({ invalid: ofertas.length - validas.length, valid: validas.length }, '[LOCALIZA] ofertas fora do contrato ignoradas');
  if (validas.length === 0 && ofertas.length > 0) throw new Error('nenhuma oferta passou na validação');
  return validas;
}

async function collect(params: ScraperParams): Promise<ScrapedOffer[]> {
  try {
    return toOffers(await fetchCotacao(await getSession(), params));
  } catch (err) {
    if (err instanceof StoreNotFoundError) throw err;
    log.warn({ err }, '[LOCALIZA] falha na coleta — reaquecendo sessão e tentando de novo');
    await resetSession();
    return toOffers(await fetchCotacao(await getSession(), params));
  }
}

// Frota de referência — usada só se a coleta falhar (sempre marcada como estimada)
const FLEET: Omit<ScrapedOffer, 'source'>[] = [
  { provider: 'LOCALIZA', model: 'Fiat Mobi ou Similar', category: 'ECONOMICO', price: 89.90, transmission: 'Manual', hasAC: true, seats: 5, deepLink: DEEP_LINK, imageUrl: 'https://www.localiza.com/brasil-site/geral/Frota/MOBI.png' },
  { provider: 'LOCALIZA', model: 'Renault Kwid ou Similar', category: 'ECONOMICO', price: 79.90, transmission: 'Manual', hasAC: true, seats: 5, deepLink: DEEP_LINK },
  { provider: 'LOCALIZA', model: 'GM Onix ou Similar', category: 'ECONOMICO', price: 94.90, transmission: 'Manual', hasAC: true, seats: 5, deepLink: DEEP_LINK, imageUrl: 'https://www.localiza.com/brasil-site/geral/Frota/ONIC.png' },
  { provider: 'LOCALIZA', model: 'Fiat Argo ou Similar', category: 'ECONOMICO', price: 92.90, transmission: 'Manual', hasAC: true, seats: 5, deepLink: DEEP_LINK },
  { provider: 'LOCALIZA', model: 'Hyundai HB20 ou Similar', category: 'ECONOMICO', price: 109.90, transmission: 'Automático', hasAC: true, seats: 5, deepLink: DEEP_LINK, imageUrl: 'https://www.localiza.com/brasil-site/geral/Frota/HB2X.png' },
  { provider: 'LOCALIZA', model: 'Fiat Cronos ou Similar', category: 'ECONOMICO', price: 97.90, transmission: 'Automático', hasAC: true, seats: 5, deepLink: DEEP_LINK },
  { provider: 'LOCALIZA', model: 'Hyundai HB20S ou Similar', category: 'ECONOMICO', price: 104.90, transmission: 'Automático', hasAC: true, seats: 5, deepLink: DEEP_LINK },
  { provider: 'LOCALIZA', model: 'VW Polo ou Similar', category: 'INTERMEDIARIO', price: 134.90, transmission: 'Manual', hasAC: true, seats: 5, deepLink: DEEP_LINK, imageUrl: 'https://www.localiza.com/brasil-site/geral/Frota/POLO.png' },
  { provider: 'LOCALIZA', model: 'Toyota Yaris Sedan ou Similar', category: 'INTERMEDIARIO', price: 139.90, transmission: 'Automático', hasAC: true, seats: 5, deepLink: DEEP_LINK },
  { provider: 'LOCALIZA', model: 'Nissan Versa ou Similar', category: 'INTERMEDIARIO', price: 144.90, transmission: 'Automático', hasAC: true, seats: 5, deepLink: DEEP_LINK },
  { provider: 'LOCALIZA', model: 'VW Virtus ou Similar', category: 'INTERMEDIARIO', price: 149.90, transmission: 'Automático', hasAC: true, seats: 5, deepLink: DEEP_LINK },
  { provider: 'LOCALIZA', model: 'GM Onix Plus ou Similar', category: 'INTERMEDIARIO', price: 154.90, transmission: 'Automático', hasAC: true, seats: 5, deepLink: DEEP_LINK, imageUrl: 'https://www.localiza.com/brasil-site/geral/Frota/ONIS.png' },
  { provider: 'LOCALIZA', model: 'Renault Duster ou Similar', category: 'SUV', price: 199.90, transmission: 'Manual', hasAC: true, seats: 5, deepLink: DEEP_LINK },
  { provider: 'LOCALIZA', model: 'Fiat Pulse ou Similar', category: 'SUV', price: 209.90, transmission: 'Automático', hasAC: true, seats: 5, deepLink: DEEP_LINK },
  { provider: 'LOCALIZA', model: 'VW T-Cross ou Similar', category: 'SUV', price: 219.90, transmission: 'Automático', hasAC: true, seats: 5, deepLink: DEEP_LINK },
  { provider: 'LOCALIZA', model: 'Hyundai Creta ou Similar', category: 'SUV', price: 234.90, transmission: 'Automático', hasAC: true, seats: 5, deepLink: DEEP_LINK },
  { provider: 'LOCALIZA', model: 'Jeep Compass ou Similar', category: 'SUV', price: 289.90, transmission: 'Automático', hasAC: true, seats: 5, deepLink: DEEP_LINK, imageUrl: 'https://www.localiza.com/brasil-site/geral/Frota/BORL.png' },
  { provider: 'LOCALIZA', model: 'Jeep Commander ou Similar', category: 'SUV', price: 329.90, transmission: 'Automático', hasAC: true, seats: 7, deepLink: DEEP_LINK, imageUrl: 'https://www.localiza.com/brasil-site/geral/Frota/CMDR.png' },
  { provider: 'LOCALIZA', model: 'Nissan Sentra ou Similar', category: 'LUXO', price: 249.90, transmission: 'Automático', hasAC: true, seats: 5, deepLink: DEEP_LINK, imageUrl: 'https://www.localiza.com/brasil-site/geral/Frota/SETA.png' },
  { provider: 'LOCALIZA', model: 'Toyota Corolla ou Similar', category: 'LUXO', price: 259.90, transmission: 'Automático', hasAC: true, seats: 5, deepLink: DEEP_LINK },
  { provider: 'LOCALIZA', model: 'Audi A3 ou Similar', category: 'LUXO', price: 490.00, transmission: 'Automático', hasAC: true, seats: 5, deepLink: DEEP_LINK, imageUrl: 'https://www.localiza.com/brasil-site/geral/Frota/AUD3.png' },
  { provider: 'LOCALIZA', model: 'Renault Master ou Similar', category: 'VAN', price: 380.00, transmission: 'Manual', hasAC: true, seats: 14, deepLink: DEEP_LINK },
];

/** Aquece a sessão (anti-bot) antecipadamente, para a primeira busca de um usuário não pagar os ~30 s. */
export async function prewarmLocaliza(): Promise<void> {
  await getSession();
}

export async function scrapeLocaliza(params: ScraperParams): Promise<ScrapedOffer[]> {
  try {
    const offers = await collect(params);
    if (offers.length > 0) {
      log.info({ offers: offers.length }, '[LOCALIZA] ofertas reais capturadas');
      return offers;
    }
    log.warn('[LOCALIZA] cotação sem grupos disponíveis');
  } catch (err) {
    if (err instanceof StoreNotFoundError) {
      log.info({ location: params.location }, '[LOCALIZA] sem agência na localidade');
      return []; // não inventa frota para uma cidade onde a Localiza não opera
    }
    reportError(err, { provider: 'LOCALIZA', location: params.location });
  }

  log.warn('[LOCALIZA] sem cotação real — usando frota de referência (estimada)');
  return FLEET.map(o => ({ ...o, source: 'estimated' as const }));
}

if (require.main === module) {
  scrapeLocaliza(devParams())
    .then(r => console.log(`Localiza: ${r.length} ofertas\n`, r.slice(0, 3)))
    .catch(console.error)
    .finally(() => closeBrowser().finally(() => process.exit(0)));
}
