/// <reference lib="dom" /> // `page.evaluate` roda no navegador: usa document/window/fetch

import * as cheerio from 'cheerio';
import { z } from 'zod';
import { ScraperParams, ScrapedOffer } from '../types';
import type { BrowserContext } from 'playwright';
import { newContext, closeBrowser } from '../browser';
import { devParams } from '../dev-params';
import { logger as log, reportError } from '../logger';

const SITE = 'https://www.movida.com.br';
const ITINERARY_URL = `${SITE}/reserva/itinerario-escolher/`;
const DEEP_LINK = `${SITE}/aluguel`; // página de busca do site novo (2026-12)
const PICKUP_HOUR = '10:00';
/** O site exibe a diária sem a "Taxa de aluguel (15%)"; somamos para comparar com as demais locadoras. */
export const RENTAL_FEE_RATE = 0.15;

// ── Contrato dos dados (validado com Zod) ──────────────────────────────────

/** Loja da lista `var lojas = [...]` embutida na página do itinerário. */
const Loja = z.object({
  id: z.string(),
  NOME: z.string(),
  IATA: z.string(),
  AEROPORTO: z.string(),
  ESTADO: z.string().nullish(),
  CIDADE: z.string().nullish(),
  LATITUDE: z.string().nullish(),
  LONGITUDE: z.string().nullish(),
  OPERATIONTIMES: z.unknown().optional(),
  IS24H: z.union([z.string(), z.number()]).nullish(),
}).passthrough();
const Lojas = z.array(Loja).min(1);
type Loja = z.infer<typeof Loja>;

/** Card de grupo extraído da página de escolha de veículo. */
const Card = z.object({
  group: z.string(),            // "HW"
  groupName: z.string(),        // "SUV automático"
  model: z.string().min(1),     // "VW T-Cross, Nivus ou similar"
  price: z.number().positive(), // diária exibida (paga na loja), SEM a taxa de aluguel
  transmission: z.string(),
  seats: z.number().int().positive(),
  hasAC: z.boolean(),
  imageUrl: z.string().optional(),
});
type Card = z.infer<typeof Card>;

// ── Helpers ────────────────────────────────────────────────────────────────

function normalize(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

/** Categoria a partir do nome do grupo ("SUV automático", "Econômico sedan com ar condicionado"…). */
export function mapCategory(groupName: string): ScrapedOffer['category'] {
  const s = groupName.toUpperCase();
  if (/VAN|MASTER|DUCATO|SPRINTER/.test(s)) return 'VAN';
  if (/\bSUV\b|4X4|CROSSOVER/.test(s)) return 'SUV';
  if (/EXECUT|LUXO/.test(s)) return 'LUXO';
  if (/INTERMEDI|PICK-?UP/.test(s)) return 'INTERMEDIARIO';
  return 'ECONOMICO'; // Compacto / Econômico (inclui sedan econômico)
}

/** Grupos exclusivos para PCD não são oferta pública. */
export function isPublicGroup(groupName: string): boolean {
  return !/PCD/i.test(groupName);
}

/** Escolhe a loja pelo texto digitado; prefere aeroporto e correspondência exata de cidade. */
export function matchLoja(lojas: Loja[], location: string): Loja | undefined {
  const q = normalize(location);
  if (!q) return undefined;
  const byIata = lojas.filter(l => normalize(l.IATA) === q); // digitou o código do aeroporto (GRU)
  if (byIata.length) return byIata.find(l => l.AEROPORTO === '1') ?? byIata[0];
  const byCity = lojas.filter(l => normalize(l.CIDADE ?? '') === q);
  const byName = lojas.filter(l => normalize(l.NOME).includes(q));
  const pool = byCity.length ? byCity : byName;
  return pool.find(l => l.AEROPORTO === '1') ?? pool[0];
}

/** `application/x-www-form-urlencoded` em ISO-8859-1 (o site é latin1). */
export function encodeFormLatin1(fields: Record<string, string>): string {
  const enc = (v: string) =>
    Array.from(v, (ch) => {
      const code = ch.charCodeAt(0);
      if (/[A-Za-z0-9*\-._]/.test(ch)) return ch;
      if (ch === ' ') return '+';
      return `%${(code < 256 ? code : 63).toString(16).toUpperCase().padStart(2, '0')}`;
    }).join('');
  return Object.entries(fields).map(([k, v]) => `${enc(k)}=${enc(v)}`).join('&');
}

const brDate = (iso: string) => iso.split('-').reverse().join('/');

export function buildForm(loja: Loja, params: ScraperParams): Record<string, string> {
  const ops = JSON.stringify(loja.OPERATIONTIMES ?? []);
  const is24h = String(loja.IS24H ?? '0');
  const name = loja.NOME;
  return {
    loja: name, loja1: name,
    iata_retirada: loja.IATA, loja_iata: loja.IATA, loja_iata_id: loja.id,
    data_retirada: brDate(params.startDate), hora_retirada: PICKUP_HOUR,
    lojad: name, loja2: name,
    lojad_iata: loja.IATA, lojad_iata_id: loja.id, iata_devolucao: loja.IATA,
    data_devolucao: brDate(params.endDate), hora_devolucao: PICKUP_HOUR,
    cupom: '', chk_devolucao_loja: 'false', diaria_adicional: 'false',
    cordx: loja.LATITUDE ?? '', cordy: loja.LONGITUDE ?? '',
    loja_operationTime: ops, loja_is24h: is24h,
    lojad_is24h: is24h, lojad_operationTime: ops,
  };
}

class StoreNotFoundError extends Error {}
/** A página do fluxo antigo não existe mais (o site foi refeito): não adianta esperar nem tentar de novo. */
export class SiteChangedError extends Error {}

/** O site novo devolve 200 com a página "Página não encontrada - 404" para rotas que deixaram de existir. */
export function isNotFoundPage(title: string, status: number | undefined): boolean {
  return status === 404 || /n[ãa]o encontrada|\b404\b/i.test(title);
}

// ── Parse da página de escolha de veículo ──────────────────────────────────

const parseBRL = (s: string) => parseFloat(s.replace(/\./g, '').replace(',', '.'));

export function parseCards(html: string): Card[] {
  const $ = cheerio.load(html);
  const cards: Card[] = [];
  let invalid = 0;

  $('.veiculoBox').each((_, el) => {
    const box = $(el);
    const groupText = box.find('div.grupo').first().text().replace(/\s+/g, ' ').trim(); // "GRUPO HW - SUV automático"
    const m = groupText.match(/^GRUPO\s+([A-Z0-9]+)\s*[-–]\s*(.+)$/);
    const priceTitle = box.find('span.clube-price__value-discount--size_walk').first().attr('title');
    if (!m || !priceTitle) return; // layouts auxiliares (clube/template) não são grupos de oferta

    const label = (title: string) => box.find(`span.reserva__label[title="${title}"]`).first().text().replace(/\s+/g, ' ').trim();
    const img = box.find('img.veiculoBox__car').first().attr('src');
    const seatsMatch = label('Ocupantes').match(/\d+/);

    const parsed = Card.safeParse({
      group: m[1],
      groupName: m[2],
      model: box.find('b').first().text().replace(/\s+/g, ' ').trim(),
      price: parseBRL(priceTitle),
      transmission: /autom/i.test(label('Transmissão')) ? 'Automático' : 'Manual',
      seats: seatsMatch ? Number(seatsMatch[0]) : 5,
      hasAC: label('Ar condicionado') !== '',
      imageUrl: img?.startsWith('http') ? img : undefined,
    });
    if (parsed.success) cards.push(parsed.data);
    else invalid++;
  });

  if (invalid > 0) log.warn({ invalid, valid: cards.length }, '[MOVIDA] cards fora do contrato ignorados');
  return cards;
}

/**
 * A Movida guarda o itinerário em sessão (POST /reserva/info), então não existe URL pronta com as datas.
 * O link aponta para uma página do LocFly que reenvia esse POST no navegador do usuário e cai na escolha de veículo.
 */
export function bridgeLink(form: Record<string, string>): string {
  return `/ir/movida?f=${Buffer.from(JSON.stringify(form)).toString('base64url')}`;
}

export function toOffers(cards: Card[], deepLink: string = DEEP_LINK): ScrapedOffer[] {
  return cards.filter(c => isPublicGroup(c.groupName)).map(c => ({
    provider: 'MOVIDA' as const,
    groupCode: c.group,
    model: c.model.replace(/,?\s*ou similar\s*$/i, '').trim(),
    category: mapCategory(c.groupName),
    price: Math.round(c.price * (1 + RENTAL_FEE_RATE) * 100) / 100,
    transmission: c.transmission,
    hasAC: c.hasAC,
    seats: c.seats,
    deepLink,
    imageUrl: c.imageUrl,
    source: 'live' as const,
  }));
}

// ── Coleta (browser só para passar pelo Cloudflare; o resto é fetch de dentro da página) ──

// Um único contexto é reaproveitado entre buscas: o cookie de liberação do Cloudflare persiste e evita novo desafio a cada busca.
let sharedContext: Promise<BrowserContext> | null = null;

function getContext(): Promise<BrowserContext> {
  if (!sharedContext) sharedContext = newContext();
  return sharedContext;
}

async function resetContext(): Promise<void> {
  const ctx = sharedContext;
  sharedContext = null;
  await ctx?.then(c => c.close()).catch(() => {});
}

/** Todas as lojas da Movida (lista embutida na página do itinerário) — para montar o catálogo de cidades. */
export async function listMovidaStores(): Promise<Loja[]> {
  const context = await getContext();
  const page = await context.newPage();
  try {
    await page.goto(ITINERARY_URL, { waitUntil: 'domcontentloaded', timeout: 40_000 });
    await page.waitForFunction(() => Array.isArray((window as unknown as { lojas?: unknown }).lojas), undefined, { timeout: 25_000 });
    return Lojas.parse(await page.evaluate(() => (window as unknown as { lojas: unknown }).lojas));
  } finally {
    await page.close().catch(() => {});
  }
}

async function fetchEscolhaHtml(params: ScraperParams): Promise<{ html: string; form: Record<string, string> }> {
  try {
    return await fetchEscolhaHtmlOnce(params, await getContext());
  } catch (err) {
    if (err instanceof StoreNotFoundError || err instanceof SiteChangedError) throw err;
    log.warn({ err }, '[MOVIDA] falha na coleta — nova tentativa com contexto limpo');
    await resetContext();
    return fetchEscolhaHtmlOnce(params, await getContext());
  }
}

async function fetchEscolhaHtmlOnce(params: ScraperParams, context: BrowserContext): Promise<{ html: string; form: Record<string, string> }> {
  const page = await context.newPage();
  try {
    const resp = await page.goto(ITINERARY_URL, { waitUntil: 'domcontentloaded', timeout: 40_000 });
    // espera a lista de lojas OU a 404 do site novo — o que vier primeiro (sem gastar 25 s numa página que não existe)
    if (resp?.status() !== 404) {
      await page.waitForFunction(
        () => Array.isArray((window as unknown as { lojas?: unknown }).lojas) || /n[ãa]o encontrada|\b404\b/i.test(document.title),
        undefined,
        { timeout: 25_000 },
      );
    }
    if (isNotFoundPage(await page.title(), resp?.status())) {
      throw new SiteChangedError('a página de itinerário da Movida não existe mais (site novo)');
    }

    const lojas = Lojas.parse(await page.evaluate(() => (window as unknown as { lojas: unknown }).lojas));
    const loja = matchLoja(lojas, params.location);
    if (!loja) throw new StoreNotFoundError(`nenhuma loja da Movida encontrada para "${params.location}"`);
    log.info({ location: params.location, store: loja.IATA, name: loja.NOME }, '[MOVIDA] loja resolvida');

    const form = buildForm(loja, params);
    const body = encodeFormLatin1(form);
    // Atenção: sem funções auxiliares nomeadas aqui dentro — o esbuild (tsx) injeta `__name`, que não existe na página.
    const result = await page.evaluate(async (formBody: string) => {
      // o POST grava o itinerário na sessão e redireciona para a escolha de veículo
      const res = await fetch('/reserva/info', {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: formBody,
        credentials: 'include',
      });
      const charset = /charset=([\w-]+)/i.exec(res.headers.get('content-type') ?? '')?.[1] ?? 'iso-8859-1';
      const html = new TextDecoder(charset).decode(await res.arrayBuffer());
      return { status: res.status, url: res.url, html };
    }, body);

    if (result.status !== 200) throw new Error(`POST /reserva/info retornou HTTP ${result.status}`);
    if (!result.url.includes('escolha-seu-veiculo')) throw new Error(`redirecionamento inesperado: ${result.url}`);
    return { html: result.html, form };
  } finally {
    await page.close().catch(() => {});
  }
}

const FLEET: Omit<ScrapedOffer, 'source'>[] = [
  // ECONÔMICO
  { provider: 'MOVIDA', model: 'Renault Kwid', category: 'ECONOMICO', price: 72.90, transmission: 'Manual', hasAC: true, seats: 5, deepLink: DEEP_LINK, imageUrl: 'https://prdmovida.blob.core.windows.net/public/imagens/cars/t3_grupo_AX.jpg' },
  { provider: 'MOVIDA', model: 'Fiat Mobi', category: 'ECONOMICO', price: 67.90, transmission: 'Manual', hasAC: true, seats: 5, deepLink: DEEP_LINK },
  { provider: 'MOVIDA', model: 'Hyundai HB20', category: 'ECONOMICO', price: 84.90, transmission: 'Automático', hasAC: true, seats: 5, deepLink: DEEP_LINK, imageUrl: 'https://prdmovida.blob.core.windows.net/public/imagens/cars/t3_grupo_B.jpg' },
  { provider: 'MOVIDA', model: 'Chevrolet Onix Hatch', category: 'ECONOMICO', price: 88.90, transmission: 'Automático', hasAC: true, seats: 5, deepLink: DEEP_LINK },
  { provider: 'MOVIDA', model: 'Fiat Argo', category: 'ECONOMICO', price: 86.90, transmission: 'Manual', hasAC: true, seats: 5, deepLink: DEEP_LINK },
  { provider: 'MOVIDA', model: 'VW Polo', category: 'ECONOMICO', price: 92.90, transmission: 'Manual', hasAC: true, seats: 5, deepLink: DEEP_LINK },
  // INTERMEDIÁRIO
  { provider: 'MOVIDA', model: 'Chevrolet Onix Plus', category: 'INTERMEDIARIO', price: 96.90, transmission: 'Automático', hasAC: true, seats: 5, deepLink: DEEP_LINK, imageUrl: 'https://prdmovida.blob.core.windows.net/public/imagens/cars/t3_grupo_BX.jpg' },
  { provider: 'MOVIDA', model: 'Nissan Versa', category: 'INTERMEDIARIO', price: 119.90, transmission: 'Automático', hasAC: true, seats: 5, deepLink: DEEP_LINK },
  { provider: 'MOVIDA', model: 'Volkswagen Virtus', category: 'INTERMEDIARIO', price: 129.90, transmission: 'Automático', hasAC: true, seats: 5, deepLink: DEEP_LINK },
  { provider: 'MOVIDA', model: 'Toyota Yaris Sedan', category: 'INTERMEDIARIO', price: 134.90, transmission: 'Automático', hasAC: true, seats: 5, deepLink: DEEP_LINK },
  { provider: 'MOVIDA', model: 'Nissan Sentra', category: 'INTERMEDIARIO', price: 144.90, transmission: 'Automático', hasAC: true, seats: 5, deepLink: DEEP_LINK },
  { provider: 'MOVIDA', model: 'Honda Civic', category: 'INTERMEDIARIO', price: 159.90, transmission: 'Automático', hasAC: true, seats: 5, deepLink: DEEP_LINK },
  // SUV
  { provider: 'MOVIDA', model: 'Renault Duster', category: 'SUV', price: 199.90, transmission: 'Manual', hasAC: true, seats: 5, deepLink: DEEP_LINK },
  { provider: 'MOVIDA', model: 'Fiat Pulse', category: 'SUV', price: 209.90, transmission: 'Automático', hasAC: true, seats: 5, deepLink: DEEP_LINK },
  { provider: 'MOVIDA', model: 'Volkswagen T-Cross', category: 'SUV', price: 219.90, transmission: 'Automático', hasAC: true, seats: 5, deepLink: DEEP_LINK },
  { provider: 'MOVIDA', model: 'Hyundai Creta', category: 'SUV', price: 229.90, transmission: 'Automático', hasAC: true, seats: 5, deepLink: DEEP_LINK },
  { provider: 'MOVIDA', model: 'Hyundai Tucson', category: 'SUV', price: 269.90, transmission: 'Automático', hasAC: true, seats: 5, deepLink: DEEP_LINK },
  { provider: 'MOVIDA', model: 'Jeep Compass', category: 'SUV', price: 289.90, transmission: 'Automático', hasAC: true, seats: 5, deepLink: DEEP_LINK },
  { provider: 'MOVIDA', model: 'Jeep Commander', category: 'SUV', price: 329.90, transmission: 'Automático', hasAC: true, seats: 7, deepLink: DEEP_LINK },
  // LUXO
  { provider: 'MOVIDA', model: 'Toyota Corolla', category: 'LUXO', price: 249.90, transmission: 'Automático', hasAC: true, seats: 5, deepLink: DEEP_LINK },
  { provider: 'MOVIDA', model: 'Audi A4', category: 'LUXO', price: 430.00, transmission: 'Automático', hasAC: true, seats: 5, deepLink: DEEP_LINK },
  { provider: 'MOVIDA', model: 'BMW Série 3', category: 'LUXO', price: 480.00, transmission: 'Automático', hasAC: true, seats: 5, deepLink: DEEP_LINK },
  // VAN
  { provider: 'MOVIDA', model: 'Renault Master', category: 'VAN', price: 360.00, transmission: 'Manual', hasAC: true, seats: 15, deepLink: DEEP_LINK },
  { provider: 'MOVIDA', model: 'Fiat Ducato', category: 'VAN', price: 340.00, transmission: 'Manual', hasAC: true, seats: 12, deepLink: DEEP_LINK },
];

export async function scrapeMovida(params: ScraperParams): Promise<ScrapedOffer[]> {
  try {
    const { html, form } = await fetchEscolhaHtml(params);
    const offers = toOffers(parseCards(html), bridgeLink(form));
    if (offers.length > 0) {
      log.info({ offers: offers.length }, '[MOVIDA] ofertas reais capturadas');
      return offers;
    }
    log.warn('[MOVIDA] página sem grupos disponíveis');
  } catch (err) {
    if (err instanceof StoreNotFoundError) {
      log.info({ location: params.location }, '[MOVIDA] sem loja na localidade');
      return []; // não inventa frota para uma cidade onde a Movida não opera
    }
    reportError(err, { provider: 'MOVIDA', location: params.location });
  }

  log.warn('[MOVIDA] sem cotação real — usando frota de referência (estimada)');
  return FLEET.map(o => ({ ...o, source: 'estimated' as const }));
}

if (require.main === module) {
  scrapeMovida(devParams())
    .then((r) => console.log(`Movida: ${r.length} ofertas\n`, r.slice(0, 3)))
    .catch(console.error)
    .finally(() => closeBrowser().finally(() => process.exit(0)));
}
