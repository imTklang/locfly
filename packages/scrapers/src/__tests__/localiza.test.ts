import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cotacao, agenciaScore, mapCategory, pickAgencia, toOffers } from '../scrapers/localiza';

const read = (f: string) => JSON.parse(readFileSync(join(__dirname, 'fixtures', f), 'utf8'));
const cotacao = read('localiza-cotacao.json') as { ofertas: Parameters<typeof toOffers>[0] };
const agencias = read('localiza-agencias.json') as Parameters<typeof pickAgencia>[0];

describe('Localiza — cotação', () => {
  const offers = toOffers(cotacao.ofertas);

  it('exclui grupos indisponíveis (disponivel=false)', () => {
    expect(cotacao.ofertas.length).toBe(7);
    expect(offers).toHaveLength(5); // FS e GS indisponíveis na fixture
    expect(offers.every(o => o.source === 'live' && o.provider === 'LOCALIZA')).toBe(true);
  });

  it('soma a taxa de serviço informada pela API à diária', () => {
    const mobi = offers.find(o => /Mobi/.test(o.model))!;
    expect(mobi.price).toBe(85.04); // 73,95 × 1,15
  });

  it('usa percentualTaxaServico da API e cai em 15% se ausente', () => {
    const base = cotacao.ofertas[0];
    const sem = toOffers([{ ...base, tarifa: { ...base.tarifa, valorDiaria: 100, percentualTaxaServico: null } }])[0];
    const com = toOffers([{ ...base, tarifa: { ...base.tarifa, valorDiaria: 100, percentualTaxaServico: 20 } }])[0];
    expect(sem.price).toBe(115);
    expect(com.price).toBe(120);
  });

  it('deriva câmbio, ar-condicionado, lugares e imagem dos campos do grupo', () => {
    const gx = offers.find(o => /T-Cross/.test(o.model))!;
    expect(gx).toMatchObject({ transmission: 'Automático', hasAC: true, seats: 5, category: 'SUV' });
    expect(gx.imageUrl).toMatch(/^https:\/\/.*\.png$/);
    const mobi = offers.find(o => /Mobi/.test(o.model))!;
    expect(mobi.transmission).toBe('Manual');
  });

  it('lista os modelos do grupo (limitado a 3)', () => {
    const gx = offers.find(o => /T-Cross/.test(o.model))!;
    expect(gx.model.split(', ').length).toBeLessThanOrEqual(3);
  });
});

describe('Localiza — categoria', () => {
  it.each([
    ['COMPACTO COM AR', 'ECONOMICO'],
    ['ECONÔMICO SEDAN C/AR', 'ECONOMICO'],
    ['INTERMEDIÁRIO AUTOMÁTICO', 'INTERMEDIARIO'],
    ['SUV AUTOMÁTICO', 'SUV'],
    ['SUV LUXO AUTOMATICO', 'SUV'],
    ['SUV PRIME', 'SUV'],
    ['4x4 ESPECIAL', 'SUV'],
    ['PICK-UP DE LUXO', 'INTERMEDIARIO'],
    ['PICKUP PREMIUM', 'INTERMEDIARIO'],
    ['EXECUTIVO HÍBRIDO', 'LUXO'],
    ['LOCALIZA PRIME', 'LUXO'],
    ['MINIVAN AUTO 7 LUGARES', 'VAN'],
    ['FURGÃO', 'VAN'],
  ])('%s → %s', (nome, cat) => expect(mapCategory(nome)).toBe(cat));
});

describe('Localiza — agência', () => {
  // resposta real da API para "São Paulo": devolve as agências do ESTADO inteiro, com Araçatuba em primeiro
  const sp = read('localiza-agencias-sao-paulo.json') as Parameters<typeof pickAgencia>[0];

  it('"São Paulo" escolhe o aeroporto da cidade (Congonhas), não o primeiro da lista do estado (Araçatuba)', () => {
    expect(sp[0]!.agencias[0]!.nome).toMatch(/ARAÇATUBA/); // a armadilha: a API lista Araçatuba primeiro
    expect(pickAgencia(sp, 'São Paulo')?.codigoLocaliza).toBe('AACGH');
    expect(pickAgencia(sp, 'sao paulo')?.codigoLocaliza).toBe('AACGH'); // sem acento/caixa
  });

  it('casa por cidade, nome do aeroporto ou código IATA', () => {
    expect(pickAgencia(sp, 'Campinas')?.codigoLocaliza).toBe('AACPQ');
    expect(pickAgencia(sp, 'Congonhas')?.codigoLocaliza).toBe('AACGH');
    expect(pickAgencia(sp, 'GRU')?.codigoLocaliza).toBe('AAGRU');
    expect(pickAgencia(sp, 'Guarulhos')?.codigoLocaliza).toBe('AAGRU');
  });

  it('prefere aeroporto da cidade; Guarulhos (região metropolitana) vem depois de Congonhas para "São Paulo"', () => {
    expect(agenciaScore(sp[0]!.agencias.find(a => a.codigoLocaliza === 'AACGH')!, 'São Paulo')).toBeGreaterThan(
      agenciaScore(sp[0]!.agencias.find(a => a.codigoLocaliza === 'AAGRU')!, 'São Paulo'),
    );
  });

  it('termo que só casa pelo estado não escolhe agência nenhuma (melhor "sem agência" que a errada)', () => {
    expect(pickAgencia(sp, 'Paraná')).toBeUndefined();
    expect(pickAgencia(sp, '  ')).toBeUndefined();
  });

  it('busca "Guarulhos" (fixture original) prefere o aeroporto à agência de bairro', () => {
    expect(pickAgencia(agencias, 'Guarulhos')?.codigoLocaliza).toBe('AAGRU');
  });

  it('retorna undefined quando a busca não traz agências e ignora outros países', () => {
    expect(pickAgencia([], 'Recife')).toBeUndefined();
    expect(pickAgencia([{ codigoPais: '0055', agencias: [] }], 'Recife')).toBeUndefined();
    const outro = [{ codigoPais: '0054', agencias: [{ codigoLocaliza: 'XXX', nome: 'EZEIZA', aeroporto: true, enderecos: [] }] }];
    expect(pickAgencia(outro as Parameters<typeof pickAgencia>[0], 'Ezeiza')).toBeUndefined();
  });
});

describe('Localiza — contrato', () => {
  it('payload sem "ofertas" é rejeitado (falha explícita)', () => {
    expect(() => Cotacao.parse({ erro: 'x' })).toThrow();
    expect(Cotacao.parse(cotacao).ofertas).toHaveLength(7);
  });
});
