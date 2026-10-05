import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Zap } from 'lucide-react';

/** Casca das telas de autenticação (entrar, cadastro, recuperar senha…). */
export function AuthLayout({ title, subtitle, children, footer }: { title: string; subtitle?: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <main className="relative flex min-h-screen w-full items-center justify-center overflow-hidden bg-[#050505] px-4 text-[#FAFAFA]">
      <div aria-hidden className="pointer-events-none absolute left-1/2 top-0 h-[400px] w-[600px] -translate-x-1/2 rounded-full bg-gradient-to-b from-[#001d3d] to-transparent opacity-60 blur-[120px]" />
      <div className="relative w-full max-w-md">
        <Link to="/" className="mb-10 flex items-center justify-center gap-2" aria-label="LocFly — página inicial">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#0070F3] to-[#0055B8] shadow-lg">
            <Zap className="h-4 w-4 text-white" aria-hidden />
          </div>
          <span className="text-xl font-bold text-white/90">LocFly</span>
        </Link>
        <div className="rounded-2xl border border-white/10 bg-white/5 p-8 backdrop-blur-xl">
          <h1 className="mb-1 text-2xl font-bold">{title}</h1>
          {subtitle && <p className="mb-8 text-sm text-white/70">{subtitle}</p>}
          {children}
          {footer && <div className="mt-6 text-center text-sm text-white/70">{footer}</div>}
        </div>
      </div>
    </main>
  );
}

export const linkClass = 'text-[#6db3ff] underline underline-offset-2 hover:text-white focus-visible:rounded focus-visible:outline-2 focus-visible:outline-[#0070F3]';
