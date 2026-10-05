import type { ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Activity } from 'lucide-react';
import { Logo } from './Logo';
import { useAuth } from '../lib/auth/useAuth';

/** Barra superior de todas as telas. `center` mostra o resumo da busca nos resultados; `landing` liga o link de âncora. */
export function SiteNav({ center, landing = false }: { center?: ReactNode; landing?: boolean }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-paper">
      <nav aria-label="Principal" className="mx-auto flex h-16 max-w-[1200px] items-center gap-4 px-5 sm:px-8">
        <Logo />
        {center && <div className="hidden min-w-0 flex-1 md:block">{center}</div>}
        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          {landing && <a href="#como-funciona" className="btn-quiet hidden md:inline-flex">Como funciona</a>}
          <Link to="/status" aria-label="Status das locadoras" className="btn-quiet">
            <Activity className="h-4 w-4" aria-hidden />
            <span className="hidden sm:inline">Status</span>
          </Link>
          {user ? (
            <>
              <Link to="/dashboard" className="btn-quiet">Meu painel</Link>
              <button onClick={async () => { navigate('/'); await logout(); }} className="btn-outline btn-sm">Sair</button>
            </>
          ) : (
            <>
              <Link to="/login" className="btn-quiet">Entrar</Link>
              <Link to="/register" className="btn-primary btn-sm">Criar conta</Link>
            </>
          )}
        </div>
      </nav>
    </header>
  );
}
