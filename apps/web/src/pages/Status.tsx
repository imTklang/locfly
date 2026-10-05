import { Activity, CheckCircle2, XCircle } from 'lucide-react';
import { useProviderStatus } from '../hooks/useProviderStatus';
import { useTitle } from '../hooks/useTitle';
import { errorMessage } from '../lib/api';
import { brl, PROVIDER_LABELS, PROVIDER_ORDER, timeAgo } from '../lib/format';
import { SiteNav } from '../components/SiteNav';

/** Saúde dos scrapers segundo o canário: prova, na própria demo, que os preços são cotações reais e atuais. */
export default function Status() {
  useTitle('Status das locadoras');
  const { data, isLoading, error } = useProviderStatus();
  const providers = [...(data?.providers ?? [])].sort((a, b) => PROVIDER_ORDER.indexOf(a.provider as never) - PROVIDER_ORDER.indexOf(b.provider as never));

  return (
    <div className="min-h-screen bg-[#050505] text-[#FAFAFA]">
      <SiteNav />
      <main className="mx-auto max-w-4xl px-6 py-10">
        <div className="mb-8 flex items-center gap-3">
          <Activity className="h-7 w-7 text-[#4da3ff]" aria-hidden />
          <div>
            <h1 className="text-2xl font-bold">Status das locadoras</h1>
            <p className="text-sm text-white/70">Uma busca real por locadora, repetida a cada 6 horas, confere se os dados continuam corretos.</p>
          </div>
        </div>

        {isLoading && <p className="text-white/70">Carregando…</p>}
        {error && <p role="alert" className="text-red-300">{errorMessage(error)}</p>}

        {data && providers.length === 0 && (
          <div className="rounded-2xl border border-white/10 bg-white/5 p-6 text-white/80">
            <p>Ainda não há verificações registradas.</p>
            <p className="mt-2 text-sm text-white/70">Rode <code className="rounded bg-white/10 px-1.5 py-0.5">npm run canary -w api</code> ou aguarde o worker executar a próxima verificação.</p>
          </div>
        )}

        {data && providers.length > 0 && (
          <>
            <p role="status" className={`mb-6 inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-sm font-medium ${data.allOk ? 'border-green-500/30 bg-green-500/10 text-green-200' : 'border-red-500/30 bg-red-500/10 text-red-200'}`}>
              {data.allOk ? <CheckCircle2 className="h-4 w-4" aria-hidden /> : <XCircle className="h-4 w-4" aria-hidden />}
              {data.allOk ? 'Todas as locadoras estão respondendo' : 'Há locadora com problema'}
            </p>
            <ul className="grid gap-4 sm:grid-cols-2">
              {providers.map((p) => (
                <li key={p.provider} className="rounded-2xl border border-white/10 bg-white/5 p-5">
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="text-lg font-semibold">{PROVIDER_LABELS[p.provider] ?? p.provider}</h2>
                    <span className={`flex items-center gap-1.5 text-sm font-medium ${p.ok ? 'text-green-300' : 'text-red-300'}`}>
                      {p.ok ? <CheckCircle2 className="h-4 w-4" aria-hidden /> : <XCircle className="h-4 w-4" aria-hidden />}{p.ok ? 'Operando' : 'Com problema'}
                    </span>
                  </div>
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                    <dt className="text-white/70">Última verificação</dt><dd className="text-right">{timeAgo(p.lastRunAt)}</dd>
                    <dt className="text-white/70">Ofertas reais</dt><dd className="text-right">{p.offers}</dd>
                    <dt className="text-white/70">Menor diária</dt><dd className="text-right">{p.minPrice === null ? '—' : brl(p.minPrice)}</dd>
                    <dt className="text-white/70">Tempo de resposta</dt><dd className="text-right">{(p.durationMs / 1000).toFixed(1)} s</dd>
                    <dt className="text-white/70">Sucesso em 7 dias</dt><dd className="text-right">{p.successRate7d}% <span className="text-white/60">({p.runs7d})</span></dd>
                  </dl>
                  {p.problems.length > 0 && <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-red-200">{p.problems.map((x) => <li key={x}>{x}</li>)}</ul>}
                </li>
              ))}
            </ul>
          </>
        )}
      </main>
    </div>
  );
}
