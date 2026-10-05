import { describe, it, expect } from 'vitest';
import fixture from './fixtures/unidas-quotation.json';
import { QuotationResponse, toOffers } from '../scrapers/unidas';

describe('Unidas — contrato da API', () => {
  const parsed = QuotationResponse.parse(fixture);

  it('valida a resposta real capturada do site', () => {
    expect(parsed.isSuccess).toBe(true);
    expect(parsed.data?.availabilities.length).toBeGreaterThan(0);
  });

  it('converte em ofertas live com preço diário e categoria', () => {
    const offers = toOffers(parsed.data!.availabilities);
    expect(offers.length).toBeGreaterThan(0);
    for (const o of offers) {
      expect(o.provider).toBe('UNIDAS');
      expect(o.source).toBe('live');
      expect(o.price).toBeGreaterThan(0);
      expect(o.model).not.toBe('');
    }
  });

  it('ignora grupos indisponíveis ou sem preço', () => {
    const base = parsed.data!.availabilities[0];
    expect(toOffers([{ ...base, isAvailable: false }])).toHaveLength(0);
    expect(toOffers([{ ...base, unitDailyValue: 0 }])).toHaveLength(0);
  });

  it('rejeita payload com formato alterado (falha explícita, não lixo silencioso)', () => {
    expect(() => QuotationResponse.parse({ isSuccess: true, data: { availabilities: [{ foo: 1 }] } })).toThrow();
  });
});
