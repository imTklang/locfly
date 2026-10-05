import { describe, it, expect, vi } from 'vitest';
import { runScrapers } from '../index';
import type { ProviderAdapter, ScrapedOffer, ScraperResult } from '../types';

const params = { location: 'Guarulhos', startDate: '2026-12-01', endDate: '2026-12-05' };
const offer = (source: ScrapedOffer['source']): ScrapedOffer => ({
  provider: 'FOCO', model: 'Fiat Mobi', category: 'ECONOMICO', price: 100, transmission: 'Manual',
  hasAC: true, seats: 5, deepLink: 'x', source,
});
const adapter = (provider: ProviderAdapter['provider'], quote: ProviderAdapter['quote']): ProviderAdapter => ({ provider, quote });

describe('runScrapers', () => {
  it('classifica status por locadora (ok / degraded / failed)', async () => {
    const results = await runScrapers(params, {
      adapters: [
        adapter('FOCO', async () => [offer('live')]),
        adapter('UNIDAS', async () => [offer('estimated')]),
        adapter('MOVIDA', async () => []),
        adapter('LOCALIZA', async () => { throw new Error('boom'); }),
      ],
    });
    expect(Object.fromEntries(results.map(r => [r.provider, r.status]))).toEqual({
      FOCO: 'ok', UNIDAS: 'degraded', MOVIDA: 'failed', LOCALIZA: 'failed',
    });
    expect(results.find(r => r.provider === 'LOCALIZA')?.error).toBe('boom');
  });

  it('aplica timeout por locadora sem travar as outras', async () => {
    const results = await runScrapers(params, {
      timeoutMs: 50,
      adapters: [
        adapter('FOCO', async () => [offer('live')]),
        adapter('UNIDAS', () => new Promise<ScrapedOffer[]>(() => {})), // nunca resolve
      ],
    });
    expect(results.find(r => r.provider === 'FOCO')?.status).toBe('ok');
    const unidas = results.find(r => r.provider === 'UNIDAS')!;
    expect(unidas.status).toBe('failed');
    expect(unidas.error).toMatch(/timeout/);
  });

  it('chama onResult por locadora, na medida em que terminam', async () => {
    const order: string[] = [];
    await runScrapers(params, {
      onResult: (r: ScraperResult) => { order.push(r.provider); },
      adapters: [
        adapter('UNIDAS', async () => { await new Promise(r => setTimeout(r, 40)); return [offer('live')]; }),
        adapter('FOCO', async () => [offer('live')]),
      ],
    });
    expect(order).toEqual(['FOCO', 'UNIDAS']);
  });

  it('falha no onResult não derruba a busca', async () => {
    const onResult = vi.fn().mockRejectedValue(new Error('db fora'));
    const results = await runScrapers(params, { onResult, adapters: [adapter('FOCO', async () => [offer('live')])] });
    expect(onResult).toHaveBeenCalledOnce();
    expect(results[0].status).toBe('ok');
  });
});
