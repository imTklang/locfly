import { describe, it, expect } from 'vitest';
import { PROVIDERS, CATEGORIES } from './index';

describe('constantes compartilhadas', () => {
  it('não têm duplicados', () => {
    expect(new Set(PROVIDERS).size).toBe(PROVIDERS.length);
    expect(new Set(CATEGORIES).size).toBe(CATEGORIES.length);
  });
});
