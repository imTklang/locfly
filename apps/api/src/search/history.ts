export interface PricePoint {
  capturedAt: Date;
  price: number;
}

export interface HistorySummary {
  points: Array<{ capturedAt: string; price: number }>;
  min: number | null;
  max: number | null;
  latest: number | null;
  /** variação do primeiro para o último ponto, em % (null com menos de 2 pontos) */
  changePct: number | null;
}

/** Ordena por data e resume a série (mín, máx, último e variação). */
export function summarizeHistory(input: PricePoint[]): HistorySummary {
  const sorted = [...input].sort((a, b) => a.capturedAt.getTime() - b.capturedAt.getTime());
  if (sorted.length === 0) return { points: [], min: null, max: null, latest: null, changePct: null };

  const prices = sorted.map(p => p.price);
  const first = prices[0]!;
  const latest = prices[prices.length - 1]!;
  return {
    points: sorted.map(p => ({ capturedAt: p.capturedAt.toISOString(), price: p.price })),
    min: Math.min(...prices),
    max: Math.max(...prices),
    latest,
    changePct: sorted.length < 2 ? null : Math.round(((latest - first) / first) * 1000) / 10,
  };
}
