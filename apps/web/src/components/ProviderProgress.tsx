import { AlertTriangle, CheckCircle2, Loader2, XCircle } from 'lucide-react';
import { PROVIDER_LABELS } from '../lib/format';
import type { ProviderProgress as State } from '../lib/offers';

interface Props {
  items: Array<{ provider: string; state: State; offers: number; durationMs?: number | undefined }>;
}

const STYLE: Record<State, string> = {
  waiting: 'border-white/15 bg-white/5 text-white/80',
  done: 'border-green-500/30 bg-green-500/10 text-green-200',
  degraded: 'border-amber-500/30 bg-amber-500/10 text-amber-200',
  failed: 'border-red-500/30 bg-red-500/10 text-red-200',
};

/** Uma etiqueta por locadora: consultando, N ofertas, ou sem cotação — para a espera nunca parecer travada. */
export function ProviderProgress({ items }: Props) {
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Situação por locadora">
      {items.map(({ provider, state, offers, durationMs }) => (
        <li key={provider} className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm ${STYLE[state]}`}>
          {state === 'waiting' && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
          {state === 'done' && <CheckCircle2 className="h-4 w-4" aria-hidden />}
          {state === 'degraded' && <AlertTriangle className="h-4 w-4" aria-hidden />}
          {state === 'failed' && <XCircle className="h-4 w-4" aria-hidden />}
          <span className="font-medium">{PROVIDER_LABELS[provider] ?? provider}</span>
          <span className="text-xs opacity-90">
            {state === 'waiting' && 'consultando…'}
            {state === 'done' && `${offers} oferta${offers === 1 ? '' : 's'}${durationMs ? ` · ${(durationMs / 1000).toFixed(1)}s` : ''}`}
            {state === 'degraded' && 'sem cotação real'}
            {state === 'failed' && 'sem cotação'}
          </span>
        </li>
      ))}
    </ul>
  );
}
