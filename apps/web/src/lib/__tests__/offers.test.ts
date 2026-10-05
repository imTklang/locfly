import { describe, it, expect } from 'vitest';
import { applyFilters, cheapestByProvider, emptyFilters, hasActiveFilters, providerProgress, sortOffers, totalFor } from '../offers';
import type { Offer } from '../schemas';

const offer = (over: Partial<Offer> = {}): Offer => ({
  id: crypto.randomUUID(), offerKey: 'FOCO:b', provider: 'FOCO', groupCode: 'B', model: 'Fiat Mobi', category: 'ECONOMICO', price: 100,
  prepaidPrice: null, transmission: 'Manual', hasAC: true, seats: 5, deepLink: 'https://x', imageUrl: null, source: 'LIVE', capturedAt: '2026-10-05T00:00:00Z', ...over,
});

describe('applyFilters', () => {
  const offers = [
    offer({ provider: 'FOCO', price: 100, category: 'ECONOMICO', transmission: 'Manual' }),
    offer({ provider: 'MOVIDA', price: 150, category: 'SUV', transmission: 'Automático' }),
    offer({ provider: 'LOCALIZA', price: 200, category: 'SUV', transmission: 'Automático' }),
  ];

  it('sem filtros devolve tudo', () => {
    expect(applyFilters(offers, emptyFilters)).toHaveLength(3);
    expect(hasActiveFilters(emptyFilters)).toBe(false);
  });
  it('combina categoria, câmbio, locadoras e preço máximo', () => {
    expect(applyFilters(offers, { ...emptyFilters, category: 'SUV' })).toHaveLength(2);
    expect(applyFilters(offers, { ...emptyFilters, category: 'SUV', maxPrice: 150 }).map(o => o.provider)).toEqual(['MOVIDA']);
    expect(applyFilters(offers, { ...emptyFilters, transmission: 'Manual' }).map(o => o.provider)).toEqual(['FOCO']);
    expect(applyFilters(offers, { ...emptyFilters, providers: ['FOCO', 'LOCALIZA'] })).toHaveLength(2);
    expect(hasActiveFilters({ ...emptyFilters, providers: ['FOCO'] })).toBe(true);
  });
});

describe('sortOffers', () => {
  it('ordena por preço e é estável (desempata por locadora e modelo), sem mutar a entrada', () => {
    const input = [offer({ provider: 'UNIDAS', price: 90 }), offer({ provider: 'FOCO', price: 90 }), offer({ provider: 'MOVIDA', price: 70 })];
    expect(sortOffers(input, 'price-asc').map(o => o.provider)).toEqual(['MOVIDA', 'FOCO', 'UNIDAS']);
    expect(sortOffers(input, 'price-desc').map(o => o.price)).toEqual([90, 90, 70]);
    expect(input[0]!.provider).toBe('UNIDAS');
  });
});

describe('totais e comparativo', () => {
  it('total = diária × dias, sem erro de ponto flutuante', () => {
    expect(totalFor({ price: 85.04 }, 5)).toBe(425.2);
    expect(totalFor({ price: 100.57 }, 3)).toBe(301.71);
  });
  it('menor preço por locadora, da mais barata para a mais cara', () => {
    const r = cheapestByProvider([offer({ provider: 'FOCO', price: 120 }), offer({ provider: 'FOCO', price: 100 }), offer({ provider: 'MOVIDA', price: 90 })]);
    expect(r.map(x => [x.provider, x.offer.price])).toEqual([['MOVIDA', 90], ['FOCO', 100]]);
  });
});

describe('providerProgress', () => {
  it('locadoras que ainda não responderam ficam "waiting" enquanto a busca roda', () => {
    const r = providerProgress([{ provider: 'FOCO', status: 'ok', offers: 11, durationMs: 2000 }], false);
    expect(Object.fromEntries(r.map(x => [x.provider, x.state]))).toEqual({ LOCALIZA: 'waiting', MOVIDA: 'waiting', UNIDAS: 'waiting', FOCO: 'done' });
  });
  it('ao terminar, quem não respondeu conta como falha; degraded e failed são distintos', () => {
    const r = providerProgress([{ provider: 'FOCO', status: 'degraded', offers: 3, durationMs: 1 }, { provider: 'MOVIDA', status: 'failed', offers: 0, durationMs: 1, error: 'x' }], true);
    expect(Object.fromEntries(r.map(x => [x.provider, x.state]))).toEqual({ LOCALIZA: 'failed', MOVIDA: 'failed', UNIDAS: 'failed', FOCO: 'degraded' });
  });
});
