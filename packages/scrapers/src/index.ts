import { ScraperParams, ScrapedOffer, ScraperResult, ProviderAdapter, statusFromOffers } from './types';
import { scrapeLocaliza } from './scrapers/localiza';
import { scrapeMovida } from './scrapers/movida';
import { scrapeUnidas } from './scrapers/unidas';
import { scrapeFoco } from './scrapers/foco';
import { closeBrowser } from './browser';
import { logger as log, reportError } from './logger';
export { setErrorReporter } from './logger';
export type { ScrapedOffer, ScraperParams, ScraperResult, ProviderAdapter, OfferSource, ProviderStatus } from './types';

const ADAPTERS: ProviderAdapter[] = [
  { provider: 'MOVIDA', quote: scrapeMovida },
  { provider: 'UNIDAS', quote: scrapeUnidas },
  { provider: 'FOCO', quote: scrapeFoco },
  { provider: 'LOCALIZA', quote: scrapeLocaliza },
];

/** Roda todas as locadoras e devolve o resultado (ofertas + status) de cada uma. */
export async function runScrapers(params: ScraperParams): Promise<ScraperResult[]> {
  log.info({ ...params }, '[scrapers] buscando');

  const results = await Promise.all(
    ADAPTERS.map(async ({ provider, quote }): Promise<ScraperResult> => {
      const t0 = Date.now();
      try {
        const offers = await quote(params);
        const status = statusFromOffers(offers);
        log.info({ provider, status, offers: offers.length, ms: Date.now() - t0 }, '[scrapers] concluído');
        return { provider, offers, status, durationMs: Date.now() - t0 };
      } catch (err) {
        reportError(err, { provider, location: params.location });
        return { provider, offers: [], status: 'failed', error: String(err), durationMs: Date.now() - t0 };
      }
    }),
  );

  return results;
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
  runAllScrapers({ location: 'São Paulo', startDate: '2026-06-01', endDate: '2026-06-05' })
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
    .catch(async (err) => { await closeBrowser(); console.error(err); });
}
