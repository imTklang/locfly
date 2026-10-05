import { describe, it, expect } from 'vitest';
import type { Request } from 'express';
import { extractToken, hashToken, parseCookies, generateToken } from '../sessions';

const req = (headers: Record<string, string>) => ({ headers }) as unknown as Request;

describe('cookies e token de sessão', () => {
  it('parseCookies lê vários cookies, decodifica e ignora lixo', () => {
    expect(parseCookies('a=1; locfly_session=abc%20def; b="x"; ruim')).toEqual({ a: '1', locfly_session: 'abc def', b: 'x' });
    expect(parseCookies(undefined)).toEqual({});
  });

  it('extractToken: cookie tem prioridade sobre Bearer', () => {
    expect(extractToken(req({ cookie: 'locfly_session=C', authorization: 'Bearer B' }))).toEqual({ token: 'C', via: 'cookie' });
    expect(extractToken(req({ authorization: 'Bearer B' }))).toEqual({ token: 'B', via: 'bearer' });
    expect(extractToken(req({}))).toBeNull();
    expect(extractToken(req({ authorization: 'Bearer ' }))).toBeNull();
    expect(extractToken(req({ authorization: 'Basic xyz' }))).toBeNull();
  });

  it('tokens são aleatórios, longos e o hash é determinístico e diferente do token', () => {
    const a = generateToken();
    expect(a).not.toBe(generateToken());
    expect(a.length).toBeGreaterThanOrEqual(43);
    expect(hashToken(a)).toBe(hashToken(a));
    expect(hashToken(a)).not.toBe(a);
    expect(hashToken(a)).toMatch(/^[0-9a-f]{64}$/);
  });
});
