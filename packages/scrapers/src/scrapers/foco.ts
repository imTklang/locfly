import { z } from 'zod';
import { ScraperParams, ScrapedOffer } from '../types';
import { closeBrowser } from '../browser';
import { devParams } from '../dev-params';
import { logger as log, reportError } from '../logger';

const SITE = 'https://reservas.aluguefoco.com.br';
const CMS = 'https://cms.aluguefoco.com.br';
const USER_AGENT = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Safari/537.36';
const HTTP_TIMEOUT_MS = 20_000;
const MAX_REDIRECTS = 4;

// ── Contrato dos dados (validado com Zod) ──────────────────────────────────

const Rate = z.object({
  price: z.coerce.number(),                       // total do período, pago na retirada
  pre_paid_price: z.coerce.number().optional(),   // total do período, pré-pago (cartão/pix)
  availability: z.string().optional(),
  RateID: z.string().optional(),                  // id da tarifa, usado no link direto para /extras
}).passthrough();

const VeiculoItem = z.object({
  group: z.string(),
  main_car: z.string(),
  similar_car: z.string(),
  transmission: z.string().nullish(),
  n_seats: z.number().nullish(),
  air_conditioning: z.boolean().nullish(),
  body_type: z.string().nullish(),
  availability: z.string().nullish(),
  image: z.object({ url: z.string() }).passthrough().nullish(),
  rate: z.object({ pospago: Rate.optional(), cartao: Rate.optional(), pix: Rate.optional() }).passthrough().nullish(),
}).passthrough();

const PageProps = z.object({ veiculosData: z.array(z.unknown()) }).passthrough();

const Depots = z.array(z.object({
  title: z.string(),
  city: z.string().nullish(),
  coral_code: z.string().nullish(),
  stopsell: z.boolean().nullish(),
}).passthrough());

type VeiculoItem = z.infer<typeof VeiculoItem>;

/** Categoria a partir do `body_type` do site; o nome do grupo só decide Van e Luxo/Executivo. */
export function categorize(item: { main_car: string; body_type?: string | null }): ScrapedOffer['category'] {
  const group = item.main_car.toUpperCase();
  const body = (item.body_type ?? '').toUpperCase();
  if (/MINIVAN|\bVAN\b|FURG/.test(group)) return 'VAN';
  if (/LUXO|EXECUTIV/.test(group)) return 'LUXO';
  if (body === 'SUV') return 'SUV';
  if (/SEDA|SEDÃ|SEDAN/.test(body) || /SEDAN/.test(group)) return 'INTERMEDIARIO';
  return 'ECONOMICO'; // Hatch / Compacto
}

// ── Helpers ────────────────────────────────────────────────────────────────

function normalize(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

/** Dias cobrados no período (mínimo 1). */
export function rentalDays(startDate: string, endDate: string): number {
  const ms = Date.parse(`${endDate}T00:00:00Z`) - Date.parse(`${startDate}T00:00:00Z`);
  return Math.max(1, Math.round(ms / 86_400_000));
}

const round2 = (n: number) => Math.round(n * 100) / 100;

async function httpGet(url: string, accept: string): Promise<Response> {
  const jar = new Map<string, string>();
  let current = url;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const res = await fetch(current, {
      redirect: 'manual',
      signal: AbortSignal.timeout(HTTP_TIMEOUT_MS),
      headers: {
        'user-agent': USER_AGENT,
        'accept-language': 'pt-BR,pt;q=0.9',
        accept,
        cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; '),
      },
    });
    for (const c of res.headers.getSetCookie()) {
      const [kv = ''] = c.split(';');
      const [k, ...v] = kv.split('=');
      if (k) jar.set(k, v.join('='));
    }
    const location = res.headers.get('location');
    if (res.status >= 300 && res.status < 400 && location) {
      current = new URL(location, current).href; // o site adiciona `rate_exp` via 307
      continue;
    }
    if (!res.ok) throw new Error(`HTTP ${res.status} em ${new URL(url).pathname}`);
    return res;
  }
  throw new Error(`redirects demais em ${new URL(url).pathname}`);
}

type Depot = z.infer<typeof Depots>[number];

/** Escolhe a loja pela cidade (exata) ou pelo título; ignora lojas sem código ou com stopsell. */
export function matchDepot(depots: Depot[], location: string): Depot | undefined {
  const q = normalize(location);
  const active = depots.filter(d => d.coral_code && !d.stopsell);
  return (
    active.find(d => normalize(d.city ?? '') === q) ??
    active.find(d => normalize(d.title).includes(q))
  );
}

/** Todos os depósitos da Foco (para montar o catálogo de cidades). */
export async function listFocoDepots(): Promise<Array<{ title: string; city: string; uf: string }>> {
  const depots = z.array(z.object({ title: z.string(), city: z.string().nullish(), UF: z.string().nullish(), stopsell: z.boolean().nullish() }).passthrough())
    .parse(await (await httpGet(`${SITE}/api/depots`, 'application/json')).json());
  return depots.filter((d) => !d.stopsell).map((d) => ({ title: d.title, city: (d.city ?? '').trim(), uf: (d.UF ?? '').trim() }));
}

/** Resolve a loja (`coral_code`) pela lista pública de depósitos da Foco. */
async function resolveStore(location: string): Promise<{ code: string; title: string }> {
  const depots = Depots.parse(await (await httpGet(`${SITE}/api/depots`, 'application/json')).json());
  const match = matchDepot(depots, location);
  if (!match?.coral_code) throw new StoreNotFoundError(`nenhuma loja da Foco encontrada para "${location}"`);
  return { code: match.coral_code, title: match.title };
}

class StoreNotFoundError extends Error {}

/** O site redirecionou para a home (sem grupos): datas fora da janela que ele cota por este caminho (retirada muito próxima). */
export class NoQuotationError extends Error {}

/** id da cotação (`quotation.id` do `__NEXT_DATA__`), exigido pela página de extras. */
export function extractQuotationId(html: string): number | undefined {
  const m = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (!m?.[1]) return undefined;
  const id = (JSON.parse(m[1]) as { props?: { pageProps?: { quotation?: { id?: unknown } } } }).props?.pageProps?.quotation?.id;
  return typeof id === 'number' ? id : undefined;
}

/** A cotação da Foco vale cerca de 1 hora; o link direto para /extras segue o mesmo prazo. */
const QUOTE_TTL_MS = 55 * 60_000;

/** Link direto para a página de extras do grupo escolhido, com loja e datas da busca (abre numa sessão nova). */
export function buildExtrasLink(item: VeiculoItem, ctx: { storeCode: string; startDate: string; endDate: string; quotationId?: number }): string | undefined {
  const { pospago, cartao, pix } = item.rate ?? {};
  const standard = cartao ?? pospago ?? pix;
  if (ctx.quotationId === undefined || !standard?.RateID) return undefined;
  const qs = new URLSearchParams({
    pickup_store: ctx.storeCode, pickup_date: ctx.startDate, pickup_time: '12:00',
    return_store: ctx.storeCode, return_date: ctx.endDate, return_time: '12:00',
    rate_exp: String(Date.now() + QUOTE_TTL_MS),
    rate_id: String(ctx.quotationId),
    vehicle_rate: standard.RateID,
    vehicle_class: item.group,
  });
  if (pix?.RateID) qs.set('rate_pix', pix.RateID);
  if (cartao?.RateID) qs.set('rate_cartao', cartao.RateID);
  if (pospago?.RateID) qs.set('rate_pospago', pospago.RateID);
  qs.set('cdp_id', 'FOCPRE');
  return `${SITE}/extras?${qs}`;
}

export function extractVeiculos(html: string): VeiculoItem[] {
  const m = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (!m?.[1]) throw new Error('__NEXT_DATA__ ausente na página de veículos da Foco');
  const data = JSON.parse(m[1]) as { props?: { pageProps?: unknown } };
  const pageProps = data.props?.pageProps as Record<string, unknown> | undefined;
  if (pageProps && !('veiculosData' in pageProps) && ('depotsOptions' in pageProps || 'serverErrors' in pageProps)) {
    throw new NoQuotationError('a Foco não cotou estas datas (página redirecionou para a home)');
  }
  const { veiculosData } = PageProps.parse(pageProps);

  const items: VeiculoItem[] = [];
  let invalid = 0;
  for (const raw of veiculosData) {
    const parsed = VeiculoItem.safeParse(raw);
    if (parsed.success) items.push(parsed.data);
    else invalid++;
  }
  if (invalid > 0) log.warn({ invalid, valid: items.length }, '[FOCO] itens fora do contrato ignorados');
  if (items.length === 0 && veiculosData.length > 0) throw new Error('nenhum item de veiculosData passou na validação');
  return items;
}

/** Converte os grupos da Foco em ofertas (só grupos disponíveis e com tarifa). */
export function toOffers(items: VeiculoItem[], days: number, deepLink: string | ((item: VeiculoItem) => string)): ScrapedOffer[] {
  const offers: ScrapedOffer[] = [];
  for (const it of items) {
    const rates = Object.values(it.rate ?? {}).filter((r): r is z.infer<typeof Rate> => !!r && typeof r === 'object');
    const standard = it.rate?.pospago ?? it.rate?.cartao;
    if (!standard || standard.price <= 0) continue;
    if (it.availability && it.availability !== 'Available') continue;
    if (standard.availability && standard.availability !== 'Available') continue;

    const prepaidTotals = rates.map(r => r.pre_paid_price).filter((n): n is number => typeof n === 'number' && n > 0);
    const prepaid = prepaidTotals.length ? round2(Math.min(...prepaidTotals) / days) : undefined;
    const price = round2(standard.price / days);

    const model = it.similar_car.replace(/,?\s*ou similar\s*$/i, '').trim();
    offers.push({
      provider: 'FOCO',
      groupCode: it.group,
      model,
      category: categorize(it),
      price,
      prepaidPrice: prepaid !== undefined && prepaid < price ? prepaid : undefined,
      transmission: /autom/i.test(it.transmission ?? '') ? 'Automático' : 'Manual',
      hasAC: it.air_conditioning ?? true,
      seats: it.n_seats ?? 5,
      deepLink: typeof deepLink === 'function' ? deepLink(it) : deepLink,
      imageUrl: it.image ? new URL(it.image.url, CMS).href : undefined,
      source: 'live',
    });
  }
  return offers;
}

const FLEET: Omit<ScrapedOffer, 'source'>[] = [
  // ECONÔMICO
  { provider: 'FOCO', model: 'Renault Kwid ou Similar', category: 'ECONOMICO', price: 109.90, transmission: 'Manual', hasAC: true, seats: 5, deepLink: '' },
  { provider: 'FOCO', model: 'Fiat Mobi ou Similar', category: 'ECONOMICO', price: 114.90, transmission: 'Manual', hasAC: true, seats: 5, deepLink: '' },
  { provider: 'FOCO', model: 'Hyundai HB20 ou Similar', category: 'ECONOMICO', price: 118.50, transmission: 'Manual', hasAC: true, seats: 5, deepLink: '' },
  { provider: 'FOCO', model: 'Fiat Argo ou Similar', category: 'ECONOMICO', price: 124.90, transmission: 'Manual', hasAC: true, seats: 5, deepLink: '' },
  { provider: 'FOCO', model: 'Peugeot 208 ou Similar', category: 'ECONOMICO', price: 128.60, transmission: 'Manual', hasAC: true, seats: 5, deepLink: '' },
  { provider: 'FOCO', model: 'VW Polo ou Similar', category: 'ECONOMICO', price: 128.70, transmission: 'Manual', hasAC: true, seats: 5, deepLink: '' },
  // INTERMEDIÁRIO
  { provider: 'FOCO', model: 'HB20S ou Similar', category: 'INTERMEDIARIO', price: 133.30, transmission: 'Manual', hasAC: true, seats: 5, deepLink: '' },
  { provider: 'FOCO', model: 'Nissan Versa ou Similar', category: 'INTERMEDIARIO', price: 144.90, transmission: 'Automático', hasAC: true, seats: 5, deepLink: '' },
  { provider: 'FOCO', model: 'Toyota Yaris Sedan ou Similar', category: 'INTERMEDIARIO', price: 155.90, transmission: 'Automático', hasAC: true, seats: 5, deepLink: '' },
  { provider: 'FOCO', model: 'VW Virtus ou Similar', category: 'INTERMEDIARIO', price: 174.80, transmission: 'Automático', hasAC: true, seats: 5, deepLink: '' },
  // SUV
  { provider: 'FOCO', model: 'Renault Kardian ou Similar', category: 'SUV', price: 174.90, transmission: 'Automático', hasAC: true, seats: 5, deepLink: '' },
  { provider: 'FOCO', model: 'Renault Duster ou Similar', category: 'SUV', price: 183.90, transmission: 'Manual', hasAC: true, seats: 5, deepLink: '' },
  { provider: 'FOCO', model: 'VW T-Cross ou Similar', category: 'SUV', price: 190.50, transmission: 'Automático', hasAC: true, seats: 5, deepLink: '' },
  { provider: 'FOCO', model: 'Fiat Pulse ou Similar', category: 'SUV', price: 195.90, transmission: 'Automático', hasAC: true, seats: 5, deepLink: '' },
  { provider: 'FOCO', model: 'Hyundai Creta ou Similar', category: 'SUV', price: 209.90, transmission: 'Automático', hasAC: true, seats: 5, deepLink: '' },
  { provider: 'FOCO', model: 'Jeep Compass ou Similar', category: 'SUV', price: 259.90, transmission: 'Automático', hasAC: true, seats: 5, deepLink: '' },
  // LUXO
  { provider: 'FOCO', model: 'Nissan Sentra ou Similar', category: 'LUXO', price: 239.90, transmission: 'Automático', hasAC: true, seats: 5, deepLink: '' },
  { provider: 'FOCO', model: 'Toyota Corolla ou Similar', category: 'LUXO', price: 249.90, transmission: 'Automático', hasAC: true, seats: 5, deepLink: '' },
  // VAN
  { provider: 'FOCO', model: 'Fiat Doblò ou Similar', category: 'VAN', price: 299.90, transmission: 'Manual', hasAC: true, seats: 7, deepLink: '' },
  { provider: 'FOCO', model: 'Chevrolet Spin ou Similar', category: 'VAN', price: 379.70, transmission: 'Automático', hasAC: true, seats: 7, deepLink: '' },
];

export async function scrapeFoco(params: ScraperParams): Promise<ScrapedOffer[]> {
  try {
    const store = await resolveStore(params.location);
    log.info({ location: params.location, store: store.code, title: store.title }, '[FOCO] loja resolvida');

    const qs = new URLSearchParams({
      pickup_store: store.code,
      pickup_date: params.startDate,
      pickup_time: '12:00',
      return_store: 'SAME',
      return_date: params.endDate,
      return_time: '12:00',
    });
    const html = await (await httpGet(`${SITE}/veiculos?${qs}`, 'text/html')).text();

    const quotationId = extractQuotationId(html);
    const resultsLink = `${SITE}/veiculos?${qs}`;
    const offers = toOffers(
      extractVeiculos(html),
      rentalDays(params.startDate, params.endDate),
      (item) => buildExtrasLink(item, { storeCode: store.code, startDate: params.startDate, endDate: params.endDate, quotationId }) ?? resultsLink,
    );
    if (offers.length > 0) return offers;
    log.warn({ store: store.code }, '[FOCO] página sem grupos disponíveis');
  } catch (err) {
    if (err instanceof StoreNotFoundError) {
      log.info({ location: params.location }, '[FOCO] sem loja na localidade');
      return []; // não inventa frota para uma cidade onde a Foco não opera
    }
    if (err instanceof NoQuotationError) {
      log.info({ ...params }, '[FOCO] sem cotação para estas datas');
      return []; // regra do site, não falha: também não inventa frota
    }
    reportError(err, { provider: 'FOCO', location: params.location });
  }

  log.warn('[FOCO] sem cotação real — usando frota de referência (estimada)');
  return FLEET.map(o => ({ ...o, deepLink: `${SITE}/`, source: 'estimated' as const }));
}

if (require.main === module) {
  scrapeFoco(devParams())
    .then(r => console.log(`Foco: ${r.length} ofertas\n`, r.slice(0, 3)))
    .catch(console.error)
    .finally(() => closeBrowser().finally(() => process.exit(0)));
}
