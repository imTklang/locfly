import { Link, useNavigate } from 'react-router-dom';
import { Activity, Zap } from 'lucide-react';
import { useAuth } from '../lib/auth/useAuth';

/** Barra superior das páginas internas (resultados, painel, status). */
export function SiteNav({ center }: { center?: React.ReactNode }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#050505]/85 backdrop-blur-xl">
      <nav aria-label="Principal" className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-6 py-4">
        <Link to="/" className="flex items-center gap-2" aria-label="LocFly — página inicial">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-[#0070F3] to-[#0055B8]">
            <Zap className="h-4 w-4 text-white" aria-hidden />
          </div>
          <span className="font-bold text-white/90">LocFly</span>
        </Link>
        {center && <div className="hidden min-w-0 md:block">{center}</div>}
        <div className="flex items-center gap-3 text-sm sm:gap-4">
          <Link to="/status" aria-label="Status das locadoras" className="flex items-center gap-1.5 text-white/70 transition-colors hover:text-white"><Activity className="h-4 w-4" aria-hidden /><span className="hidden sm:inline">Status</span></Link>
          <Link to="/" className="hidden text-white/70 transition-colors hover:text-white sm:inline">Nova busca</Link>
          {user ? (
            <>
              <Link to="/dashboard" className="text-white/70 transition-colors hover:text-white">Meu painel</Link>
              <button onClick={async () => { navigate('/'); await logout(); }} className="rounded-full border border-white/20 px-4 py-1.5 text-white/80 transition-colors hover:bg-white/10">Sair</button>
            </>
          ) : (
            <Link to="/login" className="rounded-full bg-white px-4 py-1.5 font-semibold text-black transition-colors hover:bg-gray-200">Entrar</Link>
          )}
        </div>
      </nav>
    </header>
  );
}
