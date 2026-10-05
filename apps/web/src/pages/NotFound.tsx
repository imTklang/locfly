import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { RouteIllustration } from '../components/RouteIllustration';
import { SiteNav } from '../components/SiteNav';
import { useTitle } from '../hooks/useTitle';

export default function NotFound() {
  useTitle('Página não encontrada');
  return (
    <div className="flex min-h-screen flex-col">
      <SiteNav />
      <main className="mx-auto grid w-full max-w-[1200px] flex-1 items-center gap-12 px-5 py-14 sm:px-8 lg:grid-cols-2">
        <div>
          <p className="eyebrow mb-3">Erro 404</p>
          <h1 className="text-5xl font-bold leading-[1.05] sm:text-6xl">Página não encontrada</h1>
          <p className="mb-8 mt-4 max-w-[44ch] text-lg text-ink-2">Esta rota não existe. Talvez você tenha digitado o endereço errado ou a página foi movida.</p>
          <Link to="/" className="btn-primary">Voltar para o início <ArrowRight className="h-4 w-4" aria-hidden /></Link>
        </div>
        <RouteIllustration className="mx-auto hidden h-auto w-full max-w-[420px] lg:block" />
      </main>
    </div>
  );
}
