import { TrendingDown, TrendingUp } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './ui/dialog';
import { usePriceHistory } from '../hooks/usePriceHistory';
import { brl, PROVIDER_LABELS } from '../lib/format';
import type { Offer, PriceHistory } from '../lib/schemas';

export interface HistoryTarget {
  offer: Offer;
  location: string;
  startDate: string;
  endDate: string;
}

const W = 440;
const H = 150;
const PAD = { l: 10, r: 10, t: 14, b: 14 };

/** Linha de preço ao longo do tempo (SVG simples, sem biblioteca de gráficos). */
export function PriceChart({ history }: { history: PriceHistory }) {
  const { points, min, max } = history;
  const lo = min ?? 0;
  const span = (max ?? 0) - lo;
  const x = (i: number) => PAD.l + (points.length === 1 ? (W - PAD.l - PAD.r) / 2 : (i / (points.length - 1)) * (W - PAD.l - PAD.r));
  // sem variação, a linha fica no meio do gráfico (e não colada embaixo)
  const y = (p: number) => (span === 0 ? H / 2 : PAD.t + (1 - (p - lo) / span) * (H - PAD.t - PAD.b));
  const path = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(p.price).toFixed(1)}`).join(' ');
  const summary = `Preço de ${brl(points[0]!.price)} a ${brl(points[points.length - 1]!.price)} em ${points.length} consultas; mínimo ${brl(lo)}, máximo ${brl(max ?? lo)}.`;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={summary} className="h-auto w-full rounded-xl bg-sand">
      <path d={`${path} L${x(points.length - 1)},${H - PAD.b} L${x(0)},${H - PAD.b} Z`} fill="var(--color-signal)" opacity="0.16" />
      <path d={path} fill="none" stroke="var(--color-ink)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      {points.map((p, i) => <circle key={p.capturedAt} cx={x(i)} cy={y(p.price)} r="4" fill="var(--color-signal)" stroke="var(--color-ink)" strokeWidth="2" />)}
    </svg>
  );
}

export function PriceHistoryDialog({ target, onClose }: { target: HistoryTarget | null; onClose: () => void }) {
  const query = usePriceHistory(target && { offerKey: target.offer.offerKey, location: target.location, startDate: target.startDate, endDate: target.endDate });
  const h = query.data;
  const trend = h?.changePct ?? 0;

  return (
    <Dialog open={!!target} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-w-lg gap-5 rounded-3xl border border-line bg-surface p-6 text-ink sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-xl font-bold">Histórico de preço</DialogTitle>
          <DialogDescription className="text-muted">
            {target && `${PROVIDER_LABELS[target.offer.provider] ?? target.offer.provider} · ${target.offer.model} · ${target.location}`}
          </DialogDescription>
        </DialogHeader>

        {query.isLoading && <p className="py-8 text-center text-muted">Carregando…</p>}
        {query.isError && <p role="alert" className="py-8 text-center text-bad">Não foi possível carregar o histórico.</p>}

        {h && h.points.length < 2 && (
          <p className="rounded-xl bg-sand p-4 text-sm text-ink-2">
            Ainda não há histórico suficiente para estas datas{h.latest !== null ? ` — a única consulta foi ${brl(h.latest)}/dia` : ''}. Cada nova busca (e a verificação periódica dos alertas) acrescenta um ponto.
          </p>
        )}

        {h && h.points.length >= 2 && (
          <div className="space-y-3">
            <PriceChart history={h} />
            <dl className="grid grid-cols-4 gap-2 text-center text-sm">
              {[['Mínimo', h.min], ['Máximo', h.max], ['Último', h.latest]].map(([label, v]) => (
                <div key={label as string} className="rounded-xl bg-sand px-2 py-2.5">
                  <dt className="text-xs text-muted">{label as string}</dt>
                  <dd className="tnum font-bold">{brl(v as number)}</dd>
                </div>
              ))}
              <div className="rounded-xl bg-sand px-2 py-2.5">
                <dt className="text-xs text-muted">Variação</dt>
                <dd className={`tnum flex items-center justify-center gap-1 font-bold ${trend < 0 ? 'text-ok' : trend > 0 ? 'text-warn' : ''}`}>
                  {trend < 0 ? <TrendingDown className="h-3.5 w-3.5" aria-hidden /> : trend > 0 ? <TrendingUp className="h-3.5 w-3.5" aria-hidden /> : null}
                  {h.changePct === null ? '—' : `${h.changePct > 0 ? '+' : ''}${h.changePct}%`}
                </dd>
              </div>
            </dl>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
