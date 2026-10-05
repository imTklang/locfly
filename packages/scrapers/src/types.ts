import type { Provider, Category } from '@locfly/shared';
export type { Provider, Category };

export interface ScraperParams {
  location: string;
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
}

/** `live` = cotação real do site; `estimated` = frota de referência/preço inferido (nunca vendida como cotação). */
export type OfferSource = 'live' | 'estimated';

export interface ScrapedOffer {
  provider: Provider;
  model: string;
  category: Category;
  price: number; // diária em BRL (tarifa padrão, paga na retirada)
  /** diária pré-paga (desconto cartão/pix), quando a locadora oferece */
  prepaidPrice?: number;
  /** código do grupo na locadora (ex.: GX, AX) — identidade estável entre buscas */
  groupCode?: string;
  transmission: string;
  hasAC: boolean;
  seats: number;
  deepLink: string;
  imageUrl?: string;
  source: OfferSource;
}

export type ProviderStatus = 'ok' | 'degraded' | 'failed';

export interface ScraperResult {
  provider: Provider;
  offers: ScrapedOffer[];
  /** ok = ofertas live; degraded = só estimadas; failed = nada/erro */
  status: ProviderStatus;
  error?: string;
  durationMs: number;
}

/** Contrato que cada locadora implementa. */
export interface ProviderAdapter {
  provider: Provider;
  quote(params: ScraperParams): Promise<ScrapedOffer[]>;
}

export function statusFromOffers(offers: ScrapedOffer[]): ProviderStatus {
  if (offers.some(o => o.source === 'live')) return 'ok';
  return offers.length > 0 ? 'degraded' : 'failed';
}
