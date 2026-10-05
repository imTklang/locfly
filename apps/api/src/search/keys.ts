import type { ScrapedOffer } from '@locfly/scrapers';

/** minúsculas, sem acento, espaços colapsados — base de todas as chaves. */
export function normalizeText(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

export const locationKey = normalizeText;

/** Buscas equivalentes (mesma cidade e período) compartilham a chave — base de reuso e single-flight. */
export function searchKey(location: string, startDate: string, endDate: string): string {
  return `${locationKey(location)}|${startDate}|${endDate}`;
}

/** Identidade estável de uma oferta entre buscas (série histórica de preço). */
export function offerKey(offer: Pick<ScrapedOffer, 'provider' | 'groupCode' | 'model'>): string {
  return `${offer.provider}:${normalizeText(offer.groupCode ?? offer.model)}`;
}
