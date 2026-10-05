import { Link } from 'react-router-dom';
import { Logo } from './Logo';

export function SiteFooter() {
  return (
    <footer className="border-t border-line">
      <div className="mx-auto flex max-w-[1200px] flex-col gap-8 px-5 py-10 sm:px-8 md:flex-row md:items-start md:justify-between">
        <div className="max-w-xs">
          <Logo />
          <p className="mt-3 text-sm text-muted">Compara Localiza, Movida, Unidas e Foco para você escolher o aluguel de carro com mais clareza.</p>
        </div>
        <nav aria-label="Rodapé" className="grid grid-cols-2 gap-x-14 gap-y-3 text-sm sm:grid-cols-3">
          <Link to="/status" className="text-ink-2 hover:text-ink hover:underline">Status das locadoras</Link>
          <Link to="/dashboard" className="text-ink-2 hover:text-ink hover:underline">Meu painel</Link>
          <Link to="/login" className="text-ink-2 hover:text-ink hover:underline">Entrar</Link>
          <Link to="/register" className="text-ink-2 hover:text-ink hover:underline">Criar conta</Link>
          <Link to="/termos" className="text-ink-2 hover:text-ink hover:underline">Termos de Uso</Link>
          <Link to="/privacidade" className="text-ink-2 hover:text-ink hover:underline">Privacidade</Link>
        </nav>
      </div>
      <div className="border-t border-line">
        <p className="mx-auto max-w-[1200px] px-5 py-5 text-xs text-muted sm:px-8">© 2026 LocFly · Projeto de demonstração. Marcas citadas pertencem às suas respectivas empresas.</p>
      </div>
    </footer>
  );
}
