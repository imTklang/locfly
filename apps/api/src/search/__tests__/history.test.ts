import { describe, it, expect } from 'vitest';
import { summarizeHistory } from '../history';

const p = (iso: string, price: number) => ({ capturedAt: new Date(iso), price });

describe('summarizeHistory', () => {
  it('série vazia', () => {
    expect(summarizeHistory([])).toEqual({ points: [], min: null, max: null, latest: null, changePct: null });
  });

  it('ordena por data e calcula mín, máx, último e variação', () => {
    const s = summarizeHistory([p('2026-10-03T00:00:00Z', 90), p('2026-10-01T00:00:00Z', 100), p('2026-10-02T00:00:00Z', 120)]);
    expect(s.points.map(x => x.price)).toEqual([100, 120, 90]);
    expect(s).toMatchObject({ min: 90, max: 120, latest: 90, changePct: -10 });
  });

  it('um único ponto não tem variação', () => {
    expect(summarizeHistory([p('2026-10-01T00:00:00Z', 100)]).changePct).toBeNull();
  });
});
