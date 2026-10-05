import { ScraperParams, ScrapedOffer, ScraperResult } from './types';
import { scrapeLocaliza } from './scrapers/localiza';
import { scrapeMovida } from './scrapers/movida';
import { scrapeUnidas } from './scrapers/unidas';
import { scrapeFoco } from './scrapers/foco';
import { closeBrowser } from './browser';
import { logger as log, reportError } from './logger';
export { setErrorReporter } from './logger';
export type { ScrapedOffer, ScraperParams } from './types';

const SCRAPERS: Array<{ name: ScrapedOffer['provider']; fn: (p: ScraperParams) => Promise<ScrapedOffer[]> }> = [
  { name: 'MOVIDA', fn: scrapeMovida },
  { name: 'UNIDAS', fn: scrapeUnidas },
  { name: 'FOCO', fn: scrapeFoco },
  { name: 'LOCALIZA', fn: scrapeLocaliza },
];

export async function runAllScrapers(params: ScraperParams): Promise<ScrapedOffer[]> {
  log.info(`[scrapers] Buscando: ${params.location} | ${params.startDate} → ${params.endDate}`);

  const results = await Promise.allSettled(
    SCRAPERS.map(async ({ name, fn }): Promise<ScraperResult> => {
      const t0 = Date.now();
      try {
        const offers = await fn(params);
        log.info(`[${name}] ✓ ${offers.length} ofertas (${Date.now() - t0}ms)`);
        return { provider: name, offers, durationMs: Date.now() - t0 };
      } catch (err) {
        reportError(err, { provider: name, location: params.location });
        return { provider: name, offers: [], error: String(err), durationMs: Date.now() - t0 };
      }
    })
  );

  const allOffers: ScrapedOffer[] = [];
  for (const result of results) {
    if (result.status === 'fulfilled') {
      allOffers.push(...result.value.offers);
    }
  }

  log.info(`[scrapers] Total: ${allOffers.length} ofertas de ${results.length} locadoras`);
  return allOffers;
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
