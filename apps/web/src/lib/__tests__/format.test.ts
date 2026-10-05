import { describe, it, expect } from 'vitest';
import { brl, daysBetween, formatDateBR, timeAgo } from '../format';
import { safeNext } from '../nav';
import { searchSchema, todayLocal } from '../../schemas/search';

describe('formatação', () => {
  it('brl usa vírgula decimal e símbolo', () => {
    expect(brl(85.04).replace(/\s/g, ' ')).toBe('R$ 85,04');
    expect(brl(1234.5).replace(/\s/g, ' ')).toBe('R$ 1.234,50');
  });
  it('data BR sem deslocar o dia por fuso', () => {
    expect(formatDateBR('2026-11-04')).toBe('04/11/2026');
    expect(formatDateBR('lixo')).toBe('lixo');
  });
  it('diárias entre datas (mínimo 1)', () => {
    expect(daysBetween('2026-11-04', '2026-11-09')).toBe(5);
    expect(daysBetween('2026-11-04', '2026-11-04')).toBe(1);
    expect(daysBetween('x', 'y')).toBe(1);
    expect(daysBetween('2026-03-07', '2026-03-09')).toBe(2); // não sofre com horário de verão
  });
  it('timeAgo em português', () => {
    const now = Date.parse('2026-10-05T12:00:00Z');
    expect(timeAgo('2026-10-05T11:59:40Z', now)).toBe('há instantes');
    expect(timeAgo('2026-10-05T11:55:00Z', now)).toBe('há 5 min');
    expect(timeAgo('2026-10-05T09:00:00Z', now)).toBe('há 3 h');
    expect(timeAgo('2026-10-03T12:00:00Z', now)).toBe('há 2 dias');
  });
});

describe('safeNext (redirecionamento pós-login)', () => {
  it('aceita só caminhos internos', () => {
    expect(safeNext('/search?location=Recife&startDate=2026-11-01')).toBe('/search?location=Recife&startDate=2026-11-01');
    expect(safeNext(null)).toBe('/dashboard');
    expect(safeNext('https://evil.com')).toBe('/dashboard');
    expect(safeNext('//evil.com')).toBe('/dashboard');
    expect(safeNext('/\\evil.com')).toBe('/dashboard');
    expect(safeNext('javascript:alert(1)')).toBe('/dashboard');
  });
});

describe('searchSchema', () => {
  const day = (n: number) => new Date(Date.now() + n * 86_400_000).toLocaleDateString('en-CA');
  it('aceita busca válida', () => {
    expect(searchSchema.safeParse({ location: ' Recife ', startDate: day(10), endDate: day(14) }).success).toBe(true);
    expect(todayLocal()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
  it('valida passado, ordem das datas, período e cidade', () => {
    const msg = (v: object) => searchSchema.safeParse(v).error?.issues[0]?.message;
    expect(msg({ location: 'Recife', startDate: day(-1), endDate: day(3) })).toMatch(/hoje ou futura/);
    expect(msg({ location: 'Recife', startDate: day(5), endDate: day(5) })).toMatch(/após a retirada/);
    expect(msg({ location: 'Recife', startDate: day(5), endDate: day(5 + 91) })).toMatch(/90 dias/);
    expect(msg({ location: 'R', startDate: day(5), endDate: day(8) })).toMatch(/cidade/i);
    expect(msg({ location: 'Recife', startDate: 'x', endDate: day(8) })).toMatch(/inválida/);
  });
});
