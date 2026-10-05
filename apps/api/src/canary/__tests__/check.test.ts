import { describe, it, expect } from 'vitest';
import type { ScrapedOffer, ScraperResult } from '@locfly/scrapers';
import { MIN_LIVE_OFFERS, PRICE_RANGE, evaluateCanary } from '../check';

const offer = (price: number, over: Partial<ScrapedOffer> = {}): ScrapedOffer => ({
  provider: 'FOCO', model: 'Fiat Mobi', category: 'ECONOMICO', price, transmission: 'Manual', hasAC: true, seats: 5, deepLink: 'x', source: 'live', ...over,
});
const result = (offers: ScrapedOffer[], over: Partial<ScraperResult> = {}): ScraperResult => ({
  provider: 'FOCO', offers, status: offers.some(o => o.source === 'live') ? 'ok' : offers.length ? 'degraded' : 'failed', durationMs: 1000, ...over,
});
const healthy = () => [offer(100), offer(150, { category: 'SUV' }), offer(300, { category: 'LUXO' }), offer(120, { category: 'INTERMEDIARIO' })];

describe('evaluateCanary', () => {
  it('locadora saudável passa e reporta ofertas reais e menor preço', () => {
    expect(evaluateCanary(result(healthy()))).toEqual({ ok: true, problems: [], liveOffers: 4, minPrice: 100 });
  });

  it('só frota estimada (cotação real falhou) é falha, mesmo "devolvendo ofertas"', () => {
    const v = evaluateCanary(result(healthy().map(o => ({ ...o, source: 'estimated' as const }))));
    expect(v.ok).toBe(false);
    expect(v.problems.join(' ')).toMatch(/estimada/);
    expect(v.liveOffers).toBe(0);
  });

  it('nenhuma oferta e erro explícito', () => {
    expect(evaluateCanary(result([])).problems.join(' ')).toMatch(/nenhuma oferta/);
    expect(evaluateCanary(result([], { error: 'timeout de 120000ms' })).problems.join(' ')).toMatch(/timeout/);
  });

  it(`poucas ofertas (< ${MIN_LIVE_OFFERS})`, () => {
    expect(evaluateCanary(result([offer(100), offer(120, { category: 'SUV' })])).problems.join(' ')).toMatch(/poucas ofertas/);
  });

  it('preço fora da faixa plausível (centavos, total no lugar da diária)', () => {
    const v = evaluateCanary(result([...healthy(), offer(PRICE_RANGE.max + 1), offer(5)]));
    expect(v.ok).toBe(false);
    expect(v.problems.join(' ')).toMatch(/2 preço\(s\) fora/);
  });

  it('parse suspeito: preços idênticos, categoria única, modelo vazio', () => {
    expect(evaluateCanary(result([100, 100, 100, 100].map(p => offer(p, { category: 'SUV' })))).problems.join(' ')).toMatch(/idênticos/);
    expect(evaluateCanary(result([100, 110, 120, 130].map(p => offer(p)))).problems.join(' ')).toMatch(/mesma categoria/);
    expect(evaluateCanary(result([...healthy(), offer(140, { model: '  ' })])).problems.join(' ')).toMatch(/sem nome de modelo/);
  });

  it('estimadas misturadas não contam como reais nem derrubam uma locadora que também tem cotação real', () => {
    const v = evaluateCanary(result([...healthy(), offer(1, { source: 'estimated' })]));
    expect(v.ok).toBe(true);
    expect(v.liveOffers).toBe(4);
  });
});
