export const CATEGORY_LABELS: Record<string, string> = {
  ECONOMICO: 'Econômico',
  INTERMEDIARIO: 'Intermediário',
  SUV: 'SUV',
  LUXO: 'Luxo',
  VAN: 'Van',
};

export const PROVIDER_LABELS: Record<string, string> = {
  LOCALIZA: 'Localiza',
  MOVIDA: 'Movida',
  UNIDAS: 'Unidas',
  FOCO: 'Foco',
  HERTZ: 'Hertz',
};

export const PROVIDER_ORDER = ['LOCALIZA', 'MOVIDA', 'UNIDAS', 'FOCO'] as const;

const brlFormat = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export const brl = (n: number) => brlFormat.format(n);

/** '2026-11-04' → '04/11/2026' (sem passar por Date, que mudaria o dia pelo fuso). */
export function formatDateBR(iso: string): string {
  const [y, m, d] = iso.split('-');
  return y && m && d ? `${d}/${m}/${y}` : iso;
}

/** Diárias cobradas entre duas datas ISO (mínimo 1). */
export function daysBetween(startDate: string, endDate: string): number {
  const ms = Date.parse(`${endDate}T00:00:00Z`) - Date.parse(`${startDate}T00:00:00Z`);
  return Number.isFinite(ms) ? Math.max(1, Math.round(ms / 86_400_000)) : 1;
}

/** "há 5 min", "há 2 h", "há 3 dias". */
export function timeAgo(iso: string, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (s < 60) return 'há instantes';
  const m = Math.round(s / 60);
  if (m < 60) return `há ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.round(h / 24);
  return `há ${d} dia${d > 1 ? 's' : ''}`;
}
