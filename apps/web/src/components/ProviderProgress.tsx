import { AlertTriangle, CheckCircle2, Loader2, XCircle } from 'lucide-react';
import { PROVIDER_LABELS } from '../lib/format';
import type { ProviderProgress as State } from '../lib/offers';

interface Props {
  items: Array<{ provider: string; state: State; offers: number; durationMs?: number | undefined }>;
}

const STYLE: Record<State, string> = {
  waiting: 'border-line-strong bg-surface text-ink-2',
  done: 'border-ok/30 bg-ok-soft text-ok',
  degraded: 'border-warn/30 bg-warn-soft text-warn',
  failed: 'border-line-strong bg-sand text-muted',
};

/** Uma etiqueta por locadora: consultando, N ofertas, ou sem cotação — para a espera nunca parecer travada. */
export function ProviderProgress({ items }: Props) {
  return (
    <ul className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap" aria-label="Situação por locadora">
      {items.map(({ provider, state, offers, durationMs }) => (
        <li key={provider} className={`flex items-center gap-2.5 rounded-2xl border px-3.5 py-2 ${STYLE[state]}`}>
          {state === 'waiting' && <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden />}
          {state === 'done' && <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden />}
          {state === 'degraded' && <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden />}
          {state === 'failed' && <XCircle className="h-4 w-4 shrink-0" aria-hidden />}
          <span className="min-w-0 leading-tight">
            <span className="block text-sm font-semibold">{PROVIDER_LABELS[provider] ?? provider}</span>
            <span className="block text-xs">
              {state === 'waiting' && 'consultando…'}
              {state === 'done' && `${offers} oferta${offers === 1 ? '' : 's'}${durationMs ? ` · ${(durationMs / 1000).toFixed(1)}s` : ''}`}
              {state === 'degraded' && 'sem cotação real'}
              {state === 'failed' && 'sem cotação'}
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}
