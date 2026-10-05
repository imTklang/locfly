import { ScraperParams, ScrapedOffer, ScraperResult, ProviderAdapter, statusFromOffers } from './types';
import { scrapeLocaliza, prewarmLocaliza } from './scrapers/localiza';
import { scrapeMovida } from './scrapers/movida';
import { scrapeUnidas, prewarmUnidas } from './scrapers/unidas';
import { scrapeFoco } from './scrapers/foco';
import { closeBrowser } from './browser';
import { logger as log, reportError } from './logger';
import { devParams } from './dev-params';
export { setErrorReporter } from './logger';
export { closeBrowser } from './browser';
export type { ScrapedOffer, ScraperParams, ScraperResult, ProviderAdapter, OfferSource, ProviderStatus, Provider, Category } from './types';

const ADAPTERS: ProviderAdapter[] = [
  { provider: 'MOVIDA', quote: scrapeMovida },
  { provider: 'UNIDAS', quote: scrapeUnidas },
  { provider: 'FOCO', quote: scrapeFoco },
  { provider: 'LOCALIZA', quote: scrapeLocaliza },
];

/** Prepara em segundo plano o que deixa a 1ª busca lenta (sessão da Localiza, chave da Unidas). Nunca lança. */
export async function prewarmProviders(): Promise<void> {
  const t0 = Date.now();
  const results = await Promise.allSettled([prewarmLocaliza(), prewarmUnidas()]);
  const failed = results.filter((r) => r.status === 'rejected').length;
  log.info({ ms: Date.now() - t0, failed }, '[scrapers] pré-aquecimento concluído');
}

export interface RunScrapersOptions {
  /** tempo máximo por locadora (padrão 120s — a 1ª busca da Localiza aquece a sessão em ~30s) */
  timeoutMs?: number;
  /** chamado assim que cada locadora termina (permite gravar/entregar resultados progressivamente) */
  onResult?: (result: ScraperResult) => void | Promise<void>;
  /** adapters a usar (padrão: todas as locadoras) — útil em testes */
  adapters?: ProviderAdapter[];
}

export const DEFAULT_PROVIDER_TIMEOUT_MS = 120_000;

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: NodeJS.Timeout;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label}: timeout de ${ms}ms`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/** Roda todas as locadoras em paralelo e devolve o resultado (ofertas + status) de cada uma. */
export async function runScrapers(params: ScraperParams, options: RunScrapersOptions = {}): Promise<ScraperResult[]> {
  const { timeoutMs = DEFAULT_PROVIDER_TIMEOUT_MS, onResult, adapters = ADAPTERS } = options;
  log.info({ ...params }, '[scrapers] buscando');

  return Promise.all(
    adapters.map(async ({ provider, quote }): Promise<ScraperResult> => {
      const t0 = Date.now();
      let result: ScraperResult;
      try {
        const offers = await withTimeout(quote(params), timeoutMs, provider);
        const status = statusFromOffers(offers);
        log.info({ provider, status, offers: offers.length, ms: Date.now() - t0 }, '[scrapers] concluído');
        result = { provider, offers, status, durationMs: Date.now() - t0 };
      } catch (err) {
        reportError(err, { provider, location: params.location });
        result = { provider, offers: [], status: 'failed', error: err instanceof Error ? err.message : String(err), durationMs: Date.now() - t0 };
      }
      try {
        await onResult?.(result);
      } catch (cbErr) {
        reportError(cbErr, { provider, step: 'onResult' }); // falha ao persistir não derruba as demais locadoras
      }
      return result;
    }),
  );
}

/** Compat: lista plana de ofertas (inclui estimadas — filtre por `source` se precisar só de cotações reais). */
export async function runAllScrapers(params: ScraperParams): Promise<ScrapedOffer[]> {
  const results = await runScrapers(params);
  const all = results.flatMap(r => r.offers);
  log.info({ total: all.length, providers: results.length }, '[scrapers] total');
  return all;
}

// Teste standalone
if (require.main === module) {
  runAllScrapers(devParams())
    .then(async offers => {
      await closeBrowser();
      console.log(`\n=== RESULTADO ===`);
      console.log(`Total: ${offers.length} ofertas`);
      const byProvider = offers.reduce((acc, o) => {
        acc[o.provider] = (acc[o.provider] || 0) + 1;
        return acc;
      }, {} as Record<string, number>);
      console.log('Por locadora:', byProvider);
      console.log('Mais baratos:');
      offers.sort((a, b) => a.price - b.price).slice(0, 5).forEach(o =>
        console.log(`  ${o.provider} - ${o.model}: R$ ${o.price}/dia`)
      );
    })
    .catch(async (err) => { await closeBrowser(); console.error(err); process.exitCode = 1; })
    .finally(() => process.exit());
}
