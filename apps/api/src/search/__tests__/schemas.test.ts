import { describe, it, expect } from 'vitest';
import { offerFiltersSchema, searchParamsSchema, todayInSaoPaulo } from '../schemas';

const day = (offset: number) => new Date(Date.parse(`${todayInSaoPaulo()}T00:00:00Z`) + offset * 86_400_000).toISOString().slice(0, 10);
const msg = (r: { success: boolean; error?: { issues: { message: string }[] } }) => r.error?.issues[0]?.message;

describe('searchParamsSchema', () => {
  it('aceita busca válida e apara a cidade', () => {
    const r = searchParamsSchema.safeParse({ location: '  Guarulhos ', startDate: day(10), endDate: day(15) });
    expect(r.success).toBe(true);
    expect(r.data?.location).toBe('Guarulhos');
  });

  it('rejeita retirada no passado', () => {
    expect(msg(searchParamsSchema.safeParse({ location: 'Recife', startDate: day(-1), endDate: day(3) }))).toMatch(/passado/);
  });

  it('rejeita devolução igual ou anterior à retirada', () => {
    expect(msg(searchParamsSchema.safeParse({ location: 'Recife', startDate: day(5), endDate: day(5) }))).toMatch(/depois da retirada/);
    expect(searchParamsSchema.safeParse({ location: 'Recife', startDate: day(5), endDate: day(2) }).success).toBe(false);
  });

  it('limita o período e a antecedência', () => {
    expect(msg(searchParamsSchema.safeParse({ location: 'Recife', startDate: day(5), endDate: day(5 + 91) }))).toMatch(/90 dias/);
    expect(searchParamsSchema.safeParse({ location: 'Recife', startDate: day(400), endDate: day(402) }).success).toBe(false);
  });

  it('rejeita formato de data e cidade curta', () => {
    expect(searchParamsSchema.safeParse({ location: 'Recife', startDate: '04/11/2026', endDate: day(3) }).success).toBe(false);
    expect(searchParamsSchema.safeParse({ location: 'R', startDate: day(1), endDate: day(3) }).success).toBe(false);
  });

  it('aceita retirada hoje (fuso de São Paulo)', () => {
    expect(searchParamsSchema.safeParse({ location: 'Recife', startDate: day(0), endDate: day(2) }).success).toBe(true);
  });
});

describe('offerFiltersSchema', () => {
  it('converte query string em tipos e ignora vazios', () => {
    const r = offerFiltersSchema.parse({ category: 'SUV', provider: '', maxPrice: '150.5', includeEstimated: 'true' });
    expect(r).toEqual({ category: 'SUV', provider: undefined, maxPrice: 150.5, includeEstimated: true });
  });
  it('rejeita categoria/provider desconhecidos e preço inválido', () => {
    expect(offerFiltersSchema.safeParse({ category: 'FOGUETE' }).success).toBe(false);
    expect(offerFiltersSchema.safeParse({ provider: 'XPTO' }).success).toBe(false);
    expect(offerFiltersSchema.safeParse({ maxPrice: '-5' }).success).toBe(false);
  });
  it('sem filtros é válido (estimadas ficam de fora por padrão)', () => {
    expect(offerFiltersSchema.parse({}).includeEstimated).toBeUndefined();
  });
});
