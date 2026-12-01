import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { RENTAL_FEE_RATE, bridgeLink, buildForm, encodeFormLatin1, isNotFoundPage, isPublicGroup, mapCategory, matchLoja, parseCards, toOffers } from '../scrapers/movida';

const read = (f: string) => readFileSync(join(__dirname, 'fixtures', f), 'utf8');
const html = read('movida-escolha.html');
const lojas = JSON.parse(read('movida-lojas.json')) as Parameters<typeof matchLoja>[0];

describe('Movida — parse da página de escolha', () => {
  const cards = parseCards(html);

  it('ignora layouts auxiliares e lê só os grupos de oferta', () => {
    expect(cards.map(c => c.group).sort()).toEqual(['AX', 'E', 'HW']);
  });

  it('extrai modelo sem contaminar com o selo "Oferta especial"', () => {
    const hw = cards.find(c => c.group === 'HW')!;
    expect(hw.model).toMatch(/T-Cross/);
    expect(hw.model).not.toMatch(/oferta/i);
    expect(hw.imageUrl).toMatch(/modelos\/.*image\.jpg$/); // foto do carro, não o ícone SVG do selo
  });

  it('lê preço, câmbio, lugares e acentos (latin1 já decodificado)', () => {
    const hw = cards.find(c => c.group === 'HW')!;
    expect(hw).toMatchObject({ price: expect.any(Number), transmission: 'Automático', seats: 5, hasAC: true });
    expect(hw.groupName).toMatch(/SUV autom.tico/i);
  });

  it('converte para ofertas live e exclui grupo exclusivo PCD', () => {
    const offers = toOffers(cards);
    expect(offers).toHaveLength(2);
    expect(offers.every(o => o.provider === 'MOVIDA' && o.source === 'live' && o.price > 0)).toBe(true);
    expect(offers.some(o => /PCD|adaptada/i.test(o.model))).toBe(false);
  });

  it('soma a taxa de aluguel de 15% ao preço exibido no site', () => {
    const hw = cards.find(c => c.group === 'HW')!;
    const offer = toOffers([hw])[0];
    expect(offer.price).toBeCloseTo(hw.price * (1 + RENTAL_FEE_RATE), 2);
    expect(offer.price).toBeGreaterThan(hw.price);
  });

  it('página sem cards retorna lista vazia', () => {
    expect(parseCards('<html><body>desafio do Cloudflare</body></html>')).toEqual([]);
  });
});

describe('Movida — categoria', () => {
  it.each([
    ['SUV automático', 'SUV'],
    ['SUV híbrido automático', 'SUV'],
    ['Compacto com ar condicionado', 'ECONOMICO'],
    ['Econômico sedan com ar condicionado', 'ECONOMICO'],
    ['Intermediário sedan manual', 'INTERMEDIARIO'],
    ['Pick-up manual com ar condicionado', 'INTERMEDIARIO'],
    ['Executivo sedan automático', 'LUXO'],
    ['Minivan automática 7 Lugares', 'VAN'],
  ])('%s → %s', (name, cat) => expect(mapCategory(name)).toBe(cat));

  it('identifica grupo PCD', () => {
    expect(isPublicGroup('Minivan adaptada (exclusivo PCD)')).toBe(false);
    expect(isPublicGroup('SUV automático')).toBe(true);
  });
});

describe('Movida — loja e formulário', () => {
  it('casa por cidade ignorando acento/caixa e prefere aeroporto', () => {
    expect(matchLoja(lojas, 'guarulhos')?.IATA).toBe('GRU');
    expect(matchLoja(lojas, 'Rio de Janeiro')?.IATA).toBe('GIG');
    expect(matchLoja(lojas, 'RECIFE')?.IATA).toBe('REC');
  });
  it('aceita o código IATA do aeroporto (GRU, GIG) sem diferenciar caixa', () => {
    expect(matchLoja(lojas, 'GRU')?.NOME).toMatch(/GUARULHOS AEROPORTO/);
    expect(matchLoja(lojas, 'gig')?.IATA).toBe('GIG');
  });
  it('retorna undefined para cidade sem loja ou texto vazio', () => {
    expect(matchLoja(lojas, 'Cidade Inexistente')).toBeUndefined();
    expect(matchLoja(lojas, '  ')).toBeUndefined();
  });

  it('monta o formulário com datas dd/mm/aaaa e loja de devolução igual à retirada', () => {
    const gru = matchLoja(lojas, 'Guarulhos')!;
    const f = buildForm(gru, { location: 'Guarulhos', startDate: '2026-11-04', endDate: '2026-11-09' });
    expect(f).toMatchObject({ iata_retirada: 'GRU', lojad_iata: 'GRU', data_retirada: '04/11/2026', data_devolucao: '09/11/2026', hora_retirada: '10:00' });
    expect(f.loja_iata_id).toBe(gru.id);
  });

  it('codifica o formulário em latin1 (Ã → %C3, espaço → +)', () => {
    expect(encodeFormLatin1({ loja: 'SÃO PAULO', a: 'x y' })).toBe('loja=S%C3O+PAULO&a=x+y');
  });
});

describe('Movida — link para a escolha do veículo', () => {
  it('carrega o formulário (loja e datas) no link e volta idêntico', () => {
    const form = { loja: 'SÃO PAULO - GUARULHOS', data_retirada: '04/11/2026', data_devolucao: '07/11/2026' };
    const link = bridgeLink(form);
    expect(link.startsWith('/ir/movida?f=')).toBe(true);
    expect(JSON.parse(Buffer.from(link.split('f=')[1]!, 'base64url').toString())).toEqual(form);
  });
  it('as ofertas usam o link informado', () => {
    expect(toOffers(parseCards(html), '/ir/movida?f=x').every((o) => o.deepLink === '/ir/movida?f=x')).toBe(true);
  });
});

describe('isNotFoundPage', () => {
  it('reconhece a 404 do site novo (que responde 200) e o status 404', () => {
    expect(isNotFoundPage('Página não encontrada - 404 - Movida', 200)).toBe(true);
    expect(isNotFoundPage('Movida', 404)).toBe(true);
  });
  it('não confunde a página de itinerário com 404', () => {
    expect(isNotFoundPage('Escolha seu itinerário | Movida', 200)).toBe(false);
  });
});
