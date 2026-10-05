import { z } from 'zod';
import { ScraperParams, ScrapedOffer } from '../types';
import { newContext, closeBrowser } from '../browser';
import { devParams } from '../dev-params';
import { logger as log, reportError } from '../logger';

// ── Contrato da API (validado com Zod: se o site mudar, falha explícita em vez de lixo silencioso) ──

const GroupDetail = z.object({ label: z.string() }).passthrough();

const Availability = z.object({
  groupId: z.string(),
  isAvailable: z.boolean(),
  unitDailyValue: z.number(),
  group: z.object({
    info: z.string(),
    modelsDescription: z.string().optional().default(''),
    details: z.array(GroupDetail).optional().default([]),
    imageUrls: z.array(z.string()).optional().default([]),
  }).passthrough(),
}).passthrough();

export const QuotationResponse = z.object({
  isSuccess: z.boolean(),
  message: z.string().nullish(),
  data: z.object({ availabilities: z.array(Availability) }).passthrough().nullish(),
}).passthrough();

const StoreList = z.object({
  isSuccess: z.boolean(),
  data: z.array(z.object({
    storeCode: z.string(),
    description: z.string(),
    storeType: z.number(), // 1 = aeroporto
  }).passthrough()).nullish(),
}).passthrough();

type Availability = z.infer<typeof Availability>;
type GroupDetail = z.infer<typeof GroupDetail>;

// ── Helpers ────────────────────────────────────────────────────────────────

function mapCategory(info: string): ScrapedOffer['category'] {
  const s = info.toUpperCase();
  if (/VAN|MINIVAN|FURGÃO|FURGAO/.test(s)) return 'VAN';
  if (/\bSUV\b|4X4|CROSSOVER/.test(s)) return 'SUV';
  if (/EXECUT|LUXO|PREMIUM|ESPECIAL/.test(s)) return 'LUXO';
  if (/INTERMEDIÁRI|INTERMEDIARI|SEDAN|MÉDIO\b|MEDIO\b|PICAPE/.test(s)) return 'INTERMEDIARIO';
  return 'ECONOMICO';
}

function parseTransmission(details: GroupDetail[]): string {
  const trans = details.find(d => /transmissão|transmissao|câmbio|cambio/i.test(d.label));
  if (!trans) return 'Automático'; // modern UNIDAS fleet is mostly automatic
  return /automát|automatic|cvt|auto\b/i.test(trans.label) ? 'Automático' : 'Manual';
}

function parseSeats(details: GroupDetail[]): number {
  const seats = details.find(d => /lugar/i.test(d.label));
  if (!seats) return 5;
  const m = seats.label.match(/\d+/);
  return m ? parseInt(m[0]) : 5;
}

// ── Static fallback ────────────────────────────────────────────────────────

const DEEP_LINK = 'https://www.unidas.com.br/reserve-um-carro';

const FLEET: Omit<ScrapedOffer, 'source'>[] = [
  // ECONÔMICO
  { provider: 'UNIDAS', model: 'Fiat Mobi', category: 'ECONOMICO', price: 74.95, transmission: 'Manual', hasAC: true, seats: 5, deepLink: DEEP_LINK },
  { provider: 'UNIDAS', model: 'Renault Kwid', category: 'ECONOMICO', price: 69.90, transmission: 'Manual', hasAC: true, seats: 5, deepLink: DEEP_LINK },
  { provider: 'UNIDAS', model: 'Volkswagen Gol', category: 'ECONOMICO', price: 82.90, transmission: 'Manual', hasAC: true, seats: 5, deepLink: DEEP_LINK },
  { provider: 'UNIDAS', model: 'Hyundai HB20', category: 'ECONOMICO', price: 84.90, transmission: 'Manual', hasAC: true, seats: 5, deepLink: DEEP_LINK },
  { provider: 'UNIDAS', model: 'Chevrolet Onix', category: 'ECONOMICO', price: 89.90, transmission: 'Automático', hasAC: true, seats: 5, deepLink: DEEP_LINK },
  { provider: 'UNIDAS', model: 'Fiat Argo', category: 'ECONOMICO', price: 85.90, transmission: 'Manual', hasAC: true, seats: 5, deepLink: DEEP_LINK },
  // INTERMEDIÁRIO
  { provider: 'UNIDAS', model: 'Hyundai HB20S Automático', category: 'INTERMEDIARIO', price: 129.90, transmission: 'Automático', hasAC: true, seats: 5, deepLink: DEEP_LINK },
  { provider: 'UNIDAS', model: 'Nissan Versa', category: 'INTERMEDIARIO', price: 134.90, transmission: 'Automático', hasAC: true, seats: 5, deepLink: DEEP_LINK },
  { provider: 'UNIDAS', model: 'Toyota Yaris Sedan', category: 'INTERMEDIARIO', price: 139.90, transmission: 'Automático', hasAC: true, seats: 5, deepLink: DEEP_LINK },
  { provider: 'UNIDAS', model: 'Volkswagen Virtus', category: 'INTERMEDIARIO', price: 149.90, transmission: 'Automático', hasAC: true, seats: 5, deepLink: DEEP_LINK },
  { provider: 'UNIDAS', model: 'Honda City', category: 'INTERMEDIARIO', price: 154.90, transmission: 'Automático', hasAC: true, seats: 5, deepLink: DEEP_LINK },
  // SUV
  { provider: 'UNIDAS', model: 'Renault Duster', category: 'SUV', price: 199.90, transmission: 'Manual', hasAC: true, seats: 5, deepLink: DEEP_LINK },
  { provider: 'UNIDAS', model: 'Volkswagen T-Cross', category: 'SUV', price: 219.90, transmission: 'Automático', hasAC: true, seats: 5, deepLink: DEEP_LINK },
  { provider: 'UNIDAS', model: 'Hyundai Creta', category: 'SUV', price: 249.90, transmission: 'Automático', hasAC: true, seats: 5, deepLink: DEEP_LINK },
  { provider: 'UNIDAS', model: 'Jeep Renegade', category: 'SUV', price: 239.90, transmission: 'Automático', hasAC: true, seats: 5, deepLink: DEEP_LINK },
  { provider: 'UNIDAS', model: 'Mitsubishi Eclipse Cross', category: 'SUV', price: 264.90, transmission: 'Automático', hasAC: true, seats: 5, deepLink: DEEP_LINK },
  { provider: 'UNIDAS', model: 'Jeep Compass', category: 'SUV', price: 279.90, transmission: 'Automático', hasAC: true, seats: 5, deepLink: DEEP_LINK },
  // LUXO
  { provider: 'UNIDAS', model: 'Toyota Corolla', category: 'LUXO', price: 259.90, transmission: 'Automático', hasAC: true, seats: 5, deepLink: DEEP_LINK },
  { provider: 'UNIDAS', model: 'Jeep Grand Cherokee', category: 'LUXO', price: 490.00, transmission: 'Automático', hasAC: true, seats: 5, deepLink: DEEP_LINK },
  { provider: 'UNIDAS', model: 'BMW Série 3', category: 'LUXO', price: 460.00, transmission: 'Automático', hasAC: true, seats: 5, deepLink: DEEP_LINK },
  // VAN
  { provider: 'UNIDAS', model: 'Fiat Ducato', category: 'VAN', price: 350.00, transmission: 'Manual', hasAC: true, seats: 15, deepLink: DEEP_LINK },
  { provider: 'UNIDAS', model: 'Renault Master', category: 'VAN', price: 385.00, transmission: 'Manual', hasAC: true, seats: 14, deepLink: DEEP_LINK },
];

// ── API HTTP ───────────────────────────────────────────────────────────────

const API_BASE = 'https://apisiterac.unidas.com.br/api/v3';
const HOME = 'https://www.unidas.com.br/';
const SALES_CHANNEL_ID = 22; // site web
const HTTP_TIMEOUT_MS = 20_000;

let apiKeyPromise: Promise<string> | null = null;

/** O site envia uma `apikey` estática em todas as chamadas à API; lemos do tráfego da home (sem preencher formulário). */
export async function bootstrapApiKey(): Promise<string> {
  const context = await newContext();
  try {
    const page = await context.newPage();
    let timer: NodeJS.Timeout | undefined;
    const found = new Promise<string>((resolve, reject) => {
      timer = setTimeout(() => reject(new Error('apikey da Unidas não encontrada no tráfego da home')), 30_000);
      page.on('request', (req) => {
        const key = req.headers()['apikey'];
        if (key && req.url().startsWith(API_BASE)) { clearTimeout(timer); resolve(key); }
      });
    });
    // Se o tempo vencer enquanto page.goto ainda espera, `found` rejeitaria sem ninguém ouvindo e o Node derrubaria
    // o processo (unhandledRejection). Este catch vazio só marca como tratada; o `await found` abaixo relança o erro.
    found.catch(() => {});
    try {
      await page.goto(HOME, { waitUntil: 'domcontentloaded', timeout: 30_000 });
      return await found;
    } finally {
      clearTimeout(timer);
    }
  } finally {
    await context.close();
  }
}

async function getApiKey(forceRefresh = false): Promise<string> {
  if (process.env.UNIDAS_API_KEY) return process.env.UNIDAS_API_KEY;
  if (!apiKeyPromise || forceRefresh) {
    // memoiza a *promise* para que chamadas concorrentes compartilhem um único bootstrap
    const p = bootstrapApiKey().then((key) => { log.info('[UNIDAS] apikey obtida via bootstrap'); return key; });
    p.catch(() => { if (apiKeyPromise === p) apiKeyPromise = null; });
    apiKeyPromise = p;
  }
  return apiKeyPromise;
}

class StoreNotFoundError extends Error {}

class HttpStatusError extends Error {
  constructor(public status: number, url: string) { super(`HTTP ${status} em ${url}`); }
}

/** Esperas antes de repetir uma chamada que a Unidas respondeu com 5xx (costuma ser passageiro). */
const RETRY_DELAYS_MS = [400, 1_200];

export async function apiFetch(path: string, init: RequestInit = {}): Promise<unknown> {
  const doFetch = async (apikey: string) => {
    for (let attempt = 0; ; attempt++) {
      const res = await fetch(`${API_BASE}${path}`, {
        ...init,
        headers: { apikey, accept: 'application/json', 'content-type': 'application/json', ...init.headers },
        signal: AbortSignal.timeout(HTTP_TIMEOUT_MS),
      });
      if (res.status >= 500 && attempt < RETRY_DELAYS_MS.length) {
        log.warn({ status: res.status, path: path.split('?')[0], attempt: attempt + 1 }, '[UNIDAS] erro do servidor — tentando de novo');
        await new Promise((r) => setTimeout(r, RETRY_DELAYS_MS[attempt]));
        continue;
      }
      if (!res.ok) throw new HttpStatusError(res.status, path.split('?')[0]);
      return res.json();
    }
  };

  try {
    return await doFetch(await getApiKey());
  } catch (err) {
    // chave rotacionada: renova uma vez e tenta de novo
    if (err instanceof HttpStatusError && (err.status === 401 || err.status === 403) && !process.env.UNIDAS_API_KEY) {
      return doFetch(await getApiKey(true));
    }
    throw err;
  }
}

/** Lojas da Unidas que casam com cada termo (para montar o catálogo de cidades). */
export async function listUnidasStores(queries: string[]): Promise<Array<{ code: string; name: string; city: string; uf: string; airport: boolean }>> {
  const out = new Map<string, { code: string; name: string; city: string; uf: string; airport: boolean }>();
  for (const q of queries) {
    const res = await apiFetch(`/stores/details?keyWord=${encodeURIComponent(q)}&storeType=0`);
    const parsed = z.object({ data: z.array(z.object({ storeCode: z.string(), description: z.string(), storeType: z.number(), city: z.string().nullish(), state: z.string().nullish() }).passthrough()).nullish() }).passthrough().safeParse(res);
    for (const s of parsed.success ? (parsed.data.data ?? []) : []) out.set(s.storeCode, { code: s.storeCode, name: s.description, city: (s.city ?? '').trim(), uf: (s.state ?? '').trim(), airport: s.storeType === 1 });
  }
  return [...out.values()];
}

/** Resolve o código da loja pela busca da própria Unidas; prefere aeroporto (storeType 1). */
async function resolveStoreCode(location: string): Promise<string> {
  const res = StoreList.parse(await apiFetch(`/stores/details?keyWord=${encodeURIComponent(location)}&storeType=0`));
  const stores = res.data ?? [];
  const store = stores.find(s => s.storeType === 1) ?? stores[0];
  if (!store) throw new StoreNotFoundError(`nenhuma loja da Unidas encontrada para "${location}"`);
  log.info({ location, store: store.storeCode, description: store.description }, '[UNIDAS] loja resolvida');
  return store.storeCode;
}

async function fetchQuotation(params: ScraperParams): Promise<Availability[]> {
  const storeCode = await resolveStoreCode(params.location);
  const json = QuotationResponse.parse(
    await apiFetch('/quotations/GetGroupsQuotation', {
      method: 'POST',
      body: JSON.stringify({
        bin: null,
        pickupDate: `${params.startDate}T10:00`,
        pickupStore: storeCode,
        devolutionDate: `${params.endDate}T10:00`,
        devolutionStore: storeCode,
        salesChannelId: SALES_CHANNEL_ID,
        coupon: null,
        language: 0,
        monthlyKm: null,
        groupId: null,
        reservationId: null,
      }),
    }),
  );
  if (!json.isSuccess || !json.data) throw new Error(`cotação recusada: ${json.message ?? 'sem mensagem'}`);
  return json.data.availabilities;
}

// ── Main export ────────────────────────────────────────────────────────────

/** Obtém a apikey antecipadamente (a 1ª busca deixa de pagar o bootstrap pelo browser). */
export async function prewarmUnidas(): Promise<void> {
  await getApiKey();
}

export async function scrapeUnidas(params: ScraperParams): Promise<ScrapedOffer[]> {
  let raw: Availability[] = [];
  try {
    raw = await fetchQuotation(params);
  } catch (err) {
    if (err instanceof StoreNotFoundError) {
      log.info({ location: params.location }, '[UNIDAS] sem loja na localidade');
      return []; // não inventa frota para uma cidade onde a Unidas não opera
    }
    reportError(err, { provider: 'UNIDAS', step: 'quotation', location: params.location });
  }

  const offers = toOffers(raw);
  if (offers.length === 0) {
    log.warn('[UNIDAS] sem cotação real — usando frota de referência (estimada)');
    return FLEET.map(o => ({ ...o, deepLink: DEEP_LINK, source: 'estimated' as const }));
  }

  return offers;
}

/** Converte as disponibilidades da API em ofertas (só grupos disponíveis e com preço). */
export function toOffers(raw: Availability[]): ScrapedOffer[] {
  return raw.filter(a => a.isAvailable && a.unitDailyValue > 0).map(a => ({
    provider: 'UNIDAS' as const,
    groupCode: a.groupId,
    model: a.group.modelsDescription || a.group.info,
    category: mapCategory(a.group.info),
    price: a.unitDailyValue,
    transmission: parseTransmission(a.group.details),
    hasAC: true,
    seats: parseSeats(a.group.details),
    deepLink: DEEP_LINK,
    imageUrl: a.group.imageUrls[0],
    source: 'live' as const,
  }));
}

if (require.main === module) {
  scrapeUnidas(devParams())
    .then(r => console.log(`Unidas: ${r.length} ofertas\n`, JSON.stringify(r.slice(0, 3), null, 2)))
    .catch(console.error)
    .finally(() => closeBrowser().finally(() => process.exit(0)));
}
