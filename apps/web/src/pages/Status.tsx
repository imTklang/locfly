import { CheckCircle2, XCircle } from 'lucide-react';
import { useProviderStatus } from '../hooks/useProviderStatus';
import { useTitle } from '../hooks/useTitle';
import { errorMessage } from '../lib/api';
import { brl, PROVIDER_LABELS, PROVIDER_ORDER, timeAgo } from '../lib/format';
import { SiteNav } from '../components/SiteNav';
import { SiteFooter } from '../components/SiteFooter';

/** Saúde dos scrapers segundo o canário: prova, na própria demo, que os preços são cotações reais e atuais. */
export default function Status() {
  useTitle('Status das locadoras');
  const { data, isLoading, error } = useProviderStatus();
  const providers = [...(data?.providers ?? [])].sort((a, b) => PROVIDER_ORDER.indexOf(a.provider as never) - PROVIDER_ORDER.indexOf(b.provider as never));

  return (
    <div className="flex min-h-screen flex-col">
      <SiteNav />
      <main className="mx-auto w-full max-w-[1000px] flex-1 px-5 py-10 sm:px-8 sm:py-14">
        <p className="eyebrow mb-2">Transparência</p>
        <h1 className="text-4xl font-bold sm:text-5xl">Status das locadoras</h1>
        <p className="mb-10 mt-3 max-w-[56ch] text-muted">Uma busca real por locadora, repetida a cada 6 horas, confere se os dados continuam corretos.</p>

        {isLoading && <p className="text-muted">Carregando…</p>}
        {error && <p role="alert" className="text-bad">{errorMessage(error)}</p>}

        {data && providers.length === 0 && (
          <div className="card p-6">
            <p className="font-semibold">Ainda não há verificações registradas.</p>
            <p className="mt-2 text-sm text-muted">Rode <code className="rounded bg-sand px-1.5 py-0.5">npm run canary -w api</code> ou aguarde o worker executar a próxima verificação.</p>
          </div>
        )}

        {data && providers.length > 0 && (
          <>
            <p role="status" className={`mb-8 inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-semibold ${data.allOk ? 'bg-ok-soft text-ok' : 'bg-bad-soft text-bad'}`}>
              {data.allOk ? <CheckCircle2 className="h-4 w-4" aria-hidden /> : <XCircle className="h-4 w-4" aria-hidden />}
              {data.allOk ? 'Todas as locadoras estão respondendo' : 'Há locadora com problema'}
            </p>
            <ul className="grid gap-5 sm:grid-cols-2">
              {providers.map((p) => (
                <li key={p.provider} className="card p-6">
                  <div className="mb-4 flex items-center justify-between">
                    <h2 className="text-2xl font-bold">{PROVIDER_LABELS[p.provider] ?? p.provider}</h2>
                    <span className={`tag ${p.ok ? 'bg-ok-soft text-ok' : 'bg-bad-soft text-bad'}`}>
                      {p.ok ? <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> : <XCircle className="h-3.5 w-3.5" aria-hidden />}{p.ok ? 'Operando' : 'Com problema'}
                    </span>
                  </div>
                  <dl className="divide-y divide-line text-sm">
                    {[
                      ['Última verificação', timeAgo(p.lastRunAt)],
                      ['Ofertas reais', String(p.offers)],
                      ['Menor diária', p.minPrice === null ? '—' : brl(p.minPrice)],
                      ['Tempo de resposta', `${(p.durationMs / 1000).toFixed(1)} s`],
                      ['Sucesso em 7 dias', `${p.successRate7d}% (${p.runs7d})`],
                    ].map(([k, v]) => (
                      <div key={k} className="flex justify-between gap-4 py-2.5"><dt className="text-muted">{k}</dt><dd className="tnum font-medium">{v}</dd></div>
                    ))}
                  </dl>
                  {p.problems.length > 0 && <ul className="mt-4 list-disc space-y-1 rounded-xl bg-bad-soft p-3 pl-7 text-sm text-bad">{p.problems.map((x) => <li key={x}>{x}</li>)}</ul>}
                </li>
              ))}
            </ul>
          </>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
