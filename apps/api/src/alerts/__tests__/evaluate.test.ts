import { describe, it, expect } from 'vitest';
import { REMINDER_AFTER_MS, evaluateAlert, resolveWindow, type AlertState, type OfferLike } from '../evaluate';

const live = (price: number, category = 'ECONOMICO'): OfferLike => ({ price, category, source: 'LIVE' });
const fresh: AlertState = { targetPrice: 100, carCategory: null, lastNotifiedAt: null, lastNotifiedPrice: null };
const now = new Date('2026-10-20T12:00:00Z');
const ago = (ms: number) => new Date(now.getTime() - ms);

describe('evaluateAlert', () => {
  it('avisa na primeira vez que há oferta abaixo do alvo', () => {
    const d = evaluateAlert(fresh, [live(120), live(95), live(80)], now);
    expect(d).toMatchObject({ notify: true, reason: 'first', best: 80 });
    expect(d.matching.map(o => o.price)).toEqual([80, 95]); // ordenadas pela mais barata
  });

  it('estimativa nunca dispara alerta', () => {
    expect(evaluateAlert(fresh, [{ price: 50, category: 'ECONOMICO', source: 'ESTIMATED' }], now)).toMatchObject({ notify: false, reason: 'no-match' });
  });

  it('respeita a categoria do alerta', () => {
    const a = { ...fresh, carCategory: 'SUV' };
    expect(evaluateAlert(a, [live(50, 'ECONOMICO')], now).notify).toBe(false);
    expect(evaluateAlert(a, [live(50, 'SUV')], now).notify).toBe(true);
  });

  it('preço exatamente no alvo conta', () => {
    expect(evaluateAlert(fresh, [live(100)], now).notify).toBe(true);
  });

  it('não repete o mesmo aviso a cada execução', () => {
    const a = { ...fresh, lastNotifiedAt: ago(60 * 60_000), lastNotifiedPrice: 90 };
    expect(evaluateAlert(a, [live(90)], now)).toMatchObject({ notify: false, reason: 'already-notified' });
    expect(evaluateAlert(a, [live(88)], now).notify).toBe(false); // queda de 2%: pouco
  });

  it('reavisa quando o menor preço cai 5% ou mais desde o último aviso', () => {
    const a = { ...fresh, lastNotifiedAt: ago(60 * 60_000), lastNotifiedPrice: 100 };
    expect(evaluateAlert(a, [live(95)], now)).toMatchObject({ notify: true, reason: 'price-drop' });
  });

  it('lembra depois de 7 dias mesmo sem queda', () => {
    const a = { ...fresh, lastNotifiedAt: ago(REMINDER_AFTER_MS + 1000), lastNotifiedPrice: 90 };
    expect(evaluateAlert(a, [live(90)], now)).toMatchObject({ notify: true, reason: 'reminder' });
  });

  it('sem ofertas abaixo do alvo não avisa', () => {
    expect(evaluateAlert(fresh, [live(150)], now)).toMatchObject({ notify: false, reason: 'no-match', best: null });
  });
});

describe('resolveWindow', () => {
  it('usa a janela do alerta; expirada quando a retirada já passou', () => {
    expect(resolveWindow({ startDate: '2026-12-01', endDate: '2026-12-05' }, '2026-10-20')).toEqual({ startDate: '2026-12-01', endDate: '2026-12-05', expired: false });
    expect(resolveWindow({ startDate: '2026-10-10', endDate: '2026-10-25' }, '2026-10-20').expired).toBe(true);
    expect(resolveWindow({ startDate: '2026-10-20', endDate: '2026-10-25' }, '2026-10-20').expired).toBe(false); // retirada hoje ainda vale
  });

  it('sem datas: janela padrão que começa em +14 dias e dura 7', () => {
    expect(resolveWindow({ startDate: null, endDate: null }, '2026-10-20')).toEqual({ startDate: '2026-11-03', endDate: '2026-11-10', expired: false });
  });
});
