import type { Offer, ProviderSummary } from './schemas';
import { PROVIDER_ORDER } from './format';

export interface OfferFilters {
  category: string;
  providers: string[];
  transmission: string | null;
  maxPrice: number | null;
}

export type SortKey = 'price-asc' | 'price-desc';

export const emptyFilters: OfferFilters = { category: '', providers: [], transmission: null, maxPrice: null };

export function hasActiveFilters(f: OfferFilters): boolean {
  return !!f.category || f.providers.length > 0 || !!f.transmission || !!f.maxPrice;
}

export function applyFilters(offers: Offer[], f: OfferFilters): Offer[] {
  return offers.filter((o) => {
    if (f.category && o.category !== f.category) return false;
    if (f.providers.length > 0 && !f.providers.includes(o.provider)) return false;
    if (f.transmission && o.transmission !== f.transmission) return false;
    if (f.maxPrice && o.price > f.maxPrice) return false;
    return true;
  });
}

/** Ordenação estável: desempata pelo nome da locadora para a lista não "pular" entre atualizações. */
export function sortOffers(offers: Offer[], sort: SortKey): Offer[] {
  const dir = sort === 'price-asc' ? 1 : -1;
  return [...offers].sort((a, b) => (a.price - b.price) * dir || a.provider.localeCompare(b.provider) || a.model.localeCompare(b.model));
}

export function totalFor(offer: Pick<Offer, 'price'>, days: number): number {
  return Math.round(offer.price * days * 100) / 100;
}

/** Menor preço de cada locadora (para o comparativo no topo). */
export function cheapestByProvider(offers: Offer[]): Array<{ provider: string; offer: Offer }> {
  const best = new Map<string, Offer>();
  for (const o of offers) {
    const cur = best.get(o.provider);
    if (!cur || o.price < cur.price) best.set(o.provider, o);
  }
  return [...best.entries()]
    .map(([provider, offer]) => ({ provider, offer }))
    .sort((a, b) => a.offer.price - b.offer.price);
}

export type ProviderProgress = 'waiting' | 'done' | 'degraded' | 'failed';

/**
 * Estado de cada locadora durante a busca: as que ainda não reportaram estão "waiting".
 * Quando a busca termina, quem não reportou é tratada como falha.
 */
export function providerProgress(providers: ProviderSummary[], searchFinished: boolean): Array<{ provider: string; state: ProviderProgress; offers: number; durationMs?: number }> {
  const byName = new Map(providers.map((p) => [p.provider, p]));
  const names = [...PROVIDER_ORDER, ...providers.map((p) => p.provider).filter((p) => !(PROVIDER_ORDER as readonly string[]).includes(p))];
  return names.map((provider) => {
    const p = byName.get(provider);
    if (!p) return { provider, state: searchFinished ? 'failed' : 'waiting', offers: 0 };
    return { provider, state: p.status === 'ok' ? 'done' : p.status === 'degraded' ? 'degraded' : 'failed', offers: p.offers, durationMs: p.durationMs };
  });
}
