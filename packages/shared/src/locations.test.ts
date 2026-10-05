import { describe, it, expect } from 'vitest';
import { catalogInfo, describeLocation, popularLocations, searchLocations } from './locations';

const labels = (q: string) => searchLocations(q).map((o) => o.label);
const cities = (q: string) => searchLocations(q).filter((o) => o.kind === 'city').map((o) => o.label);

describe('catálogo', () => {
  it('tem centenas de lugares reais, com UF e ao menos uma locadora em cada', () => {
    expect(catalogInfo.cities).toBeGreaterThan(150);
    expect(catalogInfo.airports).toBeGreaterThan(50);
    for (const o of searchLocations('a', { maxCities: 50, maxAirports: 50 })) {
      expect(o.detail).toMatch(/\S/);
      expect(o.providers.length).toBeGreaterThan(0);
    }
  });
});

describe('searchLocations — digitar a inicial e ir afinando', () => {
  it('campo vazio mostra os destinos populares', () => {
    const r = searchLocations('');
    expect(r.length).toBeGreaterThanOrEqual(6);
    expect(r[0]!.label).toBe('São Paulo');
    expect(r.every((o) => o.kind === 'city')).toBe(true);
    expect(popularLocations()).toEqual(r);
  });

  it('uma letra só traz lugares que COMEÇAM com ela (em alguma palavra)', () => {
    const r = searchLocations('g');
    expect(r.length).toBeGreaterThan(3);
    for (const o of r) expect(o.label.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')).toMatch(/(^|[\s(])g/);
    expect(cities('g')[0]).toMatch(/^G/);
  });

  it('cada letra a mais estreita as opções', () => {
    expect(cities('gu')).toContain('Guarulhos');
    expect(cities('guar')).toContain('Guarulhos');
    expect(cities('guaru')).toEqual(['Guarulhos']);
    expect(cities('guaru').length).toBeLessThan(cities('g').length);
  });

  it('não traz ruído de meio de palavra', () => {
    expect(cities('gu')).not.toContain('Porto Seguro');
  });

  it('ignora acento e caixa', () => {
    expect(labels('SAO')).toEqual(labels('são'));
    expect(cities('sao')[0]).toBe('São Paulo');
    expect(cities('BRASILIA')).toContain('Brasília');
  });

  it('código do aeroporto acha o aeroporto', () => {
    const r = searchLocations('gru');
    expect(r[0]).toMatchObject({ kind: 'airport', value: 'GRU', label: 'Aeroporto de Guarulhos (GRU)' });
  });

  it('o nome da cidade vem antes de um código coincidente ("bra" → Brasília, não Barreiras)', () => {
    const r = searchLocations('bra');
    expect(r[0]!.label).toBe('Brasília');
    const airports = r.filter((o) => o.kind === 'airport').map((o) => o.value);
    expect(airports.indexOf('BSB')).toBeLessThan(airports.indexOf('BRA'));
  });

  it('cidades vêm antes dos aeroportos, e os aeroportos têm a cidade no detalhe', () => {
    const r = searchLocations('conf');
    expect(r.map((o) => o.kind)).toEqual(['city', 'airport']);
    expect(r[1]).toMatchObject({ value: 'CNF', detail: expect.stringContaining('MG') });
  });

  it('sem correspondência devolve vazio (a tela oferece buscar pelo texto digitado)', () => {
    expect(searchLocations('xyzxyz')).toEqual([]);
  });

  it('respeita os limites pedidos', () => {
    const r = searchLocations('a', { maxCities: 2, maxAirports: 1 });
    expect(r.filter((o) => o.kind === 'city').length).toBeLessThanOrEqual(2);
    expect(r.filter((o) => o.kind === 'airport').length).toBeLessThanOrEqual(1);
  });
});

describe('describeLocation', () => {
  it('traduz o código do aeroporto e deixa o texto livre como veio', () => {
    expect(describeLocation('GRU')).toBe('Aeroporto de Guarulhos (GRU)');
    expect(describeLocation('gru')).toBe('Aeroporto de Guarulhos (GRU)');
    expect(describeLocation('Recife')).toBe('Recife');
  });
});
