import { describe, it, expect } from 'vitest';
import { buildCatalog, cleanAirportName, restoreAccents, iataFromText, titleCasePt, toUF, type RawStore } from '../tools/catalog';

describe('nomes', () => {
  it('title case em português, com partículas minúsculas', () => {
    expect(titleCasePt('SÃO JOSÉ DO RIO PRETO')).toBe('São José do Rio Preto');
    expect(titleCasePt('foz do iguaçu')).toBe('Foz do Iguaçu');
    expect(titleCasePt('  rio   de janeiro ')).toBe('Rio de Janeiro');
    expect(titleCasePt("SANTA BÁRBARA D'OESTE")).toBe("Santa Bárbara d'Oeste");
    expect(titleCasePt('AEROPORTO - ALTA FLORESTA')).toBe('Aeroporto - Alta Floresta');
  });
  it('UF por sigla ou por nome do estado', () => {
    expect(toUF('sp')).toBe('SP');
    expect(toUF('São Paulo')).toBe('SP');
    expect(toUF('Espírito Santo')).toBe('ES');
    expect(toUF('Distrito Federal')).toBe('DF');
    expect(toUF('Atlantida')).toBe('');
  });
  it('limpa nomes de aeroporto de cada fonte', () => {
    expect(cleanAirportName('AEROPORTO DE GUARULHOS (GRU)')).toBe('Aeroporto de Guarulhos');
    expect(cleanAirportName('SÃO PAULO - GUARULHOS AEROPORTO')).toBe('Aeroporto Guarulhos');
    expect(cleanAirportName('RECIFE AEROPORTO')).toBe('Aeroporto Recife');
    expect(cleanAirportName('AEROPORTO - ALTA FLORESTA')).toBe('Aeroporto Alta Floresta');
    expect(cleanAirportName('Natal - Aeroporto (NAT)', 'NATAL')).toBe('Aeroporto de Natal');
    expect(iataFromText('Aeroporto de Congonhas (cgh)')).toBe('CGH');
    expect(iataFromText('sem código')).toBeNull();
  });
});

describe('restoreAccents', () => {
  it('restaura acento de nomes que algumas fontes mandam sem', () => {
    expect(restoreAccents('Armacao dos Buzios')).toBe('Armação dos Búzios');
    expect(restoreAccents('Tres Lagoas')).toBe('Três Lagoas');
    expect(restoreAccents('Sao Jose do Rio Pardo')).toBe('São José do Rio Pardo');
    expect(restoreAccents('Sao Luis de Montes Belos')).toBe('São Luís de Montes Belos');
  });
  it('não mexe em nomes que já estão certos', () => {
    expect(restoreAccents('Campinas')).toBe('Campinas');
    expect(restoreAccents('Brasília')).toBe('Brasília');
    expect(restoreAccents('São Paulo')).toBe('São Paulo');
    expect(restoreAccents('Juazeiro do Norte')).toBe('Juazeiro do Norte');
  });
});

describe('buildCatalog', () => {
  const stores: RawStore[] = [
    { provider: 'MOVIDA', city: 'BRASILIA', uf: 'Distrito Federal' },
    { provider: 'UNIDAS', city: 'Brasília', uf: 'DF', airport: { iata: 'BSB', name: 'Aeroporto Internacional de Brasília' } },
    { provider: 'LOCALIZA', city: 'BRASÍLIA', uf: 'DF', airport: { iata: 'BSB', name: 'Aeroporto de Brasília' } },
    { provider: 'FOCO', city: 'Guarulhos', uf: 'SP', airport: { iata: 'GRU', name: 'Aeroporto de Guarulhos' } },
    { provider: 'MOVIDA', city: 'GUARULHOS', uf: 'São Paulo', airport: { iata: 'GRU', name: 'Aeroporto Guarulhos' } },
    { provider: 'MOVIDA', city: 'Santa Maria', uf: 'RS' },
    { provider: 'LOCALIZA', city: 'Santa Maria', uf: 'DF' },
    { provider: 'UNIDAS', city: '', uf: 'SP' },
    { provider: 'UNIDAS', city: 'Bagé', uf: '' },
  ];
  const cat = buildCatalog(stores);

  it('une grafias da mesma cidade e fica com a acentuada', () => {
    const bsb = cat.cities.filter((c) => c.name.startsWith('Bras'));
    expect(bsb).toHaveLength(1);
    expect(bsb[0]).toMatchObject({ name: 'Brasília', uf: 'DF' });
  });
  it('registra quais locadoras atendem, na ordem fixa', () => {
    expect(cat.cities.find((c) => c.name === 'Brasília')!.providers).toEqual(['LOCALIZA', 'UNIDAS', 'MOVIDA']);
    expect(cat.cities.find((c) => c.name === 'Guarulhos')!.providers).toEqual(['FOCO', 'MOVIDA']);
  });
  it('cidades homônimas em estados diferentes ficam separadas; sem nome ou sem UF são descartadas', () => {
    expect(cat.cities.filter((c) => c.name === 'Santa Maria').map((c) => c.uf).sort()).toEqual(['DF', 'RS']);
    expect(cat.cities.some((c) => c.name === 'Bagé')).toBe(false);
  });
  it('une aeroportos por código IATA e prefere o nome da locadora mais confiável', () => {
    const bsb = cat.airports.find((a) => a.iata === 'BSB')!;
    expect(bsb).toMatchObject({ name: 'Aeroporto de Brasília', city: 'Brasília', uf: 'DF', providers: ['LOCALIZA', 'UNIDAS'] });
    expect(cat.airports.find((a) => a.iata === 'GRU')).toMatchObject({ name: 'Aeroporto de Guarulhos', providers: ['FOCO', 'MOVIDA'] });
  });
  it('ordena cidades sem acento e aeroportos por código', () => {
    expect(cat.cities.map((c) => c.name)).toEqual(['Brasília', 'Guarulhos', 'Santa Maria', 'Santa Maria']);
    expect(cat.airports.map((a) => a.iata)).toEqual(['BSB', 'GRU']);
  });
});
