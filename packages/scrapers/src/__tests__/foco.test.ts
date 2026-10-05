import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { NoQuotationError, buildExtrasLink, categorize, extractQuotationId, extractVeiculos, matchDepot, rentalDays, toOffers } from '../scrapers/foco';

const html = readFileSync(join(__dirname, 'fixtures/foco-veiculos.html'), 'utf8');
const DEEP = 'https://reservas.aluguefoco.com.br/';

describe('Foco — extração e conversão', () => {
  const items = extractVeiculos(html);
  const offers = toOffers(items, 5, DEEP);

  it('extrai os grupos do __NEXT_DATA__ real', () => {
    expect(items).toHaveLength(4);
  });

  it('divide o total do período pelos dias (tarifa padrão = pospago)', () => {
    const mobi = offers.find(o => o.model === 'Fiat Mobi')!;
    expect(mobi.price).toBe(100.57); // R$ 502,85 / 5 dias
    expect(mobi.source).toBe('live');
    expect(mobi.imageUrl).toMatch(/^https:\/\/cms\.aluguefoco\.com\.br\/uploads\//);
  });

  it('expõe o menor valor pré-pago como prepaidPrice, sempre abaixo do padrão', () => {
    for (const o of offers) if (o.prepaidPrice !== undefined) expect(o.prepaidPrice).toBeLessThan(o.price);
    expect(offers.some(o => o.prepaidPrice !== undefined)).toBe(true);
  });

  it('remove "ou similar" do modelo, inclusive com vírgula', () => {
    expect(offers.every(o => !/similar/i.test(o.model) && !o.model.endsWith(','))).toBe(true);
  });

  it('descarta grupo indisponível ou sem tarifa', () => {
    const base = items[0];
    expect(toOffers([{ ...base, availability: 'Unavailable' }], 5, DEEP)).toHaveLength(0);
    expect(toOffers([{ ...base, rate: null }], 5, DEEP)).toHaveLength(0);
  });

  it('falha explicitamente se a página mudou de formato', () => {
    expect(() => extractVeiculos('<html></html>')).toThrow(/__NEXT_DATA__/);
    const bad = '<script id="__NEXT_DATA__">{"props":{"pageProps":{}}}</script>';
    expect(() => extractVeiculos(bad)).toThrow();
  });

  it('distingue "datas não cotadas" (redirect para a home) de mudança de formato', () => {
    const home = '<script id="__NEXT_DATA__">{"props":{"pageProps":{"depotsOptions":[],"serverErrors":[]}}}</script>';
    expect(() => extractVeiculos(home)).toThrow(NoQuotationError);
  });
});

describe('Foco — categoria', () => {
  it('usa body_type; "Premium" no nome do grupo não vira luxo', () => {
    expect(categorize({ main_car: 'Grupo H • Sedan Premium', body_type: 'Sedã' })).toBe('INTERMEDIARIO');
    expect(categorize({ main_car: 'Grupo D+ • Compacto Premium', body_type: 'Compacto' })).toBe('ECONOMICO');
    expect(categorize({ main_car: 'Grupo L+ • SUV Premium', body_type: 'SUV' })).toBe('SUV');
  });
  it('minivan vira VAN mesmo com body_type SUV', () => {
    expect(categorize({ main_car: 'Grupo I+ • Minivan Automático', body_type: 'SUV' })).toBe('VAN');
  });
});

describe('Foco — dias e loja', () => {
  it('conta diárias do período', () => {
    expect(rentalDays('2026-11-04', '2026-11-09')).toBe(5);
    expect(rentalDays('2026-11-04', '2026-11-04')).toBe(1);
  });

  const depots = [
    { title: 'São Paulo - Aeroporto de Congonhas (CGH)', city: 'São Paulo', coral_code: 'SAO11' },
    { title: 'Guarulhos - Aeroporto de Guarulhos (GRU)', city: 'Guarulhos', coral_code: 'SAO10' },
    { title: 'Rio de Janeiro - Aeroporto do Galeão (GIG)', city: 'Rio de Janeiro', coral_code: 'GIG10' },
    { title: 'Natal - Aeroporto (NAT)', city: 'Natal', coral_code: 'NAT10', stopsell: true },
  ];

  it('casa por cidade, ignorando acentos e caixa', () => {
    expect(matchDepot(depots, 'sao paulo')?.coral_code).toBe('SAO11');
    expect(matchDepot(depots, 'GUARULHOS')?.coral_code).toBe('SAO10');
  });
  it('não devolve loja com stopsell nem cidade desconhecida', () => {
    expect(matchDepot(depots, 'Natal')).toBeUndefined();
    expect(matchDepot(depots, 'Cidade Inexistente')).toBeUndefined();
  });
});

describe('Foco — link direto para o carro', () => {
  const items = extractVeiculos(html);
  const ctx = { storeCode: 'SAO10', startDate: '2026-11-04', endDate: '2026-11-07', quotationId: 123 };

  it('monta /extras com grupo, tarifas, loja e datas da busca', () => {
    const item = items.find((i) => i.rate?.pospago?.RateID)!;
    const url = new URL(buildExtrasLink(item, ctx)!);
    expect(url.pathname).toBe('/extras');
    expect(url.searchParams.get('pickup_store')).toBe('SAO10');
    expect(url.searchParams.get('pickup_date')).toBe('2026-11-04');
    expect(url.searchParams.get('return_date')).toBe('2026-11-07');
    expect(url.searchParams.get('rate_id')).toBe('123');
    expect(url.searchParams.get('vehicle_class')).toBe(item.group);
    expect(url.searchParams.get('vehicle_rate')).toBeTruthy();
    expect(Number(url.searchParams.get('rate_exp'))).toBeGreaterThan(Date.now());
  });
  it('sem id da cotação não inventa link', () => {
    expect(buildExtrasLink(items[0]!, { ...ctx, quotationId: undefined })).toBeUndefined();
  });
  it('lê o id da cotação do __NEXT_DATA__', () => {
    expect(extractQuotationId('<script id="__NEXT_DATA__" type="application/json">{"props":{"pageProps":{"quotation":{"id":42}}}}</script>')).toBe(42);
    expect(extractQuotationId('<html></html>')).toBeUndefined();
  });
});
