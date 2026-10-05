import type { ReactNode } from 'react';
import { Logo } from './Logo';
import { RouteIllustration } from './RouteIllustration';

/** Casca das telas de conta: formulário à esquerda; no desktop, uma ilustração à direita. */
export function AuthLayout({ title, subtitle, children, footer }: { title: string; subtitle?: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <main className="grid min-h-screen lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="flex flex-col px-5 py-8 sm:px-10">
        <Logo />
        <div className="mx-auto flex w-full max-w-[400px] flex-1 flex-col justify-center py-10">
          <h1 className="text-[34px] font-bold leading-[1.1]">{title}</h1>
          {subtitle && <p className="mb-8 mt-3 text-[15px] text-muted">{subtitle}</p>}
          {!subtitle && <div className="mb-8" />}
          {children}
          {footer && <div className="mt-8 text-sm text-ink-2">{footer}</div>}
        </div>
      </div>
      <aside aria-hidden="true" className="hidden items-center justify-center border-l border-line bg-sand p-12 lg:flex">
        <RouteIllustration className="h-auto w-full max-w-[460px]" />
      </aside>
    </main>
  );
}

export const linkClass = 'font-semibold text-ink underline decoration-signal decoration-2 underline-offset-4 hover:bg-signal-soft';
