import { describe, it, expect } from 'vitest';
import { parseConfig } from '../config';

const base = { DATABASE_URL: 'postgresql://x' };

describe('parseConfig', () => {
  it('aplica padrões de desenvolvimento', () => {
    const c = parseConfig({ ...base });
    expect(c).toMatchObject({ PORT: 4000, NODE_ENV: 'development', SESSION_TTL_DAYS: 30, cookieSecure: false, TRUST_PROXY: false });
    expect(c.CORS_ORIGIN).toEqual(['http://localhost:5173']);
  });

  it('falha rápida sem DATABASE_URL, listando o problema', () => {
    expect(() => parseConfig({})).toThrow(/DATABASE_URL/);
  });

  it('CORS_ORIGIN aceita lista separada por vírgula', () => {
    expect(parseConfig({ ...base, CORS_ORIGIN: 'https://a.com, https://b.com' }).CORS_ORIGIN).toEqual(['https://a.com', 'https://b.com']);
  });

  it('produção exige chave de e-mail, https e liga cookie Secure', () => {
    expect(() => parseConfig({ ...base, NODE_ENV: 'production' })).toThrow(/RESEND_API_KEY/);
    expect(() => parseConfig({ ...base, NODE_ENV: 'production', RESEND_API_KEY: 'k' })).toThrow(/https/);
    const ok = parseConfig({ ...base, NODE_ENV: 'production', RESEND_API_KEY: 'k', APP_URL: 'https://locfly.com', CORS_ORIGIN: 'https://locfly.com' });
    expect(ok.cookieSecure).toBe(true);
  });

  it('flags booleanas vêm de texto', () => {
    expect(parseConfig({ ...base, TRUST_PROXY: 'true' }).TRUST_PROXY).toBe(true);
    expect(parseConfig({ ...base, COOKIE_SECURE: 'true' }).cookieSecure).toBe(true);
    expect(parseConfig({ ...base, TRUST_PROXY: 'false' }).TRUST_PROXY).toBe(false);
  });
});
