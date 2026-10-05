import { Link } from 'react-router-dom';

/** Marca: um trecho de estrada que termina num ponto de destino. */
export function LogoMark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <rect width="32" height="32" rx="9" fill="var(--color-ink)" />
      <path d="M8 24.5c0-6.5 5.5-5.2 8-8.7 2.2-3 1.6-5.3 1.6-5.3" stroke="var(--color-paper)" strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="19.2" cy="8.6" r="3.1" fill="var(--color-signal)" />
    </svg>
  );
}

export function Logo({ to = '/', className = '' }: { to?: string; className?: string }) {
  return (
    <Link to={to} aria-label="LocFly — página inicial" className={`inline-flex items-center gap-2.5 ${className}`}>
      <LogoMark />
      <span className="font-display text-[22px] font-bold tracking-[-0.04em] text-ink">locfly</span>
    </Link>
  );
}
