import { describe, it, expect } from 'vitest';
import { findVehicleArray, rawToOffer } from '../browser';

const mapCategory = (s: string) => (/suv/i.test(s) ? 'SUV' : 'ECONOMICO') as 'SUV' | 'ECONOMICO';

describe('findVehicleArray', () => {
  it('acha o array de veículos aninhado em chaves conhecidas', () => {
    const json = { data: { vehicles: [{ model: 'Onix', price: 90 }] } };
    expect(findVehicleArray(json)).toEqual([{ model: 'Onix', price: 90 }]);
  });

  it('retorna null quando nenhum item tem preço', () => {
    expect(findVehicleArray({ data: [{ model: 'Onix' }] })).toBeNull();
  });

  it('aceita array na raiz', () => {
    expect(findVehicleArray([{ nome: 'Mobi', valor: '67,90' }])).toHaveLength(1);
  });
});

describe('rawToOffer', () => {
  it('normaliza preço em string brasileira e câmbio automático', () => {
    const offer = rawToOffer(
      { modelo: 'Creta', valor: 'R$ 229,90', categoria: 'SUV', cambio: 'AT' },
      'MOVIDA',
      'https://x',
      mapCategory,
    );
    expect(offer).toMatchObject({ model: 'Creta', price: 229.9, category: 'SUV', transmission: 'Automático' });
  });

  it('descarta item sem modelo ou sem preço', () => {
    expect(rawToOffer({ price: 10 }, 'MOVIDA', '', mapCategory)).toBeNull();
    expect(rawToOffer({ model: 'X', price: 0 }, 'MOVIDA', '', mapCategory)).toBeNull();
  });
});
