import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, Calendar, Search } from 'lucide-react';
import { describeLocation, popularLocations, searchLocations } from '@locfly/shared';
import { CityCombobox, type CityValue } from './components/CityCombobox';
import { RouteIllustration } from './components/RouteIllustration';
import { SiteFooter } from './components/SiteFooter';
import { SiteNav } from './components/SiteNav';
import { searchSchema, todayLocal } from './schemas/search';
import { useTitle } from './hooks/useTitle';

/** Data ISO daqui a N dias (no calendário local) — padrão da busca: onde todas as locadoras já cotam. */
const addDays = (n: number) => new Date(Date.now() + n * 86_400_000).toLocaleDateString('en-CA');

/** Ao voltar de "Alterar busca", reconstrói o campo de cidade a partir do que está na URL (código IATA vira o aeroporto). */
function placeFromParam(location: string | null): CityValue {
  if (!location) return { text: '', option: null };
  const match = searchLocations(location, { maxCities: 12, maxAirports: 12 }).find((o) => o.value.toLowerCase() === location.toLowerCase());
  return match ? { text: match.label, option: match } : { text: describeLocation(location), option: null };
}

const STEPS = [
  ['01', 'Busque', 'Digite a cidade ou o aeroporto e as datas. Sugerimos os destinos conforme você digita, a partir da inicial.'],
  ['02', 'Compare', 'As ofertas chegam conforme cada locadora responde. Filtre por categoria, câmbio e preço e veja o total do período.'],
  ['03', 'Acompanhe', 'Salve favoritos, veja o histórico de preço e crie alertas para ser avisado quando o valor cair.'],
] as const;

const FACTS = [
  ['Só cotação real', 'Valores de referência ficam escondidos por padrão: o que você vê foi consultado no site da locadora.'],
  ['Taxa de serviço somada', 'Movida e Localiza mostram a diária sem a taxa de 15%. Nós somamos para a comparação ser justa.'],
  ['Reserva no site oficial', 'Você fecha direto com a locadora. A gente só ajuda a escolher.'],
  ['Saúde dos dados à vista', 'A página de status mostra, a cada 6 horas, se cada locadora está respondendo corretamente.'],
] as const;

export default function App() {
  useTitle('Compare o aluguel de carro');
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [place, setPlace] = useState<CityValue>(() => placeFromParam(params.get('location')));
  const [startDate, setStartDate] = useState(() => params.get('startDate') ?? addDays(14));
  const [endDate, setEndDate] = useState(() => params.get('endDate') ?? addDays(17));
  const [error, setError] = useState('');

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const location = place.option?.value ?? place.text.trim();
    const result = searchSchema.safeParse({ location, startDate, endDate });
    if (!result.success) {
      const f = result.error.flatten();
      setError(f.fieldErrors.location?.[0] ?? f.fieldErrors.startDate?.[0] ?? f.fieldErrors.endDate?.[0] ?? f.formErrors[0] ?? 'Verifique os campos');
      return;
    }
    setError('');
    navigate(`/search?${new URLSearchParams(result.data)}`);
  }

  const cell = 'group rounded-3xl px-5 py-3 transition-colors hover:bg-sand focus-within:bg-sand';
  const cellInput = 'w-full bg-transparent text-[17px] font-semibold text-ink outline-none placeholder:font-medium placeholder:text-muted';

  return (
    <div id="top">
      <SiteNav landing />

      <main>
        {/* Hero */}
        <section className="mx-auto max-w-[1200px] px-5 pb-16 pt-12 sm:px-8 sm:pt-16 lg:pb-24">
          <div className="grid items-center gap-12 lg:grid-cols-[1.15fr_0.85fr]">
            <div>
              <p className="chip mb-6">
                <span className="h-2 w-2 rounded-full bg-signal" aria-hidden />
                Localiza · Movida · Unidas · Foco
              </p>
              <h1 className="max-w-[16ch] text-[44px] font-bold leading-[1.02] sm:text-[60px] lg:text-[68px]">
                Compare o aluguel do carro antes de pegar a estrada.
              </h1>
              <p className="mt-6 max-w-[52ch] text-lg leading-relaxed text-ink-2">
                Consultamos as quatro locadoras ao mesmo tempo, somamos as taxas e mostramos a diária, o total do período e como o preço vem mudando.
              </p>
            </div>
            <RouteIllustration className="mx-auto hidden h-auto w-full max-w-[440px] lg:block" />
          </div>

          {/* Painel de busca */}
          <form onSubmit={onSubmit} noValidate aria-label="Buscar carros" className="relative z-20 mt-12 rounded-[32px] border border-line bg-surface p-2 shadow-card lg:mt-4">
            <div className="grid gap-1 md:grid-cols-[1.5fr_1fr_1fr_auto]">
              <div className={cell}>
                <CityCombobox
                  label="Onde"
                  value={place}
                  onChange={setPlace}
                  placeholder="Cidade ou aeroporto"
                  labelClassName="eyebrow mb-0.5 block"
                  inputClassName={cellInput}
                />
              </div>
              <label className={`${cell} block cursor-pointer`}>
                <span className="eyebrow mb-0.5 flex items-center gap-1.5"><Calendar className="h-3 w-3" aria-hidden />Retirada</span>
                <input type="date" value={startDate} min={todayLocal()} onChange={(e) => setStartDate(e.target.value)} className={cellInput} />
              </label>
              <label className={`${cell} block cursor-pointer`}>
                <span className="eyebrow mb-0.5 flex items-center gap-1.5"><Calendar className="h-3 w-3" aria-hidden />Devolução</span>
                <input type="date" value={endDate} min={startDate} onChange={(e) => setEndDate(e.target.value)} className={cellInput} />
              </label>
              <button type="submit" className="btn-accent min-h-[64px] rounded-3xl px-9 text-base">
                <Search className="h-4 w-4" aria-hidden />
                Procurar
              </button>
            </div>
          </form>
          {error && <p role="alert" className="mt-3 px-3 text-sm font-medium text-bad">{error}</p>}

          <div className="mt-5 flex flex-wrap items-center gap-2 px-1">
            <span className="mr-1 text-sm text-muted">Destinos populares:</span>
            {popularLocations().slice(0, 5).map((o) => (
              <button key={o.value} type="button" onClick={() => setPlace({ text: o.label, option: o })} className="chip hover:bg-sand">
                {o.label}
              </button>
            ))}
          </div>
        </section>

        {/* Como funciona */}
        <section id="como-funciona" className="border-t border-line bg-surface">
          <div className="mx-auto max-w-[1200px] px-5 py-20 sm:px-8">
            <p className="eyebrow mb-3">Como funciona</p>
            <h2 className="max-w-[20ch] text-4xl font-bold leading-[1.08] sm:text-5xl">Três passos, sem abrir quatro sites.</h2>
            <ol className="mt-14 grid gap-10 md:grid-cols-3">
              {STEPS.map(([n, title, text]) => (
                <li key={n} className="border-t-2 border-ink pt-5">
                  <span className="font-display text-sm font-bold text-muted">{n}</span>
                  <h3 className="mb-2 mt-2 text-2xl font-bold">{title}</h3>
                  <p className="leading-relaxed text-ink-2">{text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Transparência */}
        <section className="mx-auto max-w-[1200px] px-5 py-20 sm:px-8">
          <div className="grid gap-12 lg:grid-cols-[0.8fr_1.2fr]">
            <div>
              <p className="eyebrow mb-3">Preço claro</p>
              <h2 className="max-w-[14ch] text-4xl font-bold leading-[1.08] sm:text-5xl">O que você vê é o que foi consultado.</h2>
            </div>
            <dl className="divide-y divide-line border-y border-line">
              {FACTS.map(([term, text]) => (
                <div key={term} className="grid gap-1 py-6 sm:grid-cols-[14rem_1fr] sm:gap-8">
                  <dt className="font-display text-lg font-bold">{term}</dt>
                  <dd className="text-ink-2">{text}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* Chamada final */}
        <section className="mx-auto max-w-[1200px] px-5 pb-24 sm:px-8">
          <div className="flex flex-col items-start justify-between gap-8 rounded-[32px] bg-ink px-8 py-12 text-paper sm:px-14 md:flex-row md:items-center">
            <div>
              <h2 className="max-w-[18ch] text-3xl font-bold leading-[1.1] sm:text-4xl">Sua próxima viagem começa numa boa comparação.</h2>
              <p className="mt-3 max-w-[46ch] text-paper/70">Crie uma conta para salvar favoritos e receber um aviso por e-mail quando o preço cair.</p>
            </div>
            <div className="flex flex-wrap gap-3">
              <a href="#top" className="btn-accent">Buscar carros</a>
              <Link to="/register" className="btn border border-paper/30 text-paper hover:bg-paper/10">
                Criar conta <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
