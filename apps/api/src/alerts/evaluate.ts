export interface AlertState {
  targetPrice: number;
  carCategory: string | null;
  lastNotifiedAt: Date | null;
  lastNotifiedPrice: number | null;
}

export interface OfferLike {
  price: number;
  category: string;
  source: 'LIVE' | 'ESTIMATED';
}

/** Mesmo preço volta a avisar só depois disso (lembrete). */
export const REMINDER_AFTER_MS = 7 * 86_400_000;
/** …ou antes, se o menor preço caiu pelo menos isto em relação ao último aviso. */
export const RENOTIFY_DROP = 0.05;

export type AlertDecision =
  | { notify: false; reason: 'no-match' | 'already-notified'; matching: [] | OfferLike[]; best: number | null }
  | { notify: true; reason: 'first' | 'price-drop' | 'reminder'; matching: OfferLike[]; best: number };

/**
 * Decide se um alerta deve disparar. Só cotações reais contam (estimativa nunca avisa) e o aviso não se repete
 * a cada execução: reavisa quando o preço cai de verdade ou como lembrete semanal.
 */
export function evaluateAlert(alert: AlertState, offers: OfferLike[], now = new Date()): AlertDecision {
  const matching = offers
    .filter((o) => o.source === 'LIVE' && o.price <= alert.targetPrice && (!alert.carCategory || o.category === alert.carCategory))
    .sort((a, b) => a.price - b.price);

  const best = matching[0]?.price ?? null;
  if (best === null) return { notify: false, reason: 'no-match', matching, best };

  if (alert.lastNotifiedAt === null) return { notify: true, reason: 'first', matching, best };
  if (alert.lastNotifiedPrice !== null && best <= alert.lastNotifiedPrice * (1 - RENOTIFY_DROP)) return { notify: true, reason: 'price-drop', matching, best };
  if (now.getTime() - alert.lastNotifiedAt.getTime() >= REMINDER_AFTER_MS) return { notify: true, reason: 'reminder', matching, best };
  return { notify: false, reason: 'already-notified', matching, best };
}

export interface AlertWindow {
  startDate: string;
  endDate: string;
}

const isoOffset = (today: string, days: number) => new Date(Date.parse(`${today}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/**
 * Janela a monitorar: a do alerta, ou (sem datas) uma janela padrão que começa em `leadDays`
 * — algumas locadoras só cotam retiradas com antecedência. `expired` quando a retirada já passou.
 */
export function resolveWindow(
  alert: { startDate: string | null; endDate: string | null },
  today: string,
  leadDays = 14,
  rangeDays = 7,
): AlertWindow & { expired: boolean } {
  if (alert.startDate && alert.endDate) {
    return { startDate: alert.startDate, endDate: alert.endDate, expired: alert.startDate < today };
  }
  return { startDate: isoOffset(today, leadDays), endDate: isoOffset(today, leadDays + rangeDays), expired: false };
}
