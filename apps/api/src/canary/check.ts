import type { ScraperResult } from '@locfly/scrapers';

/** Quantas ofertas reais, no mínimo, uma locadora saudável devolve para a rota do canário. */
export const MIN_LIVE_OFFERS = 3;
/** Faixa plausível de diária em BRL; fora dela, quase certamente o parse quebrou (centavos, total em vez de diária…). */
export const PRICE_RANGE = { min: 20, max: 3_000 } as const;

export interface CanaryVerdict {
  ok: boolean;
  problems: string[];
  liveOffers: number;
  minPrice: number | null;
}

/**
 * Julga o resultado de uma locadora. Pega as quebras silenciosas típicas de scraping: o site muda e o
 * scraper "funciona" devolvendo pouco, lixo ou só a frota estimada de reserva.
 */
export function evaluateCanary(result: ScraperResult): CanaryVerdict {
  const live = result.offers.filter((o) => o.source === 'live');
  const problems: string[] = [];

  if (result.error) problems.push(`erro: ${result.error}`);
  if (result.status !== 'ok') problems.push(result.status === 'degraded' ? 'só devolveu frota estimada (cotação real falhou)' : 'não devolveu nenhuma oferta');

  if (live.length > 0) {
    if (live.length < MIN_LIVE_OFFERS) problems.push(`poucas ofertas reais: ${live.length} (mínimo ${MIN_LIVE_OFFERS})`);

    const prices = live.map((o) => o.price);
    const outOfRange = live.filter((o) => !(o.price >= PRICE_RANGE.min && o.price <= PRICE_RANGE.max));
    if (outOfRange.length > 0) problems.push(`${outOfRange.length} preço(s) fora de R$ ${PRICE_RANGE.min}–${PRICE_RANGE.max}: ${outOfRange.slice(0, 3).map((o) => o.price).join(', ')}`);
    if (live.length >= MIN_LIVE_OFFERS && new Set(prices).size === 1) problems.push('todos os preços são idênticos (parse suspeito)');
    if (live.some((o) => !o.model.trim())) problems.push('oferta sem nome de modelo');
    if (live.length >= MIN_LIVE_OFFERS && new Set(live.map((o) => o.category)).size === 1) problems.push('todas as ofertas caíram na mesma categoria (mapeamento suspeito)');
  }

  return {
    ok: problems.length === 0,
    problems,
    liveOffers: live.length,
    minPrice: live.length ? Math.min(...live.map((o) => o.price)) : null,
  };
}
