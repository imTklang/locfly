/** Ilustração da home: uma estrada sinuosa até o destino, sob um sol laranja. Desenhada à mão em SVG. */
export function RouteIllustration({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 560 560" className={className} role="img" aria-label="Ilustração de uma estrada sinuosa entre colinas até um ponto de destino">
      <defs>
        <clipPath id="route-frame"><rect width="560" height="560" rx="32" /></clipPath>
      </defs>
      <rect width="560" height="560" rx="32" fill="var(--color-sand)" />
      <g clipPath="url(#route-frame)">
      {/* sol */}
      <circle cx="388" cy="176" r="82" fill="var(--color-signal)" />
      <circle cx="388" cy="176" r="82" fill="none" stroke="var(--color-ink)" strokeWidth="2" />
      {/* colinas */}
      <path d="M0 352C84 296 168 304 256 338S430 330 560 292V560H0Z" fill="var(--color-sand-2)" />
      <path d="M0 424C108 366 214 404 318 410S486 384 560 362V560H0Z" fill="#d6cfbc" />
      {/* nuvens em linha */}
      <path d="M70 118h54M92 140h86M300 74h60" stroke="var(--color-ink)" strokeWidth="2.5" strokeLinecap="round" opacity=".22" />
      {/* estrada */}
      <path d="M-10 548C110 500 250 530 270 462S130 410 220 364 420 366 468 300" fill="none" stroke="var(--color-ink)" strokeWidth="46" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M-10 548C110 500 250 530 270 462S130 410 220 364 420 366 468 300" fill="none" stroke="var(--color-paper)" strokeWidth="3" strokeDasharray="12 14" strokeLinecap="round" />
      {/* destino */}
      <g transform="translate(468 300)">
        <path d="M0 0C-26-30-26-62 0-62s26 32 0 62Z" transform="translate(0 -4)" fill="var(--color-ink)" />
        <circle cx="0" cy="-48" r="9" fill="var(--color-signal)" />
        <ellipse cx="0" cy="8" rx="16" ry="5" fill="var(--color-ink)" opacity=".18" />
      </g>
      {/* carro */}
      <g transform="translate(232 394) rotate(-14) scale(1.25)">
        <rect x="-34" y="-16" width="68" height="24" rx="9" fill="var(--color-signal)" stroke="var(--color-ink)" strokeWidth="2.5" />
        <path d="M-16-16 -8-30h20l12 14" fill="var(--color-paper)" stroke="var(--color-ink)" strokeWidth="2.5" strokeLinejoin="round" />
        <circle cx="-18" cy="10" r="8" fill="var(--color-ink)" />
        <circle cx="18" cy="10" r="8" fill="var(--color-ink)" />
        <circle cx="-18" cy="10" r="2.6" fill="var(--color-paper)" />
        <circle cx="18" cy="10" r="2.6" fill="var(--color-paper)" />
      </g>
      </g>
    </svg>
  );
}
