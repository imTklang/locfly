import { useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Bell, Calendar, MapPin, RefreshCw, SlidersHorizontal } from 'lucide-react';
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
    <div aria-hidden className="animate-pulse overflow-hidden rounded-2xl border border-white/10 bg-white/5">
      <div className="h-44 bg-white/10" />
      <div className="space-y-3 p-4">
        <div className="flex justify-between"><div className="space-y-2"><div className="h-4 w-32 rounded bg-white/10" /><div className="h-3 w-20 rounded bg-white/10" /></div><div className="h-5 w-20 rounded bg-white/10" /></div>
        <div className="flex gap-2"><div className="h-6 w-16 rounded-full bg-white/10" /><div className="h-6 w-14 rounded-full bg-white/10" /></div>
        <div className="flex items-center justify-between pt-1"><div className="h-4 w-28 rounded bg-white/10" /><div className="h-8 w-20 rounded-xl bg-white/10" /></div>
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
  useTitle(parsed.success ? `Carros em ${search.location}` : 'Busca');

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
    <div className="min-h-screen bg-[#050505] text-[#FAFAFA]">
      <SiteNav
        center={parsed.success && (
          <div className="flex items-center gap-2 text-sm text-white/70">
            <MapPin className="h-4 w-4 text-[#4da3ff]" aria-hidden />
            <span className="font-medium text-white">{search.location}</span>
            <span aria-hidden>·</span>
            <Calendar className="h-4 w-4" aria-hidden />
            <span>{formatDateBR(search.startDate)} → {formatDateBR(search.endDate)}</span>
          </div>
        )}
      />

      <main className="mx-auto max-w-7xl px-6 py-8">
        {!parsed.success ? (
          <div className="py-32 text-center text-white/80">
            <h1 className="text-2xl font-bold">Busca inválida</h1>
            <p className="mt-2 text-white/70">{parsed.error.issues[0]?.message}</p>
            <Link to="/" className="mt-4 inline-block text-[#4da3ff] hover:underline">Fazer uma nova busca</Link>
          </div>
        ) : (
          <>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-2xl font-bold" aria-live="polite">{heading}</h1>
                <p className="mt-1 text-sm text-white/70">
                  {days} dia{days > 1 ? 's' : ''} · valores por diária; Movida e Localiza já com a taxa de serviço de 15%
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="sr-only" htmlFor="sort">Ordenar por</label>
                <select id="sort" value={sort} onChange={(e) => setSort(e.target.value as SortKey)} className="rounded-xl border border-white/15 bg-[#0a0a0a] px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-[#0070F3]">
                  <option value="price-asc">Menor preço</option>
                  <option value="price-desc">Maior preço</option>
                </select>
                <button onClick={() => (user ? setAlertOpen(true) : requireLogin())} className="flex items-center gap-2 whitespace-nowrap rounded-xl border border-[#0070F3]/40 bg-[#0070F3]/10 px-4 py-2 text-sm text-[#7db8ff] transition-all hover:bg-[#0070F3]/20">
                  <Bell className="h-4 w-4" aria-hidden />Alerta de preço
                </button>
                <button onClick={() => setShowFilters((v) => !v)} aria-expanded={showFilters} className="flex items-center gap-2 whitespace-nowrap rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-sm transition-all hover:bg-white/10">
                  <SlidersHorizontal className="h-4 w-4" aria-hidden />Filtros{hasActiveFilters(filters) ? ' •' : ''}
                </button>
              </div>
            </div>

            {queueStuck && (
              <p role="alert" className="mb-4 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-100">
                A busca ainda não começou. Se estiver rodando o projeto localmente, confira se o <strong>worker</strong> está no ar (<code>npm run dev:worker</code>).
              </p>
            )}
            <div className="mb-6"><ProviderProgress items={progress} /></div>

            {showFilters && <SearchFilters />}

            {perProvider.length > 1 && (
              <section aria-label="Menor preço por locadora" className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
                {perProvider.map(({ provider, offer }, i) => (
                  <div key={provider} className={`rounded-xl border px-4 py-3 ${i === 0 ? 'border-[#0070F3]/50 bg-[#0070F3]/10' : 'border-white/10 bg-white/5'}`}>
                    <p className="text-xs text-white/70">{PROVIDER_LABELS[provider] ?? provider}{i === 0 && ' · mais barata'}</p>
                    <p className="text-lg font-bold">{brl(offer.price)}<span className="text-xs font-normal text-white/70"> /dia</span></p>
                    <p className="truncate text-xs text-white/70">{offer.model}</p>
                  </div>
                ))}
              </section>
            )}

            {error && !view ? (
              <div role="alert" className="py-24 text-center text-white/80">
                <p className="text-lg">{errorMessage(error)}</p>
                <button onClick={() => window.location.reload()} className="mt-4 inline-flex items-center gap-2 rounded-xl border border-white/20 px-4 py-2 text-sm hover:bg-white/10"><RefreshCw className="h-4 w-4" aria-hidden />Tentar de novo</button>
              </div>
            ) : filtered.length === 0 && (isRunning || isStarting) ? (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3" aria-busy="true">{Array.from({ length: 6 }).map((_, i) => <SkeletonCard key={i} />)}</div>
            ) : filtered.length === 0 ? (
              <div className="py-24 text-center text-white/80">
                {offers.length > 0 ? (
                  <>
                    <p className="text-lg">Nenhum carro corresponde aos filtros</p>
                    <button onClick={resetFilters} className="mt-4 text-[#4da3ff] hover:underline">Limpar filtros</button>
                  </>
                ) : (
                  <>
                    <p className="text-lg">Nenhuma locadora devolveu cotação para estas datas</p>
                    <p className="mx-auto mt-2 max-w-md text-sm text-white/70">Algumas locadoras só cotam retiradas com cerca de 10 dias de antecedência, e outras não operam em todas as cidades. Tente outra data ou cidade.</p>
                    {!includeEstimated && <button onClick={() => setIncludeEstimated(true)} className="mt-4 text-sm text-[#4da3ff] hover:underline">Mostrar valores estimados de referência</button>}
                    <div><Link to="/" className="mt-3 inline-block text-[#4da3ff] hover:underline">Nova busca</Link></div>
                  </>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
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
