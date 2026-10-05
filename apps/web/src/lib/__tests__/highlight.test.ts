import { describe, it, expect } from 'vitest';
import { splitMatch } from '../highlight';

describe('splitMatch', () => {
  it('destaca o prefixo digitado, ignorando acento e caixa', () => {
    expect(splitMatch('São Paulo', 'sao')).toEqual(['', 'São', ' Paulo']);
    expect(splitMatch('Brasília', 'BRAS')).toEqual(['', 'Bras', 'ília']);
    expect(splitMatch('Brasília', 'brasilia')).toEqual(['', 'Brasília', '']);
  });
  it('prefere o começo de uma palavra', () => {
    expect(splitMatch('Aeroporto de Guarulhos (GRU)', 'gu')).toEqual(['Aeroporto de ', 'Gu', 'arulhos (GRU)']);
    expect(splitMatch('Rio de Janeiro', 'jan')).toEqual(['Rio de ', 'Jan', 'eiro']);
  });
  it('sem correspondência ou sem texto, devolve o original', () => {
    expect(splitMatch('Recife', 'xyz')).toEqual(['Recife', '', '']);
    expect(splitMatch('Recife', '')).toEqual(['Recife', '', '']);
  });
  it('acha no meio quando não há começo de palavra', () => {
    expect(splitMatch('Natal', 'ta')).toEqual(['Na', 'ta', 'l']);
  });
});
