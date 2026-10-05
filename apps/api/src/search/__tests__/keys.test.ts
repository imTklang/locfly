import { describe, it, expect } from 'vitest';
import { locationKey, normalizeText, offerKey, searchKey } from '../keys';

describe('chaves', () => {
  it('normaliza acento, caixa e espaços', () => {
    expect(normalizeText('  São  Paulo ')).toBe('sao paulo');
    expect(locationKey('GUARULHOS')).toBe(locationKey('guarulhos'));
    expect(locationKey('Maceió')).toBe(locationKey('maceio'));
  });

  it('buscas equivalentes têm a mesma chave; datas diferentes, não', () => {
    expect(searchKey('São Paulo', '2026-12-01', '2026-12-05')).toBe(searchKey('sao paulo ', '2026-12-01', '2026-12-05'));
    expect(searchKey('São Paulo', '2026-12-01', '2026-12-05')).not.toBe(searchKey('São Paulo', '2026-12-02', '2026-12-05'));
  });

  it('offerKey usa o código do grupo quando existe, senão o modelo', () => {
    expect(offerKey({ provider: 'LOCALIZA', groupCode: 'GX', model: 'VW T-Cross' })).toBe('LOCALIZA:gx');
    expect(offerKey({ provider: 'FOCO', model: 'Fiat Mobi' })).toBe('FOCO:fiat mobi');
    // estável mesmo que o nome do modelo mude
    expect(offerKey({ provider: 'LOCALIZA', groupCode: 'GX', model: 'Outro nome' })).toBe('LOCALIZA:gx');
  });
});
