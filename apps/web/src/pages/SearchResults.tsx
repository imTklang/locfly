import { useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Bell, MapPin, RefreshCw, SlidersHorizontal } from 'lucide-react';
import { describeLocation } from '@locfly/shared';
import { useAuth } from '../lib/auth/useAuth';
import { useSearchRun } from '../hooks/useSearch';
import { useBookmarks, useToggleBookmark } from '../hooks/useBookmarks';
import { useTitle } from '../hooks/useTitle';
import { useStuck } from '../hooks/usePendingTooLong';
import { ToastContainer } from '../components/Toast';
import { useToast } from '../hooks/useToast';
import { CarOfferCard } from '../components/CarOfferCard';
import { SearchFilters } from '../components/SearchFilters';
import { ProviderProgress } from '../components/ProviderProgress';
import { PriceHistoryDialog, type HistoryTarget } from '../components/PriceHistoryDialog';
import { AlertDialog } from '../components/AlertDialog';
import { SiteNav } from '../components/SiteNav';
import { useSearchStore } from '../stores/searchStore';
import { applyFilters, cheapestByProvider, hasActiveFilters, providerProgress, sortOffers, type SortKey } from '../lib/offers';
import { brl, daysBetween, formatDateBR, PROVIDER_LABELS } from '../lib/format';
import { errorMessage } from '../lib/api';
import { searchSchema } from '../schemas/search';
import type { Offer } from '../lib/schemas';

function SkeletonCard() {
  return (
    <div aria-hidden className="animate-pulse overflow-hidden rounded-(--radius-card) border border-line bg-surface">
      <div className="aspect-[16/10] bg-sand" />
      <div className="space-y-3 p-5">
        <div className="h-3 w-20 rounded bg-sand" />
        <div className="h-5 w-3/4 rounded bg-sand" />
        <div className="h-3 w-1/2 rounded bg-sand" />
        <div className="mt-5 flex items-end justify-between border-t border-dashed border-line-strong pt-4">
          <div className="h-7 w-28 rounded bg-sand" />
          <div className="h-9 w-24 rounded-full bg-sand" />
        </div>
      </div>
    </div>
  );
}

export default function SearchResults() {
  const [params] = useSearchParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const here = useLocation();
  const { toasts, addToast, removeToast } = useToast();
  const { filters, sort, setSort, resetFilters, includeEstimated, setIncludeEstimated } = useSearchStore();
  const [showFilters, setShowFilters] = useState(false);
  const [alertOpen, setAlertOpen] = useState(false);
  const [historyTarget, setHistoryTarget] = useState<HistoryTarget | null>(null);

  const parsed = searchSchema.safeParse({ location: params.get('location') ?? '', startDate: params.get('startDate') ?? '', endDate: params.get('endDate') ?? '' });
  const search = parsed.success ? parsed.data : { location: '', startDate: '', endDate: '' };
  const place = describeLocation(search.location);
  useTitle(parsed.success ? `Carros em ${place}` : 'Busca');

  const { view, isRunning, isStarting, error } = useSearchRun(search, includeEstimated);
  const { ids: bookmarkedIds } = useBookmarks();
  const toggle = useToggleBookmark();

  const offers = useMemo(() => view?.offers ?? [], [view?.offers]);
  const finished = view?.status === 'DONE' || view?.status === 'FAILED';
  // ainda PENDING (nem começou a rodar) depois de 15 s: provavelmente não há worker processando a fila
  const queueStuck = useStuck(view?.status === 'PENDING', 15_000);
  const filtered = useMemo(() => sortOffers(applyFilters(offers, filters), sort), [offers, filters, sort]);
  const days = parsed.success ? daysBetween(search.startDate, search.endDate) : 1;
  const bestId = useMemo(() => (filtered.length ? sortOffers(filtered, 'price-asc')[0]!.id : null), [filtered]);
  const perProvider = useMemo(() => cheapestByProvider(filtered), [filtered]);
  const progress = providerProgress(view?.providers ?? [], finished);

  const requireLogin = () => navigate(`/login?next=${encodeURIComponent(here.pathname + here.search)}`);

  async function onBookmark(offer: Offer) {
    if (!user) return requireLogin();
    const bookmarked = bookmarkedIds.has(offer.id);
    try {
      await toggle.mutateAsync({ id: offer.id, bookmarked });
      addToast(bookmarked ? 'Removido dos favoritos' : 'Adicionado aos favoritos', bookmarked ? 'info' : 'success');
    } catch (err) {
      addToast(errorMessage(err), 'error');
    }
  }

  const heading = !parsed.success
    ? 'Busca inválida'
    : isRunning || isStarting
      ? offers.length ? `${filtered.length} carro${filtered.length === 1 ? '' : 's'} até agora…` : 'Consultando locadoras…'
      : filtered.length !== offers.length ? `${filtered.length} carros encontrados (${offers.length} no total)` : `${offers.length} carro${offers.length === 1 ? '' : 's'} encontrado${offers.length === 1 ? '' : 's'}`;

  return (
    <div>
      <SiteNav />

      <main className="mx-auto max-w-[1200px] px-5 py-8 sm:px-8 sm:py-10">
        {!parsed.success ? (
          <div className="py-24 text-center">
            <h1 className="text-3xl font-bold">Busca inválida</h1>
            <p className="mt-2 text-muted">{parsed.error.issues[0]?.message}</p>
            <Link to="/" className="btn-primary mt-6">Fazer uma nova busca</Link>
          </div>
        ) : (
          <>
            <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
              <div className="min-w-0">
                <p className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-2">
                  <MapPin className="h-4 w-4 shrink-0" aria-hidden />
                  <span className="font-semibold text-ink">{place}</span>
                  <span aria-hidden>·</span>
                  <span>{formatDateBR(search.startDate)} → {formatDateBR(search.endDate)}</span>
                  <Link to={`/?${new URLSearchParams(search)}`} className="font-semibold text-ink underline decoration-signal decoration-2 underline-offset-4">Alterar busca</Link>
                </p>
                <h1 className="text-3xl font-bold leading-tight sm:text-4xl" aria-live="polite">{heading}</h1>
                <p className="mt-1.5 text-sm text-muted">
                  {days} dia{days > 1 ? 's' : ''} · valores por diária; Movida e Localiza já com a taxa de serviço de 15%
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="sr-only" htmlFor="sort">Ordenar por</label>
                <select id="sort" value={sort} onChange={(e) => setSort(e.target.value as SortKey)} className="field !w-auto !py-2 text-sm">
                  <option value="price-asc">Menor preço</option>
                  <option value="price-desc">Maior preço</option>
                </select>
                <button onClick={() => (user ? setAlertOpen(true) : requireLogin())} className="btn-outline">
                  <Bell className="h-4 w-4" aria-hidden />Alerta de preço
                </button>
                <button onClick={() => setShowFilters((v) => !v)} aria-expanded={showFilters} className="btn-outline lg:hidden">
                  <SlidersHorizontal className="h-4 w-4" aria-hidden />Filtros{hasActiveFilters(filters) ? ' •' : ''}
                </button>
              </div>
            </div>

            {queueStuck && (
              <p role="alert" className="mb-4 rounded-xl border border-warn/30 bg-warn-soft px-4 py-3 text-sm text-warn">
                A busca ainda não começou. Se estiver rodando o projeto localmente, confira se o <strong>worker</strong> está no ar (<code>npm run dev:worker</code>).
              </p>
            )}
            <div className="mb-8"><ProviderProgress items={progress} /></div>

            <div className="grid gap-8 lg:grid-cols-[250px_minmax(0,1fr)]">
              <aside className={`${showFilters ? 'block' : 'hidden'} lg:sticky lg:top-24 lg:block lg:self-start`}>
                <div className="card p-5"><SearchFilters /></div>
              </aside>

              <div className="min-w-0">
                {perProvider.length > 1 && (
                  <section aria-label="Menor preço por locadora" className="mb-6 grid grid-cols-2 gap-3 xl:grid-cols-4">
                    {perProvider.map(({ provider, offer }, i) => (
                      <div key={provider} className={`rounded-2xl border px-4 py-3 ${i === 0 ? 'border-ink bg-signal-soft' : 'border-line bg-surface'}`}>
                        <p className="text-xs font-semibold text-ink-2">{PROVIDER_LABELS[provider] ?? provider}{i === 0 && ' · mais barata'}</p>
                        <p className="tnum font-display text-xl font-bold">{brl(offer.price)}<span className="font-sans text-xs font-medium text-muted"> /dia</span></p>
                        <p className="truncate text-xs text-muted">{offer.model}</p>
                      </div>
                    ))}
                  </section>
                )}

                {error && !view ? (
                  <div role="alert" className="py-20 text-center">
                    <p className="text-lg">{errorMessage(error)}</p>
                    <button onClick={() => window.location.reload()} className="btn-outline mt-5"><RefreshCw className="h-4 w-4" aria-hidden />Tentar de novo</button>
                  </div>
                ) : filtered.length === 0 && (isRunning || isStarting) ? (
                  <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3" aria-busy="true">{Array.from({ length: 6 }).map((_, i) => <SkeletonCard key={i} />)}</div>
                ) : filtered.length === 0 ? (
                  <div className="card px-6 py-16 text-center">
                    {offers.length > 0 ? (
                      <>
                        <p className="text-xl font-bold">Nenhum carro corresponde aos filtros</p>
                        <button onClick={resetFilters} className="btn-outline mt-5">Limpar filtros</button>
                      </>
                    ) : (
                      <>
                        <p className="text-xl font-bold">Nenhuma locadora devolveu cotação para estas datas</p>
                        <p className="mx-auto mt-2 max-w-md text-sm text-muted">Algumas locadoras só cotam retiradas com cerca de 10 dias de antecedência, e outras não operam em todas as cidades. Tente outra data ou cidade.</p>
                        <div className="mt-6 flex flex-wrap justify-center gap-3">
                          <Link to={`/?${new URLSearchParams(search)}`} className="btn-primary">Alterar busca</Link>
                          {!includeEstimated && <button onClick={() => setIncludeEstimated(true)} className="btn-outline">Mostrar valores estimados de referência</button>}
                        </div>
                      </>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
                    {filtered.map((offer) => (
                      <CarOfferCard
                        key={offer.id}
                        offer={offer}
                        days={days}
                        isBest={offer.id === bestId}
                        isBookmarked={bookmarkedIds.has(offer.id)}
                        onBookmark={onBookmark}
                        onHistory={(o) => setHistoryTarget({ offer: o, location: search.location, startDate: search.startDate, endDate: search.endDate })}
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </main>

      <PriceHistoryDialog target={historyTarget} onClose={() => setHistoryTarget(null)} />
      {user && alertOpen && (
        <AlertDialog open onOpenChange={setAlertOpen} defaults={search} onCreated={() => addToast(user.emailVerified ? 'Alerta criado! Avisaremos quando o preço cair.' : 'Alerta criado. Confirme seu e-mail para receber os avisos.', 'success')} />
      )}
      <ToastContainer toasts={toasts} removeToast={removeToast} />
    </div>
  );
}
